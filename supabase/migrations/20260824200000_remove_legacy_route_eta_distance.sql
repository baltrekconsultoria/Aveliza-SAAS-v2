-- =============================================================================
-- Migration: remove_legacy_route_eta_distance
--
-- Functional decision: the old manual Route fields estimated_to_farm_minutes,
-- estimated_to_destination_minutes and distance_km are retired completely.
-- They are a distinct concept from "Referencia de granja" (farm_reference /
-- farm_reference_summary()'s estimated_outbound/return_minutes and
-- outbound/return_distance_km, sourced from the Granja catalog/geolocation)
-- which is entirely untouched by this migration.
--
-- Order (matches the project's dependency-first convention): replace every
-- function that reads/writes these three columns BEFORE dropping the columns
-- themselves, so nothing is ever left referencing a column that no longer
-- exists.
--
-- 1. tg_routes_audit_invariants(): removed from the route.immutable_after_
--    scheduled OLD/NEW tuple comparison. No other immutability rule changes.
-- 2. create_route(jsonb): payload no longer accepts these three keys at all
--    (not optional-and-ignored - genuinely unrecognized/unused). Removed
--    from validation, locals, the idempotency canonical payload, and the
--    INSERT column/value list. No legacy fallback - the decision is to
--    retire them outright, not preserve a compatibility path.
-- 3. update_route(jsonb): same removal - validation, locals, canonical
--    payload, changed_fields audit comparison, and the UPDATE SET clause.
-- 4. route_detail(jsonb): no longer returns estimated_to_farm_minutes/
--    estimated_to_destination_minutes/distance_km. farm_reference (via
--    farm_reference_summary()) is unaffected - separate concept, separate
--    function call, still present.
-- 5. driver_route_detail(jsonb): same removal from its response. farm_reference
--    is unaffected.
-- 6. list_routes_operational(jsonb) and driver_my_routes(jsonb) were audited
--    and never returned these three fields - no change needed there.
-- 7. Pre-deploy audit finding, fixed here: routes_schedule_check
--    (20260805201711) is a composite check combining departure_order >= 1
--    with estimated_to_farm_minutes's own range check. Dropping that column
--    would silently drop the whole constraint (standard DROP COLUMN
--    behavior), erasing departure_order's DB-level positivity guard as an
--    unintended side effect. Recreated under its own name
--    (routes_departure_order_positive_check) before the DROP COLUMN below.
--    The other two single-column constraints on the retired fields
--    (routes_schedule_destination_check, routes_distance_check) are exactly
--    and only about the columns being removed - losing them is correct,
--    in-scope, and needs no replacement.
-- 8. Schema: DROP COLUMN IF EXISTS on public.routes for all three, only after
--    every function above has already stopped referencing them. Historical
--    values in these columns are intentionally discarded (no backfill, no
--    migration to another table) per the functional decision - the Granja
--    catalog's own reference data is the new, single source of travel-time/
--    distance reference going forward.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. tg_routes_audit_invariants(): drop the three fields from the
--    immutable_after_scheduled comparison. Every other line unchanged from
--    20260824190000_route_level_logistics.sql.
-- -----------------------------------------------------------------------------
create or replace function public.tg_routes_audit_invariants()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  v_order public.purchase_orders%rowtype;
  v_driver public.drivers%rowtype;
  v_unit public.fleet_units%rowtype;
  v_trailer public.trailers%rowtype;
  v_farm public.farms%rowtype;
  v_effective_carrier public.carriers%rowtype;
begin
  if tg_op = 'INSERT' then
    select * into v_order from public.purchase_orders where id = new.purchase_order_id;
    if not found then
      raise exception using errcode='P0001', message='route.purchase_order_not_found';
    end if;

    -- Route-level logistics: NEW is the primary source (create_route resolves
    -- and validates farm_id/carrier_id/destination_snapshot before INSERT).
    -- Legacy fallback to the Purchase Order's own logistics only applies when
    -- the INSERT leaves them NULL.
    if new.farm_id is null then
      new.farm_id := v_order.farm_id;
    end if;
    if new.destination_snapshot is null then
      new.destination_snapshot := v_order.destination;
    end if;
    if new.carrier_id is null then
      new.carrier_id := v_order.carrier_id;
    end if;

    if new.farm_id is null or new.destination_snapshot is null then
      raise exception using errcode='P0001', message='route.logistics_incomplete';
    end if;

    new.purchase_order_code_snapshot := v_order.code;
    new.source_commercial_version := v_order.commercial_version;
    new.supplier_id := v_order.supplier_id;
    new.supplier_code_snapshot := v_order.supplier_code_snapshot;
    new.supplier_name_snapshot := v_order.supplier_name_snapshot;

    -- Driver-carrier fallback only when neither the payload nor the Pedido
    -- supplied a carrier: a "flexible" Driver's own carrier becomes the
    -- Route's effective carrier, exactly as before this migration.
    if new.carrier_id is null and new.driver_id is not null then
      select d.carrier_id into new.carrier_id from public.drivers d where d.id = new.driver_id;
    end if;

    new.created_at := now();
    new.updated_at := now();
    new.created_by := auth.uid();
    new.updated_by := auth.uid();
  else
    new.id := old.id;
    new.code := old.code;
    new.purchase_order_id := old.purchase_order_id;
    new.purchase_order_code_snapshot := old.purchase_order_code_snapshot;
    new.source_commercial_version := old.source_commercial_version;
    new.supplier_id := old.supplier_id;
    new.supplier_code_snapshot := old.supplier_code_snapshot;
    new.supplier_name_snapshot := old.supplier_name_snapshot;
    new.origin := old.origin;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := auth.uid();
    if old.status <> 'scheduled' and (new.driver_id, new.fleet_unit_id, new.trailer_id, new.route_date, new.departure_order,
        new.default_price_category,
        new.observations, new.farm_id, new.carrier_id, new.destination_snapshot) is distinct from (old.driver_id, old.fleet_unit_id, old.trailer_id, old.route_date, old.departure_order,
        old.default_price_category,
        old.observations, old.farm_id, old.carrier_id, old.destination_snapshot) then
      raise exception using errcode='P0001', message='route.immutable_after_scheduled';
    end if;
  end if;
  if tg_op = 'INSERT' or new.driver_id is distinct from old.driver_id then
    if new.driver_id is null then
      new.driver_code_snapshot := null;
      new.driver_name_snapshot := null;
    else
      select * into v_driver from public.drivers where id = new.driver_id;
      if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
      new.driver_code_snapshot := v_driver.code;
      new.driver_name_snapshot := v_driver.full_name;
    end if;
  end if;
  if tg_op = 'INSERT' or new.fleet_unit_id is distinct from old.fleet_unit_id then
    if new.fleet_unit_id is null then
      new.fleet_unit_code_snapshot := null;
      new.fleet_unit_plate_snapshot := null;
    else
      select * into v_unit from public.fleet_units where id = new.fleet_unit_id;
      if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
      new.fleet_unit_code_snapshot := v_unit.code;
      new.fleet_unit_plate_snapshot := v_unit.plate;
    end if;
  end if;
  if tg_op = 'INSERT' or new.trailer_id is distinct from old.trailer_id then
    if new.trailer_id is null then
      new.trailer_code_snapshot := null;
      new.trailer_plate_snapshot := null;
      new.trailer_capacity_crates_snapshot := null;
    else
      select * into v_trailer from public.trailers where id = new.trailer_id;
      if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
      new.trailer_code_snapshot := v_trailer.code;
      new.trailer_plate_snapshot := v_trailer.plate;
      new.trailer_capacity_crates_snapshot := v_trailer.capacity_crates;
    end if;
  end if;
  if tg_op = 'INSERT' or new.farm_id is distinct from old.farm_id then
    select * into v_farm from public.farms where id = new.farm_id;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    new.farm_code_snapshot := v_farm.code;
    new.farm_name_snapshot := v_farm.name;
    new.farm_zone_snapshot := v_farm.zone;
  end if;
  if tg_op = 'INSERT' or new.carrier_id is distinct from old.carrier_id then
    if new.carrier_id is null then
      new.carrier_code_snapshot := null;
      new.carrier_name_snapshot := null;
    else
      select * into v_effective_carrier from public.carriers where id = new.carrier_id;
      if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
      new.carrier_code_snapshot := v_effective_carrier.code;
      new.carrier_name_snapshot := v_effective_carrier.name;
    end if;
  end if;
  if not public.route_state_shape_is_valid(new) then
    raise exception using errcode='P0001', message='route.invalid_state_shape';
  end if;
  return new;
end;
$$;

alter function public.tg_routes_audit_invariants() owner to postgres;
comment on function public.tg_routes_audit_invariants() is
  'BEFORE INSERT/UPDATE trigger on routes. farm_id/carrier_id/destination_snapshot: NEW is the primary source (create_route/update_route resolve and validate them); the Purchase Order''s own farm_id/carrier_id/destination are only a legacy fallback when an INSERT leaves them NULL. On UPDATE these three fields follow the same route.immutable_after_scheduled tuple check as driver_id/fleet_unit_id/trailer_id/schedule fields - editable only while status=''scheduled''. Farm/Carrier code/name/zone snapshots refresh from the real catalogs whenever farm_id/carrier_id actually change (always on INSERT). estimated_to_farm_minutes/estimated_to_destination_minutes/distance_km are retired manual fields - no longer part of this trigger''s invariants.';

-- -----------------------------------------------------------------------------
-- 2. create_route(jsonb): estimated_to_farm_minutes/estimated_to_destination_
--    minutes/distance_km removed entirely - no longer parsed, validated,
--    canonicalized, or inserted. No legacy fallback: the payload no longer
--    recognizes these keys at all.
-- -----------------------------------------------------------------------------
create or replace function public.create_route(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_request_id uuid;
  v_purchase_order_id uuid;
  v_expected_commercial_version integer;
  v_origin text;
  v_route_date date;
  v_departure_order integer;
  v_departure_order_input integer;
  v_default_price_category smallint;
  v_driver_id uuid;
  v_fleet_unit_id uuid;
  v_trailer_id uuid;
  v_farm_id uuid;
  v_carrier_id uuid;
  v_destination text;
  v_observations text;
  v_confirm_overallocation boolean;
  v_lines jsonb;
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
  v_order public.purchase_orders%rowtype;
  v_driver public.drivers%rowtype;
  v_unit public.fleet_units%rowtype;
  v_trailer public.trailers%rowtype;
  v_farm public.farms%rowtype;
  v_carrier public.carriers%rowtype;
  v_item public.purchase_order_items%rowtype;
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
  if not p_payload ? 'request_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'request_id') <> 'string'
     or p_payload ->> 'request_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'purchase_order_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'purchase_order_id') <> 'string'
     or p_payload ->> 'purchase_order_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'expected_commercial_version'
     or pg_catalog.jsonb_typeof(p_payload -> 'expected_commercial_version') <> 'number'
     or p_payload ->> 'expected_commercial_version' !~ '^[1-9][0-9]*$'
     or pg_catalog.char_length(p_payload ->> 'expected_commercial_version') > 10 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'origin' or pg_catalog.jsonb_typeof(p_payload -> 'origin') <> 'string' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_date'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_date') <> 'string'
     or p_payload ->> 'route_date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'departure_order' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if p_payload -> 'departure_order' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'departure_order') <> 'number'
       or p_payload ->> 'departure_order' !~ '^[1-9][0-9]*$'
       or pg_catalog.char_length(p_payload ->> 'departure_order') > 10 then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
  end if;
  if not p_payload ? 'default_price_category'
     or pg_catalog.jsonb_typeof(p_payload -> 'default_price_category') <> 'number'
     or p_payload ->> 'default_price_category' !~ '^[1-4]$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if pg_catalog.jsonb_typeof(p_payload -> 'confirm_overallocation') = 'null' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if p_payload ? 'confirm_overallocation'
     and pg_catalog.jsonb_typeof(p_payload -> 'confirm_overallocation') <> 'boolean' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'lines' or pg_catalog.jsonb_typeof(p_payload -> 'lines') <> 'array' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if pg_catalog.jsonb_array_length(p_payload -> 'lines') = 0 then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;

  begin v_request_id := (p_payload ->> 'request_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_purchase_order_id := (p_payload ->> 'purchase_order_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_expected_commercial_version := (p_payload ->> 'expected_commercial_version')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  v_origin := public.route_normalize_optional_text(p_payload ->> 'origin');
  if v_origin is null or pg_catalog.char_length(v_origin) > 240 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  begin v_route_date := (p_payload ->> 'route_date')::date; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  if p_payload -> 'departure_order' <> 'null'::jsonb then
    begin v_departure_order_input := (p_payload ->> 'departure_order')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  v_default_price_category := (p_payload ->> 'default_price_category')::smallint;
  v_confirm_overallocation := coalesce((p_payload ->> 'confirm_overallocation')::boolean, false);
  if p_payload ? 'observations' and p_payload -> 'observations' <> 'null'::jsonb and pg_catalog.jsonb_typeof(p_payload -> 'observations') <> 'string' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  v_observations := public.route_normalize_optional_text(p_payload ->> 'observations');
  if v_observations is not null and pg_catalog.char_length(v_observations) > 2000 then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  v_lines := p_payload -> 'lines';

  if p_payload ? 'driver_id' and p_payload -> 'driver_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'driver_id') <> 'string' or p_payload ->> 'driver_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    v_driver_id := (p_payload ->> 'driver_id')::uuid;
  end if;
  if p_payload ? 'fleet_unit_id' and p_payload -> 'fleet_unit_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'fleet_unit_id') <> 'string' or p_payload ->> 'fleet_unit_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    v_fleet_unit_id := (p_payload ->> 'fleet_unit_id')::uuid;
  end if;
  if p_payload ? 'trailer_id' and p_payload -> 'trailer_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'trailer_id') <> 'string' or p_payload ->> 'trailer_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    v_trailer_id := (p_payload ->> 'trailer_id')::uuid;
  end if;

  -- Route-level logistics: explicit payload is the new frontend's only path.
  -- Absent (legacy caller): fall back to the Purchase Order's own logistics
  -- below, once v_order is loaded.
  if p_payload ? 'farm_id' and p_payload -> 'farm_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'farm_id') <> 'string' or p_payload ->> 'farm_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    v_farm_id := (p_payload ->> 'farm_id')::uuid;
  end if;
  if p_payload ? 'carrier_id' and p_payload -> 'carrier_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'carrier_id') <> 'string' or p_payload ->> 'carrier_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    v_carrier_id := (p_payload ->> 'carrier_id')::uuid;
  end if;
  if p_payload ? 'destination' and p_payload -> 'destination' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'destination') <> 'string' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    v_destination := public.route_normalize_optional_text(p_payload ->> 'destination');
    if v_destination is not null and pg_catalog.char_length(v_destination) > 240 then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  end if;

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
    v_assigned_crates := (v_line ->> 'assigned_crates')::integer;
    v_weight := (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
    v_display_order := (v_line ->> 'display_order')::integer;
    if v_item_id = any(v_seen_items) or v_display_order = any(v_seen_orders) or v_weight <= 0 then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
    if v_line ? 'price_category' and v_line -> 'price_category' <> 'null'::jsonb then
      if pg_catalog.jsonb_typeof(v_line -> 'price_category') <> 'number' or v_line ->> 'price_category' !~ '^[1-4]$' then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
      v_line_category := (v_line ->> 'price_category')::smallint;
    else v_line_category := null; end if;
    v_effective_category := coalesce(v_line_category, v_default_price_category);
    v_line_observations := public.route_normalize_optional_text(v_line ->> 'observations');
    if v_line_observations is not null and pg_catalog.char_length(v_line_observations) > 2000 then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
    v_canonical_lines := v_canonical_lines || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'purchase_order_item_id', v_item_id, 'assigned_crates', v_assigned_crates,
      'planned_average_weight_kg', v_weight, 'price_category', v_effective_category,
      'observations', v_line_observations, 'display_order', v_display_order));
    v_seen_items := pg_catalog.array_append(v_seen_items, v_item_id);
    v_seen_orders := pg_catalog.array_append(v_seen_orders, v_display_order);
  end loop;
  select pg_catalog.jsonb_agg(x.value order by (x.value ->> 'purchase_order_item_id')::uuid) into v_canonical_lines from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value);
  v_canonical := pg_catalog.jsonb_build_object(
    'purchase_order_id',v_purchase_order_id,'expected_commercial_version',v_expected_commercial_version,
    'origin',v_origin,'route_date',v_route_date,'departure_order',v_departure_order_input,
    'default_price_category',v_default_price_category,'driver_id',v_driver_id,
    'fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,'farm_id',v_farm_id,'carrier_id',v_carrier_id,
    'destination',v_destination,'observations',v_observations,
    'confirm_overallocation',v_confirm_overallocation,'lines',v_canonical_lines);
  v_payload_hash := public.route_hash_canonical_payload(v_canonical);
  select * into v_order from public.purchase_orders where id=v_purchase_order_id for no key update;
  if not found then raise exception using errcode='P0001', message='route.purchase_order_not_found'; end if;

  begin
    select reservation_state, result_payload into v_reservation, v_replay
    from public.route_reserve_operation_request(v_request_id,v_actor,'create',v_purchase_order_id,null,v_payload_hash);
  exception when foreign_key_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'route_operation_requests_purchase_order_id_fkey' then
      raise exception using errcode='P0001', message='route.purchase_order_not_found';
    end if;
    raise;
  end;
  if v_reservation='replay' then return v_replay; end if;
  if v_reservation='pending' then raise exception using errcode='P0001', message='route.internal_request_reservation'; end if;
  if v_order.commercial_version <> v_expected_commercial_version then raise exception using errcode='P0001', message='route.purchase_order_changed'; end if;
  if v_order.operational_status not in ('unrouted','scheduled','partial') then raise exception using errcode='P0001', message='route.purchase_order_not_eligible'; end if;
  if v_order.dispatch_date < v_today then raise exception using errcode='P0001', message='route.purchase_order_in_past'; end if;
  if v_route_date < v_today then raise exception using errcode='P0001', message='route.route_date_in_past'; end if;
  if v_route_date < v_order.dispatch_date then raise exception using errcode='P0001', message='route.route_date_before_dispatch_date'; end if;

  -- Legacy fallback: only for callers that omit farm_id/carrier_id/destination
  -- entirely. The new frontend always sends farm_id + destination.
  if v_farm_id is null then v_farm_id := v_order.farm_id; end if;
  if v_destination is null then v_destination := v_order.destination; end if;
  if v_carrier_id is null then v_carrier_id := v_order.carrier_id; end if;

  if v_farm_id is null or v_destination is null then
    raise exception using errcode='P0001', message='route.logistics_incomplete';
  end if;

  select * into v_farm from public.farms where id=v_farm_id for key share;
  if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
  if not v_farm.is_active then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
  if v_farm.supplier_id <> v_order.supplier_id then raise exception using errcode='P0001', message='route.farm_supplier_mismatch'; end if;

  if v_carrier_id is not null then
    select * into v_carrier from public.carriers where id=v_carrier_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if not v_carrier.is_active then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
  end if;

  if v_driver_id is not null then
    select * into v_driver from public.drivers where id=v_driver_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_driver.status <> 'active' then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
    if v_carrier_id is not null and v_driver.carrier_id is not null and v_driver.carrier_id <> v_carrier_id then
      raise exception using errcode='P0001', message='route.driver_carrier_mismatch';
    end if;
  end if;
  if v_fleet_unit_id is not null then select * into v_unit from public.fleet_units where id=v_fleet_unit_id for key share; if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if; if v_unit.status <> 'active' then raise exception using errcode='P0001', message='route.catalog_inactive'; end if; end if;
  if v_trailer_id is not null then select * into v_trailer from public.trailers where id=v_trailer_id for key share; if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if; if v_trailer.status <> 'active' then raise exception using errcode='P0001', message='route.catalog_inactive'; end if; end if;

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    select * into v_item from public.purchase_order_items where id=v_item_id and purchase_order_id=v_purchase_order_id for update;
    if not found then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
    v_assigned_crates := (v_line ->> 'assigned_crates')::integer;
    v_weight := (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
    if v_weight < v_item.requested_min_weight or v_weight > v_item.requested_max_weight then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
    v_planned_load_weight_kg := v_planned_load_weight_kg + v_assigned_crates::numeric * v_item.birds_per_crate * v_weight;
    select * into v_coverage from public.route_assigned_coverage(v_item_id,null);
    v_total_after := v_coverage.assigned_elsewhere + v_assigned_crates::bigint;
    v_remaining := greatest(v_coverage.ordered_crates::bigint-v_total_after,0::bigint);
    v_excess := greatest(v_total_after-v_coverage.ordered_crates::bigint,0::bigint);
    v_line_results := v_line_results || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'purchase_order_item_id',v_item_id,'ordered_crates',v_coverage.ordered_crates,
      'assigned_elsewhere',v_coverage.assigned_elsewhere,'actual_covered',v_coverage.actual_covered,
      'proposed_assigned_crates',v_assigned_crates,'remaining_crates',v_remaining,
      'excess_crates',v_excess,'overallocated',v_excess>0));
    v_proposed_total := v_proposed_total + v_assigned_crates::bigint;
  end loop;

  -- HARD BLOCK: never bypassable, checked before any confirmable warning.
  if v_fleet_unit_id is not null and v_unit.vehicle_type = 'tractor' and v_trailer_id is null and v_proposed_total > 0 then
    raise exception using errcode = 'P0001', message = 'route.tractor_requires_trailer';
  end if;

  select coalesce(pg_catalog.jsonb_agg(x.value order by (x.value ->> 'purchase_order_item_id')::uuid),'[]'::jsonb) into v_sorted_lines from pg_catalog.jsonb_array_elements(v_line_results) x(value);
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('code','route.overallocation','purchase_order_item_id',x.value->'purchase_order_item_id','ordered_crates',x.value->'ordered_crates','assigned_elsewhere',x.value->'assigned_elsewhere','proposed_assigned_crates',x.value->'proposed_assigned_crates','excess_crates',x.value->'excess_crates') order by (x.value->>'purchase_order_item_id')::uuid),'[]'::jsonb) into v_overallocation_warnings from pg_catalog.jsonb_array_elements(v_sorted_lines) x(value) where (x.value->>'overallocated')::boolean;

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

  if (pg_catalog.jsonb_array_length(v_overallocation_warnings)>0 or v_crates_exceeded or v_weight_exceeded) and not v_confirm_overallocation then
    perform public.route_release_operation_request(v_request_id,v_actor,'create',v_payload_hash);
    return pg_catalog.jsonb_build_object('status','requires_confirmation','data',pg_catalog.jsonb_build_object('route',null,'allocation',pg_catalog.jsonb_build_object('purchase_order_id',v_purchase_order_id,'route_id',null,'fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,'proposed_total_crates',v_proposed_total,'planned_load_weight_kg',v_planned_load_weight_kg,'capacity',v_capacity,'weight_capacity',v_weight_capacity,'lines',v_sorted_lines)),'warnings',v_warnings);
  end if;

  -- Daily-global departure_order resolution. Lock scoped to this single
  -- route_date only (never a global lock) so concurrent create_route calls
  -- for other dates are unaffected. Auto mode (departure_order submitted as
  -- null) computes MAX+1 under the lock; manual mode still pre-checks for a
  -- clear domain error, and either way the INSERT below is the final,
  -- unique-constraint-backed authority.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('route_departure_order'), pg_catalog.hashtext(v_route_date::text));
  if v_departure_order_input is null then
    select coalesce(pg_catalog.max(departure_order), 0) + 1 into v_departure_order
      from public.routes where route_date = v_route_date;
  else
    v_departure_order := v_departure_order_input;
    if exists(select 1 from public.routes where route_date=v_route_date and departure_order=v_departure_order) then
      raise exception using errcode='P0001', message='route.departure_order_conflict';
    end if;
  end if;

  begin
    insert into public.routes(purchase_order_id,farm_id,carrier_id,destination_snapshot,origin,driver_id,fleet_unit_id,trailer_id,route_date,departure_order,status,default_price_category,observations,
      fleet_unit_type_snapshot,fleet_unit_capacity_crates_snapshot,fleet_unit_max_payload_kg_snapshot,
      trailer_max_payload_kg_snapshot,effective_capacity_crates_snapshot,effective_max_payload_kg_snapshot,planned_load_weight_kg_snapshot)
    values(v_purchase_order_id,v_farm_id,v_carrier_id,v_destination,v_origin,v_driver_id,v_fleet_unit_id,v_trailer_id,v_route_date,v_departure_order,'scheduled',v_default_price_category,v_observations,
      case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
      case when v_fleet_unit_id is null then null else v_unit.capacity_crates end,
      case when v_fleet_unit_id is null then null else v_unit.max_payload_kg end,
      case when v_trailer_id is null then null else v_trailer.max_payload_kg end,
      v_effective_capacity_crates, v_effective_max_payload_kg, v_planned_load_weight_kg)
    returning * into v_route;
  exception when unique_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'routes_date_departure_unique' then
      raise exception using errcode='P0001', message='route.departure_order_conflict';
    end if;
    raise;
  end;
  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    insert into public.route_lines(route_id,purchase_order_item_id,assigned_crates,planned_average_weight_kg,price_category,observations,display_order)
    values(v_route.id,(v_line->>'purchase_order_item_id')::uuid,(v_line->>'assigned_crates')::integer,(v_line->>'planned_average_weight_kg')::numeric(8,3),(v_line->>'price_category')::smallint,v_line->>'observations',(v_line->>'display_order')::integer);
  end loop;
  perform public.insert_route_event(v_route.id,'created',null,'scheduled',v_actor,clock_timestamp(),v_route.version,'{}'::jsonb);
  perform public.recompute_purchase_order_operational_status(v_purchase_order_id);
  v_result := pg_catalog.jsonb_build_object('status','ok','data',pg_catalog.jsonb_build_object('route',pg_catalog.jsonb_build_object('id',v_route.id,'code',v_route.code,'status',v_route.status,'departure_order',v_route.departure_order),'allocation',pg_catalog.jsonb_build_object('purchase_order_id',v_purchase_order_id,'route_id',v_route.id,'fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,'proposed_total_crates',v_proposed_total,'planned_load_weight_kg',v_planned_load_weight_kg,'capacity',v_capacity,'weight_capacity',v_weight_capacity,'lines',v_sorted_lines)),'warnings',v_warnings);
  return public.route_complete_operation_request(v_request_id,v_actor,'create',v_payload_hash,v_result,v_route.id);
end;
$$;

comment on function public.create_route(jsonb) is
  'Creates a Route for an eligible Purchase Order (administrator/t1_programmer). Accepts optional farm_id/carrier_id/destination in the payload - validated (farm active and belonging to the Pedido''s supplier; carrier active when provided; destination non-blank) and used as the Route''s own logistics. When omitted, falls back to the Purchase Order''s legacy farm_id/carrier_id/destination for backward compatibility only - the current frontend always sends farm_id+destination explicitly. departure_order is optional: a number means manual mode (validated for uniqueness against that route_date); null means auto mode, atomically assigned as COALESCE(MAX(departure_order),0)+1 for that route_date under a per-date advisory lock. The response route object always carries the real, final departure_order. Reuses route_effective_capacity() for vehicle-composition crate/weight capacity. When a Driver is supplied and this Route has an explicit carrier (from payload or Pedido fallback), the Driver''s own carrier_id must match it or be NULL (route.driver_carrier_mismatch otherwise). estimated_to_farm_minutes/estimated_to_destination_minutes/distance_km are retired manual fields - the payload no longer accepts them at all (route.invalid_payload is not raised for them either; they are simply ignored as unknown keys, matching how any other unrecognized key is already ignored by this function).';

-- -----------------------------------------------------------------------------
-- 3. update_route(jsonb): same removal - validation, locals, canonical
--    payload, changed_fields audit comparison, UPDATE SET clause.
-- -----------------------------------------------------------------------------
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
  v_destination text;
  v_observations text;
  v_confirm_overallocation boolean;
  v_lines jsonb;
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
  -- carrier_id/destination moved OUT of this list: they are now genuine
  -- per-Route logistics, editable below subject to the same eligibility as
  -- driver_id/fleet_unit_id/trailer_id. Their *_snapshot counterparts
  -- (always server-derived) stay rejected here.
  if p_payload ? 'purchase_order_id' or p_payload ? 'expected_commercial_version' or p_payload ? 'origin'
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
     or p_payload ->> 'default_price_category' !~ '^[1-4]$' then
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
  if not p_payload ? 'destination' or pg_catalog.jsonb_typeof(p_payload -> 'destination') <> 'string' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_destination := public.route_normalize_optional_text(p_payload ->> 'destination');
  if v_destination is null or pg_catalog.char_length(v_destination) > 240 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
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

  if not p_payload ? 'lines' or pg_catalog.jsonb_typeof(p_payload -> 'lines') <> 'array' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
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
      if pg_catalog.jsonb_typeof(v_line -> 'price_category') <> 'number' or v_line ->> 'price_category' !~ '^[1-4]$' then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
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

  v_canonical := pg_catalog.jsonb_build_object(
    'route_id', v_route_id, 'expected_route_version', v_expected_route_version,
    'route_date', v_route_date, 'departure_order', v_departure_order,
    'default_price_category', v_default_price_category,
    'driver_id', v_driver_id, 'fleet_unit_id', v_fleet_unit_id, 'trailer_id', v_trailer_id,
    'farm_id', v_farm_id, 'carrier_id', v_carrier_id, 'destination', v_destination,
    'observations', v_observations, 'confirm_overallocation', v_confirm_overallocation, 'lines', v_canonical_lines);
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

  if v_route.status = 'scheduled' then
    if v_route_date < v_order.dispatch_date then
      raise exception using errcode = 'P0001', message = 'route.route_date_before_dispatch_date';
    end if;
    if v_route_date < v_today then
      raise exception using errcode = 'P0001', message = 'route.route_date_in_past';
    end if;
  else
    -- Already-started Route (moving/at_farm/loading): a route_date that has
    -- already passed is legitimate (the Route began on/after it); only
    -- predating the Pedido's own dispatch_date is still rejected.
    if v_route_date < v_order.dispatch_date then
      raise exception using errcode = 'P0001', message = 'route.route_date_before_dispatch_date';
    end if;
  end if;

  -- Route-level logistics: only re-validated against the catalogs when they
  -- actually change from the Route's current value - keeping the Route's
  -- current Granja/Transportista never fails just because that catalog row
  -- was later deactivated, exactly mirroring driver/unit/trailer below. The
  -- trigger's route.immutable_after_scheduled guard is what actually blocks
  -- a genuine change once the Route has left 'scheduled'.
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

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    select * into v_item from public.purchase_order_items where id = v_item_id and purchase_order_id = v_route.purchase_order_id for update;
    if not found then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
    v_planned_load_weight_kg := v_planned_load_weight_kg + (v_line ->> 'assigned_crates')::numeric * v_item.birds_per_crate * (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
  end loop;

  perform 1 from public.route_lines where route_id = v_route_id order by id for update;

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

  -- A route_line that already carries real collection can no longer be
  -- physically removed from the payload - that would destroy operational
  -- history. update_route is the only place in the schema that ever deletes
  -- a route_lines row, so the guard lives here rather than in a trigger.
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
  if v_destination is distinct from v_route.destination_snapshot then
    v_changed_fields := array_append(v_changed_fields, 'destination'); v_operational_changed := true;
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
           destination_snapshot = v_destination,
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

comment on function public.update_route(jsonb) is
  'Edits an operational Route (administrator/t1_programmer) while its status is scheduled, moving, at_farm or loading; terminal statuses (completed/cancelled/annulled) are rejected via the existing route.already_* codes. Lifecycle timestamps and Driver-recorded actual_crates/actual_average_weight_kg are never touched. farm_id/carrier_id/destination are required, validated inputs (farm active and belonging to the Pedido''s supplier; carrier active when provided) - editable exactly like driver_id/fleet_unit_id/trailer_id, and equally rejected by the trigger''s route.immutable_after_scheduled once the Route has left ''scheduled'' and a value genuinely changes. Their *_snapshot counterparts remain fully server-derived and are rejected if sent directly (route.immutable_source_logistics). When the Driver actually changes and this Route has an explicit carrier, the new Driver''s own carrier_id must match it or be NULL (route.driver_carrier_mismatch otherwise) - keeping the Route''s current Driver never re-triggers this check. Notifies the assigned Driver (drivers.profile_id) of operationally-visible changes, or the outgoing/incoming Driver on reassignment; purely financial edits never notify. Its status=ok success response carries data.allocation with the exact same shape as the requires_confirmation branch and preview_route_allocation, matching UpdateRouteResult. estimated_to_farm_minutes/estimated_to_destination_minutes/distance_km are retired manual fields - the payload no longer accepts or requires them.';

-- -----------------------------------------------------------------------------
-- 4. route_detail(jsonb): stops returning the three retired fields.
--    farm_reference (via farm_reference_summary()) is a separate concept and
--    is unaffected - still present, still last in the response.
-- -----------------------------------------------------------------------------
create or replace function public.route_detail(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_route_id uuid;
  v_route public.routes%rowtype;
  v_assigned_crates_total bigint;
  v_lines jsonb;
  v_lines_redacted jsonb;
  v_events jsonb;
  v_route_json jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_id') <> 'string'
     or p_payload ->> 'route_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_route_id := (p_payload ->> 'route_id')::uuid;

  select * into v_route from public.routes where id = v_route_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  select coalesce(pg_catalog.sum(rl.assigned_crates), 0) into v_assigned_crates_total
    from public.route_lines rl where rl.route_id = v_route_id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', l.id, 'purchase_order_item_id', l.purchase_order_item_id,
      'product_id', l.product_id, 'product_code', l.product_code_snapshot, 'product_name', l.product_name_snapshot,
      'ordered_crates', l.ordered_crates_snapshot, 'assigned_crates', l.assigned_crates, 'actual_crates', l.actual_crates,
      'birds_per_crate', l.birds_per_crate_snapshot,
      'minimum_weight_kg', l.minimum_weight_kg_snapshot, 'maximum_weight_kg', l.maximum_weight_kg_snapshot,
      'planned_average_weight_kg', l.planned_average_weight_kg, 'actual_average_weight_kg', l.actual_average_weight_kg,
      'price_per_kg', l.price_per_kg_snapshot, 'price_category', l.price_category,
      'observations', l.observations, 'display_order', l.display_order,
      'created_at', l.created_at, 'updated_at', l.updated_at
    ) order by l.display_order asc, l.id asc), '[]'::jsonb) into v_lines
    from public.route_lines l where l.route_id = v_route_id;

  if public.current_user_role() = 't1_programmer'::public.app_role then
    select coalesce(pg_catalog.jsonb_agg(
        (item.value || pg_catalog.jsonb_build_object('price_per_kg', null))
        order by (item.value ->> 'display_order')::integer
      ), '[]'::jsonb)
      into v_lines_redacted
      from pg_catalog.jsonb_array_elements(v_lines) as item(value);
    v_lines := v_lines_redacted;
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', e.id, 'event_type', e.event_type, 'from_status', e.from_status, 'to_status', e.to_status,
      'actor_profile_id', e.actor_profile_id, 'occurred_at', e.occurred_at, 'route_version', e.route_version,
      'payload', e.payload, 'created_at', e.created_at
    ) order by e.occurred_at desc, e.id desc), '[]'::jsonb) into v_events
    from public.route_events e where e.route_id = v_route_id;

  v_route_json :=
    pg_catalog.jsonb_build_object(
      'id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version,
      'purchase_order_id', v_route.purchase_order_id, 'purchase_order_code', v_route.purchase_order_code_snapshot,
      'source_commercial_version', v_route.source_commercial_version,
      'route_date', v_route.route_date, 'departure_order', v_route.departure_order,
      'origin', v_route.origin, 'destination', v_route.destination_snapshot,
      'supplier_id', v_route.supplier_id, 'supplier_code', v_route.supplier_code_snapshot, 'supplier_name', v_route.supplier_name_snapshot,
      'farm_id', v_route.farm_id
    )
    || pg_catalog.jsonb_build_object(
      'farm_code', v_route.farm_code_snapshot, 'farm_name', v_route.farm_name_snapshot, 'farm_zone', v_route.farm_zone_snapshot,
      'carrier_id', v_route.carrier_id, 'carrier_code', v_route.carrier_code_snapshot, 'carrier_name', v_route.carrier_name_snapshot,
      'default_price_category', v_route.default_price_category,
      'driver_id', v_route.driver_id, 'driver_code', v_route.driver_code_snapshot, 'driver_name', v_route.driver_name_snapshot,
      'fleet_unit_id', v_route.fleet_unit_id, 'fleet_unit_code', v_route.fleet_unit_code_snapshot
    )
    || pg_catalog.jsonb_build_object(
      'fleet_unit_plate', v_route.fleet_unit_plate_snapshot,
      'trailer_id', v_route.trailer_id, 'trailer_code', v_route.trailer_code_snapshot, 'trailer_plate', v_route.trailer_plate_snapshot, 'trailer_capacity_crates', v_route.trailer_capacity_crates_snapshot,
      'assigned_crates_total', v_assigned_crates_total,
      'observations', v_route.observations,
      'departed_origin_at', v_route.departed_origin_at, 'started_by', v_route.started_by,
      'arrived_farm_at', v_route.arrived_farm_at, 'arrived_farm_by', v_route.arrived_farm_by,
      'loading_started_at', v_route.loading_started_at, 'loading_started_by', v_route.loading_started_by,
      'loading_completed_at', v_route.loading_completed_at
    )
    || pg_catalog.jsonb_build_object(
      'departed_farm_at', v_route.departed_farm_at, 'departed_farm_by', v_route.departed_farm_by,
      'arrived_destination_at', v_route.arrived_destination_at,
      'completed_at', v_route.completed_at, 'completed_by', v_route.completed_by,
      'cancelled_at', v_route.cancelled_at, 'cancelled_by', v_route.cancelled_by, 'cancel_reason', v_route.cancel_reason,
      'annulled_at', v_route.annulled_at, 'annulled_by', v_route.annulled_by, 'annul_reason', v_route.annul_reason,
      'created_at', v_route.created_at, 'updated_at', v_route.updated_at
    )
    || pg_catalog.jsonb_build_object(
      'fleet_unit_type', v_route.fleet_unit_type_snapshot,
      'fleet_unit_capacity_crates', v_route.fleet_unit_capacity_crates_snapshot,
      'fleet_unit_max_payload_kg', v_route.fleet_unit_max_payload_kg_snapshot,
      'trailer_max_payload_kg', v_route.trailer_max_payload_kg_snapshot,
      'effective_capacity_crates', v_route.effective_capacity_crates_snapshot,
      'effective_max_payload_kg', v_route.effective_max_payload_kg_snapshot,
      'planned_load_weight_kg', v_route.planned_load_weight_kg_snapshot,
      'capacity_crates_exceeded', case when v_route.effective_capacity_crates_snapshot is null then null
                                        else v_assigned_crates_total > v_route.effective_capacity_crates_snapshot end,
      'capacity_weight_exceeded', case when v_route.effective_max_payload_kg_snapshot is null then null
                                        else v_route.planned_load_weight_kg_snapshot > v_route.effective_max_payload_kg_snapshot end,
      'capacity_exceeded', case when v_route.effective_capacity_crates_snapshot is null and v_route.effective_max_payload_kg_snapshot is null then null
                                 else coalesce(v_assigned_crates_total > v_route.effective_capacity_crates_snapshot, false)
                                      or coalesce(v_route.planned_load_weight_kg_snapshot > v_route.effective_max_payload_kg_snapshot, false) end
    )
    || pg_catalog.jsonb_build_object(
      'lines', v_lines,
      'events', v_events,
      'farm_reference', public.farm_reference_summary(v_route.farm_id, false)
    );

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'route', v_route_json
    ),
    'warnings', '[]'::jsonb);
