-- =============================================================================
-- Migration: purchase_orders_foundation
--
-- Cloud foundation only. Routes, synchronization, scheduled/partial/completed
-- transitions and cancellation coordinated with routes deliberately remain for
-- the future bridge migration.
-- =============================================================================

begin;

create sequence public.purchase_order_code_seq
  as bigint start with 1 increment by 1 minvalue 1 no cycle owned by none;
alter sequence public.purchase_order_code_seq owner to postgres;

create table public.purchase_orders (
  id uuid not null default gen_random_uuid(),
  code text not null default '',
  dispatch_date date not null,
  supplier_id uuid not null,
  supplier_code_snapshot text not null,
  supplier_name_snapshot text not null,
  farm_id uuid,
  farm_code_snapshot text,
  farm_name_snapshot text,
  farm_zone_snapshot text,
  carrier_id uuid,
  carrier_code_snapshot text,
  carrier_name_snapshot text,
  destination text,
  currency_code char(3) not null default 'PEN',
  operational_status text not null default 'unrouted',
  commercial_version integer not null default 1,
  synced_commercial_version integer not null default 0,
  synchronized_at timestamptz,
  synchronized_by uuid,
  cancelled_at timestamptz,
  cancelled_by uuid,
  cancellation_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  created_by uuid,
  updated_by uuid,
  constraint purchase_orders_pkey primary key (id),
  constraint purchase_orders_code_key unique (code),
  constraint purchase_orders_supplier_id_fkey foreign key (supplier_id)
    references public.suppliers(id) on update restrict on delete restrict,
  constraint purchase_orders_farm_id_fkey foreign key (farm_id)
    references public.farms(id) on update restrict on delete restrict,
  constraint purchase_orders_carrier_id_fkey foreign key (carrier_id)
    references public.carriers(id) on update restrict on delete restrict,
  constraint purchase_orders_synchronized_by_fkey foreign key (synchronized_by)
    references public.profiles(id) on update restrict on delete restrict,
  constraint purchase_orders_cancelled_by_fkey foreign key (cancelled_by)
    references public.profiles(id) on update restrict on delete restrict,
  constraint purchase_orders_created_by_fkey foreign key (created_by)
    references public.profiles(id) on update restrict on delete set null,
  constraint purchase_orders_updated_by_fkey foreign key (updated_by)
    references public.profiles(id) on update restrict on delete set null,
  constraint purchase_orders_code_format check (code ~ '^PED-[0-9]{6,}$' and code !~ '^PED-0+$'),
  constraint purchase_orders_currency_pen check (currency_code = 'PEN'),
  constraint purchase_orders_status_check check (operational_status in ('unrouted', 'scheduled', 'partial', 'completed', 'cancelled')),
  constraint purchase_orders_commercial_version_check check (commercial_version >= 1),
  constraint purchase_orders_synced_version_check check (synced_commercial_version between 0 and commercial_version),
  constraint purchase_orders_destination_check check (destination is null or (destination = pg_catalog.btrim(destination) and pg_catalog.char_length(destination) between 1 and 240)),
  constraint purchase_orders_supplier_snapshots_check check (pg_catalog.char_length(supplier_code_snapshot) between 1 and 64 and pg_catalog.char_length(supplier_name_snapshot) between 1 and 160),
  constraint purchase_orders_farm_snapshots_check check ((farm_id is null and farm_code_snapshot is null and farm_name_snapshot is null and farm_zone_snapshot is null) or (farm_id is not null and pg_catalog.char_length(farm_code_snapshot) between 1 and 64 and pg_catalog.char_length(farm_name_snapshot) between 1 and 160 and pg_catalog.char_length(farm_zone_snapshot) between 1 and 120)),
  constraint purchase_orders_carrier_snapshots_check check ((carrier_id is null and carrier_code_snapshot is null and carrier_name_snapshot is null) or (carrier_id is not null and pg_catalog.char_length(carrier_code_snapshot) between 1 and 64 and pg_catalog.char_length(carrier_name_snapshot) between 1 and 160)),
  constraint purchase_orders_synchronization_check check ((synced_commercial_version = 0 and synchronized_at is null and synchronized_by is null) or (synced_commercial_version > 0 and synchronized_at is not null and synchronized_by is not null)),
  constraint purchase_orders_cancellation_check check ((operational_status = 'cancelled' and cancelled_at is not null and cancelled_by is not null and cancellation_reason = pg_catalog.btrim(cancellation_reason) and pg_catalog.char_length(cancellation_reason) between 1 and 500) or (operational_status <> 'cancelled' and cancelled_at is null and cancelled_by is null and cancellation_reason is null))
);

