-- NET-09-RO | CANDIDATO LOCAL REVISABLE. NO ES MIGRACIÓN NI AUTORIZACIÓN DE INSTALACIÓN.
-- Barrera intencional: únicamente ejecutar en base desechable marcada para ensayos.
-- Antes de formalizar y aplicar: revisar privilegios reales, rutas alternativas y autorización.
begin;
do $$ begin
 if current_user <> 'postgres' or (select rolsuper from pg_catalog.pg_roles where rolname=current_user) then raise exception 'NET09_MANAGED_MIGRATOR_REQUIRED'; end if;
 if current_database() <> 'net09_ro_disposable' or current_setting('net09.local_test',true) is distinct from 'yes'
    or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY'; end if;
 if (select count(*) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('profiles','routes','purchase_orders','purchase_order_items','route_lines') and c.relkind='r' and c.relrowsecurity)<>5 or to_regprocedure('auth.uid()') is null or to_regprocedure('auth.jwt()') is null then raise exception 'NET09_REQUIRED_RLS_OR_AUTH_MISSING'; end if;
 if exists(select 1 from pg_roles where rolname='aveliza_net09_reader')
    or exists(select 1 from pg_namespace where nspname='net09_t1_private')
    or to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') is not null
    or to_regprocedure('public.t1_ro_route_detail_v1(uuid,integer)') is not null
 then raise exception 'NET09_ALREADY_EXISTS'; end if;
end $$;
create role aveliza_net09_reader nologin noinherit nosuperuser nocreatedb nocreaterole nobypassrls noreplication;
grant aveliza_net09_reader to current_user with set true, inherit false;
create schema net09_t1_private;
revoke all on schema net09_t1_private from public,anon,authenticated,service_role;
grant usage on schema net09_t1_private to authenticated,aveliza_net09_reader;
grant usage on schema public to aveliza_net09_reader;
-- Las funciones Auth son de supabase_auth_admin; postgres no puede delegar USAGE.
-- Un perfil dedicado existe solo localmente hasta autorizar una instalación.
alter type public.app_role add value if not exists 'net09_viewer';
-- La antigua puerta de usuarios activos queda cerrada para el perfil dedicado.
-- Se conserva exactamente el comportamiento de todos los roles previos.
create or replace function public.is_active_user() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select p.is_active and p.role::text is distinct from 'net09_viewer' from public.profiles p where p.id=auth.uid()),false)
$$;
-- La política restrictiva cierra notificaciones solo para NET09.
create policy net09_notifications_guard on public.notifications as restrictive for all to authenticated
 using ((select public.current_user_role())::text is distinct from 'net09_viewer')
 with check ((select public.current_user_role())::text is distinct from 'net09_viewer');
-- Helpers legados conservan su comportamiento para todos los demás roles.
create or replace function public.farm_driver_has_route_to_farm(p_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.current_user_role())::text is distinct from 'net09_viewer' and exists (
    select 1
    from public.routes r
    join public.drivers d on d.id = r.driver_id
    where d.profile_id = auth.uid()
      and r.farm_id = p_farm_id
  );
$$;

create or replace function public.farm_driver_can_upload_media(p_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.current_user_role())::text is distinct from 'net09_viewer' and exists (
    select 1
    from public.routes r
    join public.drivers d on d.id = r.driver_id
    where d.profile_id = auth.uid()
      and r.farm_id = p_farm_id
      and r.arrived_farm_at is not null
  );
$$;

create or replace function public.mileage_log_owned_by_current_driver(p_log_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.current_user_role())::text is distinct from 'net09_viewer' and exists (
    select 1
    from public.vehicle_mileage_fuel_logs l
    join public.drivers d on d.id = l.driver_id
    where l.id = p_log_id
      and d.profile_id = auth.uid()
  );
$$;

create or replace function public.mileage_log_photo_path_authorized(p_log_id uuid, p_path_fleet_unit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select public.current_user_role())::text is distinct from 'net09_viewer' and exists (
    select 1
    from public.vehicle_mileage_fuel_logs l
    join public.drivers d on d.id = l.driver_id
    where l.id = p_log_id
      and l.fleet_unit_id = p_path_fleet_unit_id
      and d.profile_id = auth.uid()
  );