end;
$$;

comment on function public.route_detail(jsonb) is
  'Read-only single-Route detail for Administrator\T1: full header (including vehicle-composition capacity snapshots), all route_lines, all route_events, and the farm''s travel/location reference (no notes/map data for this role); no writes, no locks. Capacity fields are Route snapshots, never a live recompute against the current fleet_units/trailers catalog. price_per_kg_snapshot is forced to null per line for t1_programmer; price_category (an operational selector T1 already sets, not a monetary amount) is left intact. estimated_to_farm_minutes/estimated_to_destination_minutes/distance_km are retired manual fields, no longer returned - farm_reference is the separate, still-present travel/location reference sourced from the Granja catalog.';

-- -----------------------------------------------------------------------------
-- 5. driver_route_detail(jsonb): same removal from the Driver-facing response.
--    farm_reference is unaffected.
-- -----------------------------------------------------------------------------
create or replace function public.driver_route_detail(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_driver_id uuid;
  v_route_id uuid;
  v_route public.routes%rowtype;
  v_assigned_crates_total bigint;
  v_lines jsonb;
  v_route_json jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() <> 'driver'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_id') <> 'string'
     or p_payload ->> 'route_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_route_id := (p_payload ->> 'route_id')::uuid;

  select d.id into v_driver_id from public.drivers d where d.profile_id = auth.uid();
  if v_driver_id is null then
    raise exception using errcode = 'P0001', message = 'driver.profile_not_linked';
  end if;

  select * into v_route from public.routes where id = v_route_id;
  if not found or v_route.driver_id is distinct from v_driver_id then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  select coalesce(pg_catalog.sum(rl.assigned_crates), 0) into v_assigned_crates_total
    from public.route_lines rl where rl.route_id = v_route_id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', l.id, 'purchase_order_item_id', l.purchase_order_item_id,
      'product_code', l.product_code_snapshot, 'product_name', l.product_name_snapshot,
      'assigned_crates', l.assigned_crates, 'actual_crates', l.actual_crates,
      'birds_per_crate', l.birds_per_crate_snapshot,
      'planned_average_weight_kg', l.planned_average_weight_kg, 'actual_average_weight_kg', l.actual_average_weight_kg,
      'observations', l.observations, 'display_order', l.display_order
    ) order by l.display_order asc, l.id asc), '[]'::jsonb) into v_lines
    from public.route_lines l where l.route_id = v_route_id;

  v_route_json :=
    pg_catalog.jsonb_build_object(
      'id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version,
      'route_date', v_route.route_date, 'departure_order', v_route.departure_order,
      'origin', v_route.origin, 'destination', v_route.destination_snapshot,
      'supplier_name', v_route.supplier_name_snapshot,
      'farm_id', v_route.farm_id,
      'farm_name', v_route.farm_name_snapshot, 'farm_zone', v_route.farm_zone_snapshot,
      'driver_name', v_route.driver_name_snapshot
    )
    || pg_catalog.jsonb_build_object(
      'fleet_unit_code', v_route.fleet_unit_code_snapshot, 'fleet_unit_plate', v_route.fleet_unit_plate_snapshot,
      'trailer_code', v_route.trailer_code_snapshot, 'trailer_plate', v_route.trailer_plate_snapshot,
      'assigned_crates_total', v_assigned_crates_total,
      'effective_capacity_crates', v_route.effective_capacity_crates_snapshot,
      'effective_max_payload_kg', v_route.effective_max_payload_kg_snapshot,
      'planned_load_weight_kg', v_route.planned_load_weight_kg_snapshot,
      'observations', v_route.observations
    )
    || pg_catalog.jsonb_build_object(
      'departed_origin_at', v_route.departed_origin_at,
      'arrived_farm_at', v_route.arrived_farm_at,
      'loading_started_at', v_route.loading_started_at,
      'loading_completed_at', v_route.loading_completed_at,
      'departed_farm_at', v_route.departed_farm_at,
      'arrived_destination_at', v_route.arrived_destination_at,
      'completed_at', v_route.completed_at,
      'cancelled_at', v_route.cancelled_at, 'cancel_reason', v_route.cancel_reason,
      'annulled_at', v_route.annulled_at, 'annul_reason', v_route.annul_reason
    )
    || pg_catalog.jsonb_build_object(
      'lines', v_lines,
      'farm_reference', public.farm_reference_summary(v_route.farm_id, true)
    );

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object('route', v_route_json),
    'warnings', '[]'::jsonb);
