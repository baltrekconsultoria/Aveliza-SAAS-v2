-- Base desechable y datos sinteticos. Prueba focal de 20261215230000 y 20261215231000.
\set ON_ERROR_STOP 1
create role authenticator nologin; create role authenticated nologin; create role aveliza_net09_reader nologin noinherit nobypassrls;
grant authenticated to authenticator;
create schema auth; create schema net09_t1_private;
create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.profiles(id uuid primary key,role text,is_active boolean);
create table public.purchase_orders(id uuid primary key,code text,dispatch_date date,supplier_id uuid,supplier_name_snapshot text,operational_status text,commercial_version int,synced_commercial_version int);
create table public.purchase_order_items(id uuid primary key,purchase_order_id uuid,product_id uuid,product_code_snapshot text,product_name_snapshot text,crates int,birds_per_crate numeric,display_order int);
create table public.routes(id uuid primary key,purchase_order_id uuid,route_date date);
create table public.route_lines(id uuid primary key,route_id uuid,purchase_order_item_id uuid,assigned_crates int);
create table net09_t1_private.route_grants(profile_id uuid,route_id uuid,purchase_order_id uuid,expires_at timestamptz,revoked_at timestamptz,primary key(profile_id,route_id));
grant usage on schema net09_t1_private to authenticated,aveliza_net09_reader; grant usage on schema public,auth to aveliza_net09_reader,authenticated;
grant select on public.purchase_orders,public.purchase_order_items,public.routes,public.route_lines,net09_t1_private.route_grants to aveliza_net09_reader;

\ir ../../supabase/candidates/20261215230000_net09_verified_actor_administrator_scoped.sql

create function net09_t1_private.assert_actor() returns uuid language plpgsql stable set search_path to '' as $$declare a uuid;begin a:=net09_t1_private.verified_actor();if a is null then raise exception 'NET09_DENIED' using errcode='42501';end if;return a;end$$;
revoke all on function net09_t1_private.verified_actor(),net09_t1_private.assert_actor() from public;
grant execute on function net09_t1_private.verified_actor(),net09_t1_private.assert_actor() to aveliza_net09_reader;
alter table public.routes enable row level security; alter table public.purchase_orders enable row level security; alter table net09_t1_private.route_grants enable row level security;
create policy g on net09_t1_private.route_grants for select to aveliza_net09_reader using(profile_id=(select net09_t1_private.verified_actor()) and revoked_at is null and (expires_at is null or expires_at>statement_timestamp()));
create policy r on public.routes for select to aveliza_net09_reader using(exists(select 1 from net09_t1_private.route_grants g where g.route_id=routes.id));
create policy o on public.purchase_orders for select to aveliza_net09_reader using(exists(select 1 from net09_t1_private.route_grants g where g.purchase_order_id=purchase_orders.id));
grant create on schema net09_t1_private to aveliza_net09_reader;
create function net09_t1_private.list_purchase_items(p_date date,p_limit integer,p_offset integer) returns jsonb language sql as $$select null::jsonb$$;
alter function net09_t1_private.list_purchase_items(date,integer,integer) owner to aveliza_net09_reader;
revoke create on schema net09_t1_private from aveliza_net09_reader;
grant execute on function net09_t1_private.list_purchase_items(date,integer,integer) to authenticated;

\ir ../../supabase/candidates/20261215231000_net09_purchase_items_individual_scope.sql

do $$begin
 if (select pg_get_userbyid(proowner) from pg_proc where oid='net09_t1_private.list_purchase_items(date,integer,integer)'::regprocedure)<>'aveliza_net09_reader' then raise exception 'owner cambiado'; end if;
end$$;

-- 1 admin con concesion, 2 admin sin concesion, 3 driver con concesion, 4 viewer con ruta propia, 5 admin revocado, 6 admin vencido
insert into public.profiles select ('00000000-0000-4000-8000-00000000000'||n)::uuid,r,true from (values(1,'administrator'),(2,'administrator'),(3,'driver'),(4,'net09_viewer'),(5,'administrator'),(6,'administrator')) v(n,r);
insert into auth.sessions select ('10000000-0000-4000-8000-00000000000'||n)::uuid,('00000000-0000-4000-8000-00000000000'||n)::uuid,null from generate_series(1,6) n;
insert into public.purchase_orders select ('20000000-0000-4000-8000-00000000000'||n)::uuid,'OC-'||n,'2026-12-01',gen_random_uuid(),'PROV','active',1,1 from generate_series(1,2) n;
insert into public.purchase_order_items select ('30000000-0000-4000-8000-00000000000'||n)::uuid,('20000000-0000-4000-8000-00000000000'||n)::uuid,gen_random_uuid(),'P','Producto',10,8,1 from generate_series(1,2) n;
insert into public.routes select ('40000000-0000-4000-8000-00000000000'||n)::uuid,('20000000-0000-4000-8000-00000000000'||n)::uuid,'2026-12-01' from generate_series(1,2) n;
insert into public.route_lines select gen_random_uuid(),('40000000-0000-4000-8000-00000000000'||n)::uuid,('30000000-0000-4000-8000-00000000000'||n)::uuid,4 from generate_series(1,2) n;
insert into net09_t1_private.route_grants select ('00000000-0000-4000-8000-00000000000'||p)::uuid,('40000000-0000-4000-8000-00000000000'||o)::uuid,('20000000-0000-4000-8000-00000000000'||o)::uuid,e::timestamptz,rv::timestamptz
 from (values(1,1,'2099-01-01',null),(3,1,'2099-01-01',null),(4,2,'2099-01-01',null),(5,1,'2099-01-01','2026-01-01'),(6,1,'2026-01-01',null)) v(p,o,e,rv);

create function public.t_call(n int,d date) returns text language plpgsql as $$
declare j jsonb;
begin
 perform set_config('request.jwt.claims',json_build_object('sub','00000000-0000-4000-8000-00000000000'||n,'session_id','10000000-0000-4000-8000-00000000000'||n,'role','authenticated','aud','authenticated','is_anonymous',false,'exp',4000000000)::text,true);
 j:=net09_t1_private.list_purchase_items(d,20,0);
 return (select coalesce(string_agg(x->>'purchase_code',',' order by 1),'') from jsonb_array_elements(j->'items') x);
exception when insufficient_privilege then return 'DENIED';
end$$;
grant execute on function public.t_call(int,date) to authenticated;
create table public.results(k text,v text); grant insert on public.results to authenticated;
set session authorization authenticator; set role authenticated;
insert into public.results values
 ('admin',public.t_call(1,'2026-12-01')),('admin_sin',public.t_call(2,'2026-12-01')),('driver',public.t_call(3,'2026-12-01')),
 ('viewer',public.t_call(4,'2026-12-01')),('revocado',public.t_call(5,'2026-12-01')),('vencido',public.t_call(6,'2026-12-01')),('otra_fecha',public.t_call(1,'2026-12-02'));
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'admin=OC-1 admin_sin=DENIED driver=DENIED otra_fecha=DENIED revocado=DENIED vencido=DENIED viewer=OC-2' then raise exception 'NET09_ACCESS_FAIL %',got; end if;
 if pg_has_role('postgres','aveliza_net09_reader','usage') and not (select rolsuper from pg_roles where rolname='postgres') then raise exception 'herencia no restituida'; end if;
 raise notice 'NET09_ACCESS_PASS %',got;
end$$;
