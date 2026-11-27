-- Solo para el clúster desechable generado por ejecutar_local.ps1.
\set ON_ERROR_STOP on
create role postgres nologin nosuperuser createrole bypassrls noinherit;
create role supabase_admin nologin;
create role supabase_auth_admin nologin;
alter database net09_ro_disposable owner to postgres;
create role anon nologin;
create role authenticated nologin;
create role service_role nologin;
create role authenticator nologin noinherit;
grant authenticated,anon to authenticator with set true, inherit false;
alter schema public owner to postgres;
create schema auth authorization supabase_admin;
grant usage,create on schema auth to supabase_auth_admin;
set role supabase_auth_admin;
create table auth.sessions(id uuid primary key,user_id uuid not null,not_after timestamptz);
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
create function auth.uid() returns uuid language sql stable as $$select nullif(auth.jwt()->>'sub','')::uuid$$;
reset role;
grant usage on schema auth to postgres,authenticated,anon,service_role;
grant select on auth.sessions to postgres with grant option;
grant execute on function auth.uid(),auth.jwt() to public;
set role postgres;
grant usage on schema public to authenticated,anon,service_role;
create type public.app_role as enum ('administrator','buyer','t1_programmer','driver','qa_viewer');
create table public.profiles(id uuid primary key,is_active boolean not null,role public.app_role,private_email text,display_name text);
create table public.purchase_orders(id uuid primary key,code text not null,operational_status text,commercial_version integer,synced_commercial_version integer,financial_amount numeric,supplier_name_snapshot text default 'QA',farm_name_snapshot text default 'QA',dispatch_date date default '2030-01-01');
create table public.purchase_order_items(id uuid primary key,purchase_order_id uuid not null,price_per_kg numeric);
create table public.routes(id uuid primary key,code text not null,route_date date not null,departure_order integer not null,created_at timestamptz not null,status text not null,version integer,purchase_order_id uuid not null,purchase_order_code_snapshot text not null,supplier_name_snapshot text not null,fleet_unit_id uuid,fleet_unit_code_snapshot text,fleet_unit_plate_snapshot text,trailer_plate_snapshot text,source_commercial_version integer,observations text);
create table public.route_lines(id uuid primary key,route_id uuid not null,purchase_order_item_id uuid not null,display_order integer not null,product_code_snapshot text not null,product_name_snapshot text not null,assigned_crates integer not null,actual_crates integer not null default 0,birds_per_crate_snapshot numeric(8,3),price_per_kg_snapshot numeric);
alter table public.profiles enable row level security;
alter table public.purchase_orders enable row level security;
alter table public.purchase_order_items enable row level security;
alter table public.routes enable row level security;
alter table public.route_lines enable row level security;
-- Simulan las vías existentes: SELECT amplio para roles operacionales, NO se cambian en NET-09.
grant select on public.profiles,public.purchase_orders,public.purchase_order_items,public.routes,public.route_lines to authenticated;
create policy baseline_self on public.profiles for select to authenticated using(id=auth.uid());
create function public.fixture_role() returns text language sql stable security definer set search_path='' as $$select role::text from public.profiles where id=auth.uid() and is_active$$;
create policy baseline_routes on public.routes for select to authenticated using(public.fixture_role() in ('administrator','t1_programmer'));
create policy baseline_lines on public.route_lines for select to authenticated using(public.fixture_role() in ('administrator','t1_programmer'));
create policy baseline_orders on public.purchase_orders for select to authenticated using(public.fixture_role() in ('administrator','buyer','t1_programmer'));
create policy baseline_items on public.purchase_order_items for select to authenticated using(public.fixture_role() in ('administrator','buyer','t1_programmer'));
-- El cuerpo de la RPC de la siguiente sección se extrajo sin cambios de 20261009184836.
create function public.current_user_role() returns public.app_role language sql stable security definer set search_path='' as $$select role::public.app_role from public.profiles where id=auth.uid()$$;
create function public.is_active_user() returns boolean language sql stable security definer set search_path='' as $$select coalesce((select is_active from public.profiles where id=auth.uid()),false)$$;
-- Rutas de lectura por cualquier perfil activo presentes en el esquema versionado.
create table public.products(id uuid primary key,name text);create table public.suppliers(id uuid primary key,name text);create table public.farms(id uuid primary key,name text);
alter table public.products enable row level security;alter table public.suppliers enable row level security;alter table public.farms enable row level security;
grant select on public.products,public.suppliers,public.farms to authenticated;
create policy active_products on public.products for select to authenticated using(public.is_active_user());
create policy active_suppliers on public.suppliers for select to authenticated using(public.is_active_user());
create policy active_farms on public.farms for select to authenticated using(public.is_active_user());
insert into public.products values(md5('product')::uuid,'SYNTHETIC-PRODUCT');insert into public.suppliers values(md5('supplier')::uuid,'SYNTHETIC-SUPPLIER');insert into public.farms values(md5('farm')::uuid,'SYNTHETIC-FARM');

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
revoke all on function public.warehouse_t2_qa_list_contexts() from public,anon,service_role;
grant execute on function public.warehouse_t2_qa_list_contexts() to authenticated;
create function public.set_display_name(new_display_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_clean text;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Fail-closed: only an existing, active profile may change its display name.
  -- is_active_user() returns false both for a missing profile and an inactive one.
  if not public.is_active_user() then
    raise exception 'inactive or missing profile' using errcode = '42501';
  end if;

  v_clean := trim(new_display_name);

  if v_clean is null or length(v_clean) < 2 or length(v_clean) > 60 then
    raise exception 'display name must be between 2 and 60 characters'
      using errcode = '22023';
  end if;

  -- Reject control characters (unambiguous POSIX class).
  if v_clean ~ '[[:cntrl:]]' then
    raise exception 'display name contains invalid characters'
      using errcode = '22023';
  end if;

  update public.profiles
     set display_name = v_clean
   where id = v_uid;
end;
$$;
revoke all on function public.set_display_name(text) from public,anon;grant execute on function public.set_display_name(text) to authenticated;
insert into public.profiles(id,is_active,role,private_email) values ('00000000-0000-4000-8000-000000000001',true,'qa_viewer','PRIVATE'),('00000000-0000-4000-8000-000000000002',true,'qa_viewer','PRIVATE'),('00000000-0000-4000-8000-000000000003',false,'qa_viewer','PRIVATE'),('00000000-0000-4000-8000-000000000004',true,'qa_viewer','PRIVATE'),('00000000-0000-4000-8000-000000000005',true,'administrator','PRIVATE'),('00000000-0000-4000-8000-000000000006',true,'qa_viewer','PRIVATE'),('00000000-0000-4000-8000-000000000007',true,'qa_viewer','PRIVATE'),('00000000-0000-4000-8000-000000000008',true,'qa_viewer','PRIVATE');
insert into public.purchase_orders(id,code,operational_status,commercial_version,synced_commercial_version,financial_amount) values ('10000000-0000-4000-8000-000000000001','ACTUAL-ONE','scheduled',1,0,123.45),('10000000-0000-4000-8000-000000000002','ACTUAL-TWO','scheduled',2,2,543.21),('10000000-0000-4000-8000-000000000003','ACTUAL-NULL','scheduled',null,null,null);
insert into public.purchase_order_items values ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001',99),('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000002',88);
insert into public.routes
select md5('route-'||n)::uuid,'R-QA-'||n,case when n<=21 then date '2030-01-15' when n<=222 then date '2030-01-16' when n<=242 then date '2030-01-17' else date '2030-01-18' end,n,'2030-01-01 UTC','scheduled',1,'10000000-0000-4000-8000-000000000001','SNAPSHOT-ONE','Proveedor ficticio',case when n=1 then md5('unit')::uuid else null end,case when n=1 then 'U-QA' else null end,null,null,1,'PRIVATE-OBS' from generate_series(1,442) n;
update public.routes set purchase_order_id='10000000-0000-4000-8000-000000000003',version=null,source_commercial_version=null where id=md5('route-4')::uuid;
insert into public.routes values (md5('other')::uuid,'R-OTHER','2030-01-15',300,'2030-01-01 UTC','scheduled',1,'10000000-0000-4000-8000-000000000002','SNAPSHOT-TWO','Otro proveedor',null,null,null,null,2,'PRIVATE-OBS');
-- Integridad rota simulada: la producción versionada tiene FK que normalmente impediría este caso.
insert into public.routes values (md5('missing-order')::uuid,'R-MISSING','2030-01-15',301,'2030-01-01 UTC','scheduled',1,md5('missing-order')::uuid,'SNAPSHOT-MISSING','QA',null,null,null,null,1,'PRIVATE-OBS');
insert into public.route_lines select md5('line-'||n)::uuid,md5('route-1')::uuid,'20000000-0000-4000-8000-000000000001',n,'P-QA','Producto ficticio',case when n=1 then 0 else 2 end,0,case when n=1 then 10.375 when n=2 then null else 0 end,999 from generate_series(1,51) n;
insert into public.route_lines select md5('line50-'||n)::uuid,md5('route-2')::uuid,'20000000-0000-4000-8000-000000000001',n,'P-QA','Producto ficticio',1,0,1,999 from generate_series(1,50) n;
insert into public.route_lines values(md5('bad-line')::uuid,md5('route-3')::uuid,'20000000-0000-4000-8000-000000000002',1,'P-OTHER','OTRO-PRIVADO',1,0,1,888);
reset role;

-- Sesiones ficticias; las ACL de auth reproducen los límites informados.
reset role;
set role supabase_auth_admin;
insert into auth.sessions select ('90000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,null from generate_series(1,7) n;
update auth.sessions set not_after=now()-interval '1 day' where id='90000000-0000-4000-8000-000000000007';
reset role;