$$;
-- Única capacidad privilegiada: validar sesión/perfil y devolver su propio UUID.
-- Se mantiene bajo postgres por las ACL administradas de auth, nunca acepta un actor.
create function net09_t1_private.verified_actor() returns uuid language plpgsql stable security definer set search_path='' as $$
declare a uuid; sid uuid; c jsonb;
begin
 if session_user<>'authenticator' or current_setting('role',true) is distinct from 'authenticated' then return null;end if;
 begin
  c:=auth.jwt(); a:=auth.uid();sid:=(c->>'session_id')::uuid;
  if a is null or sid is null or c->'is_anonymous' is distinct from 'false'::jsonb or c->>'role' is distinct from 'authenticated' or c->>'aud' is distinct from 'authenticated' or c->>'sub' is distinct from a::text or jsonb_typeof(c->'exp') is distinct from 'number' or (c->>'exp')::numeric<=extract(epoch from statement_timestamp()) then return null;end if;
 exception when invalid_text_representation or numeric_value_out_of_range then return null;end;
 if not exists(select 1 from auth.sessions ss join public.profiles p on p.id=ss.user_id where ss.id=sid and ss.user_id=a and (ss.not_after is null or ss.not_after>statement_timestamp()) and p.is_active and p.role::text='net09_viewer') then return null;end if;
 return a;
end $$;
revoke all on function net09_t1_private.verified_actor() from public,anon,authenticated,service_role;
grant execute on function net09_t1_private.verified_actor() to aveliza_net09_reader;

-- Ninguna asignación se crea aquí. Data debe definir quién y cómo administra concesiones.
create table net09_t1_private.route_grants(
 profile_id uuid not null references public.profiles(id) on delete cascade,
 route_id uuid not null references public.routes(id) on delete cascade,
 purchase_order_id uuid not null references public.purchase_orders(id) on delete cascade,
 expires_at timestamptz, revoked_at timestamptz,
 primary key(profile_id,route_id)
);
alter table net09_t1_private.route_grants enable row level security;
alter table net09_t1_private.route_grants force row level security;
revoke all on net09_t1_private.route_grants from public,anon,authenticated,service_role;
grant select(profile_id,route_id,purchase_order_id,expires_at,revoked_at) on net09_t1_private.route_grants to aveliza_net09_reader;
-- Administrador de BD mantiene concesiones únicamente fuera de la API y bajo autorización separada.
create policy net09_grant_maintainer on net09_t1_private.route_grants for all to postgres using(true) with check(true);
create policy net09_reader_grants on net09_t1_private.route_grants for select to aveliza_net09_reader
 using(profile_id=(select net09_t1_private.verified_actor()) and revoked_at is null and (expires_at is null or expires_at>statement_timestamp()));

grant select(id,code,route_date,departure_order,created_at,status,version,purchase_order_id,purchase_order_code_snapshot,supplier_name_snapshot,fleet_unit_id,fleet_unit_code_snapshot,fleet_unit_plate_snapshot,trailer_plate_snapshot,source_commercial_version) on public.routes to aveliza_net09_reader;
grant select(id,operational_status,commercial_version,synced_commercial_version) on public.purchase_orders to aveliza_net09_reader;
grant select(id,purchase_order_id) on public.purchase_order_items to aveliza_net09_reader;
grant select(id,route_id,purchase_order_item_id,display_order,product_code_snapshot,product_name_snapshot,assigned_crates,actual_crates,birds_per_crate_snapshot) on public.route_lines to aveliza_net09_reader;
create policy net09_reader_route on public.routes for select to aveliza_net09_reader using(exists(select 1 from net09_t1_private.route_grants g where g.route_id=routes.id and g.purchase_order_id=routes.purchase_order_id));
create policy net09_reader_order on public.purchase_orders for select to aveliza_net09_reader using(exists(select 1 from net09_t1_private.route_grants g where g.purchase_order_id=purchase_orders.id));
create policy net09_reader_order_item on public.purchase_order_items for select to aveliza_net09_reader using(exists(select 1 from net09_t1_private.route_grants g where g.purchase_order_id=purchase_order_items.purchase_order_id));
create policy net09_reader_line on public.route_lines for select to aveliza_net09_reader using(exists(select 1 from net09_t1_private.route_grants g where g.route_id=route_lines.route_id));