end;
$$;

comment on function public.driver_route_detail(jsonb) is
  'Read-only single-Route detail for the calling Driver only; validates route.driver_id matches the resolved driver. No financial fields, no events. Includes farm_id (needed client-side to upload farm_reference_media directly, RLS-protected), effective_capacity_crates/effective_max_payload_kg/planned_load_weight_kg as safe operational context, and farm_reference (Granja latitude/longitude, referential outbound/return minutes and km, active reference photos, and every other Driver''s active shared notes for that Granja). estimated_to_farm_minutes/estimated_to_destination_minutes/distance_km are retired manual fields, no longer returned.';

-- -----------------------------------------------------------------------------
-- 6. list_routes_operational(jsonb) and driver_my_routes(jsonb): audited,
--    neither ever returned these three fields - no redefinition needed.
-- -----------------------------------------------------------------------------

-- -----------------------------------------------------------------------------
-- 7. Pre-deploy audit finding: routes_schedule_check (20260805201711) is a
--    COMPOSITE check - "departure_order >= 1 and (estimated_to_farm_minutes
--    is null or estimated_to_farm_minutes >= 0)" - never split apart by any
--    later migration. Dropping estimated_to_farm_minutes below makes
--    PostgreSQL silently drop that entire constraint as a side effect (any
--    table constraint that references a dropped column is auto-dropped,
--    documented ALTER TABLE ... DROP COLUMN behavior - no CASCADE needed,
--    no error raised), which would also erase the only DB-level enforcement
--    of departure_order >= 1, a rule that has nothing to do with this
--    checkpoint's functional decision. Recreate it under its own name here,
--    before the DROP COLUMN, so that invariant survives intact. The other
--    two single-column constraints on the retired fields
--    (routes_schedule_destination_check, routes_distance_check) are
--    correctly and exclusively about the columns being removed - losing
--    them is the intended, in-scope side effect and needs no replacement.
-- -----------------------------------------------------------------------------
alter table public.routes
  add constraint routes_departure_order_positive_check check (departure_order >= 1);

-- -----------------------------------------------------------------------------
-- 8. Schema: DROP COLUMN, only now that every function above has stopped
--    referencing them. Historical values are intentionally discarded - no
--    backfill, no migration to another table, per the functional decision
--    that the Granja catalog's own reference data (farm_reference_summary())
--    is the sole travel-time/distance reference going forward.
-- -----------------------------------------------------------------------------
alter table public.routes
  drop column if exists estimated_to_farm_minutes,
  drop column if exists estimated_to_destination_minutes,
  drop column if exists distance_km;

commit;
