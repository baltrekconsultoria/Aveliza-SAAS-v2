-- Base desechable y datos sinteticos. Prueba del candidato 20261217300000: lectura por sede, escritura solo administrador.
\set ON_ERROR_STOP 1
do $$begin
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
end$$;
create schema auth;
create function auth.jwt() returns jsonb language sql stable as $$select nullif(current_setting('request.jwt.claims',true),'')::jsonb$$;
create function auth.uid() returns uuid language sql stable as $$select (auth.jwt()->>'sub')::uuid$$;
create table public.profiles(id uuid primary key,role text,is_active boolean);
create table public.destinations(id uuid primary key,code text,name text);
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as
 $$select coalesce((select p.is_active and p.role='administrator' from public.profiles p where p.id=auth.uid()),false)$$;
grant usage on schema public,auth to authenticated; grant select on public.profiles,public.destinations to authenticated;
insert into public.profiles values('a0000000-0000-4000-8000-000000000001','administrator',true),
 ('a0000000-0000-4000-8000-000000000002','operator',true),('a0000000-0000-4000-8000-000000000003','operator',true);
insert into public.destinations values('d0000000-0000-4000-8000-000000000001','D1','BAMBUES'),('d0000000-0000-4000-8000-000000000002','D2','ICA');

\ir ../../supabase/candidates/20261217300000_f2_sites.sql

create function public.t_as(who text,stmt text) returns text language plpgsql as $$
declare r text;
begin
 perform set_config('request.jwt.claims',json_build_object('sub',who)::text,true);
 set local role authenticated;
 begin execute stmt; r:='OK'; exception when others then r:=sqlstate; end;
 reset role; return r;
end$$;
create function public.t_count(who text,tbl text) returns bigint language plpgsql as $$
declare n bigint;
begin
 perform set_config('request.jwt.claims',json_build_object('sub',who)::text,true);
 set local role authenticated; execute 'select count(*) from '||tbl into n; reset role; return n;
end$$;
grant execute on function public.t_as(text,text),public.t_count(text,text) to authenticated;

do $$
declare adm text:='a0000000-0000-4000-8000-000000000001'; op text:='a0000000-0000-4000-8000-000000000002'; other text:='a0000000-0000-4000-8000-000000000003'; got text; s1 uuid; s2 uuid;
begin
 -- El administrador crea dos sedes, asocia destinos, usuarios y puntos de pesaje.
 got:=public.t_as(adm,$q$insert into public.sites(code,name) values('bambues','Bambues'),('ica','Ica')$q$); if got<>'OK' then raise exception 'ADMIN_SITES %',got; end if;
 select id into s1 from public.sites where code='bambues'; select id into s2 from public.sites where code='ica';
 got:=public.t_as(adm,format($q$insert into public.site_destinations(destination_id,site_id) values('d0000000-0000-4000-8000-000000000001','%s'),('d0000000-0000-4000-8000-000000000002','%s')$q$,s1,s2));
 if got<>'OK' then raise exception 'ADMIN_DESTINATIONS %',got; end if;
 got:=public.t_as(adm,format($q$insert into public.site_users(profile_id,site_id) values('%s','%s'),('%s','%s')$q$,op,s1,other,s2)); if got<>'OK' then raise exception 'ADMIN_USERS %',got; end if;
 got:=public.t_as(adm,format($q$insert into public.site_weighing_points values('BAL-01','%s'),('BAL-02','%s')$q$,s1,s2)); if got<>'OK' then raise exception 'ADMIN_SCALES %',got; end if;
 -- Un destino inexistente se rechaza.
 got:=public.t_as(adm,format($q$insert into public.site_destinations values('d0000000-0000-4000-8000-0000000000ff','%s')$q$,s1)); if got<>'23503' then raise exception 'UNKNOWN_DESTINATION %',got; end if;
 -- El usuario operativo ve solo su sede, su destino y su punto de pesaje.
 if public.t_count(op,'public.sites')<>1 or public.t_count(op,'public.site_destinations')<>1 or public.t_count(op,'public.site_weighing_points')<>1 or public.t_count(op,'public.site_users')<>1 then
  raise exception 'OPERATOR_SCOPE'; end if;
 -- El administrador ve todo.
 if public.t_count(adm,'public.sites')<>2 or public.t_count(adm,'public.site_users')<>2 then raise exception 'ADMIN_SCOPE'; end if;
 -- Un usuario operativo no cambia su propia sede ni crea sedes, destinos ni puntos de pesaje.
 got:=public.t_as(op,format($q$update public.site_users set site_id='%s' where profile_id='%s'$q$,s2,op));
 if got<>'OK' or (select site_id from public.site_users where profile_id=op::uuid)<>s1 then raise exception 'OPERATOR_CHANGED_SITE %',got; end if;
 if public.t_as(op,$q$insert into public.sites(code,name) values('cusco','Cusco')$q$)<>'42501' then raise exception 'OPERATOR_CREATED_SITE'; end if;
 if public.t_as(op,format($q$insert into public.site_users values('%s','%s')$q$,other,s1))<>'42501' then raise exception 'OPERATOR_ASSIGNED'; end if;
 if public.t_as(op,format($q$insert into public.site_weighing_points values('BAL-09','%s')$q$,s1))<>'42501' then raise exception 'OPERATOR_SCALE'; end if;
 -- Homologacion comercial (Bambues = ATE, BAMBUES, BRASA, SJL): el administrador la configura; una zona pertenece a una sola sede;
 -- el valor vacio no se asigna; el operativo solo la lee y no la cambia.
 got:=public.t_as(adm,format($q$insert into public.site_commercial_zones(zone_value,site_id) values('ATE','%s'),('BAMBUES','%s'),('BRASA','%s'),('SJL','%s'),('ICA','%s')$q$,s1,s1,s1,s1,s2));
 if got<>'OK' then raise exception 'ADMIN_ZONES %',got; end if;
 if public.t_as(adm,format($q$insert into public.site_commercial_zones values('ATE','%s')$q$,s2))<>'23505' then raise exception 'ZONE_TWICE'; end if;
 if public.t_as(adm,format($q$insert into public.site_commercial_zones values('','%s')$q$,s1))<>'23514' then raise exception 'ZONE_EMPTY'; end if;
 if public.t_as(adm,format($q$insert into public.site_commercial_zones values('sjl','%s')$q$,s1))<>'23514' then raise exception 'ZONE_NOT_NORMALIZED'; end if;
 if public.t_count(op,'public.site_commercial_zones')<>4 or public.t_count(adm,'public.site_commercial_zones')<>5 then raise exception 'ZONE_SCOPE'; end if;
 if public.t_as(op,format($q$insert into public.site_commercial_zones values('TRAPICHE','%s')$q$,s1))<>'42501' then raise exception 'OPERATOR_ZONE'; end if;
 -- Sin sesion no se lee nada.
 if public.t_as('00000000-0000-4000-8000-000000000000','select count(*) from public.sites')<>'OK' or public.t_count('00000000-0000-4000-8000-000000000000','public.sites')<>0 then raise exception 'ANON_SCOPE'; end if;
 raise notice 'SITES_PASS';
end$$;

\ir ../../supabase/candidates/20261217300000_f2_sites.rollback.sql
do $$begin if to_regclass('public.sites') is not null or to_regclass('public.site_users') is not null or to_regprocedure('public.site_destination_exists()') is not null then raise exception 'SITES_ROLLBACK_FAIL'; end if; raise notice 'SITES_ROLLBACK_PASS';end$$;