-- Rechazar si PUBLIC u otra herencia ya proporciona al ejecutor columnas extra.
do $$ declare x record; begin
 for x in select c.oid,n.nspname,c.relname,a.attname from pg_catalog.pg_class c
 join pg_catalog.pg_namespace n on n.oid=c.relnamespace join pg_catalog.pg_attribute a on a.attrelid=c.oid
 where n.nspname='public' and c.relname in ('profiles','routes','purchase_orders','purchase_order_items','route_lines') and a.attnum>0 and not a.attisdropped
 and not ((c.relname='routes' and a.attname=any(array['id','code','route_date','departure_order','created_at','status','version','purchase_order_id','purchase_order_code_snapshot','supplier_name_snapshot','fleet_unit_id','fleet_unit_code_snapshot','fleet_unit_plate_snapshot','trailer_plate_snapshot','source_commercial_version']))
 or (c.relname='purchase_orders' and a.attname=any(array['id','operational_status','commercial_version','synced_commercial_version']))
 or (c.relname='purchase_order_items' and a.attname=any(array['id','purchase_order_id']))
 or (c.relname='route_lines' and a.attname=any(array['id','route_id','purchase_order_item_id','display_order','product_code_snapshot','product_name_snapshot','assigned_crates','actual_crates','birds_per_crate_snapshot'])))
 loop if pg_catalog.has_column_privilege('aveliza_net09_reader',x.oid,x.attname,'SELECT') then raise exception 'NET09_EXTRA_COLUMN_PRIVILEGE'; end if; end loop;
 if pg_catalog.pg_has_role('authenticated','aveliza_net09_reader','MEMBER') then raise exception 'NET09_ROLE_INHERITANCE'; end if;
end $$;

