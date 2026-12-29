-- Base desechable y datos sinteticos. Prueba focal de 20261215240000. Ejecutar en una base vacia.
\set ON_ERROR_STOP on
do $$begin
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
create function public.t_payload(route text,line text,capture jsonb) returns jsonb language sql as $$
 select jsonb_build_object('plans','[{"id":"a","orderId":"o","lineId":"l","crates":5}]'::jsonb,'history','[]'::jsonb,'trailers','[]'::jsonb,
  'origins',jsonb_build_array(jsonb_build_object('id','og','assignmentId','a','rowId',line,'routeId',route,'route','R','supplier','S','product','P','crates',2,'male',null,'female',null,'routeVersion',1)),
  'captures',case when capture is null then '[]'::jsonb else jsonb_build_array(capture) end)$$;
grant execute on function public.t_save(int,int,jsonb),public.t_payload(text,text,jsonb) to authenticated;
create table public.results(k text,v text); grant insert on public.results to authenticated;
create table public.fx(c jsonb); grant select on public.fx to authenticated;
insert into public.fx values ('{"id":"c1","assignmentId":"a","orderId":"o","lineId":"l","originId":"og","crates":2,"source":"hardware","scaleId":"BAL-01","gross":120.5,"physical":{"stability":"not_verified","operatorConfirmed":true,"readingAt":"2026-12-16T10:00:00Z","samples":6,"spreadKg":0.1}}');

set session authorization authenticator; set role authenticated;
insert into public.results values
 ('00a_cancelada',public.t_save(0,10,public.t_payload('c0000000-0000-4000-8000-000000000001','line-1',null))),
 ('00b_version',public.t_save(0,11,public.t_payload('d0000000-0000-4000-8000-000000000001','line-1',null))),
 ('01_excluido',public.t_save(0,1,public.t_payload('e0000000-0000-4000-8000-000000000001','line-1',null))),
 ('02_linea_ajena',public.t_save(0,2,public.t_payload('b0000000-0000-4000-8000-000000000001','line-9',null))),
 ('03_sin_habilitacion',public.t_save(0,3,public.t_payload('b0000000-0000-4000-8000-000000000001','line-1',(select c from public.fx))));
reset role; reset session authorization;
set role f2_eval_executor;
reset role;
do $$begin execute format('grant f2_eval_executor to %I with set true',current_user);end$$;
set role f2_eval_executor;
insert into f2_eval_private.hardware_scope(actor,day,expires_at) values ('70000000-0000-4000-8000-000000000001','2026-12-01',now()+interval '1 hour');
reset role;
set session authorization authenticator; set role authenticated;
insert into public.results values
 ('04_sin_confirmacion',public.t_save(0,4,public.t_payload('b0000000-0000-4000-8000-000000000001','line-1',(select jsonb_set(c,'{physical,operatorConfirmed}','false') from public.fx)))),
 ('05_simulada_con_evidencia',public.t_save(0,5,public.t_payload('b0000000-0000-4000-8000-000000000001','line-1',(select jsonb_set(c,'{source}','"simulator"') from public.fx)))),
 ('06_fisica',public.t_save(0,6,public.t_payload('b0000000-0000-4000-8000-000000000001','line-1',(select c from public.fx))));
reset role; reset session authorization;
set role f2_eval_executor;
update f2_eval_private.hardware_scope set revoked_at=now();
reset role;
set session authorization authenticator; set role authenticated;
insert into public.results values ('07_conservada_tras_revocar',public.t_save(1,7,public.t_payload('b0000000-0000-4000-8000-000000000001','line-1',(select c from public.fx))));
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'00a_cancelada=EVAL_ORIGIN_ROUTE_CANCELLED 00b_version=EVAL_ORIGIN_ROUTE_VERSION 01_excluido=EVAL_ORIGIN_DESTINATION 02_linea_ajena=EVAL_ORIGIN_DESTINATION 03_sin_habilitacion=EVAL_INVALID_CAPTURE 04_sin_confirmacion=EVAL_INVALID_CAPTURE 05_simulada_con_evidencia=EVAL_INVALID_CAPTURE 06_fisica=OK 07_conservada_tras_revocar=OK' then raise exception 'EVAL_PHYSICAL_FAIL %',got; end if;
 if has_table_privilege('authenticated','f2_eval_private.hardware_scope','select') then raise exception 'acceso directo'; end if;
 raise notice 'EVAL_PHYSICAL_PASS %',got;
end$$;

-- Vuelta atras: se restablece el comportamiento anterior y lo guardado se conserva.
\ir ../../supabase/candidates/20261215240000_f2_evaluation_physical_capture_and_bambues.rollback.sql
set session authorization authenticator; set role authenticated;
insert into public.results values
 ('r1_simulada',public.t_save(2,20,public.t_payload('b0000000-0000-4000-8000-000000000001','line-1',(select c from public.fx)))),
 ('r2_sin_destino',public.t_save(2,21,jsonb_set(jsonb_set(public.t_payload('b0000000-0000-4000-8000-000000000001','line-1',(select c from public.fx)),'{origins,0,routeId}','"b0000000-0000-4000-8000-000000000001"'),'{captures}',(select jsonb_build_array(c) from public.fx))));
reset role; reset session authorization;
do $$begin
 if (select v from public.results where k='r1_simulada')<>'EVAL_INVALID_CAPTURE' then raise exception 'EVAL_ROLLBACK_FAIL %',(select v from public.results where k='r1_simulada'); end if;
 if to_regprocedure('f2_eval_private.require_bambues_origins(jsonb,jsonb)') is not null or has_schema_privilege('f2_eval_executor','net09_t1_private','usage') then raise exception 'EVAL_ROLLBACK_PRIVILEGES'; end if;
 raise notice 'EVAL_ROLLBACK_PASS';
end$$;
