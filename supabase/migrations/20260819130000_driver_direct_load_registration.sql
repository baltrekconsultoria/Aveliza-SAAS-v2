-- =============================================================================
-- Migration: driver_direct_load_registration
--
-- HOTFIX / BUSINESS RULE CORRECTION for the two prior route-completion
-- migrations (20260819110000, 20260819120000). Removes every remaining
-- intermediate Driver milestone from the operational UX: the only Driver
-- action left is "Registrar carga" (finish_loading_and_depart), reachable
-- directly from 'scheduled', 'moving', 'at_farm' or 'loading', which records
-- the real collection and completes the Route in the same atomic step.
-- start_route/arrive_at_farm/start_loading/complete_route are all left
-- fully intact (not dropped, not called by the new UI) purely so any Route
-- already mid-flight under an older lifecycle keeps working; nothing about
-- their own contracts changes here.
--
-- No timestamp is ever fabricated: for a Route completed straight from
-- 'scheduled', departed_origin_at/arrived_farm_at/loading_started_at/
-- departed_farm_at/arrived_destination_at are ALL left NULL - only
-- loading_completed_at/completed_at/completed_by are set, exactly as
-- section 7 requires. A single 'completed' route_event captures the real
-- from_status (whatever the Route actually was in), never a fabricated
-- started/arrived_at_farm/loading_started event.
--
-- Three targeted CREATE OR REPLACE, each diffed against the exact current
-- Cloud definitions (pulled via pg_get_functiondef before writing this
-- migration) - every other line is byte-for-byte identical to what's live:
--
-- 1. finish_loading_and_depart: starting-status allow-list widened from
--    ('at_farm', 'loading') to ('scheduled', 'moving', 'at_farm', 'loading').
--    Nothing else in the function changes - v_from_status was already
--    captured generically, the single 'completed' event and the T1
--    notification already use it as-is.
-- 2. tg_route_lines_integrity_audit: the separate 'scheduled' branch (which
--    previously forced actual_crates/actual_average_weight_kg to stay at
--    their just-inserted defaults) is merged into the same allowed-actual-
--    fields branch as 'at_farm'/'loading'/'completed', and 'moving' is added
--    to that same list - finish_loading_and_depart now writes route_lines
--    while the Route can be in any of these four statuses, always before
--    promoting it to 'completed' in the same statement. assigned_crates/
--    planned_average_weight_kg/price_category/display_order remain
--    immutable in every one of these statuses, same as before.
-- 3. route_state_shape_is_valid: the 'completed' new-simplified-flow shape
--    branch no longer requires departed_origin_at/arrived_farm_at to be
--    NOT NULL (a Route completed straight from 'scheduled' has both NULL).
--    loading_started_at was already unconstrained there. The historical
--    full-lifecycle shape (first OR branch) is completely untouched, so
--    every existing completed Route keeps validating exactly as before -
--    re-verified against all of them below, same as the prior migration.
-- =============================================================================

begin;

