-- Reconcile route lines when an administrator removes persisted commercial
-- items. This replaces the currently-effective commercial internal writer
-- (20260817120000); the public JSONB RPC contract remains unchanged.
begin;

create or replace function public.update_purchase_order_commercial_internal(
  p_purchase_order_id uuid,
  p_expected_commercial_version integer,
  p_dispatch_date date,
  p_supplier_id uuid,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_order public.purchase_orders%rowtype;
  v_supplier public.suppliers%rowtype;
  v_product public.products%rowtype;
  v_existing public.purchase_order_items%rowtype;
  v_item jsonb;
  v_item_id uuid;
  v_product_id uuid;
  v_seen_ids uuid[] := '{}'::uuid[];
  v_seen_products uuid[] := '{}'::uuid[];
  v_seen_display integer[] := '{}'::integer[];
  v_removed_item_ids uuid[] := '{}'::uuid[];
  v_affected_routes jsonb := '[]'::jsonb;
  v_affected_route jsonb;
  v_updated_route public.routes%rowtype;
begin
  if v_actor is null then
    raise exception using errcode = 'P0001', message = 'purchase_order.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 'buyer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'purchase_order.forbidden';
  end if;
  if p_purchase_order_id is null or p_expected_commercial_version is null or p_expected_commercial_version < 1 then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_id';
  end if;
  if p_dispatch_date is null then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_dispatch_date';
  end if;

  select * into v_order from public.purchase_orders where id = p_purchase_order_id for update;
  if not found then raise exception using errcode = 'P0001', message = 'purchase_order.no_result'; end if;
  if v_order.commercial_version <> p_expected_commercial_version then
    raise exception using errcode = 'P0001', message = 'purchase_order.commercial_version_conflict';
  end if;
  if v_order.operational_status = 'completed' then raise exception using errcode = 'P0001', message = 'purchase_order.already_completed'; end if;
  if v_order.operational_status = 'cancelled' then raise exception using errcode = 'P0001', message = 'purchase_order.already_cancelled'; end if;
  if v_order.operational_status not in ('unrouted', 'scheduled', 'partial') then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_operational_status';
  end if;

  -- This remains deliberately before item reconciliation, including no-op saves.
  if public.current_user_role() = 'buyer'::public.app_role
     and exists (select 1 from public.routes rt where rt.purchase_order_id = v_order.id) then
    raise exception using errcode = 'P0001', message = 'purchase_order.locked_by_route_programming';
  end if;

  set constraints public.purchase_order_items_order_product_key,
                  public.purchase_order_items_order_display_key deferred;
  if p_supplier_id = v_order.supplier_id then
    select * into v_supplier from public.suppliers where id = p_supplier_id;
  else
    select * into v_supplier from public.suppliers where id = p_supplier_id and is_active;
  end if;
  if not found then raise exception using errcode = 'P0001', message = 'purchase_order.invalid_supplier'; end if;

  perform * from public.validate_purchase_order_items(p_items);
  for v_item in select item from public.validate_purchase_order_items(p_items) loop
    v_product_id := (v_item ->> 'product_id')::uuid;
    v_item_id := case when v_item ? 'id' then (v_item ->> 'id')::uuid else null end;
    if v_product_id = any(v_seen_products) then raise exception using errcode = 'P0001', message = 'purchase_order.duplicate_product'; end if;
    if (v_item ->> 'display_order')::integer = any(v_seen_display) then raise exception using errcode = 'P0001', message = 'purchase_order.invalid_items'; end if;
    if v_item_id is not null then
      select * into v_existing from public.purchase_order_items where id = v_item_id and purchase_order_id = v_order.id;
      if not found then raise exception using errcode = 'P0001', message = 'purchase_order.invalid_id'; end if;
      if v_item_id = any(v_seen_ids) then raise exception using errcode = 'P0001', message = 'purchase_order.invalid_items'; end if;
    else
      v_existing := null;
    end if;
    if v_existing.id is not null and v_existing.product_id = v_product_id then
      v_product.id := v_existing.product_id;
      v_product.weight_min_kg := v_existing.configured_min_weight_snapshot;
      v_product.weight_max_kg := v_existing.configured_max_weight_snapshot;
    else
      select * into v_product from public.products where id = v_product_id;
      if not found then raise exception using errcode = 'P0001', message = 'purchase_order.invalid_product'; end if;
      if not v_product.is_active then raise exception using errcode = 'P0001', message = 'purchase_order.inactive_product'; end if;
      if v_product.weight_min_kg is null or v_product.weight_max_kg is null then raise exception using errcode = 'P0001', message = 'purchase_order.missing_product_weight_range'; end if;
    end if;
    if (v_item ->> 'requested_min_weight')::numeric <= 0
       or (v_item ->> 'requested_max_weight')::numeric < (v_item ->> 'requested_min_weight')::numeric
       or (v_item ->> 'requested_min_weight')::numeric < v_product.weight_min_kg
       or (v_item ->> 'requested_max_weight')::numeric > v_product.weight_max_kg then
      raise exception using errcode = 'P0001', message = 'purchase_order.requested_weight_out_of_range';
    end if;
    if (v_item ->> 'price_per_kg')::numeric <= 0 then raise exception using errcode = 'P0001', message = 'purchase_order.invalid_price_per_kg'; end if;
    if pg_catalog.round((v_item ->> 'crates')::numeric * (v_item ->> 'birds_per_crate')::numeric * (v_item ->> 'requested_min_weight')::numeric * (v_item ->> 'price_per_kg')::numeric, 2) >= 10000000000000000::numeric then
      raise exception using errcode = 'P0001', message = 'purchase_order.invalid_price_per_kg';
    end if;
    v_seen_products := array_append(v_seen_products, v_product_id);
    v_seen_display := array_append(v_seen_display, (v_item ->> 'display_order')::integer);
    if v_item_id is not null then v_seen_ids := array_append(v_seen_ids, v_item_id); end if;
  end loop;

  if p_dispatch_date = v_order.dispatch_date and p_supplier_id = v_order.supplier_id
     and (select pg_catalog.count(*) from public.purchase_order_items where purchase_order_id = v_order.id) = pg_catalog.jsonb_array_length(p_items)
     and not exists (
       select 1
       from public.validate_purchase_order_items(p_items) as candidate
       left join public.purchase_order_items as existing_item
         on existing_item.id = case when candidate.item ? 'id' then (candidate.item ->> 'id')::uuid else null end
        and existing_item.purchase_order_id = v_order.id
       where not (candidate.item ? 'id') or existing_item.id is null
          or existing_item.product_id is distinct from (candidate.item ->> 'product_id')::uuid
          or existing_item.crates is distinct from (candidate.item ->> 'crates')::integer
          or existing_item.birds_per_crate is distinct from (candidate.item ->> 'birds_per_crate')::smallint
          or existing_item.requested_min_weight is distinct from (candidate.item ->> 'requested_min_weight')::numeric
          or existing_item.requested_max_weight is distinct from (candidate.item ->> 'requested_max_weight')::numeric
          or existing_item.price_per_kg is distinct from (candidate.item ->> 'price_per_kg')::numeric
          or existing_item.display_order is distinct from (candidate.item ->> 'display_order')::integer
     ) then
    return public.purchase_order_commercial_detail(v_order.id::text);
  end if;

  select coalesce(array_agg(i.id order by i.id), '{}'::uuid[])
    into v_removed_item_ids
    from public.purchase_order_items i
   where i.purchase_order_id = v_order.id and not (i.id = any(v_seen_ids));

  if public.current_user_role() = 'administrator'::public.app_role
     and cardinality(v_removed_item_ids) > 0 then
    -- Match Route mutation lock order: parent Route first, then its lines.
    perform 1 from public.routes r
     where exists (select 1 from public.route_lines rl where rl.route_id = r.id and rl.purchase_order_item_id = any(v_removed_item_ids))
     order by r.id for update;
    perform 1 from public.route_lines rl
     where rl.purchase_order_item_id = any(v_removed_item_ids)
     order by rl.route_id, rl.id for update;

    -- All locks are now held. No writes precede this complete preflight.
    if exists (
      select 1
      from public.route_lines rl join public.routes r on r.id = rl.route_id
      where rl.purchase_order_item_id = any(v_removed_item_ids)
        and (r.status in ('completed', 'cancelled', 'annulled')
             or rl.actual_crates > 0 or rl.actual_average_weight_kg is not null)
    ) then
      raise exception using errcode = 'P0001', message = 'purchase_order.item_removal_route_immutable';
    end if;

    select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'route_id', affected.route_id,
        'route_code', affected.route_code,
        'driver_profile_id', affected.driver_profile_id,
        'removed_items', affected.removed_items
      ) order by affected.route_id), '[]'::jsonb)
      into v_affected_routes
      from (
        select r.id as route_id, r.code as route_code, d.profile_id as driver_profile_id,
               pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                 'route_line_id', rl.id,
                 'purchase_order_item_id', poi.id,
                 'product_id', poi.product_id,
                 'product_code', poi.product_code_snapshot,
                 'product_name', poi.product_name_snapshot
               ) order by poi.id, rl.id) as removed_items
          from public.routes r
          join public.route_lines rl on rl.route_id = r.id
          join public.purchase_order_items poi on poi.id = rl.purchase_order_item_id
          left join public.drivers d on d.id = r.driver_id
         where rl.purchase_order_item_id = any(v_removed_item_ids)
         group by r.id, r.code, d.profile_id
      ) affected;

    delete from public.route_lines where purchase_order_item_id = any(v_removed_item_ids);

    for v_affected_route in
      select value from pg_catalog.jsonb_array_elements(v_affected_routes) order by (value ->> 'route_id')::uuid
    loop
      update public.routes
         set planned_load_weight_kg_snapshot = (
               select coalesce(sum(
                 rl.assigned_crates
                 * rl.birds_per_crate_snapshot
                 * rl.planned_average_weight_kg
               ), 0::numeric)
                 from public.route_lines rl
                where rl.route_id = (v_affected_route ->> 'route_id')::uuid
             ),
             version = version + 1
       where id = (v_affected_route ->> 'route_id')::uuid
       returning * into v_updated_route;

      perform public.insert_route_event(
        v_updated_route.id, 'updated', null, null, v_actor, clock_timestamp(), v_updated_route.version,
        pg_catalog.jsonb_build_object(
          'changed_fields', pg_catalog.jsonb_build_array('route_lines', 'planned_load_weight_kg'),
          'change_reason', 'purchase_order_item_removed',
          'source', 'purchase_order_commercial_update',
          'updated_by_role', 'administrator',
          'removed_purchase_order_items', v_affected_route -> 'removed_items'
        )
      );
      if (v_affected_route ->> 'driver_profile_id') is not null then
        perform public.route_create_notification(
          (v_affected_route ->> 'driver_profile_id')::uuid, 'route_updated',
          'Ruta ' || v_updated_route.code || ' actualizada',
          'La planificación de tu Ruta fue actualizada. Revisa la información antes de continuar.',
          v_updated_route.id,
          pg_catalog.jsonb_build_object('route_id', v_updated_route.id, 'route_code', v_updated_route.code,
            'changed_fields', pg_catalog.jsonb_build_array('route_lines', 'planned_load_weight_kg')),
          v_actor
        );
      end if;
    end loop;
  end if;

  update public.purchase_orders
     set dispatch_date = p_dispatch_date,
         supplier_id = v_supplier.id,
         supplier_code_snapshot = case when v_supplier.id = v_order.supplier_id then v_order.supplier_code_snapshot else v_supplier.code end,
         supplier_name_snapshot = case when v_supplier.id = v_order.supplier_id then v_order.supplier_name_snapshot else v_supplier.name end,
         farm_id = case when v_supplier.id <> v_order.supplier_id and farm_id is not null and not exists (select 1 from public.farms where id = farm_id and supplier_id = v_supplier.id) then null else farm_id end,
         farm_code_snapshot = case when v_supplier.id <> v_order.supplier_id and farm_id is not null and not exists (select 1 from public.farms where id = farm_id and supplier_id = v_supplier.id) then null else farm_code_snapshot end,
         farm_name_snapshot = case when v_supplier.id <> v_order.supplier_id and farm_id is not null and not exists (select 1 from public.farms where id = farm_id and supplier_id = v_supplier.id) then null else farm_name_snapshot end,
         farm_zone_snapshot = case when v_supplier.id <> v_order.supplier_id and farm_id is not null and not exists (select 1 from public.farms where id = farm_id and supplier_id = v_supplier.id) then null else farm_zone_snapshot end,
         commercial_version = commercial_version + 1
   where id = v_order.id;

  delete from public.purchase_order_items
   where purchase_order_id = v_order.id and not (id = any(v_seen_ids));

  for v_item in select item from public.validate_purchase_order_items(p_items) loop
    v_item_id := case when v_item ? 'id' then (v_item ->> 'id')::uuid else null end;
    v_product_id := (v_item ->> 'product_id')::uuid;
    if v_item_id is null then
      select * into v_product from public.products where id = v_product_id and is_active;
      if not found then raise exception using errcode = 'P0001', message = 'purchase_order.inactive_product'; end if;
      insert into public.purchase_order_items (purchase_order_id, product_id, product_code_snapshot, product_name_snapshot, configured_min_weight_snapshot, configured_max_weight_snapshot, crates, birds_per_crate, requested_min_weight, requested_max_weight, price_per_kg, display_order)
      values (v_order.id, v_product.id, v_product.code, v_product.name, v_product.weight_min_kg, v_product.weight_max_kg, (v_item ->> 'crates')::integer, (v_item ->> 'birds_per_crate')::smallint, (v_item ->> 'requested_min_weight')::numeric, (v_item ->> 'requested_max_weight')::numeric, (v_item ->> 'price_per_kg')::numeric, (v_item ->> 'display_order')::integer);
    else
      select * into v_existing from public.purchase_order_items where id = v_item_id;
      if v_existing.product_id = v_product_id then
        update public.purchase_order_items set crates = (v_item ->> 'crates')::integer, birds_per_crate = (v_item ->> 'birds_per_crate')::smallint, requested_min_weight = (v_item ->> 'requested_min_weight')::numeric, requested_max_weight = (v_item ->> 'requested_max_weight')::numeric, price_per_kg = (v_item ->> 'price_per_kg')::numeric, display_order = (v_item ->> 'display_order')::integer where id = v_item_id;
      else
        select * into v_product from public.products where id = v_product_id and is_active;
        if not found then raise exception using errcode = 'P0001', message = 'purchase_order.inactive_product'; end if;
        update public.purchase_order_items set product_id = v_product.id, product_code_snapshot = v_product.code, product_name_snapshot = v_product.name, configured_min_weight_snapshot = v_product.weight_min_kg, configured_max_weight_snapshot = v_product.weight_max_kg, crates = (v_item ->> 'crates')::integer, birds_per_crate = (v_item ->> 'birds_per_crate')::smallint, requested_min_weight = (v_item ->> 'requested_min_weight')::numeric, requested_max_weight = (v_item ->> 'requested_max_weight')::numeric, price_per_kg = (v_item ->> 'price_per_kg')::numeric, display_order = (v_item ->> 'display_order')::integer where id = v_item_id;
      end if;
    end if;
  end loop;

  perform public.recompute_purchase_order_operational_status(v_order.id);
  return public.purchase_order_commercial_detail(v_order.id::text);
end;
$$;

alter function public.update_purchase_order_commercial_internal(uuid, integer, date, uuid, jsonb) owner to postgres;
revoke execute on function public.update_purchase_order_commercial_internal(uuid, integer, date, uuid, jsonb)
  from public, anon, authenticated, service_role;
comment on function public.update_purchase_order_commercial_internal(uuid, integer, date, uuid, jsonb) is
  'Internal commercial writer. Buyer remains locked once any Route exists. Administrators removing persisted items reconcile every eligible route_line atomically; terminal routes or real collection block the entire mutation.';

commit;
