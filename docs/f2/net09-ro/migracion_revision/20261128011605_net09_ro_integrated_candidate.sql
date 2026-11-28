-- NET-09-RO: candidata VERSIONADA para revisión; NO APLICAR sin autorización.
-- Fuera de supabase/migrations; no contiene usuarios ni concesiones reales.
BEGIN;
DO $preflight$
DECLARE h text; n integer;
BEGIN
 IF current_user <> 'postgres' OR session_user <> 'postgres' OR current_database() <> 'postgres'
 OR current_setting('server_version_num')::integer < 170000 OR current_setting('server_version_num')::integer >= 180000
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND NOT rolsuper AND rolcreaterole AND rolbypassrls)
 THEN RAISE EXCEPTION 'NET09_INSTALLER_PRECONDITION'; END IF;
 IF to_regclass('supabase_migrations.schema_migrations') IS NULL THEN RAISE EXCEPTION 'NET09_HISTORY_MISSING'; END IF;
 SELECT count(*),md5(string_agg(version,',' ORDER BY version)) INTO n,h FROM supabase_migrations.schema_migrations;
 IF NOT ((n=87 AND h='72e5949ca6d470e2707ab819c5218938') OR (n=88 AND h='295b8434bd4679d86d1d6f62992b574e')) THEN RAISE EXCEPTION 'NET09_HISTORY_DRIFT'; END IF;
 IF NOT has_schema_privilege(current_user,'auth','USAGE') OR NOT has_function_privilege(current_user,'auth.uid()','EXECUTE') OR NOT has_function_privilege(current_user,'auth.jwt()','EXECUTE') OR NOT has_table_privilege(current_user,'auth.sessions','SELECT') THEN RAISE EXCEPTION 'NET09_AUTH_ACL_DRIFT'; END IF;
 IF (SELECT count(*) FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace ns ON ns.oid=c.relnamespace WHERE ns.nspname='public' AND c.relname IN ('profiles','routes','purchase_orders','purchase_order_items','route_lines','notifications') AND c.relkind='r' AND c.relrowsecurity AND pg_get_userbyid(c.relowner)='postgres')<>6 THEN RAISE EXCEPTION 'NET09_TABLES_DRIFT'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aveliza_net09_reader') OR EXISTS(SELECT 1 FROM pg_namespace WHERE nspname='net09_t1_private')
 OR to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') IS NOT NULL OR to_regprocedure('public.t1_ro_route_detail_v1(uuid,integer)') IS NOT NULL
 OR EXISTS(SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid JOIN pg_namespace ns ON ns.oid=t.typnamespace WHERE ns.nspname='public' AND t.typname='app_role' AND e.enumlabel='net09_viewer')
 THEN RAISE EXCEPTION 'NET09_ALREADY_EXISTS'; END IF;
 IF md5(pg_get_functiondef(to_regprocedure('public.is_active_user()'))) IS DISTINCT FROM 'd806d459b187bafd1a9caf68d00aecac'
 OR md5(pg_get_functiondef(to_regprocedure('public.farm_driver_has_route_to_farm(uuid)'))) IS DISTINCT FROM '96af5a301b0613aa3a742c2653752bad'
 OR md5(pg_get_functiondef(to_regprocedure('public.farm_driver_can_upload_media(uuid)'))) IS DISTINCT FROM '7fc5f6aa546f0506dd7a09dd01b9f382'
 OR md5(pg_get_functiondef(to_regprocedure('public.mileage_log_owned_by_current_driver(uuid)'))) IS DISTINCT FROM '999eada228a9d6b5c71bec7af0dfffe0'
 OR md5(pg_get_functiondef(to_regprocedure('public.mileage_log_photo_path_authorized(uuid,uuid)'))) IS DISTINCT FROM '600358bf379745ca39dc26321684281c'
 THEN RAISE EXCEPTION 'NET09_LEGACY_FUNCTION_DRIFT'; END IF;
END
$preflight$;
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

