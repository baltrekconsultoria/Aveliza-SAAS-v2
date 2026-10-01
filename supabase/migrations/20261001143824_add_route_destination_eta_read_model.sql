alter table public.routes
  add column estimated_destination_arrival_t1_at timestamptz null,
  add column estimated_destination_arrival_driver_at timestamptz null;

CREATE OR REPLACE FUNCTION public.tg_routes_audit_invariants()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_order public.purchase_orders%rowtype;
  v_driver public.drivers%rowtype;
  v_unit public.fleet_units%rowtype;
  v_trailer public.trailers%rowtype;
  v_farm public.farms%rowtype;
  v_effective_carrier public.carriers%rowtype;
  v_destination public.destinations%rowtype;
  v_origin_row public.origins%rowtype;
begin
  if tg_op = 'INSERT' then
    select * into v_order from public.purchase_orders where id = new.purchase_order_id;
    if not found then
      raise exception using errcode='P0001', message='route.purchase_order_not_found';
    end if;

    -- Route-level logistics: NEW is the primary source (create_route resolves
    -- and validates farm_id/carrier_id/destination_id/destination_snapshot
    -- before INSERT). Legacy fallback to the Purchase Order's own logistics
    -- only applies when the INSERT leaves them NULL.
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
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := auth.uid();
    if old.status <> 'scheduled' and (new.driver_id, new.fleet_unit_id, new.trailer_id, new.route_date, new.departure_order,
        new.default_price_category, new.estimated_destination_arrival_t1_at,
        new.observations, new.farm_id, new.carrier_id, new.destination_snapshot, new.destination_id,
        new.origin, new.origin_id) is distinct from (old.driver_id, old.fleet_unit_id, old.trailer_id, old.route_date, old.departure_order,
        old.default_price_category, old.estimated_destination_arrival_t1_at,
        old.observations, old.farm_id, old.carrier_id, old.destination_snapshot, old.destination_id,
        old.origin, old.origin_id) then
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
  if new.destination_id is not null and (tg_op = 'INSERT' or new.destination_id is distinct from old.destination_id) then
    select * into v_destination from public.destinations where id = new.destination_id;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    new.destination_snapshot := v_destination.name;
  end if;
  if new.origin_id is not null and (tg_op = 'INSERT' or new.origin_id is distinct from old.origin_id) then
    select * into v_origin_row from public.origins where id = new.origin_id;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    new.origin := v_origin_row.name;
  end if;
  if not public.route_state_shape_is_valid(new) then
    raise exception using errcode='P0001', message='route.invalid_state_shape';
  end if;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.route_detail(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      'origin', v_route.origin, 'origin_id', v_route.origin_id,
      'destination', v_route.destination_snapshot, 'destination_id', v_route.destination_id,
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
      'loading_completed_at', v_route.loading_completed_at,
      'estimated_destination_arrival_t1_at', v_route.estimated_destination_arrival_t1_at,
      'estimated_destination_arrival_driver_at', v_route.estimated_destination_arrival_driver_at,
      'estimated_destination_arrival_effective_at', coalesce(
        v_route.estimated_destination_arrival_driver_at,
        v_route.estimated_destination_arrival_t1_at
      )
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
$function$;

CREATE OR REPLACE FUNCTION public.driver_route_detail(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      'gross_weight_kg', v_route.gross_weight_kg,
      'observations', v_route.observations
    )
    || pg_catalog.jsonb_build_object(
      'departed_origin_at', v_route.departed_origin_at,
      'arrived_farm_at', v_route.arrived_farm_at,
      'loading_started_at', v_route.loading_started_at,
      'loading_completed_at', v_route.loading_completed_at,
      'departed_farm_at', v_route.departed_farm_at,
      'arrived_destination_at', v_route.arrived_destination_at,
      'estimated_destination_arrival_t1_at', v_route.estimated_destination_arrival_t1_at,
      'estimated_destination_arrival_driver_at', v_route.estimated_destination_arrival_driver_at,
      'estimated_destination_arrival_effective_at', coalesce(
        v_route.estimated_destination_arrival_driver_at,
        v_route.estimated_destination_arrival_t1_at
      ),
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
$function$;
