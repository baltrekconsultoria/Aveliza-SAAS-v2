-- Base desechable y datos sinteticos. Prueba focal de 20261216100000. Ejecutar en una base vacia.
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

-- p(capturas, anulaciones): una asignacion de 5 jabas con un origen de 2.
create function public.p(captures jsonb,annulments jsonb) returns jsonb language sql as $$
 select jsonb_set(public.t_payload('b0000000-0000-4000-8000-000000000001','line-1',null),'{captures}',captures) || jsonb_build_object('annulments',annulments)$$;
create function public.c(id text,n int,with_origin boolean) returns jsonb language sql as $$
 select jsonb_build_object('id',id,'assignmentId','a','orderId','o','lineId','l','crates',n,'source','simulator') || case when with_origin then '{"originId":"og"}'::jsonb else '{}'::jsonb end$$;
grant execute on function public.p(jsonb,jsonb),public.c(text,int,boolean) to authenticated;

set session authorization authenticator; set role authenticated;
insert into public.results select '1_pesada',public.t_save(0,1,public.p(jsonb_build_array(public.c('c1',2,true)),'[]'));
insert into public.results select '2_sin_anular',public.t_save(1,2,public.p(jsonb_build_array(public.c('c1',2,true),public.c('c2',2,true)),'[]'));
insert into public.results select '3_sin_motivo',public.t_save(1,3,public.p(jsonb_build_array(public.c('c1',2,true)),'[{"captureId":"c1","reason":" ","at":"t"}]'));
insert into public.results select '4_anula_y_repesa',public.t_save(1,4,public.p(jsonb_build_array(public.c('c1',2,true),public.c('c2',2,true)),'[{"captureId":"c1","reason":"error","at":"t"}]'));
insert into public.results select '5_retira_anulacion',public.t_save(2,5,public.p(jsonb_build_array(public.c('c1',2,true),public.c('c2',2,true)),'[]'));
insert into public.results select '6_borra_captura',public.t_save(2,6,public.p(jsonb_build_array(public.c('c2',2,true)),'[]'));
insert into public.results select '7_excede_asignacion',public.t_save(2,7,public.p(jsonb_build_array(public.c('c1',2,true),public.c('c2',2,true),public.c('c3',4,false)),'[{"captureId":"c1","reason":"error","at":"t"}]'));
insert into public.results select '8_completa',public.t_save(2,8,public.p(jsonb_build_array(public.c('c1',2,true),public.c('c2',2,true),public.c('c3',3,false)),'[{"captureId":"c1","reason":"error","at":"t"}]'));
reset role; reset session authorization;
do $$declare got text; begin
 select string_agg(k||'='||v,' ' order by k) into got from public.results;
 if got<>'1_pesada=OK 2_sin_anular=EVAL_ORIGIN_LIMIT 3_sin_motivo=EVAL_INVALID_ANNULMENT 4_anula_y_repesa=OK 5_retira_anulacion=EVAL_ANNULMENT_IMMUTABLE 6_borra_captura=EVAL_CAPTURE_IMMUTABLE 7_excede_asignacion=EVAL_CAPTURE_LIMIT 8_completa=OK' then raise exception 'EVAL_ANNULMENT_FAIL %',got; end if;
 raise notice 'EVAL_ANNULMENT_PASS %',got;
end$$;

\ir ../../supabase/candidates/20261216100000_f2_evaluation_capture_annulment.rollback.sql
set session authorization authenticator; set role authenticated;
insert into public.results select 'r_vuelve_a_contar',public.t_save(3,9,public.p(jsonb_build_array(public.c('c1',2,true),public.c('c2',2,true),public.c('c3',3,false)),'[{"captureId":"c1","reason":"error","at":"t"}]'));
reset role; reset session authorization;
do $$begin
 if (select v from public.results where k='r_vuelve_a_contar')<>'EVAL_CAPTURE_LIMIT' then raise exception 'EVAL_ANNULMENT_ROLLBACK_FAIL %',(select v from public.results where k='r_vuelve_a_contar'); end if;
 if to_regprocedure('f2_eval_private.annulled(jsonb,text)') is not null or has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_ANNULMENT_ROLLBACK_PRIVILEGES'; end if;
 raise notice 'EVAL_ANNULMENT_ROLLBACK_PASS';
end$$;
