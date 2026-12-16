-- Base desechable y datos sinteticos. Prueba focal de 20261216230000. Ejecutar en una base vacia.
\set ON_ERROR_STOP on
do $$begin
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role nologin; end if;
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin; end if;
 if not exists(select 1 from pg_roles where rolname='authenticator') then create role authenticator nologin; end if;
 if not exists(select 1 from pg_roles where rolname='aveliza_net09_reader') then create role aveliza_net09_reader nologin noinherit; end if;
end$$;
grant authenticated to authenticator;
create schema auth;
create table auth.users(id uuid primary key);
create table auth.sessions(id uuid primary key,user_id uuid,not_after timestamptz);
create table public.profiles(id uuid primary key,is_active boolean,role text not null default 'net09_viewer');
create function auth.uid() returns uuid language sql stable as $$select (current_setting('request.jwt.claims',true)::jsonb->>'sub')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select current_setting('request.jwt.claims',true)::jsonb$$;
create function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$select $2='o'$$;
create schema persist07_sales_api;
create function persist07_sales_api.can_read_orders() returns boolean language sql stable as $$select true$$;
-- Lectura NET09 simulada con el mismo propietario y contrato: la ruta b es Bambues, la e esta excluida.
create schema net09_t1_private;
grant usage on schema net09_t1_private to authenticated,aveliza_net09_reader;
create function net09_t1_private.route_supply(p_route_id uuid,p_line_limit integer) returns jsonb language sql stable security definer set search_path='' as $$
 select case when session_user<>'authenticator' or current_setting('role',true) is distinct from 'authenticated' then null else jsonb_build_object(
  'routeStatus',case when p_route_id='c0000000-0000-4000-8000-000000000001' then 'cancelled' else 'scheduled' end,'routeVersion',case when p_route_id='d0000000-0000-4000-8000-000000000001' then 2 else 1 end,'destinationId',case when p_route_id::text ~ '^[bcd]' then '9f014d6e-6291-42af-881d-5c583944a275' else '65099a37-ad55-464e-a7f8-9d18ba1a1187' end,
  'lines',jsonb_build_array(jsonb_build_object('routeLineId','line-1'))) end$$;
alter function net09_t1_private.route_supply(uuid,integer) owner to aveliza_net09_reader;

\ir ../../supabase/candidates/20261214210028_f2_evaluation_session_persistence.sql
\ir ../../supabase/candidates/20261215170000_f2_evaluation_origin_validation.sql
\ir ../../supabase/candidates/20261215240000_f2_evaluation_physical_capture_and_bambues.sql
\ir ../../supabase/candidates/20261216100000_f2_evaluation_capture_annulment.sql
\ir ../../supabase/candidates/20261216150000_f2_evaluation_operation_records.sql
\ir ../../supabase/candidates/20261216200000_f2_evaluation_supervisor_scope.sql
\ir ../../supabase/candidates/20261216230000_f2_evaluation_order_limits.sql

insert into auth.sessions values ('71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',now()+interval '1 hour');
insert into public.profiles(id,is_active) values ('70000000-0000-4000-8000-000000000001',true);
insert into f2_eval_private.actor_scope(actor,day,expires_at) values ('70000000-0000-4000-8000-000000000001','2026-12-01',now()+interval '1 hour');