-- No sobrescribir funciones cuando el esquema difiera del corte G1 revisado.
do $$ begin
 if md5(pg_get_functiondef(to_regprocedure('t2.private_subject_eligible(uuid,uuid,text)'))) is distinct from '1b2d4753e95df49f72d2311934e4d0f2'
 or md5(pg_get_functiondef(to_regprocedure('t2.private_permission_command(uuid,text,jsonb,uuid)'))) is distinct from 'b388a3e7a2ec4fd409988da5780a5b31'
 then raise exception 'F3C_T2_DEFINITION_DRIFT';end if;
end $$;
CREATE OR REPLACE FUNCTION t2.private_subject_eligible(
 p_subject uuid,p_load uuid,p_action text
) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $eligible$
 SELECT EXISTS (
  SELECT 1 FROM t2.loads l
  JOIN public.profiles p ON p.id=p_subject AND p.is_active AND p.role::text IS DISTINCT FROM 'net09_viewer'
  WHERE l.id=p_load AND l.fleet_unit_id IS NOT NULL
  AND (
   (p_action IN ('transfer.record','empty.record','return.release',
                  'departure.approve','load.create_next')
      AND EXISTS(
        SELECT 1 FROM t2.operational_duties d
        WHERE d.profile_id=p.id AND d.duty_code='AUXILIAR'
          AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>now())
      ))
   OR (p_action='return.release' AND p.role::text='administrator')
   OR (p_action IN ('transfer.record','empty.record') AND p.role::text='driver'
        AND l.assigned_driver_profile_id=p.id
        AND EXISTS (
          SELECT 1 FROM t2.operational_duties d
          WHERE d.profile_id=p.id AND d.duty_code='CHOFER'
            AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>now())
        )
        AND (
           SELECT count(*) FROM public.drivers dr
           JOIN public.driver_fleet_assignments a ON a.driver_id=dr.id
           WHERE dr.profile_id=p.id AND dr.status='active'
             AND a.fleet_unit_id=l.fleet_unit_id
             AND a.start_date<=current_date
             AND a.end_date IS NULL
        )=1)
  )
 );
$eligible$;

