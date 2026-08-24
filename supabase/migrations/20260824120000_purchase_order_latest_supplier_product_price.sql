-- =============================================================================
-- Migration: purchase_order_latest_supplier_product_price
--
-- Adds a minimal, read-only RPC so the "Nuevo pedido de compra" form can
-- suggest the last price_per_kg negotiated with a given supplier for a given
-- product, without granting Buyer any new table-level read surface: Buyer has
-- no direct SELECT on purchase_orders/purchase_order_items (see
-- purchase_orders_operational_select / purchase_order_items_operational_select
-- in purchase_orders_foundation, which only allow administrator/t1_programmer)
-- and Buyer-facing reads have always gone through SECURITY DEFINER RPCs.
--
-- Role gate matches purchase_order_commercial_detail/_list exactly
-- (administrator/buyer only). t1_programmer and driver must never receive
-- real price_per_kg data, even indirectly, per the T1 financial isolation
-- rule introduced in purchase_order_route_lock_and_t1_financial_isolation.
--
-- "Latest" is chronological (purchase_orders.created_at, an immutable,
-- trigger-managed audit column - see tg_purchase_orders_audit_immutable,
-- which pins new.created_at := old.created_at on every UPDATE), never the
-- highest price_per_kg.
-- =============================================================================

begin;

create function public.purchase_order_latest_supplier_product_price(p_supplier_id uuid, p_product_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare v_result jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'purchase_order.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 'buyer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'purchase_order.forbidden';
  end if;
  if p_supplier_id is null or p_product_id is null then
    return null;
  end if;

  select pg_catalog.jsonb_build_object(
      'supplier_id', po.supplier_id,
      'product_id', poi.product_id,
      'last_price_per_kg', poi.price_per_kg,
      'source_purchase_order_id', po.id,
      'source_purchase_order_code', po.code,
      'source_date', po.created_at
    ) into v_result
    from public.purchase_order_items poi
    join public.purchase_orders po on po.id = poi.purchase_order_id
   where po.supplier_id = p_supplier_id
     and poi.product_id = p_product_id
     -- price_per_kg is NOT NULL and > 0 by table constraint already; kept
     -- explicit so the intent ("ignore null/invalid prices") is visible here
     -- too and this still holds if that constraint is ever relaxed.
     and poi.price_per_kg is not null
     and poi.price_per_kg > 0
   order by po.created_at desc, poi.created_at desc, poi.id desc
   limit 1;

  return v_result;
end;
$$;

alter function public.purchase_order_latest_supplier_product_price(uuid, uuid) owner to postgres;

comment on function public.purchase_order_latest_supplier_product_price(uuid, uuid) is
  'Read-only reference price for the "Nuevo pedido de compra" form: price_per_kg of the chronologically most recent purchase_order_items row (ordered by purchase_orders.created_at) for a given supplier_id + product_id. Administrator/Buyer only, matching purchase_order_commercial_detail/_list. Returns null (not an error) when supplier_id/product_id is null or there is no matching history. Reference only - the frontend must keep the field editable and must never treat this as a validation rule.';

revoke execute on function public.purchase_order_latest_supplier_product_price(uuid, uuid) from public, anon, authenticated, service_role;
grant execute on function public.purchase_order_latest_supplier_product_price(uuid, uuid) to authenticated;

commit;