create table public.purchase_order_items (
  id uuid not null default gen_random_uuid(),
  purchase_order_id uuid not null,
  product_id uuid not null,
  product_code_snapshot text not null,
  product_name_snapshot text not null,
  configured_min_weight_snapshot numeric(7,3) not null,
  configured_max_weight_snapshot numeric(7,3) not null,
  crates integer not null,
  birds_per_crate smallint not null,
  requested_min_weight numeric(7,3) not null,
  requested_max_weight numeric(7,3) not null,
  price_per_kg numeric(14,4) not null,
  reference_amount numeric(18,2) generated always as (pg_catalog.round(crates::numeric * birds_per_crate::numeric * requested_min_weight * price_per_kg, 2)) stored,
  display_order integer not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint purchase_order_items_pkey primary key (id),
  constraint purchase_order_items_order_id_fkey foreign key (purchase_order_id) references public.purchase_orders(id) on update restrict on delete restrict,
  constraint purchase_order_items_product_id_fkey foreign key (product_id) references public.products(id) on update restrict on delete restrict,
  constraint purchase_order_items_order_product_key unique (purchase_order_id, product_id) deferrable initially immediate,
  constraint purchase_order_items_order_display_key unique (purchase_order_id, display_order) deferrable initially immediate,
  constraint purchase_order_items_product_snapshots_check check (pg_catalog.char_length(product_code_snapshot) between 1 and 64 and pg_catalog.char_length(product_name_snapshot) between 1 and 160),
  constraint purchase_order_items_configured_weight_check check (configured_min_weight_snapshot > 0 and configured_max_weight_snapshot >= configured_min_weight_snapshot),
  constraint purchase_order_items_crates_check check (crates > 0),
  constraint purchase_order_items_birds_check check (birds_per_crate between 1 and 15),
  constraint purchase_order_items_requested_weight_check check (requested_min_weight > 0 and requested_max_weight >= requested_min_weight and requested_min_weight >= configured_min_weight_snapshot and requested_max_weight <= configured_max_weight_snapshot),
  constraint purchase_order_items_price_check check (price_per_kg > 0),
  constraint purchase_order_items_reference_amount_range_check check (pg_catalog.round(crates::numeric * birds_per_crate::numeric * requested_min_weight * price_per_kg, 2) < 10000000000000000::numeric),
  constraint purchase_order_items_display_order_check check (display_order >= 0)
);

alter table public.purchase_orders owner to postgres;
alter table public.purchase_order_items owner to postgres;

create index purchase_orders_dispatch_date_idx on public.purchase_orders(dispatch_date);
create index purchase_orders_supplier_id_idx on public.purchase_orders(supplier_id);
create index purchase_orders_farm_id_idx on public.purchase_orders(farm_id);
create index purchase_orders_carrier_id_idx on public.purchase_orders(carrier_id);
create index purchase_orders_operational_status_idx on public.purchase_orders(operational_status);
create index purchase_order_items_purchase_order_id_idx on public.purchase_order_items(purchase_order_id);
create index purchase_order_items_product_id_idx on public.purchase_order_items(product_id);

create function public.tg_purchase_orders_assign_code()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_next bigint;
begin
  loop
    begin
      v_next := pg_catalog.nextval('public.purchase_order_code_seq'::regclass);
    exception when sequence_generator_limit_exceeded then
      raise exception using errcode = '2200H', message = 'purchase_order.code_sequence_exhausted';
    end;
    new.code := 'PED-' || pg_catalog.lpad(v_next::text, 6, '0');
    exit when not exists (select 1 from public.purchase_orders as existing_order where existing_order.code = new.code);
  end loop;
  return new;
end;
$$;

create function public.tg_purchase_orders_audit_immutable()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare v_actor uuid := auth.uid();
begin
  new.destination := nullif(pg_catalog.btrim(new.destination), '');
  if tg_op = 'INSERT' then
    new.created_at := now(); new.updated_at := now(); new.created_by := v_actor; new.updated_by := v_actor;
  else
    new.id := old.id; new.code := old.code; new.created_at := old.created_at; new.created_by := old.created_by;
    new.updated_at := now(); new.updated_by := v_actor;
  end if;
  return new;
end;
$$;

create function public.tg_purchase_order_items_audit()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'INSERT' then new.created_at := now(); else new.id := old.id; new.purchase_order_id := old.purchase_order_id; new.created_at := old.created_at; end if;
  new.updated_at := now(); return new;
end;
$$;

