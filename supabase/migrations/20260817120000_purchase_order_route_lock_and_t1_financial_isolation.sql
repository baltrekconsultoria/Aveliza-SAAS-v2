-- =============================================================================
-- Migration: purchase_order_route_lock_and_t1_financial_isolation
--
-- Checkpoint PURCHASE-ORDER-POST-ROUTE-LOCK + T1-FINANCIAL-ISOLATION.
--
-- 1. Buyer lock: once at least one Route (in any status, including
--    cancelled/annulled) has ever been created against a Purchase Order,
--    Buyer can no longer mutate it through update_purchase_order_commercial.
--    Administrator is unaffected. Existence is checked directly against
--    public.routes.purchase_order_id (not operational_status, not
--    assigned_crates), matching the business rule "once Programación has
--    taken the order, Buyer never edits it again," and is re-checked at
--    write time (row is FOR UPDATE-locked) so a stale Buyer form open before
--    the first Route existed is still rejected by the backend.
--
-- 2. T1 financial isolation: t1_programmer must never receive real
--    price_per_kg / reference_amount / reference_total values, not even by
--    calling an RPC directly. purchase_order_commercial_detail/_list are
--    narrowed to administrator/buyer only; a new private, non-role-gated
--    core (purchase_order_commercial_detail_core) is introduced so
--    purchase_order_operational_detail (administrator/t1_programmer) can
--    still assemble the full projection without going through the
--    buyer/admin-only public RPC, and then nulls out the financial fields
--    when the caller is t1_programmer. route_detail (administrator/t1) gets
--    the same treatment for route_lines.price_per_kg_snapshot; price_category
--    stays visible to T1 (it is an operational selector T1 already sets when
--    creating a Route, not a monetary amount).
--
-- Both purchase_order_commercial_detail and purchase_order_operational_detail
-- also gain has_routes (existence-based, all statuses) so the frontend can
-- render the Buyer lock without an N+1 query.
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. Private core: commercial projection + has_routes, no role/auth check.
--    Never grant EXECUTE to authenticated. Only callable from within other
--    SECURITY DEFINER functions owned by postgres (this migration's public
--    wrappers), which apply their own role checks first.
-- ---------------------------------------------------------------------------
create or replace function public.purchase_order_commercial_detail_core(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_result jsonb;
begin
  select pg_catalog.jsonb_build_object(
      'id', o.id, 'code', o.code, 'dispatch_date', o.dispatch_date, 'supplier_id', o.supplier_id,
      'supplier_code', o.supplier_code_snapshot, 'supplier_name', o.supplier_name_snapshot,
      'currency_code', o.currency_code, 'operational_status', o.operational_status,
      'commercial_version', o.commercial_version, 'synced_commercial_version', o.synced_commercial_version,
      'sync_status', case when o.synced_commercial_version = 0 then 'pending' when o.synced_commercial_version = o.commercial_version then 'synchronized' else 'resync_required' end,
      'cancelled_at', o.cancelled_at, 'cancellation_reason', case when o.operational_status = 'cancelled' then o.cancellation_reason else null end,
      'created_at', o.created_at, 'updated_at', o.updated_at, 'created_by', o.created_by, 'updated_by', o.updated_by,
      'items', coalesce(i.items, '[]'::jsonb), 'total_crates', coalesce(i.total_crates, 0),
      'reference_total', coalesce(i.reference_total, 0), 'item_count', coalesce(i.item_count, 0),
      'has_routes', exists(select 1 from public.routes rt where rt.purchase_order_id = o.id)
    ) into v_result
    from public.purchase_orders o
    left join lateral (
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'id', x.id, 'product_id', x.product_id, 'product_code', x.product_code_snapshot, 'product_name', x.product_name_snapshot,
          'configured_min_weight', x.configured_min_weight_snapshot, 'configured_max_weight', x.configured_max_weight_snapshot,
          'crates', x.crates, 'birds_per_crate', x.birds_per_crate, 'requested_min_weight', x.requested_min_weight,
          'requested_max_weight', x.requested_max_weight, 'price_per_kg', x.price_per_kg, 'reference_amount', x.reference_amount,
          'display_order', x.display_order
        ) order by x.display_order) items,
        pg_catalog.sum(x.crates) total_crates, pg_catalog.sum(x.reference_amount) reference_total, pg_catalog.count(*) item_count
      from public.purchase_order_items x where x.purchase_order_id = o.id
    ) i on true
    where o.id = p_order_id;
  return v_result;
