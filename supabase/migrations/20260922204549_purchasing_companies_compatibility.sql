-- =============================================================================
-- Migration: purchasing_companies_compatibility
--
-- Phase A: catalog-backed purchasing-company snapshots for Purchase Orders.
-- Existing Purchase Orders deliberately retain NULLs; the create path accepts
-- the absent field temporarily so the pre-deployment frontend remains valid.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Purchasing-company catalog. There are intentionally no application CRUD
--    privileges or RLS mutation policies in this phase.
-- -----------------------------------------------------------------------------
create table public.purchasing_companies (
  id uuid primary key default gen_random_uuid(),
  code text not null default '',
  name text not null,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid references public.profiles(id) on delete set null,
  updated_by uuid references public.profiles(id) on delete set null,
  constraint purchasing_companies_code_key unique (code),
  constraint purchasing_companies_code_format check (
    code ~ '^PCO-[0-9]{3,}$' and code !~ '^PCO-0+$'
  ),
  constraint purchasing_companies_name_not_blank check (
    pg_catalog.char_length(pg_catalog.btrim(name)) between 1 and 160
  )
);

alter table public.purchasing_companies owner to postgres;

create unique index purchasing_companies_name_normalized_key
  on public.purchasing_companies (pg_catalog.lower(pg_catalog.btrim(name)));
create index purchasing_companies_active_idx
  on public.purchasing_companies (is_active);

create sequence public.purchasing_company_code_seq
  as bigint start with 1 increment by 1 minvalue 1 no cycle;
alter sequence public.purchasing_company_code_seq owner to postgres;

create function public.tg_purchasing_companies_assign_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare v_next bigint;
begin
  loop
    begin
      v_next := pg_catalog.nextval('public.purchasing_company_code_seq'::regclass);
    exception when sequence_generator_limit_exceeded then
      raise exception using errcode = '2200H', message = 'purchasing_company.code_sequence_exhausted';
    end;
    new.code := 'PCO-' || pg_catalog.lpad(v_next::text, 3, '0');
    exit when not exists (
      select 1 from public.purchasing_companies c where c.code = new.code
    );
  end loop;
  return new;
end;
$$;

create function public.tg_purchasing_companies_audit_immutable()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare v_actor uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.created_by := v_actor;
    new.updated_by := v_actor;
  else
    new.id := old.id;
    new.code := old.code;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := v_actor;
  end if;
  return new;
end;
$$;

alter function public.tg_purchasing_companies_assign_code() owner to postgres;
alter function public.tg_purchasing_companies_audit_immutable() owner to postgres;

create trigger purchasing_companies_assign_code
  before insert on public.purchasing_companies
  for each row execute function public.tg_purchasing_companies_assign_code();
create trigger purchasing_companies_audit_immutable
  before insert or update on public.purchasing_companies
  for each row execute function public.tg_purchasing_companies_audit_immutable();

alter table public.purchasing_companies enable row level security;
create policy purchasing_companies_select_authorized_roles
  on public.purchasing_companies
  for select to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      'buyer'::public.app_role,
      't1_programmer'::public.app_role
    )
  );

revoke all on table public.purchasing_companies from public, anon, authenticated, service_role;
grant select on table public.purchasing_companies to authenticated;
revoke all on sequence public.purchasing_company_code_seq from public, anon, authenticated, service_role;
revoke execute on function public.tg_purchasing_companies_assign_code() from public, anon, authenticated, service_role;
revoke execute on function public.tg_purchasing_companies_audit_immutable() from public, anon, authenticated, service_role;

-- Sequential statements make the server-generated codes deterministically
-- PCO-001 through PCO-006; the next sequence value is therefore PCO-007.
insert into public.purchasing_companies (name) values ('DIST. EKA');
insert into public.purchasing_companies (name) values ('Carlos Andres Pareces Merino');
insert into public.purchasing_companies (name) values ('R&R Corporación');
insert into public.purchasing_companies (name) values ('E&K Transporta SAC');
insert into public.purchasing_companies (name) values ('Avícola Oasis');
insert into public.purchasing_companies (name) values ('Sagrada Atalaya');