alter function public.tg_purchase_orders_assign_code() owner to postgres;
alter function public.tg_purchase_orders_audit_immutable() owner to postgres;
alter function public.tg_purchase_order_items_audit() owner to postgres;

-- BEFORE triggers execute alphabetically: assign_code then audit_immutable.
create trigger purchase_orders_assign_code before insert on public.purchase_orders for each row execute function public.tg_purchase_orders_assign_code();
create trigger purchase_orders_audit_immutable before insert or update on public.purchase_orders for each row execute function public.tg_purchase_orders_audit_immutable();
create trigger purchase_order_items_audit before insert or update on public.purchase_order_items for each row execute function public.tg_purchase_order_items_audit();

-- A shared, non-public validator keeps JSON parsing and domain errors inside
-- PostgreSQL. It only validates; callers resolve authoritative snapshots.
create function public.validate_purchase_order_items(p_items jsonb)
returns table(item jsonb, ordinal integer)
language plpgsql security definer set search_path = '' as $$
declare v_item jsonb; v_ordinal integer; v_key text;
begin
  if p_items is null or pg_catalog.jsonb_typeof(p_items) <> 'array' then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
  if pg_catalog.jsonb_array_length(p_items) = 0 then raise exception using errcode='P0001', message='purchase_order.empty_items'; end if;
  for v_item, v_ordinal in select value, ordinality::integer from pg_catalog.jsonb_array_elements(p_items) with ordinality loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object' then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
    for v_key in select key from pg_catalog.jsonb_object_keys(v_item) as key loop
      if v_key not in ('id','product_id','crates','birds_per_crate','requested_min_weight','requested_max_weight','price_per_kg','display_order') then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
    end loop;
    if not (v_item ? 'product_id' and v_item ? 'crates' and v_item ? 'birds_per_crate' and v_item ? 'requested_min_weight' and v_item ? 'requested_max_weight' and v_item ? 'price_per_kg' and v_item ? 'display_order') then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
    if pg_catalog.jsonb_typeof(v_item->'product_id') <> 'string' or (v_item ? 'id' and pg_catalog.jsonb_typeof(v_item->'id') <> 'string') then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end if;
    if pg_catalog.jsonb_typeof(v_item->'crates') <> 'number' or pg_catalog.jsonb_typeof(v_item->'birds_per_crate') <> 'number' or pg_catalog.jsonb_typeof(v_item->'requested_min_weight') <> 'number' or pg_catalog.jsonb_typeof(v_item->'requested_max_weight') <> 'number' or pg_catalog.jsonb_typeof(v_item->'price_per_kg') <> 'number' or pg_catalog.jsonb_typeof(v_item->'display_order') <> 'number' then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
    if (v_item->>'product_id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='purchase_order.invalid_product'; end if;
    if v_item ? 'id' and (v_item->>'id') !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end if;
    if (v_item->>'crates') !~ '^[1-9][0-9]{0,8}$' then raise exception using errcode='P0001', message='purchase_order.invalid_crates'; end if;
    if (v_item->>'birds_per_crate') !~ '^(?:[1-9]|1[0-5])$' then raise exception using errcode='P0001', message='purchase_order.invalid_birds_per_crate'; end if;
    if (v_item->>'display_order') !~ '^(?:0|[1-9][0-9]{0,8})$' then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
    if (v_item->>'requested_min_weight') !~ '^[0-9]{1,4}(?:\.[0-9]{1,3})?$' or (v_item->>'requested_max_weight') !~ '^[0-9]{1,4}(?:\.[0-9]{1,3})?$' then raise exception using errcode='P0001', message='purchase_order.invalid_requested_weight'; end if;
    if (v_item->>'price_per_kg') !~ '^[0-9]{1,10}(?:\.[0-9]{1,4})?$' then raise exception using errcode='P0001', message='purchase_order.invalid_price_per_kg'; end if;
    item := v_item; ordinal := v_ordinal; return next;
  end loop;
end;
$$;

create function public.purchase_order_commercial_detail(p_purchase_order_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb; v_order_id uuid;
begin
  if auth.uid() is null then raise exception using errcode='P0001', message='purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,'buyer'::public.app_role,'t1_programmer'::public.app_role) then raise exception using errcode='P0001', message='purchase_order.forbidden'; end if;
  if p_purchase_order_id is null or pg_catalog.btrim(p_purchase_order_id)='' or pg_catalog.btrim(p_purchase_order_id)!~'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end if;
  begin v_order_id:=pg_catalog.btrim(p_purchase_order_id)::uuid; exception when invalid_text_representation then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end;
  select pg_catalog.jsonb_build_object('id',o.id,'code',o.code,'dispatch_date',o.dispatch_date,'supplier_id',o.supplier_id,'supplier_code',o.supplier_code_snapshot,'supplier_name',o.supplier_name_snapshot,'currency_code',o.currency_code,'operational_status',o.operational_status,'commercial_version',o.commercial_version,'synced_commercial_version',o.synced_commercial_version,'sync_status',case when o.synced_commercial_version=0 then 'pending' when o.synced_commercial_version=o.commercial_version then 'synchronized' else 'resync_required' end,'cancelled_at',o.cancelled_at,'cancellation_reason',case when o.operational_status='cancelled' then o.cancellation_reason else null end,'created_at',o.created_at,'updated_at',o.updated_at,'created_by',o.created_by,'updated_by',o.updated_by,'items',coalesce(i.items,'[]'::jsonb),'total_crates',coalesce(i.total_crates,0),'reference_total',coalesce(i.reference_total,0),'item_count',coalesce(i.item_count,0)) into v_result from public.purchase_orders o left join lateral (select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('id',x.id,'product_id',x.product_id,'product_code',x.product_code_snapshot,'product_name',x.product_name_snapshot,'configured_min_weight',x.configured_min_weight_snapshot,'configured_max_weight',x.configured_max_weight_snapshot,'crates',x.crates,'birds_per_crate',x.birds_per_crate,'requested_min_weight',x.requested_min_weight,'requested_max_weight',x.requested_max_weight,'price_per_kg',x.price_per_kg,'reference_amount',x.reference_amount,'display_order',x.display_order) order by x.display_order) items, pg_catalog.sum(x.crates) total_crates, pg_catalog.sum(x.reference_amount) reference_total, pg_catalog.count(*) item_count from public.purchase_order_items x where x.purchase_order_id=o.id) i on true where o.id=v_order_id;
  if v_result is null then raise exception using errcode='P0001', message='purchase_order.no_result'; end if; return v_result;
end;
$$;

create function public.purchase_order_commercial_list()
returns setof jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception using errcode='P0001', message='purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,'buyer'::public.app_role,'t1_programmer'::public.app_role) then raise exception using errcode='P0001', message='purchase_order.forbidden'; end if;
  for v_id in select id from public.purchase_orders order by dispatch_date desc, code desc loop return next public.purchase_order_commercial_detail(v_id::text); end loop;
end;
$$;

create function public.purchase_order_operational_detail(p_purchase_order_id text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_result jsonb; v_commercial jsonb; v_order_id uuid;
begin
  if auth.uid() is null then raise exception using errcode='P0001', message='purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,'t1_programmer'::public.app_role) then raise exception using errcode='P0001', message='purchase_order.forbidden'; end if;
  if p_purchase_order_id is null or pg_catalog.btrim(p_purchase_order_id)='' or pg_catalog.btrim(p_purchase_order_id)!~'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end if;
  begin v_order_id:=pg_catalog.btrim(p_purchase_order_id)::uuid; exception when invalid_text_representation then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end;
  v_commercial := public.purchase_order_commercial_detail(v_order_id::text);
  select v_commercial || pg_catalog.jsonb_build_object('farm_id',farm_id,'farm_code',farm_code_snapshot,'farm_name',farm_name_snapshot,'farm_zone',farm_zone_snapshot,'carrier_id',carrier_id,'carrier_code',carrier_code_snapshot,'carrier_name',carrier_name_snapshot,'destination',destination,'synced_commercial_version',synced_commercial_version,'synchronized_at',synchronized_at,'synchronized_by',synchronized_by,'cancelled_by',cancelled_by) into v_result from public.purchase_orders where id=v_order_id;
  return v_result;
end;
$$;

create function public.purchase_order_operational_list()
returns setof jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception using errcode='P0001', message='purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,'t1_programmer'::public.app_role) then raise exception using errcode='P0001', message='purchase_order.forbidden'; end if;
  for v_id in select id from public.purchase_orders order by dispatch_date desc, code desc loop return next public.purchase_order_operational_detail(v_id::text); end loop;
end;
$$;

create function public.create_purchase_order_commercial_internal(p_dispatch_date date, p_supplier_id uuid, p_currency_code char(3), p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_supplier public.suppliers%rowtype; v_product public.products%rowtype; v_item jsonb; v_order_id uuid; v_product_id uuid; v_seen_products uuid[] := '{}'::uuid[]; v_seen_display integer[] := '{}'::integer[];
begin
  if auth.uid() is null then raise exception using errcode='P0001', message='purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,'buyer'::public.app_role) then raise exception using errcode='P0001', message='purchase_order.forbidden'; end if;
  if p_dispatch_date is null then raise exception using errcode='P0001', message='purchase_order.invalid_dispatch_date'; end if;
  if p_currency_code is distinct from 'PEN'::char(3) then raise exception using errcode='P0001', message='purchase_order.invalid_currency'; end if;
  select * into v_supplier from public.suppliers where id=p_supplier_id and is_active; if not found then raise exception using errcode='P0001', message='purchase_order.invalid_supplier'; end if;
  perform * from public.validate_purchase_order_items(p_items);
  for v_item in select item from public.validate_purchase_order_items(p_items) loop
    v_product_id := (v_item->>'product_id')::uuid;
    if v_product_id = any(v_seen_products) then raise exception using errcode='P0001', message='purchase_order.duplicate_product'; end if;
    if (v_item->>'display_order')::integer = any(v_seen_display) then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
    select * into v_product from public.products where id=v_product_id; if not found then raise exception using errcode='P0001', message='purchase_order.invalid_product'; end if; if not v_product.is_active then raise exception using errcode='P0001', message='purchase_order.inactive_product'; end if;
    if v_product.weight_min_kg is null or v_product.weight_max_kg is null then raise exception using errcode='P0001', message='purchase_order.missing_product_weight_range'; end if;
    if (v_item->>'requested_min_weight')::numeric <= 0 or (v_item->>'requested_max_weight')::numeric < (v_item->>'requested_min_weight')::numeric or (v_item->>'requested_min_weight')::numeric < v_product.weight_min_kg or (v_item->>'requested_max_weight')::numeric > v_product.weight_max_kg then raise exception using errcode='P0001', message='purchase_order.requested_weight_out_of_range'; end if;
    if (v_item->>'price_per_kg')::numeric <= 0 then raise exception using errcode='P0001', message='purchase_order.invalid_price_per_kg'; end if;
    if pg_catalog.round((v_item->>'crates')::numeric * (v_item->>'birds_per_crate')::numeric * (v_item->>'requested_min_weight')::numeric * (v_item->>'price_per_kg')::numeric, 2) >= 10000000000000000::numeric then raise exception using errcode='P0001', message='purchase_order.invalid_price_per_kg'; end if;
    v_seen_products := array_append(v_seen_products,v_product_id); v_seen_display := array_append(v_seen_display,(v_item->>'display_order')::integer);
  end loop;
  insert into public.purchase_orders(dispatch_date,supplier_id,supplier_code_snapshot,supplier_name_snapshot,currency_code) values(p_dispatch_date,v_supplier.id,v_supplier.code,v_supplier.name,'PEN') returning id into v_order_id;
  for v_item in select item from public.validate_purchase_order_items(p_items) loop
    select * into v_product from public.products where id=(v_item->>'product_id')::uuid and is_active;
    if not found then raise exception using errcode='P0001', message='purchase_order.inactive_product'; end if;
    insert into public.purchase_order_items(purchase_order_id,product_id,product_code_snapshot,product_name_snapshot,configured_min_weight_snapshot,configured_max_weight_snapshot,crates,birds_per_crate,requested_min_weight,requested_max_weight,price_per_kg,display_order) values(v_order_id,v_product.id,v_product.code,v_product.name,v_product.weight_min_kg,v_product.weight_max_kg,(v_item->>'crates')::integer,(v_item->>'birds_per_crate')::smallint,(v_item->>'requested_min_weight')::numeric,(v_item->>'requested_max_weight')::numeric,(v_item->>'price_per_kg')::numeric,(v_item->>'display_order')::integer);
  end loop;
  return public.purchase_order_commercial_detail(v_order_id::text);
end;
$$;

create function public.update_purchase_order_commercial_internal(p_purchase_order_id uuid, p_expected_commercial_version integer, p_dispatch_date date, p_supplier_id uuid, p_items jsonb)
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

create function public.update_purchase_order_logistics_internal(p_purchase_order_id uuid, p_expected_commercial_version integer, p_farm_id uuid, p_carrier_id uuid, p_destination text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_order public.purchase_orders%rowtype; v_farm public.farms%rowtype; v_carrier public.carriers%rowtype; v_destination text;
begin
  if auth.uid() is null then raise exception using errcode='P0001', message='purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,'t1_programmer'::public.app_role) then raise exception using errcode='P0001', message='purchase_order.forbidden'; end if;
  if p_purchase_order_id is null or p_expected_commercial_version is null or p_expected_commercial_version<1 then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end if;
  v_destination:=nullif(pg_catalog.btrim(p_destination),''); if v_destination is not null and pg_catalog.char_length(v_destination)>240 then raise exception using errcode='P0001', message='purchase_order.invalid_destination'; end if;
  select * into v_order from public.purchase_orders where id=p_purchase_order_id for update; if not found then raise exception using errcode='P0001', message='purchase_order.no_result'; end if;
  if v_order.commercial_version<>p_expected_commercial_version then raise exception using errcode='P0001', message='purchase_order.logistics_version_conflict'; end if; if v_order.operational_status='completed' then raise exception using errcode='P0001', message='purchase_order.already_completed'; end if; if v_order.operational_status='cancelled' then raise exception using errcode='P0001', message='purchase_order.already_cancelled'; end if;
  if p_farm_id is not distinct from v_order.farm_id and p_carrier_id is not distinct from v_order.carrier_id and v_destination is not distinct from v_order.destination then return public.purchase_order_operational_detail(v_order.id::text); end if;
  if p_farm_id is not null and p_farm_id is distinct from v_order.farm_id then select * into v_farm from public.farms where id=p_farm_id and is_active; if not found then raise exception using errcode='P0001', message='purchase_order.invalid_farm'; end if; if v_farm.supplier_id<>v_order.supplier_id then raise exception using errcode='P0001', message='purchase_order.farm_supplier_mismatch'; end if; end if;
  if p_carrier_id is not null and p_carrier_id is distinct from v_order.carrier_id then select * into v_carrier from public.carriers where id=p_carrier_id and is_active; if not found then raise exception using errcode='P0001', message='purchase_order.invalid_carrier'; end if; end if;
  update public.purchase_orders set farm_id=p_farm_id,farm_code_snapshot=case when p_farm_id is null then null when p_farm_id=v_order.farm_id then v_order.farm_code_snapshot else v_farm.code end,farm_name_snapshot=case when p_farm_id is null then null when p_farm_id=v_order.farm_id then v_order.farm_name_snapshot else v_farm.name end,farm_zone_snapshot=case when p_farm_id is null then null when p_farm_id=v_order.farm_id then v_order.farm_zone_snapshot else v_farm.zone end,carrier_id=p_carrier_id,carrier_code_snapshot=case when p_carrier_id is null then null when p_carrier_id=v_order.carrier_id then v_order.carrier_code_snapshot else v_carrier.code end,carrier_name_snapshot=case when p_carrier_id is null then null when p_carrier_id=v_order.carrier_id then v_order.carrier_name_snapshot else v_carrier.name end,destination=v_destination where id=v_order.id;
  return public.purchase_order_operational_detail(v_order.id::text);
end;
$$;

create function public.parse_purchase_order_uuid(p_value text, p_error text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_result uuid;
begin
  if p_value is null or pg_catalog.btrim(p_value)='' or pg_catalog.btrim(p_value)!~'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message=p_error; end if;
  begin v_result:=pg_catalog.btrim(p_value)::uuid; exception when invalid_text_representation then raise exception using errcode='P0001', message=p_error; end;
  return v_result;
end;
$$;

create function public.parse_purchase_order_date(p_value text)
returns date language plpgsql security definer set search_path = '' as $$
declare v_result date;
begin
  if p_value is null or p_value!~'^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception using errcode='P0001', message='purchase_order.invalid_dispatch_date'; end if;
  begin v_result:=p_value::date; exception when datetime_field_overflow or invalid_datetime_format then raise exception using errcode='P0001', message='purchase_order.invalid_dispatch_date'; end;
  if pg_catalog.to_char(v_result,'YYYY-MM-DD')<>p_value then raise exception using errcode='P0001', message='purchase_order.invalid_dispatch_date'; end if;
  return v_result;
end;
$$;

create function public.assert_purchase_order_payload(p_payload jsonb, p_allowed text[], p_required text[])
returns void language plpgsql security definer set search_path = '' as $$
declare v_key text;
begin
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload)<>'object' then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
  for v_key in select key from pg_catalog.jsonb_object_keys(p_payload) as key loop if not v_key=any(p_allowed) then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if; end loop;
  foreach v_key in array p_required loop if not (p_payload ? v_key) then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if; end loop;
end;
$$;

create function public.create_purchase_order_commercial(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_date date; v_supplier uuid;
begin
  perform public.assert_purchase_order_payload(p_payload,array['dispatch_date','supplier_id','currency_code','items']::text[],array['dispatch_date','supplier_id','currency_code','items']::text[]);
  if pg_catalog.jsonb_typeof(p_payload->'dispatch_date')<>'string' then raise exception using errcode='P0001', message='purchase_order.invalid_dispatch_date'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'supplier_id')<>'string' then raise exception using errcode='P0001', message='purchase_order.invalid_supplier'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'currency_code')<>'string' or p_payload->>'currency_code'<>'PEN' then raise exception using errcode='P0001', message='purchase_order.invalid_currency'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'items')<>'array' then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
  v_date:=public.parse_purchase_order_date(p_payload->>'dispatch_date'); v_supplier:=public.parse_purchase_order_uuid(p_payload->>'supplier_id','purchase_order.invalid_supplier');
  return public.create_purchase_order_commercial_internal(v_date,v_supplier,'PEN',p_payload->'items');
end;
$$;

create function public.update_purchase_order_commercial(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_order_id uuid; v_supplier uuid; v_date date; v_version integer;
begin
  perform public.assert_purchase_order_payload(p_payload,array['purchase_order_id','expected_commercial_version','dispatch_date','supplier_id','items']::text[],array['purchase_order_id','expected_commercial_version','dispatch_date','supplier_id','items']::text[]);
  if pg_catalog.jsonb_typeof(p_payload->'purchase_order_id')<>'string' then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'expected_commercial_version')<>'number' or (p_payload->>'expected_commercial_version')!~'^[1-9][0-9]*$' then raise exception using errcode='P0001', message='purchase_order.invalid_commercial_version'; end if;
  begin v_version:=(p_payload->>'expected_commercial_version')::integer; exception when numeric_value_out_of_range then raise exception using errcode='P0001', message='purchase_order.invalid_commercial_version'; end;
  if pg_catalog.jsonb_typeof(p_payload->'dispatch_date')<>'string' then raise exception using errcode='P0001', message='purchase_order.invalid_dispatch_date'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'supplier_id')<>'string' then raise exception using errcode='P0001', message='purchase_order.invalid_supplier'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'items')<>'array' then raise exception using errcode='P0001', message='purchase_order.invalid_items'; end if;
  v_order_id:=public.parse_purchase_order_uuid(p_payload->>'purchase_order_id','purchase_order.invalid_id'); v_date:=public.parse_purchase_order_date(p_payload->>'dispatch_date'); v_supplier:=public.parse_purchase_order_uuid(p_payload->>'supplier_id','purchase_order.invalid_supplier');
  return public.update_purchase_order_commercial_internal(v_order_id,v_version,v_date,v_supplier,p_payload->'items');
