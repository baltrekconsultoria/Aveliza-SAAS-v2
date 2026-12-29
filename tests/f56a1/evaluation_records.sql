-- Base desechable y datos sinteticos. Prueba focal de 20261216150000. Ejecutar en una base vacia.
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
\ir ../../supabase/candidates/20261216100000_f2_evaluation_capture_annulment.sql
\ir ../../supabase/candidates/20261216150000_f2_evaluation_operation_records.sql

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

-- p(extra): una pesada c1 (2 de 5 jabas) en el camion T1 mas las colecciones indicadas.
create function public.p(extra jsonb) returns jsonb language sql as $$
 select jsonb_build_object('plans','[{"id":"a","orderId":"o","lineId":"l","crates":5,"trailer":"T1"}]'::jsonb,'history','[]'::jsonb,'trailers','[]'::jsonb,'origins','[]'::jsonb,
  'captures','[{"id":"c1","assignmentId":"a","orderId":"o","lineId":"l","crates":2,"source":"simulator"}]'::jsonb) || extra$$;
grant execute on function public.p(jsonb) to authenticated;
create table public.k(name text primary key,v jsonb);
insert into public.k values
 ('list','[{"code":"TKT-1","customer":"C","captureIds":["c1"],"closedAt":"t"}]'),
 ('load','[{"code":"CARGA-1","trailer":"T1","captureIds":["c1"],"at":"t"}]'),
 ('rec','[{"id":"r1","routeId":"x","crates":2,"birds":10,"gross":30,"tarePerCrate":5,"net":20,"destination":"temporal"}]'),
 ('closure','[{"routeId":"x","guideKg":21,"receivedKg":20,"at":"t"}]'),
 ('ret','[{"id":"d1","captureId":"c1","crates":1,"reason":"motivo"}]');
create function public.v(name text) returns jsonb language sql as $$select v from public.k where k.name=$1$$;
create function public.base() returns jsonb language sql as $$select jsonb_build_object('lists',public.v('list'),'loadClosures',public.v('load'),'receptions',public.v('rec'),'receptionClosures',public.v('closure'))$$;
grant select on public.k to authenticated; grant execute on function public.v(text),public.base() to authenticated;

set session authorization authenticator; set role authenticated;
insert into public.results select '01_peso_sin_aves',public.t_save(0,1,public.p(jsonb_build_object('receptions',jsonb_set(public.v('rec'),'{0,birds}','0'))));
insert into public.results select '02_base',public.t_save(0,2,public.p(public.base()));
insert into public.results select '03_borra_lista',public.t_save(1,3,public.p(public.base()-'lists'));
insert into public.results select '04_anula_listada',public.t_save(1,4,public.p(public.base()||'{"annulments":[{"captureId":"c1","reason":"error","at":"t"}]}'));
insert into public.results select '05_pesa_en_carga_cerrada',public.t_save(1,5,public.p(public.base()||jsonb_build_object('captures',(public.p('{}')->'captures')||'[{"id":"c2","assignmentId":"a","orderId":"o","lineId":"l","crates":1,"source":"simulator"}]'::jsonb)));
insert into public.results select '06_recepcion_cerrada',public.t_save(1,6,public.p(public.base()||jsonb_build_object('receptions',public.v('rec')||jsonb_set(public.v('rec'),'{0,id}','"r2"'))));
insert into public.results select '07_anula_recepcion_cerrada',public.t_save(1,7,public.p(public.base()||'{"receptionAnnulments":[{"captureId":"r1","reason":"error","at":"t"}]}'));
insert into public.results select '08_devolucion_excede',public.t_save(1,8,public.p(public.base()||jsonb_build_object('returns',jsonb_set(public.v('ret'),'{0,crates}','3'))));
insert into public.results select '09_devolucion',public.t_save(1,9,public.p(public.base()||jsonb_build_object('returns',public.v('ret'),'returnArrivals','[{"returnId":"d1","at":"t"}]'::jsonb)));
insert into public.results select '10_borra_devolucion',public.t_save(2,10,public.p(public.base()));
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'01_peso_sin_aves=EVAL_INVALID_RECORD 02_base=OK 03_borra_lista=EVAL_RECORD_IMMUTABLE 04_anula_listada=EVAL_LIST_LOCKED 05_pesa_en_carga_cerrada=EVAL_LOAD_CLOSED 06_recepcion_cerrada=EVAL_RECEPTION_CLOSED 07_anula_recepcion_cerrada=EVAL_RECEPTION_CLOSED 08_devolucion_excede=EVAL_RETURN_LIMIT 09_devolucion=OK 10_borra_devolucion=EVAL_RECORD_IMMUTABLE' then raise exception 'EVAL_RECORDS_FAIL %',got; end if;
 raise notice 'EVAL_RECORDS_PASS %',got;
end$$;

\ir ../../supabase/candidates/20261216150000_f2_evaluation_operation_records.rollback.sql
set session authorization authenticator; set role authenticated;
insert into public.results select 'r_sin_validacion',public.t_save(2,11,public.p(public.base()-'lists'));
reset role; reset session authorization;
do $$begin
 if (select v from public.results where k='r_sin_validacion')<>'OK' then raise exception 'EVAL_RECORDS_ROLLBACK_FAIL %',(select v from public.results where k='r_sin_validacion'); end if;
 if to_regprocedure('f2_eval_private.validate_records(jsonb,jsonb)') is not null or has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_RECORDS_ROLLBACK_PRIVILEGES'; end if;
 raise notice 'EVAL_RECORDS_ROLLBACK_PASS';
end$$;