CREATE OR REPLACE FUNCTION t2.private_permission_command(
 p_actor uuid, p_operation text, p_payload jsonb, p_request_key uuid
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path='' AS $command$
DECLARE
 v_profile uuid; v_load uuid; v_action text; v_mode text; v_reason text;
 v_expires timestamptz; v_duty text; v_duty_id uuid; v_grant_id uuid;
 v_hash text; v_existing t2.permission_operations%ROWTYPE;
 v_now timestamptz; v_result jsonb; v_count integer; v_expected integer;
 v_parent t2.loads%ROWTYPE; v_next_id uuid; v_driver uuid; v_orig t2.action_grants%ROWTYPE;
 v_rec record; v_ready t2.load_readiness%ROWTYPE; v_prev jsonb; v_expired uuid;
BEGIN
 IF p_actor IS NULL OR p_request_key IS NULL OR jsonb_typeof(p_payload)<>'object'
    OR p_operation NOT IN ('duty.assign','duty.revoke','grant','revoke','load.create_next')
 THEN RAISE EXCEPTION 'T2_BAD_REQUEST'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_actor AND is_active=true AND role::text IS DISTINCT FROM 'net09_viewer')
 THEN RAISE EXCEPTION 'T2_FORBIDDEN'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(262,2206);
 v_now:=clock_timestamp();
 v_hash:=pg_catalog.encode(extensions.digest(
    pg_catalog.convert_to(p_operation||'|'||p_payload::text,'UTF8'),'sha256'),'hex');
 SELECT * INTO v_existing FROM t2.permission_operations WHERE request_key=p_request_key FOR UPDATE;
 IF FOUND THEN
   IF v_existing.operation_type<>p_operation OR v_existing.payload_sha256<>v_hash
      OR v_existing.actor_profile_id<>p_actor OR v_existing.committed_at IS NULL
   THEN RAISE EXCEPTION 'T2_IDEMPOTENCY_CONFLICT'; END IF;
   -- A revoked permission must not resurrect via a replay of an earlier success.
   -- Replay of a mutation is a receipt, NOT a fresh authorization.
   RETURN v_existing.result_json || jsonb_build_object('replayed',true);
 END IF;
 IF p_operation IN ('duty.assign','duty.revoke','grant','revoke')
    AND NOT t2.private_manager(p_actor)
 THEN RAISE EXCEPTION 'T2_FORBIDDEN'; END IF;

 IF p_operation='duty.assign' THEN
   v_profile:=(p_payload->>'profile_id')::uuid;
   v_duty:=p_payload->>'duty_code';
   v_reason:=p_payload->>'reason';
   IF v_profile IS NULL OR v_duty NOT IN ('AUXILIAR','CHOFER')
     OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=v_profile AND p.is_active
       AND p.role::text IS DISTINCT FROM 'net09_viewer'
       AND (v_duty='AUXILIAR' OR p.role::text='driver'))
   THEN RAISE EXCEPTION 'T2_INVALID_SUBJECT'; END IF;
   IF v_duty='CHOFER' AND NOT EXISTS(
     SELECT 1 FROM public.drivers WHERE profile_id=v_profile AND status='active')
   THEN RAISE EXCEPTION 'T2_INVALID_DRIVER'; END IF;
   v_expires:=NULLIF(p_payload->>'expires_at','')::timestamptz;
   IF v_expires IS NOT NULL AND v_expires<=v_now
   THEN RAISE EXCEPTION 'T2_INVALID_EXPIRY'; END IF;
   UPDATE t2.operational_duties SET revoked_at=v_now,revoked_by=p_actor,
     reason='Expired duty replaced'
   WHERE profile_id=v_profile AND duty_code=v_duty AND revoked_at IS NULL
       AND valid_until IS NOT NULL AND valid_until<=v_now;
   IF EXISTS(SELECT 1 FROM t2.operational_duties WHERE profile_id=v_profile
      AND duty_code=v_duty AND revoked_at IS NULL)
   THEN RAISE EXCEPTION 'T2_DUTY_ALREADY_ACTIVE'; END IF;
   INSERT INTO t2.operational_duties(profile_id,duty_code,assigned_by,valid_until,reason)
   VALUES (v_profile,v_duty,p_actor,v_expires,v_reason) RETURNING id INTO v_duty_id;
   INSERT INTO t2.permission_audit_events(event_type,actor_profile_id,subject_profile_id,request_key)
   VALUES('DUTY_ASSIGNED',p_actor,v_profile,p_request_key);
   v_result:=jsonb_build_object('ok',true,'duty_id',v_duty_id);

 ELSIF p_operation='duty.revoke' THEN
   v_duty_id:=(p_payload->>'duty_id')::uuid;
   v_reason:=p_payload->>'reason';
   IF nullif(btrim(v_reason),'') IS NULL OR length(v_reason)>500
   THEN RAISE EXCEPTION 'T2_REASON_REQUIRED'; END IF;
   UPDATE t2.operational_duties SET revoked_at=v_now,revoked_by=p_actor,reason=v_reason
     WHERE id=v_duty_id AND revoked_at IS NULL RETURNING profile_id INTO v_profile;
   IF NOT FOUND THEN RAISE EXCEPTION 'T2_NOT_FOUND_OR_REVOKED'; END IF;
   INSERT INTO t2.permission_audit_events(event_type,actor_profile_id,subject_profile_id,request_key,reason)
   VALUES('DUTY_REVOKED',p_actor,v_profile,p_request_key,v_reason);
   v_result:=jsonb_build_object('ok',true,'revoked_duty_id',v_duty_id);

 ELSIF p_operation='grant' THEN
   v_profile:=(p_payload->>'profile_id')::uuid;
   v_load:=(p_payload->>'load_id')::uuid;
   v_action:=p_payload->>'action_code';
   v_reason:=p_payload->>'reason';
   IF v_action NOT IN ('transfer.record','empty.record','return.release',
                       'departure.approve','load.create_next')
     OR NOT t2.private_subject_eligible(v_profile,v_load,v_action)
   THEN RAISE EXCEPTION 'T2_INELIGIBLE_GRANT'; END IF;
   v_expires:=NULLIF(p_payload->>'expires_at','')::timestamptz;
   IF v_expires IS NOT NULL AND v_expires<=v_now
   THEN RAISE EXCEPTION 'T2_INVALID_EXPIRY'; END IF;
   -- Explicitly retire expired rights before replacing; unique partial index remains valid.
   FOR v_expired IN SELECT id FROM t2.action_grants WHERE profile_id=v_profile
     AND load_id=v_load AND action_code=v_action AND revoked_at IS NULL
     AND expires_at IS NOT NULL AND expires_at<=v_now LOOP
     UPDATE t2.action_grants SET revoked_at=v_now,revoked_by=p_actor,
       revocation_reason='Expired right replaced' WHERE id=v_expired;
   END LOOP;
   IF EXISTS(SELECT 1 FROM t2.action_grants WHERE profile_id=v_profile
     AND load_id=v_load AND action_code=v_action AND revoked_at IS NULL)
   THEN RAISE EXCEPTION 'T2_GRANT_ALREADY_ACTIVE'; END IF;
   INSERT INTO t2.action_grants(profile_id,load_id,action_code,grant_mode,
      granted_by,expires_at)
   VALUES(v_profile,v_load,v_action,'MANUAL',p_actor,v_expires)
   RETURNING id INTO v_grant_id;
   INSERT INTO t2.permission_audit_events(event_type,actor_profile_id,
      subject_profile_id,grant_id,target_load_id,request_key,reason)
   VALUES('MANUAL_GRANTED',p_actor,v_profile,v_grant_id,v_load,p_request_key,v_reason);
   v_result:=jsonb_build_object('ok',true,'grant_id',v_grant_id);

 ELSIF p_operation='revoke' THEN
   v_grant_id:=(p_payload->>'grant_id')::uuid;
   v_mode:=p_payload->>'mode';
   v_reason:=p_payload->>'reason';
   v_expected:=(p_payload->>'expected_count')::integer;
   IF nullif(btrim(v_reason),'') IS NULL OR length(v_reason)>500
      OR v_expected IS NULL OR v_expected<1
   THEN RAISE EXCEPTION 'T2_CONFIRMATION_REQUIRED'; END IF;
   v_prev:=t2.private_revoke_preview(p_actor,v_grant_id,v_mode);
   v_count:=(v_prev->>'affected_count')::integer;
   IF v_expected<>v_count OR v_count=0 THEN RAISE EXCEPTION 'T2_SCOPE_CHANGED'; END IF;
   FOR v_rec IN
     WITH RECURSIVE chain(id,path) AS (
       SELECT id,ARRAY[id] FROM t2.action_grants WHERE id=v_grant_id
       UNION ALL
       SELECT c.id,chain.path||c.id FROM t2.action_grants c JOIN chain
         ON c.inherited_from_grant_id=chain.id
       WHERE v_mode='SUBTREE' AND NOT c.id=ANY(chain.path)
     )
     SELECT g.id,g.profile_id,g.load_id FROM chain
        JOIN t2.action_grants g ON g.id=chain.id WHERE g.revoked_at IS NULL
   LOOP
     UPDATE t2.action_grants SET revoked_at=v_now,revoked_by=p_actor,
        revocation_reason=v_reason WHERE id=v_rec.id AND revoked_at IS NULL;
     INSERT INTO t2.permission_audit_events(event_type,actor_profile_id,
       subject_profile_id,grant_id,target_load_id,request_key,reason)
     VALUES(CASE WHEN v_mode='SUBTREE' THEN 'REVOKED_SUBTREE' ELSE 'REVOKED_LOAD' END,
       p_actor,v_rec.profile_id,v_rec.id,v_rec.load_id,p_request_key,v_reason);
   END LOOP;
   v_result:=jsonb_build_object('ok',true,'revoked_count',v_count,'mode',v_mode);

 ELSIF p_operation='load.create_next' THEN
   v_load:=(p_payload->>'previous_load_id')::uuid;
   v_driver:=(p_payload->>'driver_profile_id')::uuid;
   IF v_load IS NULL OR v_driver IS NULL
      OR NOT t2.private_permission_allowed(p_actor,v_load,'load.create_next')
   THEN RAISE EXCEPTION 'T2_NO_CREATE_PERMISSION'; END IF;
   SELECT * INTO v_parent FROM t2.loads WHERE id=v_load FOR UPDATE;
   IF NOT FOUND OR v_parent.fleet_unit_id IS NULL THEN
     RAISE EXCEPTION 'T2_INVALID_PARENT'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.fleet_units
     WHERE id=v_parent.fleet_unit_id AND status='active')
   THEN RAISE EXCEPTION 'T2_UNIT_INACTIVE'; END IF;
   IF EXISTS(SELECT 1 FROM t2.loads WHERE previous_load_id=v_load)
   THEN RAISE EXCEPTION 'T2_SUCCESSOR_ALREADY_EXISTS'; END IF;
   SELECT * INTO v_ready FROM t2.load_readiness WHERE load_id=v_load;
   IF NOT FOUND OR v_ready.physically_empty_certified IS DISTINCT FROM true
     OR v_ready.balance_zero_verified IS DISTINCT FROM true
     OR NOT EXISTS(
       SELECT 1 FROM public.profiles rp WHERE rp.id=v_ready.reviewed_by AND rp.is_active
         AND rp.role::text IS DISTINCT FROM 'net09_viewer'
         AND EXISTS(SELECT 1 FROM t2.operational_duties d
           WHERE d.profile_id=rp.id AND d.duty_code='AUXILIAR' AND d.revoked_at IS NULL
           AND (d.valid_until IS NULL OR d.valid_until>v_now))
     )
   THEN RAISE EXCEPTION 'T2_READINESS_NOT_VERIFIED'; END IF;
   IF NOT EXISTS(
     SELECT 1 FROM public.profiles p WHERE p.id=v_driver AND p.is_active
       AND p.role::text='driver'
   ) OR (
      SELECT count(*) FROM public.drivers d
      JOIN public.driver_fleet_assignments a ON a.driver_id=d.id
      WHERE d.profile_id=v_driver AND d.status='active'
        AND a.fleet_unit_id=v_parent.fleet_unit_id
        AND a.start_date<=current_date
        AND a.end_date IS NULL
   )<>1 THEN RAISE EXCEPTION 'T2_DRIVER_ASSIGNMENT_REQUIRED'; END IF;
   INSERT INTO t2.loads(fleet_unit_id,previous_load_id,
      assigned_driver_profile_id,created_by)
   VALUES(v_parent.fleet_unit_id,v_load,v_driver,p_actor) RETURNING id INTO v_next_id;
   -- No old-driver rights for a replacement driver. No blanket inherit.
   IF v_driver IS NOT DISTINCT FROM v_parent.assigned_driver_profile_id THEN
     FOR v_orig IN SELECT * FROM t2.action_grants
       WHERE load_id=v_load AND profile_id=v_driver
         AND action_code IN('transfer.record','empty.record')
         AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>v_now)
     LOOP
       IF NOT t2.private_permission_allowed(v_driver,v_load,v_orig.action_code)
          OR NOT t2.private_subject_eligible(v_driver,v_next_id,v_orig.action_code)
       THEN CONTINUE; END IF;
       INSERT INTO t2.action_grants(profile_id,load_id,action_code,grant_mode,
         inherited_from_grant_id,granted_by,expires_at,creation_request_key)
       VALUES(v_driver,v_next_id,v_orig.action_code,'INHERITED',
         v_orig.id,p_actor,v_orig.expires_at,p_request_key)
       RETURNING id INTO v_grant_id;
       INSERT INTO t2.permission_audit_events(event_type,actor_profile_id,
         subject_profile_id,grant_id,source_load_id,target_load_id,request_key)
       VALUES('AUTO_INHERITED',p_actor,v_driver,v_grant_id,v_load,v_next_id,p_request_key);
     END LOOP;
   END IF;
   v_result:=jsonb_build_object('ok',true,'load_id',v_next_id,
      'previous_load_id',v_load,'departure_approved',false,
      'inherited_grants',(SELECT count(*) FROM t2.action_grants
        WHERE load_id=v_next_id AND grant_mode='INHERITED'));
 END IF;

 INSERT INTO t2.permission_operations(request_key,operation_type,payload_sha256,
    actor_profile_id,result_json,committed_at)
 VALUES (p_request_key,p_operation,v_hash,p_actor,v_result,v_now);
 RETURN v_result;