end;
$$;

create function public.update_purchase_order_logistics(p_payload jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_order_id uuid; v_farm uuid; v_carrier uuid; v_version integer; v_destination text;
begin
  perform public.assert_purchase_order_payload(p_payload,array['purchase_order_id','expected_commercial_version','farm_id','carrier_id','destination']::text[],array['purchase_order_id','expected_commercial_version','farm_id','carrier_id','destination']::text[]);
  if pg_catalog.jsonb_typeof(p_payload->'purchase_order_id')<>'string' then raise exception using errcode='P0001', message='purchase_order.invalid_id'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'expected_commercial_version')<>'number' or (p_payload->>'expected_commercial_version')!~'^[1-9][0-9]*$' then raise exception using errcode='P0001', message='purchase_order.invalid_commercial_version'; end if;
  begin v_version:=(p_payload->>'expected_commercial_version')::integer; exception when numeric_value_out_of_range then raise exception using errcode='P0001', message='purchase_order.invalid_commercial_version'; end;
  if pg_catalog.jsonb_typeof(p_payload->'farm_id') not in ('null','string') then raise exception using errcode='P0001', message='purchase_order.invalid_farm'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'carrier_id') not in ('null','string') then raise exception using errcode='P0001', message='purchase_order.invalid_carrier'; end if;
  if pg_catalog.jsonb_typeof(p_payload->'destination') not in ('null','string') then raise exception using errcode='P0001', message='purchase_order.invalid_destination'; end if;
  v_order_id:=public.parse_purchase_order_uuid(p_payload->>'purchase_order_id','purchase_order.invalid_id');
  if pg_catalog.jsonb_typeof(p_payload->'farm_id')='string' then v_farm:=public.parse_purchase_order_uuid(p_payload->>'farm_id','purchase_order.invalid_farm'); end if;
  if pg_catalog.jsonb_typeof(p_payload->'carrier_id')='string' then v_carrier:=public.parse_purchase_order_uuid(p_payload->>'carrier_id','purchase_order.invalid_carrier'); end if;
  v_destination:=nullif(pg_catalog.btrim(p_payload->>'destination'),''); if v_destination is not null and pg_catalog.char_length(v_destination)>240 then raise exception using errcode='P0001', message='purchase_order.invalid_destination'; end if;
  return public.update_purchase_order_logistics_internal(v_order_id,v_version,v_farm,v_carrier,v_destination);