-- Sanity check before altering route_state_shape_is_valid's contract:
-- every existing routes row must still validate under the relaxed shape.
-- Purely informational/defensive here since this is a pure widening (fewer
-- required NOT NULLs), but cheap insurance against an unnoticed drift.
do $$
declare v_invalid bigint;
begin
  select count(*) into v_invalid
    from public.routes r
   where not (
     -- scheduled
     (r.status='scheduled' and r.departed_origin_at is null and r.arrived_farm_at is null and r.loading_started_at is null and r.loading_completed_at is null and r.departed_farm_at is null and r.arrived_destination_at is null and r.cancelled_at is null and r.annulled_at is null)
     or (r.status='moving' and r.departed_farm_at is null and r.departed_origin_at is not null and r.arrived_farm_at is null and r.loading_started_at is null and r.loading_completed_at is null and r.arrived_destination_at is null and r.cancelled_at is null and r.annulled_at is null)
     or (r.status='at_farm' and r.departed_origin_at is not null and r.arrived_farm_at is not null and r.loading_started_at is null and r.loading_completed_at is null and r.departed_farm_at is null and r.arrived_destination_at is null and r.cancelled_at is null and r.annulled_at is null)
     or (r.status='loading' and r.departed_origin_at is not null and r.arrived_farm_at is not null and r.loading_started_at is not null and r.loading_completed_at is null and r.departed_farm_at is null and r.arrived_destination_at is null and r.cancelled_at is null and r.annulled_at is null)
     or (r.status='moving' and r.departed_farm_at is not null and r.departed_origin_at is not null and r.arrived_farm_at is not null and r.loading_started_at is not null and r.loading_completed_at is not null and r.arrived_destination_at is null and r.cancelled_at is null and r.annulled_at is null)
     or (r.status='completed' and (
          (r.departed_origin_at is not null and r.arrived_farm_at is not null and r.loading_started_at is not null and r.loading_completed_at is not null and r.departed_farm_at is not null and r.arrived_destination_at is not null and r.completed_at = r.arrived_destination_at and r.cancelled_at is null and r.annulled_at is null)
          or
          (r.loading_completed_at is not null and r.departed_farm_at is null and r.arrived_destination_at is null and r.completed_at is not null and r.cancelled_at is null and r.annulled_at is null)
        ))
     or (r.status='cancelled' and r.departed_origin_at is null and r.arrived_farm_at is null and r.loading_started_at is null and r.loading_completed_at is null and r.departed_farm_at is null and r.arrived_destination_at is null and r.cancelled_at is not null and r.annulled_at is null)
     or (r.status='annulled' and r.departed_origin_at is not null and r.loading_completed_at is null and r.departed_farm_at is null and r.arrived_destination_at is null and r.completed_at is null and r.cancelled_at is null and r.annulled_at is not null and (r.loading_started_at is null or r.arrived_farm_at is not null))
   );
  if v_invalid > 0 then
    raise exception 'Aborting: % existing routes row(s) would violate the relaxed route_state_shape_is_valid', v_invalid;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 1. finish_loading_and_depart: widen the starting-status allow-list only.