end;
$$;

alter function public.purchase_order_commercial_detail_core(uuid) owner to postgres;
comment on function public.purchase_order_commercial_detail_core(uuid) is
  'Private, non-role-gated core for the Purchase Order commercial projection plus has_routes. Never grant EXECUTE to authenticated: callers (purchase_order_commercial_detail for administrator/buyer, purchase_order_operational_detail for administrator/t1_programmer) apply their own role checks, and purchase_order_operational_detail additionally nulls out financial fields for t1_programmer.';
revoke execute on function public.purchase_order_commercial_detail_core(uuid) from public, anon, authenticated, service_role;

-- ---------------------------------------------------------------------------
-- 2. Commercial detail/list: narrowed to administrator/buyer. t1_programmer
--    is removed so it cannot fetch real financial data by calling this RPC
--    directly (it never used to for reads; it always went through the
--    operational projection instead, which now redacts financials itself).
-- ---------------------------------------------------------------------------
create or replace function public.purchase_order_commercial_detail(p_purchase_order_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_result jsonb; v_order_id uuid;
begin
  if auth.uid() is null then raise exception using errcode = 'P0001', message = 'purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role, 'buyer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'purchase_order.forbidden';
  end if;
  if p_purchase_order_id is null or pg_catalog.btrim(p_purchase_order_id) = '' or pg_catalog.btrim(p_purchase_order_id) !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_id';
  end if;
  begin v_order_id := pg_catalog.btrim(p_purchase_order_id)::uuid; exception when invalid_text_representation then raise exception using errcode = 'P0001', message = 'purchase_order.invalid_id'; end;
  v_result := public.purchase_order_commercial_detail_core(v_order_id);
  if v_result is null then raise exception using errcode = 'P0001', message = 'purchase_order.no_result'; end if;
  return v_result;
end;
$$;

create or replace function public.purchase_order_commercial_list()
returns setof jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception using errcode = 'P0001', message = 'purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role, 'buyer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'purchase_order.forbidden';
  end if;
  for v_id in select id from public.purchase_orders order by dispatch_date desc, code desc loop
    return next public.purchase_order_commercial_detail(v_id::text);
  end loop;
end;
$$;

comment on function public.purchase_order_commercial_detail(text) is
  'Commercial (Administrator/Buyer) Purchase Order detail: full financial fields, plus has_routes. t1_programmer is intentionally not authorized to call this RPC, even directly, to prevent bypassing operational-projection redaction.';

-- ---------------------------------------------------------------------------
-- 3. Operational detail: administrator/t1_programmer. Now built from the
--    private core (not the buyer/admin-only commercial_detail RPC) and,
--    for t1_programmer, nulls out price_per_kg / reference_amount per item
--    and reference_total at the order level. Coverage computation is
--    unchanged from the 7A.4/STAGE7-8-UI-FIX version.
-- ---------------------------------------------------------------------------
create or replace function public.purchase_order_operational_detail(p_purchase_order_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_commercial jsonb;
  v_order_id uuid;
  v_coverage jsonb;
  v_items_redacted jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'purchase_order.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'purchase_order.forbidden';
  end if;
  if p_purchase_order_id is null or pg_catalog.btrim(p_purchase_order_id) = ''
     or pg_catalog.btrim(p_purchase_order_id) !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_id';
  end if;
  begin
    v_order_id := pg_catalog.btrim(p_purchase_order_id)::uuid;
  exception when invalid_text_representation then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_id';
  end;

  v_commercial := public.purchase_order_commercial_detail_core(v_order_id);
  if v_commercial is null then
    raise exception using errcode = 'P0001', message = 'purchase_order.no_result';
  end if;

  select v_commercial || pg_catalog.jsonb_build_object(
      'farm_id', farm_id, 'farm_code', farm_code_snapshot, 'farm_name', farm_name_snapshot, 'farm_zone', farm_zone_snapshot,
      'carrier_id', carrier_id, 'carrier_code', carrier_code_snapshot, 'carrier_name', carrier_name_snapshot,
      'destination', destination, 'synced_commercial_version', synced_commercial_version,
      'synchronized_at', synchronized_at, 'synchronized_by', synchronized_by, 'cancelled_by', cancelled_by
    ) into v_result
    from public.purchase_orders where id = v_order_id;

  if v_result is null then
    raise exception using errcode = 'P0001', message = 'purchase_order.no_result';
  end if;

  with coverage as (
    select rl.purchase_order_item_id,
           pg_catalog.sum(case when r.departed_farm_at is not null then rl.actual_crates else rl.assigned_crates end) as effective_covered,
           pg_catalog.sum(case when r.departed_farm_at is not null then rl.assigned_crates else 0 end) as confirmed_assigned,
           pg_catalog.sum(case when r.departed_farm_at is not null then rl.actual_crates else 0 end) as confirmed_actual
      from public.route_lines rl
      join public.routes r on r.id = rl.route_id
     where r.purchase_order_id = v_order_id
       and r.status not in ('cancelled', 'annulled')
     group by rl.purchase_order_item_id
  ),
  per_item as (
    select poi.id as purchase_order_item_id, poi.crates as ordered_crates,
           coalesce(c.effective_covered, 0) as effective_covered_crates,
           greatest(poi.crates - coalesce(c.effective_covered, 0), 0) as pending_effective_crates,
           coalesce(c.confirmed_assigned, 0) as confirmed_assigned_crates,
           coalesce(c.confirmed_actual, 0) as confirmed_actual_crates,
           coalesce(c.confirmed_actual, 0) - coalesce(c.confirmed_assigned, 0) as collection_variance_crates
      from public.purchase_order_items poi
      left join coverage c on c.purchase_order_item_id = poi.id
     where poi.purchase_order_id = v_order_id
  )
  select pg_catalog.jsonb_build_object(
      'item_coverage', coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'purchase_order_item_id', purchase_order_item_id, 'ordered_crates', ordered_crates,
          'effective_covered_crates', effective_covered_crates, 'pending_effective_crates', pending_effective_crates,
          'confirmed_assigned_crates', confirmed_assigned_crates, 'confirmed_actual_crates', confirmed_actual_crates,
          'collection_variance_crates', collection_variance_crates
        ) order by purchase_order_item_id), '[]'::jsonb),
      'effective_covered_crates_total', coalesce(pg_catalog.sum(effective_covered_crates), 0),
      'pending_effective_crates_total', coalesce(pg_catalog.sum(pending_effective_crates), 0),
      'confirmed_assigned_crates_total', coalesce(pg_catalog.sum(confirmed_assigned_crates), 0),
      'confirmed_actual_crates_total', coalesce(pg_catalog.sum(confirmed_actual_crates), 0),
      'collection_variance_crates_total', coalesce(pg_catalog.sum(collection_variance_crates), 0)
    ) into v_coverage
    from per_item;

  v_result := v_result || v_coverage;

  if public.current_user_role() = 't1_programmer'::public.app_role then
    select coalesce(pg_catalog.jsonb_agg(
        (item.value || pg_catalog.jsonb_build_object('price_per_kg', null, 'reference_amount', null))
        order by (item.value ->> 'display_order')::integer
      ), '[]'::jsonb)
      into v_items_redacted
      from pg_catalog.jsonb_array_elements(v_result -> 'items') as item(value);
    v_result := v_result || pg_catalog.jsonb_build_object('items', v_items_redacted, 'reference_total', null);
  end if;

  return v_result;