END $command$;

-- Verificar los cuerpos vigentes de los dos verificadores P07 antes de reemplazarlos.
do $$ begin
 if md5(pg_get_functiondef(to_regprocedure('persist07_identity_review.live_actor(boolean)'))) is distinct from 'af4bbe68d8806828b4fbcd2eeb5a5cfb'
 or md5(pg_get_functiondef(to_regprocedure('persist07_rpc_review.resolve_principal(boolean)'))) is distinct from '938ac60c12891e6a2ebbe4faad075877'
 then raise exception 'F3C_P07_DEFINITION_DRIFT';end if;
end $$;
CREATE OR REPLACE FUNCTION persist07_identity_review.live_actor(p_write boolean)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb; a uuid; s uuid;
BEGIN
 IF session_user<>'authenticator' OR current_setting('role',true) IS DISTINCT FROM 'authenticated' THEN RETURN NULL; END IF;
 BEGIN
  c:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR c->>'role' IS DISTINCT FROM 'authenticated'
  OR c->>'aud' IS DISTINCT FROM 'authenticated' OR c->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
  OR jsonb_typeof(c->'exp') IS DISTINCT FROM 'number'
  OR (c->>'exp')::numeric<=extract(epoch FROM clock_timestamp()) THEN RETURN NULL; END IF;
  a:=auth.uid(); s:=(c->>'session_id')::uuid;
  IF a IS NULL OR s IS NULL OR a IS DISTINCT FROM (c->>'sub')::uuid THEN RETURN NULL; END IF;
 EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
 END;
 IF NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp())
 OR (p_write AND NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp()))
 THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.sessions ss JOIN public.profiles p ON p.id=ss.user_id
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND p.role::text NOT IN ('qa_viewer','net09_viewer') AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()))
 THEN RETURN NULL; END IF;
 RETURN a;