create function public.t_save(rev int,n int,p jsonb) returns text language plpgsql as $$
begin
 perform set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000001","session_id":"71000000-0000-4000-8000-000000000001","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
 perform public.f2_eval_session_save('2026-12-01',rev,('72000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,p);
 return 'OK';
exception when others then return sqlerrm;
end$$;
grant execute on function public.t_save(int,int,jsonb) to authenticated; grant usage on schema public to service_role;
create table public.results(k text,v text); grant insert on public.results to authenticated;
create function public.p(plans text,cells text default '[]') returns jsonb language sql as $$
 select jsonb_build_object('plans',plans::jsonb,'history','[]'::jsonb,'trailers','[]'::jsonb,'origins','[]'::jsonb,'captures','[]'::jsonb,'gridDistribution',jsonb_build_object('cells',cells::jsonb,'sequence','[]'::jsonb))$$;
grant execute on function public.p(text,text) to authenticated;

-- Sesion guardada antes de instalar la regla: se conserva sin exigir referencia a lo que no cambia.
alter table f2_eval_private.session_current disable trigger f2_eval_order_limits;
set session authorization authenticator; set role authenticated;
insert into public.results select '00_previa',public.t_save(0,1,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9}]'));
reset role; reset session authorization;
alter table f2_eval_private.session_current enable trigger f2_eval_order_limits;

set session authorization authenticator; set role authenticated;
insert into public.results select '01_sin_referencia',public.t_save(1,2,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":2,"male":2,"female":0}]'));
do $$begin
 begin perform public.f2_eval_record_order_limits('70000000-0000-4000-8000-000000000001','2026-12-01','[]','[]'); raise exception 'EVAL_LIMITS_EXPOSED'; exception when insufficient_privilege then null; end;
end$$;
reset role; reset session authorization;
set role service_role;
select public.f2_eval_record_order_limits('70000000-0000-4000-8000-000000000001','2026-12-01','["o"]','[{"orderId":"o","lineId":"l","unit":"JABAS","male":3,"female":2,"quantity":null},{"orderId":"o","lineId":"g","unit":"UND","quantity":13,"product":"Gallina Doble"},{"orderId":"o","lineId":"x","unit":"JABAS","male":3,"female":2,"quantity":5},{"orderId":"o","lineId":"z","unit":"JABAS"},{"orderId":"o","lineId":"u","unit":"UND","male":10,"female":0}]');
reset role;
set session authorization authenticator; set role authenticated;
insert into public.results select '02_dentro',public.t_save(1,3,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":3,"male":3,"female":0}]','[{"orderId":"o","lineId":"l","supplier":"S","part":"male","amount":3}]'));
insert into public.results select '03_excede_macho',public.t_save(2,4,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":4,"male":4,"female":0}]'));
insert into public.results select '04_excede_total',public.t_save(2,5,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":3,"male":3,"female":0},{"id":"b","orderId":"o","lineId":"l","crates":3}]'));
insert into public.results select '05_gallinas',public.t_save(2,6,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"g1","orderId":"o","lineId":"g","crates":2},{"id":"g2","orderId":"o","lineId":"g","crates":2}]'));
insert into public.results select '06_grilla_excede',public.t_save(2,7,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":3,"male":3,"female":0}]','[{"orderId":"o","lineId":"l","supplier":"S","part":"female","amount":2},{"orderId":"o","lineId":"l","supplier":"T","part":"female","amount":1}]'));
-- Cantidad no se suma a M+H; tope siempre definido; unidades de gallina acumuladas entre proveedores.
create temp table base(plans jsonb);
insert into base values ('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":3,"male":3,"female":0}]');
insert into public.results select '07_cantidad_no_suma',public.t_save(2,9,public.p((select (plans||'[{"id":"x","orderId":"o","lineId":"x","crates":6}]')::text from base)));
insert into public.results select '08_cantidad_en_mh',public.t_save(2,10,public.p((select plans::text from base),'[{"orderId":"o","lineId":"x","supplier":"S","part":"quantity","amount":1}]'));
insert into public.results select '09_sin_cantidad',public.t_save(2,11,public.p((select (plans||'[{"id":"z","orderId":"o","lineId":"z","crates":1}]')::text from base)));
insert into public.results select '10_und_mh',public.t_save(2,12,public.p((select (plans||'[{"id":"u","orderId":"o","lineId":"u","crates":1}]')::text from base)));
insert into public.results select '11_unidades_excede',public.t_save(2,13,public.p((select plans::text from base),'[{"orderId":"o","lineId":"g","supplier":"S","part":"quantity","amount":8},{"orderId":"o","lineId":"g","supplier":"T","part":"quantity","amount":6}]'));
insert into public.results select '12_parciales',public.t_save(2,14,public.p((select (plans||'[{"id":"g1","orderId":"o","lineId":"g","crates":2},{"id":"g2","orderId":"o","lineId":"g","crates":1},{"id":"x","orderId":"o","lineId":"x","crates":5}]')::text from base),'[{"orderId":"o","lineId":"g","supplier":"S","part":"quantity","amount":8},{"orderId":"o","lineId":"g","supplier":"T","part":"quantity","amount":5}]'));
reset role; reset session authorization;
-- Referencia vencida o sustituida: no acredita.
update f2_eval_private.order_limits set expires_at=clock_timestamp()-interval '1 second';
set session authorization authenticator; set role authenticated;
insert into public.results select '13_vencida',public.t_save(3,8,public.p('[{"id":"v","orderId":"o","lineId":"viejo","crates":9},{"id":"a","orderId":"o","lineId":"l","crates":1}]'));
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'00_previa=OK 01_sin_referencia=EVAL_ORDER_UNVERIFIED 02_dentro=OK 03_excede_macho=EVAL_ORDER_LIMIT 04_excede_total=EVAL_ORDER_LIMIT 05_gallinas=EVAL_ORDER_LIMIT 06_grilla_excede=EVAL_ORDER_LIMIT 07_cantidad_no_suma=EVAL_ORDER_LIMIT 08_cantidad_en_mh=EVAL_ORDER_LIMIT 09_sin_cantidad=EVAL_ORDER_LIMIT 10_und_mh=EVAL_ORDER_LIMIT 11_unidades_excede=EVAL_ORDER_LIMIT 12_parciales=OK 13_vencida=EVAL_ORDER_UNVERIFIED' then raise exception 'EVAL_ORDER_FAIL %',got; end if;
 raise notice 'EVAL_ORDER_PASS %',got;
end$$;

\ir ../../supabase/candidates/20261216230000_f2_evaluation_order_limits.rollback.sql
do $$begin
 if to_regclass('f2_eval_private.order_limits') is not null or to_regprocedure('public.f2_eval_record_order_limits(uuid,date,jsonb,jsonb)') is not null then raise exception 'EVAL_ORDER_ROLLBACK'; end if;
 raise notice 'EVAL_ORDER_ROLLBACK_PASS';
end$$;

-- Tara validada en servidor (20261216240000), aislada del resto de reglas. La pesada previa conserva su tara.
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=jsonb_set(payload,'{captures}','[{"id":"h","crate":"JA","tarePerCrate":6.0}]');
\ir ../../supabase/candidates/20261216240000_f2_evaluation_crate_tares.sql
alter table f2_eval_private.session_current enable trigger f2_eval_crate_tares;
do $$
declare got text:=''; extra text;
begin
 foreach extra in array array['{"id":"n","crate":"C","tarePerCrate":7.05}','{"id":"n2","crate":"JA","tarePerCrate":6.0}','{"id":"n3","crate":"JR","tarePerCrate":7}'] loop
  begin
   update f2_eval_private.session_current set payload=jsonb_set(payload,'{captures}',(payload->'captures')||extra::jsonb);
   got:=got||'OK ';
  exception when others then got:=got||sqlerrm||' ';
  end;
 end loop;
 if got<>'OK EVAL_TARE EVAL_TARE ' then raise exception 'EVAL_TARE_FAIL %',got; end if;
 raise notice 'EVAL_TARE_PASS %',got;
end$$;

-- Jornada compartida (20261216250000): el miembro lee y guarda la sesion del titular, con revision y autor.
\ir ../../supabase/candidates/20261216230000_f2_evaluation_order_limits.sql
drop trigger f2_eval_crate_tares on f2_eval_private.session_current;
create table public.routes(id uuid primary key,purchase_order_id uuid,supplier_name_snapshot text);
create table public.route_lines(id uuid primary key,route_id uuid);
create table net09_t1_private.route_grants(profile_id uuid,route_id uuid,purchase_order_id uuid,expires_at timestamptz,revoked_at timestamptz);
insert into public.routes values ('a1000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001','S');
insert into public.route_lines values ('a3000000-0000-4000-8000-000000000001','a1000000-0000-4000-8000-000000000001');
-- El pedido 'p' solo lo puede leer el titular.
create or replace function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$
 select $2='o' or ($2='p' and current_setting('request.jwt.claims',true)::jsonb->>'sub'='70000000-0000-4000-8000-000000000001')$$;
\ir ../../supabase/candidates/20261216250000_f2_evaluation_shared_days.sql
alter table f2_eval_private.session_current enable trigger user;
update f2_eval_private.session_current set payload=public.p('[]');
insert into auth.sessions values ('71000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000002',now()+interval '1 hour');
insert into public.profiles(id,is_active) values ('70000000-0000-4000-8000-000000000002',true);
insert into f2_eval_private.actor_scope(actor,day,expires_at) values ('70000000-0000-4000-8000-000000000002','2026-12-01',now()+interval '1 hour');
create function public.t_member(rev int,n int) returns text language plpgsql as $$
declare seen jsonb;
begin
 perform set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000002","session_id":"71000000-0000-4000-8000-000000000002","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
 seen:=public.f2_eval_session_load('2026-12-01');
 if rev is null then return seen->>'revision'; end if;
 perform public.f2_eval_session_save('2026-12-01',rev,('73000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,public.p('[]'));
 return 'OK';
exception when others then return sqlerrm;
end$$;
grant execute on function public.t_member(int,int) to authenticated;
truncate public.results;
create function public.f2_eval_session_load_rev() returns bigint language sql security definer as $$
 select revision from f2_eval_private.session_current where actor='70000000-0000-4000-8000-000000000001' and day='2026-12-01'$$;
grant execute on function public.f2_eval_session_load_rev() to authenticated;
-- Guardado individual despues de instalar: sin miembros no cambia nada.
set role service_role;
select public.f2_eval_record_order_limits('70000000-0000-4000-8000-000000000001','2026-12-01','["o"]','[{"orderId":"o","lineId":"l","unit":"JABAS","male":3,"female":2}]');
reset role;
set session authorization authenticator; set role authenticated;
insert into public.results select '0_individual',public.t_save((select revision::int from (select (public.f2_eval_session_load_rev())::int revision) z),20,public.p('[{"id":"a","orderId":"o","lineId":"l","crates":2,"male":2,"female":0}]','[{"orderId":"o","lineId":"l","supplier":"S","part":"male","amount":2}]'));
reset role; reset session authorization;
set session authorization authenticator; set role authenticated;
insert into public.results select '1_sin_miembro',public.t_member(null,0);
reset role; reset session authorization;
insert into f2_eval_private.day_members(day,actor,owner,level,expires_at) values ('2026-12-01','70000000-0000-4000-8000-000000000002','70000000-0000-4000-8000-000000000001','operador',now()+interval '1 hour');
create table public.owner_rev as select revision::int rev from f2_eval_private.session_current where actor='70000000-0000-4000-8000-000000000001';
grant select on public.owner_rev to authenticated;
set session authorization authenticator; set role authenticated;
insert into public.results select '2_compartida',case when public.t_member(null,0)=(select rev::text from public.owner_rev) then 'OK' else 'NO' end;
insert into public.results select '3_guarda',public.t_member((select rev from public.owner_rev),1);
insert into public.results select '4_revision_vieja',public.t_member((select rev from public.owner_rev),2);
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'0_individual=OK 1_sin_miembro=0 2_compartida=OK 3_guarda=OK 4_revision_vieja=EVAL_REVISION_CONFLICT'
    or not exists(select 1 from f2_eval_private.session_history where actor='70000000-0000-4000-8000-000000000001' and saved_by='70000000-0000-4000-8000-000000000002')
    or exists(select 1 from f2_eval_private.session_current where actor='70000000-0000-4000-8000-000000000002') then raise exception 'EVAL_SHARED_FAIL %',got; end if;
 raise notice 'EVAL_SHARED_PASS %',got;
end$$;

-- Lectura por concesion: un pedido o una ruta sin autorizacion niega la sesion compartida a ese operador.
truncate public.results;
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=public.p('[]','[{"orderId":"p","lineId":"l","supplier":"S","part":"male","amount":1}]') where actor='70000000-0000-4000-8000-000000000001';
alter table f2_eval_private.session_current enable trigger user;
-- Guardado directo sin cargar antes: tampoco puede reemplazar contenido que no puede leer.
create function public.t_shared() returns text language plpgsql as $$
begin
 perform set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000002","session_id":"71000000-0000-4000-8000-000000000002","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
 return public.f2_eval_day_shared('2026-12-01')::text;
end$$;
grant execute on function public.t_shared() to authenticated;
create function public.t_member_save(rev int,n int) returns text language plpgsql as $$
begin
 perform set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-000000000002","session_id":"71000000-0000-4000-8000-000000000002","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',true);
 perform public.f2_eval_session_save('2026-12-01',rev,('73000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,public.p('[]'));
 return 'OK';
exception when others then return sqlerrm;
end$$;
grant execute on function public.t_member_save(int,int) to authenticated;
set session authorization authenticator; set role authenticated;
insert into public.results select '1_pedido_ajeno',public.t_member(null,0);
insert into public.results select '2_no_sobrescribe',public.t_member_save(public.f2_eval_session_load_rev()::int,3);
reset role; reset session authorization;
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=jsonb_set(public.p('[]'),'{loadAdjustments}','[{"rowId":"a3000000-0000-4000-8000-000000000001"}]') where actor='70000000-0000-4000-8000-000000000001';
alter table f2_eval_private.session_current enable trigger user;
set session authorization authenticator; set role authenticated;
insert into public.results select '3_sin_ruta',public.t_member(null,0);
reset role; reset session authorization;
insert into net09_t1_private.route_grants values ('70000000-0000-4000-8000-000000000002','a1000000-0000-4000-8000-000000000001','a2000000-0000-4000-8000-000000000001',null,null);
set session authorization authenticator; set role authenticated;
insert into public.results select '4_con_ruta',case when public.t_member(null,0)~'^[0-9]+$' then 'OK' else 'NO' end;
insert into public.results select '5_compartida',public.t_shared();
reset role; reset session authorization;
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=jsonb_set(public.p('[]'),'{stockCounts}','[{"supplier":"OTRO"}]') where actor='70000000-0000-4000-8000-000000000001';
alter table f2_eval_private.session_current enable trigger user;
set session authorization authenticator; set role authenticated;
insert into public.results select '6_proveedor_ajeno',public.t_member(null,0);
reset role; reset session authorization;
alter table f2_eval_private.session_current disable trigger user;
update f2_eval_private.session_current set payload=jsonb_set(public.p('[]'),'{stockCounts}','[{"supplier":"S"}]') where actor='70000000-0000-4000-8000-000000000001';
alter table f2_eval_private.session_current enable trigger user;
set session authorization authenticator; set role authenticated;
insert into public.results select '7_proveedor_propio',case when public.t_member(null,0)~'^[0-9]+$' then 'OK' else 'NO' end;
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'1_pedido_ajeno=EVAL_DENIED 2_no_sobrescribe=EVAL_DENIED 3_sin_ruta=EVAL_DENIED 4_con_ruta=OK 5_compartida=true 6_proveedor_ajeno=EVAL_DENIED 7_proveedor_propio=OK' then raise exception 'EVAL_SHARED_READ_FAIL %',got; end if;
 raise notice 'EVAL_SHARED_READ_PASS %',got;
end$$;