end;
$$;

comment on function public.purchase_order_operational_detail(text) is
  'Operational (Administrator/T1) Purchase Order detail: commercial + logistics fields, has_routes, effective coverage, and for t1_programmer only, price_per_kg/reference_amount/reference_total forced to null (never the real amount) so Programación T1 never receives monetary data even via direct RPC inspection.';

-- ---------------------------------------------------------------------------
-- 4. Buyer lock on the commercial write path: once any Route (any status,
--    including cancelled/annulled) exists for this Purchase Order, Buyer can
--    no longer save through update_purchase_order_commercial. Administrator
--    keeps full access. Checked immediately after the row is fetched
--    FOR UPDATE and the version/status checks pass, so a concurrent Route
--    creation that commits first is always seen (both create_route and this
--    function lock the same public.purchase_orders row).
-- ---------------------------------------------------------------------------
create or replace function public.update_purchase_order_commercial_internal(p_purchase_order_id uuid, p_expected_commercial_version integer, p_dispatch_date date, p_supplier_id uuid, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_order public.purchase_orders%rowtype; v_supplier public.suppliers%rowtype; v_product public.products%rowtype; v_item jsonb; v_item_id uuid; v_product_id uuid; v_existing public.purchase_order_items%rowtype; v_seen_ids uuid[] := '{}'::uuid[]; v_seen_products uuid[] := '{}'::uuid[]; v_seen_display integer[] := '{}'::integer[];
begin
  if auth.uid() is null then raise exception using errcode='P0001', message='purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,'buyer'::public.app_role) then raise exception using errcode='P0001', message='purchase_order.forbidden'; end if;
  if p_purchase_order_id is null or p_expected_commercial_version is null or p_expected_commercial_version < 1 then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end if;
  if p_dispatch_date is null then raise exception using errcode='P0001', message='purchase_order.invalid_dispatch_date'; end if;
  select * into v_order from public.purchase_orders where id=p_purchase_order_id for update; if not found then raise exception using errcode='P0001', message='purchase_order.no_result'; end if;
  if v_order.commercial_version <> p_expected_commercial_version then raise exception using errcode='P0001', message='purchase_order.commercial_version_conflict'; end if;
  if v_order.operational_status='completed' then raise exception using errcode='P0001', message='purchase_order.already_completed'; end if; if v_order.operational_status='cancelled' then raise exception using errcode='P0001', message='purchase_order.already_cancelled'; end if; if v_order.operational_status not in ('unrouted','scheduled','partial') then raise exception using errcode='P0001', message='purchase_order.invalid_operational_status'; end if;
  if public.current_user_role() = 'buyer'::public.app_role and exists (select 1 from public.routes rt where rt.purchase_order_id = v_order.id) then
    raise exception using errcode='P0001', message='purchase_order.locked_by_route_programming';
  end if;
  set constraints public.purchase_order_items_order_product_key, public.purchase_order_items_order_display_key deferred;
  if p_supplier_id = v_order.supplier_id then select * into v_supplier from public.suppliers where id=p_supplier_id; else select * into v_supplier from public.suppliers where id=p_supplier_id and is_active; end if; if not found then raise exception using errcode='P0001', message='purchase_order.invalid_supplier'; end if;
  perform * from public.validate_purchase_order_items(p_items);
  for v_item in select item from public.validate_purchase_order_items(p_items) loop
    v_product_id := (v_item->>'product_id')::uuid; v_item_id := case when v_item ? 'id' then (v_item->>'id')::uuid else null end;
    if v_product_id=any(v_seen_products) then raise exception using errcode='P0001', message='purchase_order.duplicate_product'; end if; if (v_item->>'display_order')::integer=any(v_seen_display) then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
    if v_item_id is not null then select * into v_existing from public.purchase_order_items where id=v_item_id and purchase_order_id=v_order.id; if not found then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end if; if v_item_id=any(v_seen_ids) then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if; else v_existing := null; end if;
    if v_existing.id is not null and v_existing.product_id=v_product_id then v_product.id:=v_existing.product_id; v_product.weight_min_kg:=v_existing.configured_min_weight_snapshot; v_product.weight_max_kg:=v_existing.configured_max_weight_snapshot; else select * into v_product from public.products where id=v_product_id; if not found then raise exception using errcode='P0001', message='purchase_order.invalid_product'; end if; if not v_product.is_active then raise exception using errcode='P0001', message='purchase_order.inactive_product'; end if; if v_product.weight_min_kg is null or v_product.weight_max_kg is null then raise exception using errcode='P0001', message='purchase_order.missing_product_weight_range'; end if; end if;
    if (v_item->>'requested_min_weight')::numeric <= 0 or (v_item->>'requested_max_weight')::numeric < (v_item->>'requested_min_weight')::numeric or (v_item->>'requested_min_weight')::numeric < v_product.weight_min_kg or (v_item->>'requested_max_weight')::numeric > v_product.weight_max_kg then raise exception using errcode='P0001', message='purchase_order.requested_weight_out_of_range'; end if;
    if (v_item->>'price_per_kg')::numeric <= 0 then raise exception using errcode='P0001', message='purchase_order.invalid_price_per_kg'; end if;
    if pg_catalog.round((v_item->>'crates')::numeric * (v_item->>'birds_per_crate')::numeric * (v_item->>'requested_min_weight')::numeric * (v_item->>'price_per_kg')::numeric, 2) >= 10000000000000000::numeric then raise exception using errcode='P0001', message='purchase_order.invalid_price_per_kg'; end if;
    v_seen_products:=array_append(v_seen_products,v_product_id); v_seen_display:=array_append(v_seen_display,(v_item->>'display_order')::integer); if v_item_id is not null then v_seen_ids:=array_append(v_seen_ids,v_item_id); end if;
  end loop;
  if p_dispatch_date=v_order.dispatch_date and p_supplier_id=v_order.supplier_id
    and (select pg_catalog.count(*) from public.purchase_order_items where purchase_order_id=v_order.id)=pg_catalog.jsonb_array_length(p_items)
    and not exists (
      select 1
      from public.validate_purchase_order_items(p_items) as candidate
      left join public.purchase_order_items as existing_item
        on existing_item.id=case when candidate.item ? 'id' then (candidate.item->>'id')::uuid else null end
       and existing_item.purchase_order_id=v_order.id
      where not (candidate.item ? 'id')
        or existing_item.id is null
        or existing_item.product_id is distinct from (candidate.item->>'product_id')::uuid
        or existing_item.crates is distinct from (candidate.item->>'crates')::integer
        or existing_item.birds_per_crate is distinct from (candidate.item->>'birds_per_crate')::smallint
        or existing_item.requested_min_weight is distinct from (candidate.item->>'requested_min_weight')::numeric
        or existing_item.requested_max_weight is distinct from (candidate.item->>'requested_max_weight')::numeric
        or existing_item.price_per_kg is distinct from (candidate.item->>'price_per_kg')::numeric
        or existing_item.display_order is distinct from (candidate.item->>'display_order')::integer
    ) then
    return public.purchase_order_commercial_detail(v_order.id::text);
  end if;
  update public.purchase_orders set dispatch_date=p_dispatch_date,supplier_id=v_supplier.id,supplier_code_snapshot=case when v_supplier.id=v_order.supplier_id then v_order.supplier_code_snapshot else v_supplier.code end,supplier_name_snapshot=case when v_supplier.id=v_order.supplier_id then v_order.supplier_name_snapshot else v_supplier.name end,farm_id=case when v_supplier.id<>v_order.supplier_id and farm_id is not null and not exists(select 1 from public.farms where id=farm_id and supplier_id=v_supplier.id) then null else farm_id end,farm_code_snapshot=case when v_supplier.id<>v_order.supplier_id and farm_id is not null and not exists(select 1 from public.farms where id=farm_id and supplier_id=v_supplier.id) then null else farm_code_snapshot end,farm_name_snapshot=case when v_supplier.id<>v_order.supplier_id and farm_id is not null and not exists(select 1 from public.farms where id=farm_id and supplier_id=v_supplier.id) then null else farm_name_snapshot end,farm_zone_snapshot=case when v_supplier.id<>v_order.supplier_id and farm_id is not null and not exists(select 1 from public.farms where id=farm_id and supplier_id=v_supplier.id) then null else farm_zone_snapshot end,commercial_version=commercial_version+1 where id=v_order.id;
  delete from public.purchase_order_items where purchase_order_id=v_order.id and not (id=any(v_seen_ids));
  for v_item in select item from public.validate_purchase_order_items(p_items) loop
    v_item_id:=case when v_item ? 'id' then (v_item->>'id')::uuid else null end; v_product_id:=(v_item->>'product_id')::uuid;
    if v_item_id is null then select * into v_product from public.products where id=v_product_id and is_active; if not found then raise exception using errcode='P0001', message='purchase_order.inactive_product'; end if; insert into public.purchase_order_items(purchase_order_id,product_id,product_code_snapshot,product_name_snapshot,configured_min_weight_snapshot,configured_max_weight_snapshot,crates,birds_per_crate,requested_min_weight,requested_max_weight,price_per_kg,display_order) values(v_order.id,v_product.id,v_product.code,v_product.name,v_product.weight_min_kg,v_product.weight_max_kg,(v_item->>'crates')::integer,(v_item->>'birds_per_crate')::smallint,(v_item->>'requested_min_weight')::numeric,(v_item->>'requested_max_weight')::numeric,(v_item->>'price_per_kg')::numeric,(v_item->>'display_order')::integer); else select * into v_existing from public.purchase_order_items where id=v_item_id; if v_existing.product_id=v_product_id then update public.purchase_order_items set crates=(v_item->>'crates')::integer,birds_per_crate=(v_item->>'birds_per_crate')::smallint,requested_min_weight=(v_item->>'requested_min_weight')::numeric,requested_max_weight=(v_item->>'requested_max_weight')::numeric,price_per_kg=(v_item->>'price_per_kg')::numeric,display_order=(v_item->>'display_order')::integer where id=v_item_id; else select * into v_product from public.products where id=v_product_id and is_active; if not found then raise exception using errcode='P0001', message='purchase_order.inactive_product'; end if; update public.purchase_order_items set product_id=v_product.id,product_code_snapshot=v_product.code,product_name_snapshot=v_product.name,configured_min_weight_snapshot=v_product.weight_min_kg,configured_max_weight_snapshot=v_product.weight_max_kg,crates=(v_item->>'crates')::integer,birds_per_crate=(v_item->>'birds_per_crate')::smallint,requested_min_weight=(v_item->>'requested_min_weight')::numeric,requested_max_weight=(v_item->>'requested_max_weight')::numeric,price_per_kg=(v_item->>'price_per_kg')::numeric,display_order=(v_item->>'display_order')::integer where id=v_item_id; end if; end if;
  end loop;
  return public.purchase_order_commercial_detail(v_order.id::text);
end;
$$;

comment on function public.update_purchase_order_commercial_internal(uuid,integer,date,uuid,jsonb) is
  'Commercial write RPC internal. Rejects every Buyer mutation, including a no-op save, once any Route (any status, existence-based via public.routes.purchase_order_id) has ever been created for the order (purchase_order.locked_by_route_programming). Administrator is never subject to this lock. The row is FOR UPDATE-locked before the check, so a Route created concurrently by T1/Admin while a Buyer form was already open is still caught.';

-- ---------------------------------------------------------------------------
-- 5. Route detail: administrator/t1_programmer. price_per_kg_snapshot is
--    nulled out per line for t1_programmer; price_category is left as-is
--    (T1 already sets it operationally in create_route/AssignRouteModal, it
--    is not a monetary amount).
-- ---------------------------------------------------------------------------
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

comment on function public.route_detail(jsonb) is
  'Read-only single-Route detail for Administrator/T1: full header, all route_lines, all route_events; no writes, no locks. price_per_kg_snapshot is forced to null per line for t1_programmer; price_category (an operational selector T1 already sets, not a monetary amount) is left intact.';

commit;