-- -----------------------------------------------------------------------------
create or replace function public.finish_loading_and_depart(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_driver_id uuid;
  v_request_id uuid;
  v_route_id uuid;
  v_expected_route_version integer;
  v_lines jsonb;
  v_line jsonb;
  v_item_id uuid;
  v_actual_crates integer;
  v_actual_weight numeric(8,3);
  v_seen_items uuid[] := '{}'::uuid[];
  v_canonical_lines jsonb := '[]'::jsonb;
  v_canonical jsonb;
  v_payload_hash text;
  v_route_driver_id uuid;
  v_route_purchase_order_id uuid;
  v_order public.purchase_orders%rowtype;
  v_route public.routes%rowtype;
  v_from_status text;
  v_existing_route_line public.route_lines%rowtype;
  v_line_count integer;
  v_reservation text;
  v_replay jsonb;
  v_constraint_name text;
  v_now timestamptz;
  v_actual_crates_total bigint := 0;
  v_result jsonb;
  v_creator public.profiles%rowtype;
begin
  if v_actor is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user() or public.current_user_role() <> 'driver'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  select d.id into v_driver_id from public.drivers d where d.profile_id = v_actor;
  if v_driver_id is null then
    raise exception using errcode = 'P0001', message = 'driver.profile_not_linked';
  end if;

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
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
  if not p_payload ? 'lines'
     or pg_catalog.jsonb_typeof(p_payload -> 'lines') <> 'array'
     or pg_catalog.jsonb_array_length(p_payload -> 'lines') = 0 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  begin v_request_id := (p_payload ->> 'request_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_route_id := (p_payload ->> 'route_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_expected_route_version := (p_payload ->> 'expected_route_version')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;

  v_lines := p_payload -> 'lines';
  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_lines) x(value) loop
    if pg_catalog.jsonb_typeof(v_line) <> 'object'
       or pg_catalog.jsonb_typeof(v_line -> 'purchase_order_item_id') <> 'string'
       or v_line ->> 'purchase_order_item_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
       or pg_catalog.jsonb_typeof(v_line -> 'actual_crates') <> 'number'
       or v_line ->> 'actual_crates' !~ '^(0|[1-9][0-9]*)$' then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    begin
      v_actual_crates := (v_line ->> 'actual_crates')::integer;
    exception when others then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end;
    if v_item_id = any(v_seen_items) then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;
    v_actual_weight := null;
    if v_line ? 'actual_average_weight_kg' and v_line -> 'actual_average_weight_kg' <> 'null'::jsonb then
      if pg_catalog.jsonb_typeof(v_line -> 'actual_average_weight_kg') <> 'number' then
        raise exception using errcode = 'P0001', message = 'route.line_mismatch';
      end if;
      begin
        v_actual_weight := (v_line ->> 'actual_average_weight_kg')::numeric(8,3);
      exception when others then
        raise exception using errcode = 'P0001', message = 'route.line_mismatch';
      end;
      if v_actual_weight < 0 then
        raise exception using errcode = 'P0001', message = 'route.line_mismatch';
      end if;
    end if;
    v_canonical_lines := v_canonical_lines || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'purchase_order_item_id', v_item_id, 'actual_crates', v_actual_crates, 'actual_average_weight_kg', v_actual_weight));
    v_seen_items := pg_catalog.array_append(v_seen_items, v_item_id);
  end loop;
  select coalesce(pg_catalog.jsonb_agg(x.value order by (x.value ->> 'purchase_order_item_id')::uuid), '[]'::jsonb) into v_canonical_lines
    from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value);

  v_canonical := pg_catalog.jsonb_build_object(
    'route_id', v_route_id, 'expected_route_version', v_expected_route_version, 'lines', v_canonical_lines);
  v_payload_hash := public.route_hash_canonical_payload(v_canonical);

  select r.driver_id, r.purchase_order_id into v_route_driver_id, v_route_purchase_order_id
    from public.routes r where r.id = v_route_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;
  if v_route_driver_id is distinct from v_driver_id then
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
    from public.route_reserve_operation_request(v_request_id, v_actor, 'finish_loading_and_depart', v_route_purchase_order_id, v_route_id, v_payload_hash);
  exception when foreign_key_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'route_operation_requests_route_id_fkey' then
      raise exception using errcode='P0001', message='route.not_found';
    end if;
    raise;
  end;
  if v_reservation = 'replay' then return v_replay; end if;
  if v_reservation = 'pending' then raise exception using errcode='P0001', message='route.internal_request_reservation'; end if;

  if v_route.status = 'annulled' then
    raise exception using errcode = 'P0001', message = 'route.already_annulled';
  end if;
  if v_route.status not in ('scheduled', 'moving', 'at_farm', 'loading') then
    raise exception using errcode = 'P0001', message = 'route.invalid_transition';
  end if;
  if v_route.version <> v_expected_route_version then
    raise exception using errcode = 'P0001', message = 'route.version_conflict';
  end if;

  select count(*) into v_line_count from public.route_lines where route_id = v_route_id;
  if pg_catalog.array_length(v_seen_items, 1) is distinct from v_line_count then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;

  v_from_status := v_route.status;

  perform 1 from public.route_lines where route_id = v_route_id order by id for update;

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    v_actual_crates := (v_line ->> 'actual_crates')::integer;
    v_actual_weight := case when v_line -> 'actual_average_weight_kg' = 'null'::jsonb then null else (v_line ->> 'actual_average_weight_kg')::numeric(8,3) end;

    select * into v_existing_route_line from public.route_lines where route_id = v_route_id and purchase_order_item_id = v_item_id;
    if not found then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;

    update public.route_lines
       set actual_crates = v_actual_crates,
           actual_average_weight_kg = v_actual_weight
     where id = v_existing_route_line.id;

    v_actual_crates_total := v_actual_crates_total + v_actual_crates::bigint;
  end loop;

  v_now := clock_timestamp();
  update public.routes
     set status = 'completed',
         loading_completed_at = v_now,
         completed_at = v_now,
         completed_by = v_actor,
         version = v_route.version + 1
   where id = v_route_id
  returning * into v_route;

  perform public.insert_route_event(v_route.id, 'completed', v_from_status, 'completed', v_actor, v_now, v_route.version,
    pg_catalog.jsonb_build_object('actual_crates_total', v_actual_crates_total));

  -- Same rule complete_route used to apply: notify routes.created_by only if
  -- that profile still exists, is active, and is t1_programmer/administrator.
  -- The completing Driver is never notified of their own completion.
  if v_route.created_by is not null then
    select * into v_creator from public.profiles where id = v_route.created_by;
    if found and v_creator.is_active and v_creator.role in ('t1_programmer'::public.app_role, 'administrator'::public.app_role) then
      perform public.route_create_notification(
        v_creator.id, 'route_completed',
        'Ruta ' || v_route.code || ' completada',
        'El Chofer finalizó la Ruta ' || v_route.code || '. Revisa el resultado del traslado.',
        v_route.id,
        pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code, 'completed_by', v_actor),
        v_actor);
    end if;
  end if;

  perform public.recompute_purchase_order_operational_status(v_route.purchase_order_id);

  v_result := pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'route', pg_catalog.jsonb_build_object('id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version)),
    'warnings', '[]'::jsonb);
  return public.route_complete_operation_request(v_request_id, v_actor, 'finish_loading_and_depart', v_payload_hash, v_result, v_route.id);
