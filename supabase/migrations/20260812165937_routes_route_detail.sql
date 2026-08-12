create function public.route_detail(p_payload jsonb)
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

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', e.id, 'event_type', e.event_type, 'from_status', e.from_status, 'to_status', e.to_status,
      'actor_profile_id', e.actor_profile_id, 'occurred_at', e.occurred_at, 'route_version', e.route_version,
      'payload', e.payload, 'created_at', e.created_at
    ) order by e.occurred_at desc, e.id desc), '[]'::jsonb) into v_events
    from public.route_events e where e.route_id = v_route_id;

  -- A single jsonb_build_object call for the full route header would exceed PostgreSQL's
  -- hard 100-argument-per-call limit (58 header fields + lines + events, 2 args per pair,
  -- SQLSTATE 54023). Build it as several small chunks concatenated with the jsonb ||
  -- operator instead; the final merged object is identical to one built in a single call.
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
      'capacity_exceeded', case when v_route.trailer_capacity_crates_snapshot is null then null
                                 else v_assigned_crates_total > v_route.trailer_capacity_crates_snapshot end,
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

alter function public.route_detail(jsonb) owner to postgres;
comment on function public.route_detail(jsonb) is
  'Read-only single-Route detail for Administrator/T1: full header, all route_lines, all route_events; no writes, no locks.';
revoke execute on function public.route_detail(jsonb) from public, anon, service_role;
grant execute on function public.route_detail(jsonb) to authenticated;