END $$;

CREATE OR REPLACE FUNCTION persist07_rpc_review.resolve_principal(p_write boolean)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE claims jsonb; a uuid; s uuid; principal uuid;
BEGIN
 IF session_user <> 'authenticator' OR current_setting('role',true) IS DISTINCT FROM 'authenticated' THEN RETURN NULL; END IF;
 BEGIN
  claims:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  IF jsonb_typeof(claims) IS DISTINCT FROM 'object' OR claims->>'role' IS DISTINCT FROM 'authenticated'
     OR claims->>'aud' IS DISTINCT FROM 'authenticated' OR claims->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
     OR jsonb_typeof(claims->'exp') IS DISTINCT FROM 'number'
     OR (claims->>'exp')::numeric<=extract(epoch FROM clock_timestamp())
  THEN RETURN NULL; END IF;
  a:=auth.uid(); s:=(claims->>'session_id')::uuid;
  IF a IS NULL OR s IS NULL OR a IS DISTINCT FROM (claims->>'sub')::uuid THEN RETURN NULL; END IF;
 EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
 END;
 IF NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp())
 OR (p_write AND NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp()))
 THEN RETURN NULL; END IF;
 -- One explicit identity mapping; new valid Auth session needs no per-session P06 admission.
 -- Equality of roles is deliberately conservative; not a production duty-mapping contract.
 SELECT b.principal_id INTO principal
 FROM persist06_cloud_gate.actor_bindings b
 JOIN auth.sessions ss ON ss.user_id=b.auth_actor AND ss.id=s
 JOIN public.profiles live ON live.id=b.auth_actor
 JOIN persist06_cloud_identity.profiles mapped ON mapped.id=b.principal_id
 WHERE b.auth_actor=a AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp())
 AND live.is_active AND mapped.is_active AND live.role::text=mapped.role::text AND live.role::text <> 'net09_viewer';
 RETURN principal;