end;
$$;

alter function public.validate_purchase_order_items(jsonb) owner to postgres;
alter function public.purchase_order_commercial_detail(text) owner to postgres;
alter function public.purchase_order_commercial_list() owner to postgres;
alter function public.purchase_order_operational_detail(text) owner to postgres;
alter function public.purchase_order_operational_list() owner to postgres;
alter function public.create_purchase_order_commercial_internal(date,uuid,char,jsonb) owner to postgres;
alter function public.update_purchase_order_commercial_internal(uuid,integer,date,uuid,jsonb) owner to postgres;
alter function public.update_purchase_order_logistics_internal(uuid,integer,uuid,uuid,text) owner to postgres;
alter function public.parse_purchase_order_uuid(text,text) owner to postgres;
alter function public.parse_purchase_order_date(text) owner to postgres;
alter function public.assert_purchase_order_payload(jsonb,text[],text[]) owner to postgres;
alter function public.create_purchase_order_commercial(jsonb) owner to postgres;
alter function public.update_purchase_order_commercial(jsonb) owner to postgres;
alter function public.update_purchase_order_logistics(jsonb) owner to postgres;

alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
-- Direct SELECT is not granted. These are defense-in-depth policies and never
-- give Buyer a logistics-bearing base-table read.
create policy purchase_orders_operational_select on public.purchase_orders for select to authenticated using ((select public.is_active_user()) and (select public.current_user_role()) in ('administrator'::public.app_role,'t1_programmer'::public.app_role));
create policy purchase_order_items_operational_select on public.purchase_order_items for select to authenticated using ((select public.is_active_user()) and (select public.current_user_role()) in ('administrator'::public.app_role,'t1_programmer'::public.app_role));