-- -----------------------------------------------------------------------------
-- 2. Nullable snapshot tuple: legacy Purchase Orders intentionally remain NULL.
-- -----------------------------------------------------------------------------
alter table public.purchase_orders
  add column purchasing_company_id uuid,
  add column purchasing_company_code_snapshot text,
  add column purchasing_company_name_snapshot text,
  add constraint purchase_orders_purchasing_company_id_fkey
    foreign key (purchasing_company_id)
    references public.purchasing_companies(id)
    on update restrict on delete restrict,
  add constraint purchase_orders_purchasing_company_snapshots_check check (
    (purchasing_company_id is null
      and purchasing_company_code_snapshot is null
      and purchasing_company_name_snapshot is null)
    or
    (purchasing_company_id is not null
      and purchasing_company_code_snapshot is not null
      and purchasing_company_name_snapshot is not null
      and pg_catalog.char_length(purchasing_company_code_snapshot) between 1 and 64
      and pg_catalog.char_length(purchasing_company_name_snapshot) between 1 and 160)
  );
create index purchase_orders_purchasing_company_id_idx
  on public.purchase_orders (purchasing_company_id);

-- -----------------------------------------------------------------------------
-- 3. All read projections derive their purchasing-company fields from this
--    private core. List and operational wrappers already derive from it.
-- -----------------------------------------------------------------------------
create or replace function public.purchase_order_commercial_detail_core(p_order_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare v_result jsonb;
begin
  select pg_catalog.jsonb_build_object(
      'id', o.id, 'code', o.code, 'dispatch_date', o.dispatch_date,
      'supplier_id', o.supplier_id, 'supplier_code', o.supplier_code_snapshot,
      'supplier_name', o.supplier_name_snapshot,
      'purchasing_company_id', o.purchasing_company_id,
      'purchasing_company_code', o.purchasing_company_code_snapshot,
      'purchasing_company_name', o.purchasing_company_name_snapshot,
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
revoke execute on function public.purchase_order_commercial_detail_core(uuid) from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. Create accepts an optional catalog id only; code/name snapshots are never
--    client inputs. The five-argument helper supersedes the old private helper.
-- -----------------------------------------------------------------------------
create function public.create_purchase_order_commercial_internal(
  p_dispatch_date date,
  p_supplier_id uuid,
  p_currency_code char(3),
  p_items jsonb,
  p_purchasing_company_id uuid
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_supplier public.suppliers%rowtype;
  v_company public.purchasing_companies%rowtype;
  v_product public.products%rowtype;
  v_item jsonb;
  v_order_id uuid;
  v_product_id uuid;
  v_seen_products uuid[] := '{}'::uuid[];
  v_seen_display integer[] := '{}'::integer[];
begin
  if auth.uid() is null then raise exception using errcode='P0001', message='purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,'buyer'::public.app_role) then raise exception using errcode='P0001', message='purchase_order.forbidden'; end if;
  if p_dispatch_date is null then raise exception using errcode='P0001', message='purchase_order.invalid_dispatch_date'; end if;
  if p_currency_code is distinct from 'PEN'::char(3) then raise exception using errcode='P0001', message='purchase_order.invalid_currency'; end if;
  select * into v_supplier from public.suppliers where id=p_supplier_id and is_active;
  if not found then raise exception using errcode='P0001', message='purchase_order.invalid_supplier'; end if;
  if p_purchasing_company_id is not null then
    select * into v_company from public.purchasing_companies where id=p_purchasing_company_id and is_active;
    if not found then raise exception using errcode='P0001', message='purchase_order.invalid_purchasing_company'; end if;
  end if;
  perform * from public.validate_purchase_order_items(p_items);
  for v_item in select item from public.validate_purchase_order_items(p_items) loop
    v_product_id := (v_item->>'product_id')::uuid;
    if v_product_id = any(v_seen_products) then raise exception using errcode='P0001', message='purchase_order.duplicate_product'; end if;
    if (v_item->>'display_order')::integer = any(v_seen_display) then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
    select * into v_product from public.products where id=v_product_id;
    if not found then raise exception using errcode='P0001', message='purchase_order.invalid_product'; end if;
    if not v_product.is_active then raise exception using errcode='P0001', message='purchase_order.inactive_product'; end if;
    if v_product.weight_min_kg is null or v_product.weight_max_kg is null then raise exception using errcode='P0001', message='purchase_order.missing_product_weight_range'; end if;
    if (v_item->>'requested_min_weight')::numeric <= 0 or (v_item->>'requested_max_weight')::numeric < (v_item->>'requested_min_weight')::numeric or (v_item->>'requested_min_weight')::numeric < v_product.weight_min_kg or (v_item->>'requested_max_weight')::numeric > v_product.weight_max_kg then raise exception using errcode='P0001', message='purchase_order.requested_weight_out_of_range'; end if;
    if (v_item->>'price_per_kg')::numeric <= 0 then raise exception using errcode='P0001', message='purchase_order.invalid_price_per_kg'; end if;
    if pg_catalog.round((v_item->>'crates')::numeric * (v_item->>'birds_per_crate')::numeric * (v_item->>'requested_min_weight')::numeric * (v_item->>'price_per_kg')::numeric, 2) >= 10000000000000000::numeric then raise exception using errcode='P0001', message='purchase_order.invalid_price_per_kg'; end if;
    v_seen_products := pg_catalog.array_append(v_seen_products,v_product_id);
    v_seen_display := pg_catalog.array_append(v_seen_display,(v_item->>'display_order')::integer);
  end loop;
  insert into public.purchase_orders(
    dispatch_date, supplier_id, supplier_code_snapshot, supplier_name_snapshot,
    purchasing_company_id, purchasing_company_code_snapshot, purchasing_company_name_snapshot, currency_code
  ) values (
    p_dispatch_date, v_supplier.id, v_supplier.code, v_supplier.name,
    v_company.id, v_company.code, v_company.name, 'PEN'
  ) returning id into v_order_id;
  for v_item in select item from public.validate_purchase_order_items(p_items) loop
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid and is_active;
    if not found then raise exception using errcode='P0001', message='purchase_order.inactive_product'; end if;
    insert into public.purchase_order_items(purchase_order_id,product_id,product_code_snapshot,product_name_snapshot,configured_min_weight_snapshot,configured_max_weight_snapshot,crates,birds_per_crate,requested_min_weight,requested_max_weight,price_per_kg,display_order)
    values(v_order_id,v_product.id,v_product.code,v_product.name,v_product.weight_min_kg,v_product.weight_max_kg,(v_item->>'crates')::integer,(v_item->>'birds_per_crate')::smallint,(v_item->>'requested_min_weight')::numeric,(v_item->>'requested_max_weight')::numeric,(v_item->>'price_per_kg')::numeric,(v_item->>'display_order')::integer);
  end loop;
  return public.purchase_order_commercial_detail(v_order_id::text);
end;
$$;
alter function public.create_purchase_order_commercial_internal(date,uuid,char,jsonb,uuid) owner to postgres;
revoke execute on function public.create_purchase_order_commercial_internal(date,uuid,char,jsonb,uuid) from public, anon, authenticated, service_role;

create or replace function public.create_purchase_order_commercial(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_date date; v_supplier uuid; v_company uuid;
begin
  perform public.assert_purchase_order_payload(
    p_payload,
    array['dispatch_date','supplier_id','currency_code','items','purchasing_company_id']::text[],
    array['dispatch_date','supplier_id','currency_code','items']::text[]
  );
  if pg_catalog.jsonb_typeof(p_payload->'dispatch_date')<>'string' then raise exception using errcode='P0001', message='purchase_order.invalid_dispatch_date'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'supplier_id')<>'string' then raise exception using errcode='P0001', message='purchase_order.invalid_supplier'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'currency_code')<>'string' or p_payload->>'currency_code'<>'PEN' then raise exception using errcode='P0001', message='purchase_order.invalid_currency'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'items')<>'array' then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
  if p_payload ? 'purchasing_company_id' then
    if pg_catalog.jsonb_typeof(p_payload->'purchasing_company_id')<>'string' then raise exception using errcode='P0001', message='purchase_order.invalid_purchasing_company'; end if;
    v_company := public.parse_purchase_order_uuid(p_payload->>'purchasing_company_id','purchase_order.invalid_purchasing_company');
  end if;
  v_date := public.parse_purchase_order_date(p_payload->>'dispatch_date');
  v_supplier := public.parse_purchase_order_uuid(p_payload->>'supplier_id','purchase_order.invalid_supplier');
  return public.create_purchase_order_commercial_internal(v_date,v_supplier,'PEN',p_payload->'items',v_company);
end;
$$;
alter function public.create_purchase_order_commercial(jsonb) owner to postgres;
revoke execute on function public.create_purchase_order_commercial(jsonb) from public, anon, service_role;
grant execute on function public.create_purchase_order_commercial(jsonb) to authenticated;

-- No wrapper uses the legacy helper after this point; remove it so there is a
-- single private create path and no bypass of purchasing-company snapshots.
drop function public.create_purchase_order_commercial_internal(date,uuid,char,jsonb);

commit;
