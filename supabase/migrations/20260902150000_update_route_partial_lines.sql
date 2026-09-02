-- =============================================================================
-- Migration: update_route_partial_lines
--
-- Fixes two confirmed, reproduced blockers in public.update_route(jsonb)
-- that made a plain Chofer reassignment (or any header-only edit: fecha sin
-- cambiar, Origen/Destino sin tocar, transportista, granja, observaciones)
-- fail even when the caller never touched route_lines:
--
-- 1. route.line_immutable on every call that has existing route_lines.
--    Root cause (verified against the live pg_get_functiondef of both
--    update_route and tg_route_lines_integrity_audit, not assumed): the
--    "shuffle" CTE inside update_route (the one that frees up display_order
--    slots before the per-line upsert) always reassigns EVERY existing
--    line's display_order to a temporary value first, then the per-line
--    UPDATE sets it back to the submitted display_order in a second
--    statement - two writes in the same transaction. Since
--    tg_route_lines_integrity_audit (as rewritten in
--    20260819110000_driver_route_completion_simplification.sql) compares
--    OLD vs NEW on (assigned_crates, planned_average_weight_kg,
--    price_category, display_order) and raises route.line_immutable on any
--    difference, the second write's OLD.display_order is the shuffle's
--    transient value, not the true pre-edit one - so display_order always
--    reads as "changed", on every single update_route call that has
--    existing lines, regardless of whether assigned_crates/
--    planned_average_weight_kg/price_category actually changed. This is not
--    about real operational data: verified against RT-000035 read-only -
--    actual_crates = 0 and actual_average_weight_kg = null on every line,
--    status = 'scheduled'. The trigger itself is NOT modified here (no
--    relaxation of line-immutability) - the fix is that a header-only edit
--    must never reach a route_lines write at all.
--
-- 2. route.route_date_in_past on any Route whose route_date has fallen
--    behind today's Lima date, even when the caller left route_date
--    untouched. update_route validated the submitted route_date against
--    today() unconditionally whenever status = 'scheduled', with no
--    exemption for "this is the Route's own current value, resubmitted
--    as-is because the frontend always sends every header field every
--    call". Grandfathered: the date check (both the dispatch_date floor and
--    the today floor) now only runs when route_date actually differs from
--    the Route's stored value.
--
-- Both fixes are additive/permissive only for the specific case of "this
-- field's submitted value equals its already-persisted value" - a genuine
-- change to route_date still enforces the exact same two checks as before,
-- and a genuine change to any route_lines value still runs the exact same
-- validation/trigger path as before (route.line_immutable still fires for
-- an actual attempt to alter a line the trigger considers immutable - this
-- migration does not touch tg_route_lines_integrity_audit).
--
-- New payload contract for `lines`:
--   - key ABSENT: route_lines is left completely untouched (no DELETE, no
--     UPDATE, no INSERT) - the only way to guarantee the immutability
--     trigger never fires for a call that isn't trying to change a line.
--     Capacity/tractor validation still runs, sourced from the Route's own
--     current route_lines (read-only), so reassigning to an incompatible
--     vehicle is still caught.
--   - key present as `[]`: unchanged meaning - delete every line (still
--     subject to the existing actual_line_immutable guard for lines that
--     already carry real collection).
--   - key present with content: unchanged meaning and validation, byte for
--     byte identical to the prior version of this function.
--
-- cancel_route/annul_route are not touched by this migration.
-- =============================================================================

begin;