grant create on schema net09_t1_private to aveliza_net09_reader;
set local role aveliza_net09_reader;
create function net09_t1_private.assert_actor() returns uuid language plpgsql stable security invoker set search_path='' as $$
declare a uuid;begin a:=net09_t1_private.verified_actor();if a is null then raise exception 'NET09_DENIED' using errcode='42501';end if;return a;end $$;
create function net09_t1_private.list_routes(p_route_date date,p_limit integer,p_offset integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid; result jsonb;
begin
 actor:=net09_t1_private.assert_actor();
 if p_route_date is null or p_limit is distinct from 20 or p_offset is null or p_offset<0 or p_offset>180 or p_offset%20<>0 then raise exception 'NET09_INVALID' using errcode='22023'; end if;
 with limited as (
  select r.id,r.code,r.route_date,r.purchase_order_code_snapshot,r.fleet_unit_id,r.fleet_unit_code_snapshot,r.fleet_unit_plate_snapshot,r.status,r.version,r.departure_order,r.created_at
  from public.routes r join net09_t1_private.route_grants g on g.route_id=r.id and g.purchase_order_id=r.purchase_order_id and g.profile_id=actor
  join public.purchase_orders o on o.id=r.purchase_order_id
  where r.route_date=p_route_date and g.revoked_at is null and (g.expires_at is null or g.expires_at>statement_timestamp())
  order by r.departure_order,r.created_at desc,r.id desc limit p_limit+1 offset p_offset
 ), ranked as (select *,row_number() over(order by departure_order,created_at desc,id desc) rn from limited)
 select jsonb_build_object('items',coalesce(jsonb_agg(jsonb_build_object('id',id,'code',code,'date',route_date,'purchaseCode',purchase_order_code_snapshot,'vehicleId',fleet_unit_id,'vehicleCode',fleet_unit_code_snapshot,'plate',fleet_unit_plate_snapshot,'status',status,'version',version) order by rn) filter(where rn<=p_limit),'[]'::jsonb),'limit',p_limit,'offset',p_offset,'hasMore',coalesce(bool_or(rn>p_limit),false),'navigationLimitReached',coalesce(bool_or(rn>p_limit),false) and p_offset=180) into result from ranked;
 return result;
end $$;
create function net09_t1_private.route_detail(p_route_id uuid,p_line_limit integer) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare actor uuid; result jsonb; invalid_line boolean;
begin
 actor:=net09_t1_private.assert_actor();
 if p_route_id is null or p_line_limit is distinct from 50 then raise exception 'NET09_INVALID' using errcode='22023'; end if;
 if not exists(select 1 from public.routes r join net09_t1_private.route_grants g on g.route_id=r.id and g.purchase_order_id=r.purchase_order_id and g.profile_id=actor join public.purchase_orders o on o.id=r.purchase_order_id where r.id=p_route_id and g.revoked_at is null and (g.expires_at is null or g.expires_at>statement_timestamp())) then raise exception 'NET09_NOT_FOUND' using errcode='P0002'; end if;
 -- Examina solo las 51 líneas de la respuesta; cualquier cruce ambiguo deniega el detalle.
 with selected as (select l.purchase_order_item_id from public.route_lines l where l.route_id=p_route_id order by l.display_order,l.id limit p_line_limit+1)
 select exists(select 1 from selected l left join public.purchase_order_items i on i.id=l.purchase_order_item_id join public.routes r on r.id=p_route_id where i.id is null or i.purchase_order_id<>r.purchase_order_id) into invalid_line;
 if invalid_line then raise exception 'NET09_NOT_FOUND' using errcode='P0002'; end if;
 with selected as (select l.id,l.display_order,l.product_code_snapshot,l.product_name_snapshot,l.assigned_crates,l.actual_crates,l.birds_per_crate_snapshot from public.route_lines l where l.route_id=p_route_id order by l.display_order,l.id limit p_line_limit+1),
 ranked as (select *,row_number() over(order by display_order,id) rn from selected),
 projected as (select coalesce(jsonb_agg(jsonb_build_object('id',id,'productCode',product_code_snapshot,'product',product_name_snapshot,'assigned',assigned_crates,'actual',actual_crates,'density',birds_per_crate_snapshot) order by rn) filter(where rn<=p_line_limit),'[]'::jsonb) lines,coalesce(bool_or(rn>p_line_limit),false) more from ranked)
 select jsonb_build_object('id',r.id,'code',r.code,'status',r.status,'version',r.version,'purchaseCode',r.purchase_order_code_snapshot,'purchaseStatus',o.operational_status,'supplier',r.supplier_name_snapshot,'vehicleId',r.fleet_unit_id,'vehicleCode',r.fleet_unit_code_snapshot,'plate',r.fleet_unit_plate_snapshot,'trailer',r.trailer_plate_snapshot,'commercialVersion',o.commercial_version,'syncedCommercialVersion',o.synced_commercial_version,'sourceCommercialVersion',r.source_commercial_version,'lines',p.lines,'linesHasMore',p.more)
 into result from public.routes r join net09_t1_private.route_grants g on g.route_id=r.id and g.purchase_order_id=r.purchase_order_id and g.profile_id=actor join public.purchase_orders o on o.id=r.purchase_order_id cross join projected p where r.id=p_route_id and g.revoked_at is null and (g.expires_at is null or g.expires_at>statement_timestamp());
 if result is null then raise exception 'NET09_NOT_FOUND' using errcode='P0002'; end if;
 return result;
end $$;
revoke all on function net09_t1_private.assert_actor(),net09_t1_private.list_routes(date,integer,integer),net09_t1_private.route_detail(uuid,integer) from public,anon,authenticated,service_role;
grant execute on function net09_t1_private.list_routes(date,integer,integer),net09_t1_private.route_detail(uuid,integer) to authenticated;
set local role postgres;
revoke create on schema net09_t1_private from aveliza_net09_reader;
create function public.t1_ro_routes_by_date_v1(p_route_date date,p_limit integer,p_offset integer) returns jsonb language sql stable security invoker set search_path='' as $$ select net09_t1_private.list_routes(p_route_date,p_limit,p_offset) $$;
create function public.t1_ro_route_detail_v1(p_route_id uuid,p_line_limit integer) returns jsonb language sql stable security invoker set search_path='' as $$ select net09_t1_private.route_detail(p_route_id,p_line_limit) $$;
revoke all on function public.t1_ro_routes_by_date_v1(date,integer,integer),public.t1_ro_route_detail_v1(uuid,integer) from public,anon,service_role;
grant execute on function public.t1_ro_routes_by_date_v1(date,integer,integer),public.t1_ro_route_detail_v1(uuid,integer) to authenticated;
-- Conservar solo ADMIN para administración posterior; retirar SET y herencia.
grant aveliza_net09_reader to current_user with set false, inherit false;
commit;