revoke all on table public.purchase_orders from public, anon, authenticated, service_role;
revoke all on table public.purchase_order_items from public, anon, authenticated, service_role;
revoke all on sequence public.purchase_order_code_seq from public, anon, authenticated, service_role;
revoke execute on function public.tg_purchase_orders_assign_code() from public, anon, authenticated, service_role;
revoke execute on function public.tg_purchase_orders_audit_immutable() from public, anon, authenticated, service_role;
revoke execute on function public.tg_purchase_order_items_audit() from public, anon, authenticated, service_role;
revoke execute on function public.validate_purchase_order_items(jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.purchase_order_commercial_detail(text) from public, anon, authenticated, service_role;
revoke execute on function public.purchase_order_commercial_list() from public, anon, authenticated, service_role;
revoke execute on function public.purchase_order_operational_detail(text) from public, anon, authenticated, service_role;
revoke execute on function public.purchase_order_operational_list() from public, anon, authenticated, service_role;
revoke execute on function public.create_purchase_order_commercial_internal(date,uuid,char,jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.update_purchase_order_commercial_internal(uuid,integer,date,uuid,jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.update_purchase_order_logistics_internal(uuid,integer,uuid,uuid,text) from public, anon, authenticated, service_role;
revoke execute on function public.parse_purchase_order_uuid(text,text) from public, anon, authenticated, service_role;
revoke execute on function public.parse_purchase_order_date(text) from public, anon, authenticated, service_role;
revoke execute on function public.assert_purchase_order_payload(jsonb,text[],text[]) from public, anon, authenticated, service_role;
revoke execute on function public.create_purchase_order_commercial(jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.update_purchase_order_commercial(jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.update_purchase_order_logistics(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.purchase_order_commercial_detail(text), public.purchase_order_commercial_list(), public.purchase_order_operational_detail(text), public.purchase_order_operational_list(), public.create_purchase_order_commercial(jsonb), public.update_purchase_order_commercial(jsonb), public.update_purchase_order_logistics(jsonb) to authenticated;

comment on sequence public.purchase_order_code_seq is 'Monotonic source for immutable PED-* business codes. Gaps are expected and values are never reused.';
comment on column public.purchase_order_items.reference_amount is 'PostgreSQL-generated reference amount; it is never accepted from a client payload.';
comment on function public.create_purchase_order_commercial(jsonb) is 'Commercial write RPC. Route synchronization and operational status transitions are intentionally deferred to the Cloud Routes bridge.';

commit;