create or replace function public.update_route(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_request_id uuid;
  v_route_id uuid;
  v_expected_route_version integer;
  v_route_date date;
  v_departure_order integer;
  v_default_price_category smallint;
  v_driver_id uuid;
  v_fleet_unit_id uuid;
  v_trailer_id uuid;
  v_farm_id uuid;
  v_carrier_id uuid;
  v_destination_id uuid;
  v_destination text;
  v_origin_id uuid;
  v_origin text;
  v_observations text;
  v_confirm_overallocation boolean;
  v_lines jsonb;
  v_lines_provided boolean := false;
  v_line jsonb;
  v_item_id uuid;
  v_assigned_crates integer;
  v_weight numeric(8,3);
  v_line_category smallint;
  v_effective_category smallint;
  v_line_observations text;
  v_display_order integer;
  v_seen_items uuid[] := '{}'::uuid[];
  v_seen_orders integer[] := '{}'::integer[];
  v_canonical_lines jsonb := '[]'::jsonb;
  v_canonical jsonb;
  v_payload_hash text;
  v_reservation text;
  v_replay jsonb;
  v_constraint_name text;
  v_route_purchase_order_id uuid;
  v_order public.purchase_orders%rowtype;
  v_driver public.drivers%rowtype;
  v_unit public.fleet_units%rowtype;
  v_trailer public.trailers%rowtype;
  v_farm public.farms%rowtype;
  v_carrier public.carriers%rowtype;
  v_destination_row public.destinations%rowtype;
  v_origin_row public.origins%rowtype;
  v_item public.purchase_order_items%rowtype;
  v_existing_route_line public.route_lines%rowtype;
  v_coverage record;
  v_line_results jsonb := '[]'::jsonb;
  v_sorted_lines jsonb;
  v_overallocation_warnings jsonb;
  v_capacity_warnings jsonb := '[]'::jsonb;
  v_capacity jsonb;
  v_weight_capacity jsonb;
  v_warnings jsonb;
  v_proposed_total bigint := 0;
  v_total_after bigint;
  v_remaining bigint;
  v_excess bigint;
  v_planned_load_weight_kg numeric(14,3) := 0;
  v_effective_capacity_crates integer;
  v_effective_max_payload_kg numeric(10,2);
  v_crates_exceeded boolean := false;
  v_weight_exceeded boolean := false;
  v_route public.routes%rowtype;
  v_result jsonb;
  v_today date := public.route_lima_date();
  v_conflict text;
  v_changed_fields text[] := '{}'::text[];
  v_notify_changed_fields text[];
  v_lines_operational_changed boolean := false;
  v_lines_price_changed boolean := false;
  v_operational_changed boolean := false;
  v_lines_removed_count integer;
  v_old_driver_id uuid;
  v_old_driver public.drivers%rowtype;
  v_updated_by_role text;
begin
  if v_actor is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  -- Truly immutable Route identity/commercial-linkage fields only. farm_id/
  -- carrier_id/destination/origin moved OUT of this list: they are now
  -- genuine per-Route logistics, editable below subject to the same
  -- eligibility as driver_id/fleet_unit_id/trailer_id. Their *_snapshot
  -- counterparts (always server-derived) stay rejected here.
  if p_payload ? 'purchase_order_id' or p_payload ? 'expected_commercial_version'
     or p_payload ? 'code' or p_payload ? 'status'
     or p_payload ? 'supplier_id' or p_payload ? 'supplier_code_snapshot' or p_payload ? 'supplier_name_snapshot'
     or p_payload ? 'farm_code_snapshot' or p_payload ? 'farm_name_snapshot' or p_payload ? 'farm_zone_snapshot'
     or p_payload ? 'carrier_code_snapshot' or p_payload ? 'carrier_name_snapshot'
     or p_payload ? 'destination_snapshot'
     or p_payload ? 'purchase_order_code_snapshot' or p_payload ? 'source_commercial_version' then
    raise exception using errcode = 'P0001', message = 'route.immutable_source_logistics';
  end if;

  if not p_payload ? 'request_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'request_id') <> 'string'
     or p_payload ->> 'request_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_id') <> 'string'
     or p_payload ->> 'route_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'expected_route_version'
     or pg_catalog.jsonb_typeof(p_payload -> 'expected_route_version') <> 'number'
     or p_payload ->> 'expected_route_version' !~ '^[1-9][0-9]*$'
     or pg_catalog.char_length(p_payload ->> 'expected_route_version') > 10 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_date'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_date') <> 'string'
     or p_payload ->> 'route_date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'departure_order'
     or pg_catalog.jsonb_typeof(p_payload -> 'departure_order') <> 'number'
     or p_payload ->> 'departure_order' !~ '^[1-9][0-9]*$'
     or pg_catalog.char_length(p_payload ->> 'departure_order') > 10 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'default_price_category'
     or pg_catalog.jsonb_typeof(p_payload -> 'default_price_category') <> 'number'
     or p_payload ->> 'default_price_category' !~ '^[0-4]$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  begin v_request_id := (p_payload ->> 'request_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_route_id := (p_payload ->> 'route_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_expected_route_version := (p_payload ->> 'expected_route_version')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_route_date := (p_payload ->> 'route_date')::date; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_departure_order := (p_payload ->> 'departure_order')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  v_default_price_category := (p_payload ->> 'default_price_category')::smallint;

  if not p_payload ? 'driver_id' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'driver_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'driver_id') <> 'string' or p_payload ->> 'driver_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_driver_id := (p_payload ->> 'driver_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if not p_payload ? 'fleet_unit_id' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'fleet_unit_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'fleet_unit_id') <> 'string' or p_payload ->> 'fleet_unit_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_fleet_unit_id := (p_payload ->> 'fleet_unit_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if not p_payload ? 'trailer_id' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'trailer_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'trailer_id') <> 'string' or p_payload ->> 'trailer_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_trailer_id := (p_payload ->> 'trailer_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;

  if not p_payload ? 'farm_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'farm_id') <> 'string'
     or p_payload ->> 'farm_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  begin v_farm_id := (p_payload ->> 'farm_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  if not p_payload ? 'carrier_id' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'carrier_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'carrier_id') <> 'string' or p_payload ->> 'carrier_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_carrier_id := (p_payload ->> 'carrier_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;

  -- destination_id: the new frontend's primary path, editable under the same
  -- eligibility rule as farm_id/carrier_id below. When supplied, the legacy
  -- `destination` text key becomes optional (no longer required) - it stays
  -- required exactly as before this migration for callers that omit it.
  if p_payload ? 'destination_id' and p_payload -> 'destination_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'destination_id') <> 'string' or p_payload ->> 'destination_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_destination_id := (p_payload ->> 'destination_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if v_destination_id is null then
    if not p_payload ? 'destination' or pg_catalog.jsonb_typeof(p_payload -> 'destination') <> 'string' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_destination := public.route_normalize_optional_text(p_payload ->> 'destination');
    if v_destination is null or pg_catalog.char_length(v_destination) > 240 then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
  end if;

  -- origin_id: same treatment as destination_id above - optional, validated
  -- (exists, active) when supplied; the legacy `origin` free-text key stays
  -- required when origin_id is absent.
  if p_payload ? 'origin_id' and p_payload -> 'origin_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'origin_id') <> 'string' or p_payload ->> 'origin_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_origin_id := (p_payload ->> 'origin_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if v_origin_id is null then
    if not p_payload ? 'origin' or pg_catalog.jsonb_typeof(p_payload -> 'origin') <> 'string' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_origin := public.route_normalize_optional_text(p_payload ->> 'origin');
    if v_origin is null or pg_catalog.char_length(v_origin) > 240 then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
  end if;

  if not p_payload ? 'observations' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'observations' <> 'null'::jsonb and pg_catalog.jsonb_typeof(p_payload -> 'observations') <> 'string' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  v_observations := public.route_normalize_optional_text(p_payload ->> 'observations');
  if v_observations is not null and pg_catalog.char_length(v_observations) > 2000 then raise exception using errcode='P0001', message='route.invalid_payload'; end if;

  if pg_catalog.jsonb_typeof(p_payload -> 'confirm_overallocation') = 'null' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if p_payload ? 'confirm_overallocation'
     and pg_catalog.jsonb_typeof(p_payload -> 'confirm_overallocation') <> 'boolean' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_confirm_overallocation := coalesce((p_payload ->> 'confirm_overallocation')::boolean, false);

  -- `lines` is now optional. Absent = a header-only edit that leaves
  -- route_lines completely untouched (see the big `if v_lines_provided`
  -- guard below). Present = unchanged behavior/validation from before,
  -- including `[]` still meaning "delete every line".
  if p_payload ? 'lines' then
    if pg_catalog.jsonb_typeof(p_payload -> 'lines') <> 'array' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_lines_provided := true;
    v_lines := p_payload -> 'lines';

    for v_line in select x.value from pg_catalog.jsonb_array_elements(v_lines) x(value) loop
      if pg_catalog.jsonb_typeof(v_line) <> 'object'
         or pg_catalog.jsonb_typeof(v_line -> 'purchase_order_item_id') <> 'string'
         or v_line ->> 'purchase_order_item_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
         or pg_catalog.jsonb_typeof(v_line -> 'assigned_crates') <> 'number'
         or v_line ->> 'assigned_crates' !~ '^(0|[1-9][0-9]*)$'
         or pg_catalog.jsonb_typeof(v_line -> 'planned_average_weight_kg') <> 'number'
         or pg_catalog.jsonb_typeof(v_line -> 'display_order') <> 'number'
         or v_line ->> 'display_order' !~ '^[1-9][0-9]*$' then
        raise exception using errcode='P0001', message='route.line_mismatch';
      end if;
      v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
      begin
        v_assigned_crates := (v_line ->> 'assigned_crates')::integer;
        v_weight := (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
        v_display_order := (v_line ->> 'display_order')::integer;
      exception when others then
        raise exception using errcode = 'P0001', message = 'route.line_mismatch';
      end;
      if v_item_id = any(v_seen_items) or v_display_order = any(v_seen_orders) or v_weight <= 0 then
        raise exception using errcode='P0001', message='route.line_mismatch';
      end if;
      if v_line ? 'price_category' and v_line -> 'price_category' <> 'null'::jsonb then
        if pg_catalog.jsonb_typeof(v_line -> 'price_category') <> 'number' or v_line ->> 'price_category' !~ '^[0-4]$' then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
        v_line_category := (v_line ->> 'price_category')::smallint;
      else
        v_line_category := null;
      end if;
      v_effective_category := coalesce(v_line_category, v_default_price_category);
      v_line_observations := public.route_normalize_optional_text(v_line ->> 'observations');
      if v_line_observations is not null and pg_catalog.char_length(v_line_observations) > 2000 then
        raise exception using errcode='P0001', message='route.line_mismatch';
      end if;
      v_canonical_lines := v_canonical_lines || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
        'purchase_order_item_id', v_item_id, 'assigned_crates', v_assigned_crates,
        'planned_average_weight_kg', v_weight, 'price_category', v_effective_category,
        'observations', v_line_observations, 'display_order', v_display_order));
      v_seen_items := pg_catalog.array_append(v_seen_items, v_item_id);
      v_seen_orders := pg_catalog.array_append(v_seen_orders, v_display_order);
    end loop;
    select coalesce(pg_catalog.jsonb_agg(x.value order by (x.value ->> 'purchase_order_item_id')::uuid), '[]'::jsonb) into v_canonical_lines
      from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value);
  end if;

  v_canonical := pg_catalog.jsonb_build_object(
    'route_id', v_route_id, 'expected_route_version', v_expected_route_version,
    'route_date', v_route_date, 'departure_order', v_departure_order,
    'default_price_category', v_default_price_category,
    'driver_id', v_driver_id, 'fleet_unit_id', v_fleet_unit_id, 'trailer_id', v_trailer_id,
    'farm_id', v_farm_id, 'carrier_id', v_carrier_id, 'destination_id', v_destination_id, 'destination', v_destination,
    'origin_id', v_origin_id, 'origin', v_origin,
    'observations', v_observations, 'confirm_overallocation', v_confirm_overallocation,
    'lines', case when v_lines_provided then v_canonical_lines else null end);
  v_payload_hash := public.route_hash_canonical_payload(v_canonical);

  select r.purchase_order_id into v_route_purchase_order_id from public.routes r where r.id = v_route_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  select * into v_order from public.purchase_orders where id = v_route_purchase_order_id for no key update;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  select * into v_route from public.routes where id = v_route_id for no key update;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  begin
    select reservation_state, result_payload into v_reservation, v_replay
    from public.route_reserve_operation_request(v_request_id, v_actor, 'update', v_route_purchase_order_id, v_route_id, v_payload_hash);
  exception when foreign_key_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'route_operation_requests_route_id_fkey' then
      raise exception using errcode='P0001', message='route.not_found';
    end if;
    raise;
  end;
  if v_reservation = 'replay' then return v_replay; end if;
  if v_reservation = 'pending' then raise exception using errcode='P0001', message='route.internal_request_reservation'; end if;

  -- Editable while active (scheduled/moving/at_farm/loading); a terminal
  -- status blocks the edit outright, reusing the existing domain codes.
  if v_route.status = 'completed' then
    raise exception using errcode = 'P0001', message = 'route.already_completed';
  end if;
  if v_route.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'route.already_cancelled';
  end if;
  if v_route.status = 'annulled' then
    raise exception using errcode = 'P0001', message = 'route.already_annulled';
  end if;
  if v_route.version <> v_expected_route_version then
    raise exception using errcode = 'P0001', message = 'route.version_conflict';
  end if;

  -- Grandfather rule: a route_date left untouched (identical to the Route's
  -- own current stored value) was already validated the last time it was
  -- saved successfully and stays valid even if it has since fallen behind
  -- today's Lima date or the Pedido's dispatch_date - a header-only edit
  -- must not be forced to also bump the date. A genuine change re-runs
  -- exactly the same two checks as before this migration.
  if v_route_date is distinct from v_route.route_date then
    if v_route_date < v_order.dispatch_date then
      raise exception using errcode = 'P0001', message = 'route.route_date_before_dispatch_date';
    end if;
    if v_route.status = 'scheduled' and v_route_date < v_today then
      raise exception using errcode = 'P0001', message = 'route.route_date_in_past';
    end if;
  end if;

  -- Route-level logistics: only re-validated against the catalogs when they
  -- actually change from the Route's current value - keeping the Route's
  -- current Granja/Transportista/Destino/Origen never fails just because
  -- that catalog row was later deactivated, exactly mirroring
  -- driver/unit/trailer below. The trigger's route.immutable_after_scheduled
  -- guard is what actually blocks a genuine change once the Route has left
  -- 'scheduled'.
  if v_farm_id is distinct from v_route.farm_id then
    select * into v_farm from public.farms where id = v_farm_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if not v_farm.is_active then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
    if v_farm.supplier_id <> v_order.supplier_id then raise exception using errcode='P0001', message='route.farm_supplier_mismatch'; end if;
  else
    select * into v_farm from public.farms where id = v_farm_id;
  end if;
  if v_carrier_id is not null then
    if v_carrier_id is distinct from v_route.carrier_id then
      select * into v_carrier from public.carriers where id = v_carrier_id for key share;
      if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
      if not v_carrier.is_active then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
    else
      select * into v_carrier from public.carriers where id = v_carrier_id;
    end if;
  end if;
  if v_destination_id is not null then
    if v_destination_id is distinct from v_route.destination_id then
      select * into v_destination_row from public.destinations where id = v_destination_id for key share;
      if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
      if not v_destination_row.is_active then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
    else
      select * into v_destination_row from public.destinations where id = v_destination_id;
    end if;
    v_destination := v_destination_row.name;
  end if;
  if v_origin_id is not null then
    if v_origin_id is distinct from v_route.origin_id then
      select * into v_origin_row from public.origins where id = v_origin_id for key share;
      if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
      if not v_origin_row.is_active then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
    else
      select * into v_origin_row from public.origins where id = v_origin_id;
    end if;
    v_origin := v_origin_row.name;
  end if;

  -- Eligibility (active-status, carrier compatibility) is only re-checked
  -- when a resource actually changes; keeping the Route's current
  -- driver/unit/trailer never fails just because that catalog row was
  -- suspended, or a new carrier rule now exists, after the Route was created.
  if v_driver_id is not null then
    select * into v_driver from public.drivers where id = v_driver_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_driver_id is distinct from v_route.driver_id then
      if v_driver.status <> 'active' then
        raise exception using errcode='P0001', message='route.catalog_inactive';
      end if;
      if v_carrier_id is not null and v_driver.carrier_id is not null and v_driver.carrier_id <> v_carrier_id then
        raise exception using errcode='P0001', message='route.driver_carrier_mismatch';
      end if;
    end if;
  end if;
  if v_fleet_unit_id is not null then
    select * into v_unit from public.fleet_units where id = v_fleet_unit_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_fleet_unit_id is distinct from v_route.fleet_unit_id and v_unit.status <> 'active' then
      raise exception using errcode='P0001', message='route.catalog_inactive';
    end if;
  end if;
  if v_trailer_id is not null then
    select * into v_trailer from public.trailers where id = v_trailer_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_trailer_id is distinct from v_route.trailer_id and v_trailer.status <> 'active' then
      raise exception using errcode='P0001', message='route.catalog_inactive';
    end if;
  end if;

  -- Active-Route resource conflict: never assign a driver/unit/trailer that
  -- another moving/at_farm/loading Route already holds. The Route being
  -- edited excludes itself, so keeping its own current resources never
  -- self-conflicts.
  if v_route.status in ('moving', 'at_farm', 'loading') then
    v_conflict := public.route_active_resource_conflict(v_driver_id, v_fleet_unit_id, v_trailer_id, v_route_id);
    if v_conflict is not null then
      raise exception using errcode = 'P0001', message = v_conflict;
    end if;
  end if;

  if v_lines_provided then
    for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
      v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
      select * into v_item from public.purchase_order_items where id = v_item_id and purchase_order_id = v_route.purchase_order_id for update;
      if not found then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
      v_planned_load_weight_kg := v_planned_load_weight_kg + (v_line ->> 'assigned_crates')::numeric * v_item.birds_per_crate * (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
    end loop;
  end if;

  perform 1 from public.route_lines where route_id = v_route_id order by id for update;

  -- Header-only update (lines omitted): capacity/tractor checks below still
  -- need a proposed load figure - source it read-only from the Route's own
  -- current route_lines rather than skipping capacity validation outright,
  -- so reassigning to a smaller/incompatible vehicle is still caught.
  if not v_lines_provided then
    select coalesce(sum(rl.assigned_crates::numeric * i.birds_per_crate * rl.planned_average_weight_kg), 0)
      into v_planned_load_weight_kg
      from public.route_lines rl
      join public.purchase_order_items i on i.id = rl.purchase_order_item_id
     where rl.route_id = v_route_id;
  end if;

  if v_lines_provided then
    for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
      v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
      v_assigned_crates := (v_line ->> 'assigned_crates')::integer;
      select * into v_coverage from public.route_assigned_coverage(v_item_id, v_route_id);
      v_total_after := v_coverage.assigned_elsewhere + v_assigned_crates::bigint;
      v_remaining := greatest(v_coverage.ordered_crates::bigint - v_total_after, 0::bigint);
      v_excess := greatest(v_total_after - v_coverage.ordered_crates::bigint, 0::bigint);
      v_line_results := v_line_results || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
        'purchase_order_item_id', v_item_id, 'ordered_crates', v_coverage.ordered_crates,
        'assigned_elsewhere', v_coverage.assigned_elsewhere, 'actual_covered', v_coverage.actual_covered,
        'proposed_assigned_crates', v_assigned_crates, 'remaining_crates', v_remaining,
        'excess_crates', v_excess, 'overallocated', v_excess > 0));
      v_proposed_total := v_proposed_total + v_assigned_crates::bigint;
    end loop;
  else
    select coalesce(sum(assigned_crates), 0) into v_proposed_total from public.route_lines where route_id = v_route_id;
  end if;

  -- HARD BLOCK: never bypassable, checked before any confirmable warning.
  if v_fleet_unit_id is not null and v_unit.vehicle_type = 'tractor' and v_trailer_id is null and v_proposed_total > 0 then
    raise exception using errcode = 'P0001', message = 'route.tractor_requires_trailer';
  end if;

  select coalesce(pg_catalog.jsonb_agg(x.value order by (x.value ->> 'purchase_order_item_id')::uuid), '[]'::jsonb) into v_sorted_lines
    from pg_catalog.jsonb_array_elements(v_line_results) x(value);
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('code','route.overallocation','purchase_order_item_id',x.value->'purchase_order_item_id','ordered_crates',x.value->'ordered_crates','assigned_elsewhere',x.value->'assigned_elsewhere','proposed_assigned_crates',x.value->'proposed_assigned_crates','excess_crates',x.value->'excess_crates') order by (x.value->>'purchase_order_item_id')::uuid), '[]'::jsonb) into v_overallocation_warnings
    from pg_catalog.jsonb_array_elements(v_sorted_lines) x(value) where (x.value->>'overallocated')::boolean;

  if v_fleet_unit_id is not null then
    select ec.effective_capacity_crates, ec.effective_max_payload_kg
      into v_effective_capacity_crates, v_effective_max_payload_kg
      from public.route_effective_capacity(v_unit.vehicle_type, v_unit.capacity_crates, v_unit.max_payload_kg,
             case when v_trailer_id is null then null else v_trailer.capacity_crates end,
             case when v_trailer_id is null then null else v_trailer.max_payload_kg end) ec;
    v_crates_exceeded := v_proposed_total > v_effective_capacity_crates;
    v_weight_exceeded := v_planned_load_weight_kg > v_effective_max_payload_kg;
  end if;

  if v_crates_exceeded then
    v_capacity_warnings := v_capacity_warnings || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'code','route.crate_capacity_exceeded','fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,
      'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
      'capacity_crates',v_effective_capacity_crates,'proposed_total_crates',v_proposed_total,
      'excess_crates',v_proposed_total-v_effective_capacity_crates::bigint));
  end if;
  if v_weight_exceeded then
    v_capacity_warnings := v_capacity_warnings || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'code','route.weight_capacity_exceeded','fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,
      'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
      'capacity_kg',v_effective_max_payload_kg,'planned_load_weight_kg',v_planned_load_weight_kg,
      'excess_kg',v_planned_load_weight_kg-v_effective_max_payload_kg));
  end if;
  v_warnings := v_overallocation_warnings || v_capacity_warnings;

  v_capacity := pg_catalog.jsonb_build_object('evaluated',v_fleet_unit_id is not null,'capacity_crates',v_effective_capacity_crates,'proposed_total_crates',v_proposed_total,'exceeded',v_crates_exceeded);
  v_weight_capacity := pg_catalog.jsonb_build_object('evaluated',v_fleet_unit_id is not null,'capacity_kg',v_effective_max_payload_kg,'proposed_total_kg',v_planned_load_weight_kg,'exceeded',v_weight_exceeded);

  if (pg_catalog.jsonb_array_length(v_overallocation_warnings) > 0 or v_crates_exceeded or v_weight_exceeded) and not v_confirm_overallocation then
    perform public.route_release_operation_request(v_request_id, v_actor, 'update', v_payload_hash);
    return pg_catalog.jsonb_build_object(
      'status', 'requires_confirmation',
      'data', pg_catalog.jsonb_build_object(
        'route', null,
        'allocation', pg_catalog.jsonb_build_object(
          'purchase_order_id', v_route.purchase_order_id, 'route_id', v_route_id, 'fleet_unit_id', v_fleet_unit_id, 'trailer_id', v_trailer_id,
          'vehicle_type', case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
          'proposed_total_crates', v_proposed_total, 'planned_load_weight_kg', v_planned_load_weight_kg,
          'capacity', v_capacity, 'weight_capacity', v_weight_capacity, 'lines', v_sorted_lines)),
      'warnings', v_warnings);
  end if;

  if exists (
    select 1 from public.routes
     where route_date = v_route_date and departure_order = v_departure_order and id <> v_route_id
  ) then
    raise exception using errcode='P0001', message='route.departure_order_conflict';
  end if;

  if v_lines_provided then
    -- A route_line that already carries real collection can no longer be
    -- physically removed from the payload - that would destroy operational
    -- history. update_route is the only place in the schema that ever
    -- deletes a route_lines row, so the guard lives here rather than in a
    -- trigger.
    select count(*) into v_lines_removed_count
      from public.route_lines
     where route_id = v_route_id and not (purchase_order_item_id = any(v_seen_items));
    if v_lines_removed_count > 0 then
      if exists (
        select 1 from public.route_lines
         where route_id = v_route_id
           and not (purchase_order_item_id = any(v_seen_items))
           and (actual_crates > 0 or actual_average_weight_kg is not null)
      ) then
        raise exception using errcode = 'P0001', message = 'route.actual_line_immutable';
      end if;
      v_lines_operational_changed := true;
      v_operational_changed := true;
    end if;

    delete from public.route_lines where route_id = v_route_id and not (purchase_order_item_id = any(v_seen_items));

    with forbidden as (
      select display_order::bigint as v from public.route_lines where route_id = v_route_id
      union
      select (x.value ->> 'display_order')::bigint from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value)
    ), retained as (
      select id, pg_catalog.row_number() over (order by id) as rn from public.route_lines where route_id = v_route_id
    ), free_slots as (
      select gs as slot, pg_catalog.row_number() over (order by gs) as rn
        from pg_catalog.generate_series(
               0,
               ((select count(*) from forbidden) + (select count(*) from retained) - 1)::integer
             ) as gs
       where gs not in (select v from forbidden)
    )
    update public.route_lines rl
       set display_order = f.slot
      from retained r
      join free_slots f on f.rn = r.rn
     where rl.id = r.id;

    for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
      v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
      v_assigned_crates := (v_line ->> 'assigned_crates')::integer;
      v_weight := (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
      v_effective_category := (v_line ->> 'price_category')::smallint;
      v_line_observations := v_line ->> 'observations';
      v_display_order := (v_line ->> 'display_order')::integer;

      select * into v_existing_route_line from public.route_lines where route_id = v_route_id and purchase_order_item_id = v_item_id;
      if found then
        if v_weight < v_existing_route_line.minimum_weight_kg_snapshot or v_weight > v_existing_route_line.maximum_weight_kg_snapshot then
          raise exception using errcode='P0001', message='route.line_mismatch';
        end if;
        -- display_order is deliberately excluded from this comparison: the
        -- shuffle above may have already changed it as a side effect, so it is
        -- not a reliable signal of a genuine pre-edit-vs-post-edit difference.
        if (v_assigned_crates, v_weight) is distinct from
           (v_existing_route_line.assigned_crates, v_existing_route_line.planned_average_weight_kg) then
          v_lines_operational_changed := true;
          v_operational_changed := true;
        end if;
        if v_effective_category is distinct from v_existing_route_line.price_category then
          v_lines_price_changed := true;
        end if;
        update public.route_lines
           set assigned_crates = v_assigned_crates,
               planned_average_weight_kg = v_weight,
               price_category = v_effective_category,
               observations = v_line_observations,
               display_order = v_display_order
         where id = v_existing_route_line.id;
      else
        select * into v_item from public.purchase_order_items where id = v_item_id;
        if v_weight < v_item.requested_min_weight or v_weight > v_item.requested_max_weight then
          raise exception using errcode='P0001', message='route.line_mismatch';
        end if;
        insert into public.route_lines(route_id, purchase_order_item_id, assigned_crates, planned_average_weight_kg, price_category, observations, display_order)
        values (v_route_id, v_item_id, v_assigned_crates, v_weight, v_effective_category, v_line_observations, v_display_order);
        v_lines_operational_changed := true;
        v_operational_changed := true;
      end if;
    end loop;
  end if;

  if v_route_date is distinct from v_route.route_date then
    v_changed_fields := array_append(v_changed_fields, 'route_date'); v_operational_changed := true;
  end if;
  if v_departure_order is distinct from v_route.departure_order then
    v_changed_fields := array_append(v_changed_fields, 'departure_order'); v_operational_changed := true;
  end if;
  if v_default_price_category is distinct from v_route.default_price_category then
    -- Financial-only field: intentionally does not set v_operational_changed.
    v_changed_fields := array_append(v_changed_fields, 'default_price_category');
  end if;
  v_old_driver_id := v_route.driver_id;
  if v_driver_id is distinct from v_route.driver_id then
    v_changed_fields := array_append(v_changed_fields, 'driver'); v_operational_changed := true;
  end if;
  if v_fleet_unit_id is distinct from v_route.fleet_unit_id then
    v_changed_fields := array_append(v_changed_fields, 'fleet_unit'); v_operational_changed := true;
  end if;
  if v_trailer_id is distinct from v_route.trailer_id then
    v_changed_fields := array_append(v_changed_fields, 'trailer'); v_operational_changed := true;
  end if;
  if v_farm_id is distinct from v_route.farm_id then
    v_changed_fields := array_append(v_changed_fields, 'farm'); v_operational_changed := true;
  end if;
  if v_carrier_id is distinct from v_route.carrier_id then
    v_changed_fields := array_append(v_changed_fields, 'carrier'); v_operational_changed := true;
  end if;
  if v_destination is distinct from v_route.destination_snapshot or v_destination_id is distinct from v_route.destination_id then
    v_changed_fields := array_append(v_changed_fields, 'destination'); v_operational_changed := true;
  end if;
  if v_origin is distinct from v_route.origin or v_origin_id is distinct from v_route.origin_id then
    v_changed_fields := array_append(v_changed_fields, 'origin'); v_operational_changed := true;
  end if;
  if v_observations is distinct from v_route.observations then
    v_changed_fields := array_append(v_changed_fields, 'observations'); v_operational_changed := true;
  end if;
  if v_lines_operational_changed then
    v_changed_fields := array_append(v_changed_fields, 'assigned_crates');
  end if;
  if v_lines_price_changed then
    v_changed_fields := array_append(v_changed_fields, 'price_category');
  end if;

  begin
    update public.routes
       set route_date = v_route_date,
           departure_order = v_departure_order,
           default_price_category = v_default_price_category,
           driver_id = v_driver_id,
           driver_code_snapshot = case when v_driver_id is null then null else v_driver.code end,
           driver_name_snapshot = case when v_driver_id is null then null else v_driver.full_name end,
           fleet_unit_id = v_fleet_unit_id,
           fleet_unit_code_snapshot = case when v_fleet_unit_id is null then null else v_unit.code end,
           fleet_unit_plate_snapshot = case when v_fleet_unit_id is null then null else v_unit.plate end,
           fleet_unit_type_snapshot = case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
           fleet_unit_capacity_crates_snapshot = case when v_fleet_unit_id is null then null else v_unit.capacity_crates end,
           fleet_unit_max_payload_kg_snapshot = case when v_fleet_unit_id is null then null else v_unit.max_payload_kg end,
           trailer_id = v_trailer_id,
           trailer_code_snapshot = case when v_trailer_id is null then null else v_trailer.code end,
           trailer_plate_snapshot = case when v_trailer_id is null then null else v_trailer.plate end,
           trailer_capacity_crates_snapshot = case when v_trailer_id is null then null else v_trailer.capacity_crates end,
           trailer_max_payload_kg_snapshot = case when v_trailer_id is null then null else v_trailer.max_payload_kg end,
           effective_capacity_crates_snapshot = v_effective_capacity_crates,
           effective_max_payload_kg_snapshot = v_effective_max_payload_kg,
           planned_load_weight_kg_snapshot = v_planned_load_weight_kg,
           farm_id = v_farm_id,
           farm_code_snapshot = v_farm.code,
           farm_name_snapshot = v_farm.name,
           farm_zone_snapshot = v_farm.zone,
           carrier_id = v_carrier_id,
           carrier_code_snapshot = case when v_carrier_id is null then null else v_carrier.code end,
           carrier_name_snapshot = case when v_carrier_id is null then null else v_carrier.name end,
           destination_id = v_destination_id,
           destination_snapshot = v_destination,
           origin_id = v_origin_id,
           origin = v_origin,
           observations = v_observations,
           version = v_route.version + 1
     where id = v_route_id
    returning * into v_route;
  exception when unique_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'routes_date_departure_unique' then
      raise exception using errcode='P0001', message='route.departure_order_conflict';
    end if;
    raise;
  end;

  v_updated_by_role := (public.current_user_role())::text;
  perform public.insert_route_event(v_route.id, 'updated', null, null, v_actor, clock_timestamp(), v_route.version,
    pg_catalog.jsonb_build_object('changed_fields', to_jsonb(v_changed_fields), 'updated_by_role', v_updated_by_role));

  -- Driver-facing notifications: never include financial field names, even
  -- bundled with other operational changes (T1 financial isolation rule).
  v_notify_changed_fields := pg_catalog.array_remove(
    pg_catalog.array_remove(v_changed_fields, 'default_price_category'), 'price_category');
  if v_driver_id is distinct from v_old_driver_id then
    if v_old_driver_id is not null then
      select * into v_old_driver from public.drivers where id = v_old_driver_id;
      if found and v_old_driver.profile_id is not null then
        perform public.route_create_notification(
          v_old_driver.profile_id, 'route_unassigned',
          'Ruta ' || v_route.code || ' reasignada',
          'La Ruta ' || v_route.code || ' fue reasignada y ya no está a tu cargo.',
          v_route.id, pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code), v_actor);
      end if;
    end if;
    if v_driver_id is not null and v_driver.profile_id is not null then
      perform public.route_create_notification(
        v_driver.profile_id, 'route_assigned',
        'Se te asignó la Ruta ' || v_route.code,
        'Se te asignó la Ruta ' || v_route.code || '. Revisa la información antes de continuar.',
        v_route.id, pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code), v_actor);
    end if;
  elsif v_operational_changed and v_driver_id is not null and v_driver.profile_id is not null then
    perform public.route_create_notification(
      v_driver.profile_id, 'route_updated',
      'Ruta ' || v_route.code || ' actualizada',
      'Programación T1 realizó cambios en tu Ruta. Revisa la información antes de continuar.',
      v_route.id,
      pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code, 'changed_fields', to_jsonb(v_notify_changed_fields)),
      v_actor);
  end if;

  perform public.recompute_purchase_order_operational_status(v_route.purchase_order_id);

  v_result := pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'route', pg_catalog.jsonb_build_object('id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version),
      'allocation', pg_catalog.jsonb_build_object(
        'purchase_order_id', v_route.purchase_order_id, 'route_id', v_route_id, 'fleet_unit_id', v_fleet_unit_id, 'trailer_id', v_trailer_id,
        'vehicle_type', case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
        'proposed_total_crates', v_proposed_total, 'planned_load_weight_kg', v_planned_load_weight_kg,
        'capacity', v_capacity, 'weight_capacity', v_weight_capacity, 'lines', v_sorted_lines)),
    'warnings', v_warnings);
  return public.route_complete_operation_request(v_request_id, v_actor, 'update', v_payload_hash, v_result, v_route.id);
end;
$$;

alter function public.update_route(jsonb) owner to postgres;
comment on function public.update_route(jsonb) is
  'Edits an operational Route (administrator/t1_programmer) while its status is scheduled, moving, at_farm or loading; terminal statuses (completed/cancelled/annulled) are rejected via the existing route.already_* codes. `lines` is optional as of 20260902150000: absent means route_lines is left completely untouched (capacity/tractor checks still run, sourced from the Route''s current route_lines); present keeps prior behavior/validation exactly, `[]` included (deletes every line, subject to actual_line_immutable). route_date is grandfathered: unchanged from the Route''s stored value skips both the dispatch_date and today-or-later checks; a genuine change still enforces them. Lifecycle timestamps and Driver-recorded actual_crates/actual_average_weight_kg are never touched. Notifies the assigned Driver (drivers.profile_id) of operationally-visible changes, or the outgoing/incoming Driver on reassignment; purely financial edits never notify.';
grant execute on function public.update_route(jsonb) to authenticated;

commit;