end;
$$;

comment on function public.finish_loading_and_depart(jsonb) is
  'Driver-only: scheduled|moving|at_farm|loading -> completed, atomically. Requires exactly one actual_crates (and optional actual_average_weight_kg) entry per existing route_line, keyed by purchase_order_item_id. No financial fields accepted or returned. Only the timestamps the Driver actually produced are ever set - intermediate lifecycle timestamps are left NULL when skipped, never fabricated. Notifies routes.created_by (if active and t1_programmer/administrator) via route_completed; never notifies the completing Driver.';

-- -----------------------------------------------------------------------------
-- 2. tg_route_lines_integrity_audit: merge 'scheduled' into the allowed-
-- actual-fields branch and add 'moving'.
-- -----------------------------------------------------------------------------
create or replace function public.tg_route_lines_integrity_audit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_route public.routes%rowtype;
  v_item public.purchase_order_items%rowtype;
  v_product public.products%rowtype;
begin
  select * into v_route from public.routes where id = new.route_id for key share;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;
  select * into v_item from public.purchase_order_items where id = new.purchase_order_item_id for key share;
  if not found or v_item.purchase_order_id <> v_route.purchase_order_id then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;
  select * into v_product from public.products where id = v_item.product_id for key share;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;

  if tg_op = 'INSERT' then
    new.product_id := v_item.product_id;
    new.product_code_snapshot := v_item.product_code_snapshot;
    new.product_name_snapshot := v_item.product_name_snapshot;
    new.ordered_crates_snapshot := v_item.crates;
    new.birds_per_crate_snapshot := v_item.birds_per_crate;
    new.minimum_weight_kg_snapshot := v_item.requested_min_weight;
    new.maximum_weight_kg_snapshot := v_item.requested_max_weight;
    new.price_per_kg_snapshot := v_item.price_per_kg;
    new.actual_crates := 0;
    new.actual_average_weight_kg := null;
    new.created_at := now();
  else
    new.id := old.id;
    new.route_id := old.route_id;
    new.purchase_order_item_id := old.purchase_order_item_id;
    new.product_id := old.product_id;
    new.product_code_snapshot := old.product_code_snapshot;
    new.product_name_snapshot := old.product_name_snapshot;
    new.ordered_crates_snapshot := old.ordered_crates_snapshot;
    new.birds_per_crate_snapshot := old.birds_per_crate_snapshot;
    new.minimum_weight_kg_snapshot := old.minimum_weight_kg_snapshot;
    new.maximum_weight_kg_snapshot := old.maximum_weight_kg_snapshot;
    new.price_per_kg_snapshot := old.price_per_kg_snapshot;
    new.created_at := old.created_at;
    if v_route.status in ('scheduled', 'moving', 'at_farm', 'loading', 'completed') then
      -- actual_crates/actual_average_weight_kg are deliberately excluded from
      -- this comparison in every one of these statuses: finish_loading_and_
      -- depart now records the real collection while the Route can still be
      -- 'scheduled'/'moving'/'at_farm'/'loading' (before it transitions to
      -- 'completed' in the same statement, per the direct-registration
      -- flow), and update_completed_route_actuals corrects them afterwards
      -- while the Route stays 'completed'. All other columns stay immutable
      -- in every one of these statuses.
      if (new.assigned_crates, new.planned_average_weight_kg, new.price_category, new.display_order)
         is distinct from
         (old.assigned_crates, old.planned_average_weight_kg, old.price_category, old.display_order) then
        raise exception using errcode = 'P0001', message = 'route.line_immutable';
      end if;
    else
      raise exception using errcode = 'P0001', message = 'route.line_immutable';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 3. route_state_shape_is_valid: drop departed_origin_at/arrived_farm_at from
