begin;

-- Historical metadata remediation only. This intentionally does not invoke the
-- commercial update path, so versions, status, routes and item data remain untouched.
create function public.assign_purchase_order_purchasing_company(p_payload jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_order_id uuid;
  v_company_id uuid;
  v_order public.purchase_orders%rowtype;
  v_company public.purchasing_companies%rowtype;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'purchase_order.unauthenticated';
  end if;
  if not public.is_active_user()
    or public.current_user_role() not in ('administrator'::public.app_role, 'buyer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'purchase_order.forbidden';
  end if;

  perform public.assert_purchase_order_payload(
    p_payload,
    array['purchase_order_id', 'purchasing_company_id']::text[],
    array['purchase_order_id', 'purchasing_company_id']::text[]
  );
  if pg_catalog.jsonb_typeof(p_payload->'purchase_order_id') <> 'string' then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_id';
  end if;
  if pg_catalog.jsonb_typeof(p_payload->'purchasing_company_id') <> 'string' then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_purchasing_company';
  end if;
  v_order_id := public.parse_purchase_order_uuid(
    p_payload->>'purchase_order_id', 'purchase_order.invalid_id'
  );
  v_company_id := public.parse_purchase_order_uuid(
    p_payload->>'purchasing_company_id', 'purchase_order.invalid_purchasing_company'
  );

  select * into v_order from public.purchase_orders where id = v_order_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'purchase_order.no_result';
  end if;
  if v_order.purchasing_company_id is not null then
    raise exception using errcode = 'P0001', message = 'purchase_order.purchasing_company_already_assigned';
  end if;

  select * into v_company from public.purchasing_companies
    where id = v_company_id and is_active;
  if not found then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_purchasing_company';
  end if;

  update public.purchase_orders
  set purchasing_company_id = v_company.id,
      purchasing_company_code_snapshot = v_company.code,
      purchasing_company_name_snapshot = v_company.name
  where id = v_order.id;

  return public.purchase_order_commercial_detail_core(v_order.id);
end;
$$;

alter function public.assign_purchase_order_purchasing_company(jsonb) owner to postgres;
revoke execute on function public.assign_purchase_order_purchasing_company(jsonb)
  from public, anon, service_role;
grant execute on function public.assign_purchase_order_purchasing_company(jsonb) to authenticated;

comment on function public.assign_purchase_order_purchasing_company(jsonb) is
  'One-way historical purchasing-company snapshot assignment; does not alter commercial or operational state.';

commit;
