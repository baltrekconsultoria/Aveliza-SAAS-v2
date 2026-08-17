-- =============================================================================
-- Migration: fix_create_route_response_contract
--
-- HOTFIX — CREATE_ROUTE SUCCESS RESPONSE INVALID FORMAT.
--
-- Root cause: 20260817150000_optional_carrier_and_cross_carrier_fleet.sql
-- (OPTIONAL-CARRIER checkpoint) replaced create_route() using
-- 20260810143159_routes_create_route.sql (the original 7B.2 version) as its
-- base, instead of 20260813222156_route_effective_capacity_rpcs.sql (the
-- FLEET-CAPACITY-V2 version already live at the time, and the true latest
-- prior definition). That regressed create_route's success/requires_
-- confirmation response back to the pre-FLEET-CAPACITY-V2 allocation shape:
-- missing fleet_unit_id, vehicle_type, planned_load_weight_kg and
-- weight_capacity, which the shared frontend type RouteAllocationData (used
-- identically by parseCreateRouteResult/parseUpdateRouteResult/
-- parsePreviewRouteAllocationResult) requires on every allocation object.
-- The regressed INSERT also dropped the fleet_unit_type_snapshot/
-- fleet_unit_capacity_crates_snapshot/fleet_unit_max_payload_kg_snapshot/
-- trailer_max_payload_kg_snapshot/effective_capacity_crates_snapshot/
-- effective_max_payload_kg_snapshot/planned_load_weight_kg_snapshot columns
-- from the values list, silently leaving them NULL even when a fleet_unit
-- was actually selected. And it reverted the capacity *evaluation* itself
-- from route_effective_capacity() (truck: unit+trailer, tractor: trailer
-- only) back to the older trailer-only route_capacity_evaluation().
--
-- The same stale-base mistake also regressed route_detail() in
-- 20260817120000_purchase_order_route_lock_and_t1_financial_isolation.sql
-- (T1-FINANCIAL-ISOLATION checkpoint), which likewise used
-- 20260812165937_routes_route_detail.sql instead of
-- 20260813222156_route_effective_capacity_rpcs.sql as its base, dropping
-- the entire capacity-fields block (fleet_unit_type, fleet_unit_capacity_
-- crates, fleet_unit_max_payload_kg, trailer_max_payload_kg, effective_
-- capacity_crates, effective_max_payload_kg, planned_load_weight_kg,
-- capacity_crates_exceeded, capacity_weight_exceeded, capacity_exceeded)
-- that RouteDetail's frontend parser also requires. Discovered while
-- diagnosing this hotfix ("no asumir, comparar exactamente") and fixed here
-- too, since it is the exact same regression class in the same RPC family,
-- currently live and breaking every Route-detail view.
--
-- Both functions below are restored from their 20260813222156 bodies
-- (verified byte-for-byte against that migration) with only the two
-- OPTIONAL-CARRIER-checkpoint changes re-applied on top:
--   - create_route: route.logistics_incomplete no longer requires
--     purchase_orders.carrier_id; a supplied Driver whose own carrier_id
--     conflicts with the Purchase Order's explicit carrier_id is rejected
--     with route.driver_carrier_mismatch.
--   - route_detail: route_lines.price_per_kg_snapshot is forced to null per
--     line for t1_programmer only; price_category stays visible.
--
-- update_route and list_routes_operational were NOT affected: update_route
-- was last replaced from 20260815100000, which already carried the correct
-- 20260813222156 capacity shape forward, and list_routes_operational/
-- driver_route_detail were never touched by either of the two regressing
-- migrations.
--
-- No data was modified or deleted by this migration or during its
-- diagnosis. A read-only query confirmed create_route DOES commit
-- successfully despite the frontend-visible error - see the accompanying
-- report for the specific Route codes involved and their duplicate-Route
-- follow-up, which is left for manual review (this migration does not
-- touch existing rows).
-- =============================================================================