-- the 'completed' new-simplified-flow shape's requirements. Every other
-- line is byte-for-byte identical to the version installed by
-- 20260819110000_driver_route_completion_simplification.sql.
-- -----------------------------------------------------------------------------
create or replace function public.route_state_shape_is_valid(p_route public.routes)
returns boolean language plpgsql stable security invoker set search_path='' as $$
begin
  if (p_route.departed_origin_at is null) <> (p_route.started_by is null)
    or (p_route.arrived_farm_at is null) <> (p_route.arrived_farm_by is null)
    or (p_route.loading_started_at is null) <> (p_route.loading_started_by is null)
    or (p_route.departed_farm_at is null) <> (p_route.departed_farm_by is null)
    or (p_route.completed_at is null) <> (p_route.completed_by is null)
    or (p_route.cancelled_at is null) <> (p_route.cancelled_by is null)
    or (p_route.annulled_at is null) <> (p_route.annulled_by is null) then return false;
end if;
  if (p_route.arrived_farm_at is not null and p_route.departed_origin_at > p_route.arrived_farm_at)
    or (p_route.loading_started_at is not null and p_route.arrived_farm_at > p_route.loading_started_at)
    or (p_route.loading_completed_at is not null and p_route.loading_started_at > p_route.loading_completed_at)
    or (p_route.departed_farm_at is not null and p_route.loading_completed_at > p_route.departed_farm_at)
    or (p_route.arrived_destination_at is not null and p_route.departed_farm_at > p_route.arrived_destination_at)
    or (p_route.completed_at is not null and p_route.arrived_destination_at <> p_route.completed_at) then return false;
end if;
  if p_route.status='scheduled' then return p_route.departed_origin_at is null and p_route.arrived_farm_at is null and p_route.loading_started_at is null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='moving' and p_route.departed_farm_at is null then return p_route.departed_origin_at is not null and p_route.arrived_farm_at is null and p_route.loading_started_at is null and p_route.loading_completed_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='at_farm' then return p_route.departed_origin_at is not null and p_route.arrived_farm_at is not null and p_route.loading_started_at is null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='loading' then return p_route.departed_origin_at is not null and p_route.arrived_farm_at is not null and p_route.loading_started_at is not null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='moving' then return p_route.departed_origin_at is not null and p_route.arrived_farm_at is not null and p_route.loading_started_at is not null and p_route.loading_completed_at is not null and p_route.departed_farm_at is not null and p_route.arrived_destination_at is null and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='completed' then
    return (
      -- Historical full-lifecycle shape (started/arrived/loaded/departed/arrived-at-destination, in order). Unchanged.
      p_route.departed_origin_at is not null and p_route.arrived_farm_at is not null
      and p_route.loading_started_at is not null and p_route.loading_completed_at is not null
      and p_route.departed_farm_at is not null and p_route.arrived_destination_at is not null
      and p_route.completed_at = p_route.arrived_destination_at
      and p_route.cancelled_at is null and p_route.annulled_at is null
    ) or (
      -- Direct-registration shape: scheduled/moving/at_farm/loading ->
      -- completed in one step. departed_origin_at/arrived_farm_at/
      -- loading_started_at are all left unconstrained (NULL for a Route
      -- registered straight from 'scheduled'; whatever they already were -
      -- carried through unchanged - for one that started further along).
      -- departed_farm_at/arrived_destination_at are never set by this flow.
      p_route.loading_completed_at is not null
      and p_route.departed_farm_at is null and p_route.arrived_destination_at is null
      and p_route.completed_at is not null
      and p_route.cancelled_at is null and p_route.annulled_at is null
    );
end if;
  if p_route.status='cancelled' then return p_route.departed_origin_at is null and p_route.arrived_farm_at is null and p_route.loading_started_at is null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is not null and p_route.annulled_at is null;
end if;
  if p_route.status='annulled' then return p_route.departed_origin_at is not null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.completed_at is null and p_route.cancelled_at is null and p_route.annulled_at is not null and (p_route.loading_started_at is null or p_route.arrived_farm_at is not null);
end if;
  return false;
end $$;

commit;