END $$;

-- P06: mantener las verificaciones firmadas y excluir el perfil dedicado.
DO $$ BEGIN
 IF md5(pg_get_functiondef(to_regprocedure('persist06_cloud_gate.verify_admitted_session(uuid,uuid,text,text,uuid,text,bigint,text)'))) IS DISTINCT FROM 'c927fe83940b28cd8f1299e79fc52e86'
 OR md5(pg_get_functiondef(to_regprocedure('persist06_cloud_gate.verify_write_session(uuid,uuid,text,text,uuid,text,bigint,text)'))) IS DISTINCT FROM '3b0789b735a4e8cd709c6845ce8303dc'
 OR md5(pg_get_functiondef(to_regprocedure('persist06_cloud_gate.verify_evidence_session(uuid,uuid,text,text,uuid,text,bigint,text)'))) IS DISTINCT FROM 'f767d5703fb6c5a502c8a8153bf5654d' THEN RAISE EXCEPTION 'NET09_P06_DEFINITION_DRIFT'; END IF;
END $$;
CREATE OR REPLACE FUNCTION persist06_cloud_gate.verify_admitted_session(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $bridge$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint;
BEGIN
 IF session_user<>'aveliza_p06_cloud_ro' OR current_setting('transaction_read_only')<>'on'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR m NOT IN ('DISPATCH','RECEPTION','REPARTO') OR op NOT IN ('READ','SNAPSHOT')
 THEN RETURN false; END IF;
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp()) THEN RETURN false; END IF;
 SELECT sk.secret INTO secret FROM persist06_cloud_gate.signing_key sk WHERE singleton;
 IF secret IS NULL THEN RETURN false; END IF;
 expected:=extensions.hmac(convert_to('P06B-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 OR auth.uid() IS DISTINCT FROM a THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings b JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=a AND ad.session_id=s AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND p.is_active) THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions ss JOIN public.profiles p ON p.id=ss.user_id
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND p.role::text IS DISTINCT FROM 'net09_viewer' AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()));
END $bridge$;