begin;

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
  v_estimated_to_farm_minutes integer;
  v_estimated_to_destination_minutes integer;
  v_distance_km numeric(10,2);
  v_default_price_category smallint;
  v_driver_id uuid;
  v_fleet_unit_id uuid;
  v_trailer_id uuid;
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
  begin v_departure_order := (p_payload ->> 'departure_order')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  v_default_price_category := (p_payload ->> 'default_price_category')::smallint;
  v_confirm_overallocation := coalesce((p_payload ->> 'confirm_overallocation')::boolean, false);
  if p_payload ? 'observations' and p_payload -> 'observations' <> 'null'::jsonb and pg_catalog.jsonb_typeof(p_payload -> 'observations') <> 'string' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  v_observations := public.route_normalize_optional_text(p_payload ->> 'observations');
  if v_observations is not null and pg_catalog.char_length(v_observations) > 2000 then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  v_lines := p_payload -> 'lines';

  if not p_payload ? 'estimated_to_farm_minutes' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'estimated_to_farm_minutes' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'estimated_to_farm_minutes') <> 'number' or p_payload ->> 'estimated_to_farm_minutes' !~ '^[0-9]+$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_estimated_to_farm_minutes := (p_payload ->> 'estimated_to_farm_minutes')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if not p_payload ? 'estimated_to_destination_minutes' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'estimated_to_destination_minutes' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'estimated_to_destination_minutes') <> 'number' or p_payload ->> 'estimated_to_destination_minutes' !~ '^[0-9]+$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_estimated_to_destination_minutes := (p_payload ->> 'estimated_to_destination_minutes')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if not p_payload ? 'distance_km' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'distance_km' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'distance_km') <> 'number' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_distance_km := (p_payload ->> 'distance_km')::numeric(10,2); exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
    if v_distance_km < 0 then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  end if;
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
    'origin',v_origin,'route_date',v_route_date,'departure_order',v_departure_order,
    'estimated_to_farm_minutes',v_estimated_to_farm_minutes,'estimated_to_destination_minutes',v_estimated_to_destination_minutes,
    'distance_km',v_distance_km,'default_price_category',v_default_price_category,'driver_id',v_driver_id,
    'fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,'observations',v_observations,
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
  if v_order.farm_id is null or v_order.destination is null then raise exception using errcode='P0001', message='route.logistics_incomplete'; end if;
  if v_driver_id is not null then
    select * into v_driver from public.drivers where id=v_driver_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_driver.status <> 'active' then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
    if v_order.carrier_id is not null and v_driver.carrier_id is not null and v_driver.carrier_id <> v_order.carrier_id then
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
  if exists(select 1 from public.routes where route_date=v_route_date and departure_order=v_departure_order) then raise exception using errcode='P0001', message='route.departure_order_conflict'; end if;
  insert into public.routes(purchase_order_id,origin,driver_id,fleet_unit_id,trailer_id,route_date,departure_order,estimated_to_farm_minutes,estimated_to_destination_minutes,distance_km,status,default_price_category,observations,
    fleet_unit_type_snapshot,fleet_unit_capacity_crates_snapshot,fleet_unit_max_payload_kg_snapshot,
    trailer_max_payload_kg_snapshot,effective_capacity_crates_snapshot,effective_max_payload_kg_snapshot,planned_load_weight_kg_snapshot)
  values(v_purchase_order_id,v_origin,v_driver_id,v_fleet_unit_id,v_trailer_id,v_route_date,v_departure_order,v_estimated_to_farm_minutes,v_estimated_to_destination_minutes,v_distance_km,'scheduled',v_default_price_category,v_observations,
    case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
    case when v_fleet_unit_id is null then null else v_unit.capacity_crates end,
    case when v_fleet_unit_id is null then null else v_unit.max_payload_kg end,
    case when v_trailer_id is null then null else v_trailer.max_payload_kg end,
    v_effective_capacity_crates, v_effective_max_payload_kg, v_planned_load_weight_kg)
  returning * into v_route;
  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    insert into public.route_lines(route_id,purchase_order_item_id,assigned_crates,planned_average_weight_kg,price_category,observations,display_order)
    values(v_route.id,(v_line->>'purchase_order_item_id')::uuid,(v_line->>'assigned_crates')::integer,(v_line->>'planned_average_weight_kg')::numeric(8,3),(v_line->>'price_category')::smallint,v_line->>'observations',(v_line->>'display_order')::integer);
  end loop;
  perform public.insert_route_event(v_route.id,'created',null,'scheduled',v_actor,clock_timestamp(),v_route.version,'{}'::jsonb);
  perform public.recompute_purchase_order_operational_status(v_purchase_order_id);
  v_result := pg_catalog.jsonb_build_object('status','ok','data',pg_catalog.jsonb_build_object('route',pg_catalog.jsonb_build_object('id',v_route.id,'code',v_route.code,'status',v_route.status),'allocation',pg_catalog.jsonb_build_object('purchase_order_id',v_purchase_order_id,'route_id',v_route.id,'fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,'proposed_total_crates',v_proposed_total,'planned_load_weight_kg',v_planned_load_weight_kg,'capacity',v_capacity,'weight_capacity',v_weight_capacity,'lines',v_sorted_lines)),'warnings',v_warnings);
  return public.route_complete_operation_request(v_request_id,v_actor,'create',v_payload_hash,v_result,v_route.id);
end;
$$;

comment on function public.create_route(jsonb) is
  'Creates a Route for an eligible Purchase Order (administrator/t1_programmer), reusing route_effective_capacity() for vehicle-composition crate/weight capacity (truck: unit+trailer, tractor: trailer only), matching preview_route_allocation/update_route exactly. Only farm_id and destination are required on the Purchase Order; carrier_id is optional (route.logistics_incomplete no longer checks it). When a Driver is supplied and the Purchase Order has an explicit carrier_id, the Driver''s own carrier_id must match it or be NULL (route.driver_carrier_mismatch otherwise).';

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
      'estimated_to_farm_minutes', v_route.estimated_to_farm_minutes, 'estimated_to_destination_minutes', v_route.estimated_to_destination_minutes,
      'distance_km', v_route.distance_km,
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
      'events', v_events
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
  'Read-only single-Route detail for Administrator/T1: full header (including vehicle-composition capacity snapshots), all route_lines, all route_events; no writes, no locks. Capacity fields are Route snapshots, never a live recompute against the current fleet_units/trailers catalog. price_per_kg_snapshot is forced to null per line for t1_programmer; price_category (an operational selector T1 already sets, not a monetary amount) is left intact.';

commit;
