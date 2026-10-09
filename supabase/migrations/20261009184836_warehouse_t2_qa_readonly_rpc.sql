-- =============================================================================
-- Warehouse T2 QA read-only boundary
-- qa_viewer receives no SELECT on productive tables. These deliberately narrow
-- SECURITY DEFINER DTOs are its only T1 context surface.
-- =============================================================================

create function public.warehouse_t2_qa_list_contexts()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null
     or not public.is_active_user()
     or public.current_user_role() is distinct from 'qa_viewer'::public.app_role then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  return coalesce((
    select pg_catalog.jsonb_agg(
      pg_catalog.jsonb_build_object(
        'id', po.id,
        'code', po.code,
        'supplierName', po.supplier_name_snapshot,
        'farmName', po.farm_name_snapshot,
        'operationalStatus', po.operational_status
      ) order by po.dispatch_date desc, po.code desc
    )
    from public.purchase_orders po
    where po.operational_status <> 'cancelled'
  ), '[]'::jsonb);
end;
$$;

create function public.warehouse_t2_qa_get_context(p_purchase_order_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_context jsonb;
begin
  if auth.uid() is null
     or not public.is_active_user()
     or public.current_user_role() is distinct from 'qa_viewer'::public.app_role then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select pg_catalog.jsonb_build_object(
    'source', 't1_purchase_order',
    'purchaseOrder', pg_catalog.jsonb_build_object('id', po.id, 'code', po.code, 'operationalStatus', po.operational_status),
    'supplier', pg_catalog.jsonb_build_object('id', po.supplier_id, 'name', po.supplier_name_snapshot),
    'farm', pg_catalog.jsonb_build_object('id', po.farm_id, 'name', po.farm_name_snapshot),
    'destination', po.destination,
    'lines', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'purchaseOrderItemId', poi.id,
        'product', pg_catalog.jsonb_build_object('id', poi.product_id, 'code', poi.product_code_snapshot, 'name', poi.product_name_snapshot),
        'requestedCrates', poi.crates, 'birdsPerCrate', poi.birds_per_crate,
        'configuredWeightRangeKg', pg_catalog.jsonb_build_object('min', poi.configured_min_weight_snapshot, 'max', poi.configured_max_weight_snapshot),
        'requestedWeightRangeKg', pg_catalog.jsonb_build_object('min', poi.requested_min_weight, 'max', poi.requested_max_weight),
        'displayOrder', poi.display_order
      ) order by poi.display_order)
      from public.purchase_order_items poi where poi.purchase_order_id = po.id
    ), '[]'::jsonb),
    'routeSummaries', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', r.id, 'code', r.code, 'status', r.status,
        'assignedCratesTotal', coalesce((select sum(rl.assigned_crates) from public.route_lines rl where rl.route_id = r.id), 0)
      ) order by r.route_date, r.departure_order)
      from public.routes r where r.purchase_order_id = po.id
    ), '[]'::jsonb)
  ) into v_context
  from public.purchase_orders po
  where po.id = p_purchase_order_id and po.operational_status <> 'cancelled';

  if v_context is null then raise exception 'QA context not found' using errcode = 'P0002'; end if;
  return v_context;
end;
$$;

create function public.warehouse_t2_qa_get_route_context(p_route_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_context jsonb;
begin
  if auth.uid() is null
     or not public.is_active_user()
     or public.current_user_role() is distinct from 'qa_viewer'::public.app_role then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select pg_catalog.jsonb_build_object(
    'source', 't1_route',
    'route', pg_catalog.jsonb_build_object('id', r.id, 'code', r.code, 'status', r.status, 'routeDate', r.route_date, 'departureOrder', r.departure_order),
    'purchaseOrder', pg_catalog.jsonb_build_object('id', r.purchase_order_id, 'code', r.purchase_order_code_snapshot),
    'supplier', pg_catalog.jsonb_build_object('id', r.supplier_id, 'name', r.supplier_name_snapshot),
    'farm', pg_catalog.jsonb_build_object('id', r.farm_id, 'name', r.farm_name_snapshot),
    'origin', r.origin, 'destination', r.destination_snapshot,
    'logistics', pg_catalog.jsonb_build_object('driverName', r.driver_name_snapshot, 'fleetUnitPlate', r.fleet_unit_plate_snapshot, 'trailerPlate', r.trailer_plate_snapshot),
    'lines', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'routeLineId', rl.id, 'purchaseOrderItemId', rl.purchase_order_item_id,
        'product', pg_catalog.jsonb_build_object('id', rl.product_id, 'code', rl.product_code_snapshot, 'name', rl.product_name_snapshot),
        'orderedCratesSnapshot', rl.ordered_crates_snapshot, 'assignedCrates', rl.assigned_crates,
        'actualCrates', rl.actual_crates, 'birdsPerCrate', rl.birds_per_crate_snapshot,
        'displayOrder', rl.display_order
      ) order by rl.display_order)
      from public.route_lines rl where rl.route_id = r.id
    ), '[]'::jsonb)
  ) into v_context
  from public.routes r
  where r.id = p_route_id;

  if v_context is null then raise exception 'QA route context not found' using errcode = 'P0002'; end if;
  return v_context;
end;
$$;

alter function public.warehouse_t2_qa_list_contexts() owner to postgres;
alter function public.warehouse_t2_qa_get_context(uuid) owner to postgres;
alter function public.warehouse_t2_qa_get_route_context(uuid) owner to postgres;

revoke execute on function public.warehouse_t2_qa_list_contexts() from public, anon;
revoke execute on function public.warehouse_t2_qa_get_context(uuid) from public, anon;
revoke execute on function public.warehouse_t2_qa_get_route_context(uuid) from public, anon;
grant execute on function public.warehouse_t2_qa_list_contexts() to authenticated;
grant execute on function public.warehouse_t2_qa_get_context(uuid) to authenticated;
grant execute on function public.warehouse_t2_qa_get_route_context(uuid) to authenticated;

comment on function public.warehouse_t2_qa_list_contexts() is
  'QA-only read of minimal Warehouse T2 purchase-order selectors; qa_viewer active profile required.';
comment on function public.warehouse_t2_qa_get_context(uuid) is
  'QA-only Warehouse T2 reception DTO; excludes price, money, audit and actor fields.';
comment on function public.warehouse_t2_qa_get_route_context(uuid) is
  'QA-only Warehouse T2 route DTO; excludes events, audit, price and mutable operations.';