CREATE OR REPLACE FUNCTION persist06_cloud_gate.verify_write_session(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $bridge$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint;
BEGIN
 IF session_user<>'aveliza_p06_cloud_rw' OR current_setting('transaction_read_only')<>'off'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR NOT ((m='DISPATCH' AND op IN ('ASSIGN','CANCEL','REASSIGN')) OR (m='RECEPTION' AND op IN ('CORRECT','RECORD','CLOSE','RECEIVE')) OR (m='REPARTO' AND op IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT')))
 THEN RETURN false; END IF;
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp()) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp()) THEN RETURN false; END IF;
 SELECT sk.secret INTO secret FROM persist06_cloud_gate.write_signing_key sk WHERE singleton;
 IF secret IS NULL THEN RETURN false; END IF;
 expected:=extensions.hmac(convert_to('P06W-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 OR auth.uid() IS DISTINCT FROM a THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings b JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor JOIN persist06_cloud_gate.write_admissions wa ON wa.actor=ad.actor AND wa.session_id=ad.session_id AND wa.module=m JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=a AND ad.session_id=s AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND wa.revoked_at IS NULL AND wa.expires_at>clock_timestamp() AND p.is_active) THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions ss JOIN public.profiles p ON p.id=ss.user_id
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND p.role::text IS DISTINCT FROM 'net09_viewer' AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()));
END $bridge$;

CREATE OR REPLACE FUNCTION persist06_cloud_gate.verify_evidence_session(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $bridge$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint;
BEGIN
 IF session_user<>'aveliza_p06_cloud_evidence' OR current_setting('transaction_read_only')<>'off'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR NOT (m IN ('RECEPTION','REPARTO') AND op IN ('INIT','FINALIZE'))
 THEN RETURN false; END IF;
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp()) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp()) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE singleton AND enabled AND expires_at>clock_timestamp()) THEN RETURN false; END IF;
 SELECT sk.secret INTO secret FROM persist06_cloud_gate.evidence_signing_key sk WHERE singleton;
 IF secret IS NULL THEN RETURN false; END IF;
 expected:=extensions.hmac(convert_to('P06E-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 OR auth.uid() IS DISTINCT FROM a THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings b JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor JOIN persist06_cloud_gate.write_admissions wa ON wa.actor=ad.actor AND wa.session_id=ad.session_id AND wa.module=m JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=a AND ad.session_id=s AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND wa.revoked_at IS NULL AND wa.expires_at>clock_timestamp() AND p.is_active) THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions ss JOIN public.profiles p ON p.id=ss.user_id
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND p.role::text IS DISTINCT FROM 'net09_viewer' AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()));
END $bridge$;

COMMIT;
