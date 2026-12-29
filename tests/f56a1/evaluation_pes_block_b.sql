-- Base desechable y datos sinteticos. Prueba focal de 20261229100000, 110000 y 120000 con sus reversas. Base vacia.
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
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as
$$select coalesce((select p.is_active and p.role='administrator' from public.profiles p where p.id=auth.uid()),false)$$;
revoke execute on function public.is_admin() from public;
create function public.p07_verified_order_scope_v1(date,text) returns boolean language sql stable as $$select $2='o'$$;
create schema persist07_sales_api;
create function persist07_sales_api.can_read_orders() returns boolean language sql stable as $$select true$$;
create schema net09_t1_private;
grant usage on schema net09_t1_private to authenticated,aveliza_net09_reader;
create function net09_t1_private.route_supply(p_route_id uuid,p_line_limit integer) returns jsonb language sql stable security definer set search_path='' as $$select null::jsonb$$;
alter function net09_t1_private.route_supply(uuid,integer) owner to aveliza_net09_reader;

\ir ../../supabase/candidates/20261214210028_f2_evaluation_session_persistence.sql
\ir ../../supabase/candidates/20261215170000_f2_evaluation_origin_validation.sql
\ir ../../supabase/candidates/20261215240000_f2_evaluation_physical_capture_and_bambues.sql
\ir ../../supabase/candidates/20261216100000_f2_evaluation_capture_annulment.sql
\ir ../../supabase/candidates/20261216150000_f2_evaluation_operation_records.sql
\ir ../../supabase/candidates/20261216200000_f2_evaluation_supervisor_scope.sql
\ir ../../supabase/candidates/20261216240000_f2_evaluation_crate_tares.sql
\ir ../../supabase/candidates/20261228100000_f2_evaluation_capture_net.sql
\ir ../../supabase/candidates/20261229100000_f2_eval_manual_capture_and_grouping.sql
\ir ../../supabase/candidates/20261229110000_f2_eval_crate_master.sql
\ir ../../supabase/candidates/20261229120000_f2_eval_supervision_read.sql

-- 70..01 pesa; 70..02 es administrador.
insert into auth.sessions values ('71000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000001',now()+interval '1 hour');
insert into public.profiles(id,is_active,role) values ('70000000-0000-4000-8000-000000000001',true,'net09_viewer'),('70000000-0000-4000-8000-000000000002',true,'administrator');
insert into f2_eval_private.actor_scope(actor,day,expires_at) values ('70000000-0000-4000-8000-000000000001','2026-12-01',now()+interval '1 hour');

create function public.who(n text) returns void language sql as $$
 select set_config('request.jwt.claims','{"sub":"70000000-0000-4000-8000-00000000000'||n||'","session_id":"71000000-0000-4000-8000-00000000000'||n||'","exp":4102444800,"role":"authenticated","aud":"authenticated","is_anonymous":false}',false)$$;
create function public.t_save(rev int,n int,p jsonb) returns text language plpgsql as $$
begin
 perform public.who('1');
 perform public.f2_eval_session_save('2026-12-01',rev,('72000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,p);
 return 'OK';
exception when others then return sqlerrm;
end$$;
create function public.t_crate(who text,id uuid,code text,name text,tare numeric,active boolean) returns text language plpgsql as $$
begin
 perform public.who(who);
 perform public.f2_eval_crate_type_save(id,code,name,tare,active);
 return 'OK';
exception when others then return sqlerrm;
end$$;
-- Una pesada: origen manual por defecto, 5 jabas M de 7 kg, bruto 50 y neto 15.
create function public.c(id text,extra jsonb default '{}') returns jsonb language sql as $$
 select jsonb_build_object('id',id,'assignmentId','a','orderId','o','lineId','l','trailer','T1','crates',5,'crate','M','tarePerCrate',7,'gross',50,'net',15,
  'source','manual','scaleId','MANUAL','manual',jsonb_build_object('reason','prueba fuera de estacion'),'capturedBy','70000000-0000-4000-8000-000000000001') || extra$$;
create function public.p(captures jsonb,extra jsonb default '{}') returns jsonb language sql as $$
 select jsonb_build_object('plans','[{"id":"a","orderId":"o","lineId":"l","crates":17,"trailer":"T1"}]'::jsonb,'history','[]'::jsonb,'trailers','[]'::jsonb,'origins','[]'::jsonb,'captures',captures) || extra$$;
grant execute on function public.who(text),public.t_save(int,int,jsonb),public.t_crate(text,uuid,text,text,numeric,boolean),public.c(text,jsonb),public.p(jsonb,jsonb) to authenticated;
create table public.results(k text primary key,v text); grant insert,select on public.results to authenticated;
create table public.s(v jsonb); grant insert,select,delete on public.s to authenticated;

set session authorization authenticator; set role authenticated;
-- B2: validaciones del peso manual. La revision 0 no cambia mientras se rechaza.
insert into public.results select 'm01_sin_motivo',public.t_save(0,1,public.p(jsonb_build_array(public.c('x',jsonb_build_object('manual',jsonb_build_object('reason',' '))))));
insert into public.results select 'm02_sin_autor',public.t_save(0,2,public.p(jsonb_build_array(public.c('x')-'capturedBy')));
insert into public.results select 'm03_otro_autor',public.t_save(0,3,public.p(jsonb_build_array(public.c('x','{"capturedBy":"70000000-0000-4000-8000-000000000002"}'))));
insert into public.results select 'm04_neto_falso',public.t_save(0,4,public.p(jsonb_build_array(public.c('x','{"net":16}'))));
insert into public.results select 'm05_menor_que_tara',public.t_save(0,5,public.p(jsonb_build_array(public.c('x','{"gross":30,"net":-5}'))));
insert into public.results select 'm06_sobre_el_tope',public.t_save(0,6,public.p(jsonb_build_array(public.c('x','{"gross":501,"net":466}'))));
insert into public.results select 'm07_manual_disfrazada',public.t_save(0,7,public.p(jsonb_build_array(public.c('x','{"source":"simulator"}'))));
insert into public.results select 'm08_tara_ajena',public.t_save(0,8,public.p(jsonb_build_array(public.c('x','{"tarePerCrate":1,"net":45}'))));
-- B4: 17 jabas en cuatro pesadas (5, 5, 5 y 2), con torre opcional.
insert into public.s select jsonb_build_array(public.c('c1','{"tower":1}'),public.c('c2','{"tower":2}'),public.c('c3'),public.c('c4','{"crates":2,"gross":20,"net":6}'));
insert into public.results select 'm09_cuatro_pesadas',public.t_save(0,9,public.p((select v from public.s)));
insert into public.results select 'm10_identificador_repetido',public.t_save(1,10,public.p((select v from public.s)||public.c('c4')));
insert into public.results select 'm11_exceso',public.t_save(1,11,public.p((select v from public.s)||public.c('c5')));
-- B4: sin jaba por unidades, sin tara.
insert into public.results select 'u01_sin_unidades',public.t_save(1,12,public.p((select v from public.s)||public.c('u1','{"crates":0,"crate":"SE","tarePerCrate":0,"gross":12,"net":12}')));
insert into public.results select 'u02_con_tara',public.t_save(1,13,public.p((select v from public.s)||public.c('u1','{"crates":0,"crate":"SE","tarePerCrate":1,"gross":12,"net":12,"units":6}')));
insert into public.results select 'u03_cero_jabas_con_envase',public.t_save(1,14,public.p((select v from public.s)||public.c('u1','{"crates":0,"gross":12,"net":12,"units":6}')));
insert into public.results select 'u04_por_unidades',public.t_save(1,15,public.p((select v from public.s)||public.c('u1','{"crates":0,"crate":"SE","tarePerCrate":0,"gross":12,"net":12,"units":6}')));
delete from public.s;
insert into public.s select jsonb_build_array(public.c('c1','{"tower":1}'),public.c('c2','{"tower":2}'),public.c('c3'),public.c('c4','{"crates":2,"gross":20,"net":6}'),public.c('u1','{"crates":0,"crate":"SE","tarePerCrate":0,"gross":12,"net":12,"units":6}'));
-- B1: el registro no mezcla camiones ni inventa grupo.
insert into public.results select 'g01_otro_camion',public.t_save(2,16,public.p((select v from public.s),'{"lists":[{"code":"T-1","customer":"C","captureIds":["c1"],"closedAt":"t","group":{"day":"2026-12-01","orderId":"o","lineId":"l","trailer":"T2","originId":""}}]}'));
insert into public.results select 'g02_correcto',public.t_save(2,17,public.p((select v from public.s),'{"lists":[{"code":"T-1","customer":"C","captureIds":["c1","c2"],"closedAt":"t","group":{"day":"2026-12-01","orderId":"o","lineId":"l","trailer":"T1","originId":""}}]}'));
-- B6: la pesada cerrada solo la anula supervision; el autor es quien guarda.
create temp table closed as select '{"lists":[{"code":"T-1","customer":"C","captureIds":["c1","c2"],"closedAt":"t","group":{"day":"2026-12-01","orderId":"o","lineId":"l","trailer":"T1","originId":""}}]}'::jsonb l;
insert into public.results select 's01_no_supervisa',public.f2_eval_can_supervise('2026-12-01')::text from (select public.who('1')) w;
insert into public.results select 's02_anular_cerrada',public.t_save(3,18,public.p((select v from public.s),(select l from closed)||'{"annulments":[{"captureId":"c1","reason":"error","at":"t","by":"70000000-0000-4000-8000-000000000001"}]}'));
reset role; reset session authorization;
insert into f2_eval_private.supervisor_scope values('70000000-0000-4000-8000-000000000001','2026-12-01',clock_timestamp()+interval '1 hour',null);
set session authorization authenticator; set role authenticated;
insert into public.results select 's03_supervisa',public.f2_eval_can_supervise('2026-12-01')::text from (select public.who('1')) w;
insert into public.results select 's04_autor_falso',public.t_save(3,19,public.p((select v from public.s),(select l from closed)||'{"annulments":[{"captureId":"c1","reason":"error","at":"t","by":"70000000-0000-4000-8000-000000000002"}]}'));
insert into public.results select 's05_sin_motivo',public.t_save(3,20,public.p((select v from public.s),(select l from closed)||'{"annulments":[{"captureId":"c1","reason":" ","at":"t","by":"70000000-0000-4000-8000-000000000001"}]}'));
insert into public.results select 's06_anula',public.t_save(3,21,public.p((select v from public.s),(select l from closed)||'{"annulments":[{"captureId":"c1","reason":"error","at":"t","by":"70000000-0000-4000-8000-000000000001"}]}'));
insert into public.results select 's07_original_se_conserva',public.t_save(4,22,public.p((select v from public.s)-0,(select l from closed)||'{"annulments":[{"captureId":"c1","reason":"error","at":"t","by":"70000000-0000-4000-8000-000000000001"}]}'));

-- B5: maestro de jabas.
insert into public.results select 'k01_operador_lee',(public.f2_eval_crate_types()->>'canEdit') from (select public.who('1')) w;
insert into public.results select 'k02_operador_no_edita',public.t_crate('1',null,'ZZ','Nueva',4.2,true);
insert into public.results select 'k03_alta',public.t_crate('2',null,'ZZ','Nueva',4.2,true);
insert into public.results select 'k04_duplicado',public.t_crate('2',null,'ZZ','Otra',4,true);
insert into public.results select 'k05_pendiente_activa',public.t_crate('2',null,'YY','Sin tara',null,true);
insert into public.results select 'k06_tara_invalida',public.t_crate('2',null,'XX','Mala',-1,true);
insert into public.results select 'k07_se_fija',public.t_crate('2',null,'SE','x',1,true);
insert into public.results select 'k08_desactiva',public.t_crate('2',(select (t->>'id')::uuid from (select public.who('2')) w, lateral jsonb_array_elements(public.f2_eval_crate_types()->'types') t where t->>'code'='ZZ'),'ZZ','Nueva',4.2,false);
insert into public.results select 'k09_inactiva_no_pesa',public.t_save(4,23,public.p((select v from public.s)||public.c('z1','{"crates":1,"crate":"ZZ","tarePerCrate":4.2,"gross":10,"net":5.8}'),(select l from closed)||'{"annulments":[{"captureId":"c1","reason":"error","at":"t","by":"70000000-0000-4000-8000-000000000001"}]}'));
insert into public.results select 'k10_pendientes_sin_tara',(select string_agg((t->>'code')||':'||coalesce(t->>'tareKg','-')||':'||(t->>'active'),',' order by t->>'code') from (select public.who('2')) w, lateral jsonb_array_elements(public.f2_eval_crate_types()->'types') t where t->>'code' in ('JR','CI'));
reset role; reset session authorization;
reset request.jwt.claims;

do $$declare bad text; begin
 select string_agg(e.k||' esperado '||e.v||' obtenido '||coalesce(r.v,'(nada)'),'; ' order by e.k) into bad from (values
  ('m01_sin_motivo','EVAL_INVALID_CAPTURE'),('m02_sin_autor','EVAL_INVALID_CAPTURE'),('m03_otro_autor','EVAL_ACTOR'),('m04_neto_falso','EVAL_NET'),('m05_menor_que_tara','EVAL_NET'),
  ('m06_sobre_el_tope','EVAL_INVALID_CAPTURE'),('m07_manual_disfrazada','EVAL_INVALID_CAPTURE'),('m08_tara_ajena','EVAL_TARE'),('m09_cuatro_pesadas','OK'),
  ('m10_identificador_repetido','EVAL_DUPLICATE'),('m11_exceso','EVAL_CAPTURE_LIMIT'),
  ('u01_sin_unidades','EVAL_UNITS'),('u02_con_tara','EVAL_UNITS'),('u03_cero_jabas_con_envase','EVAL_INVALID_CAPTURE'),('u04_por_unidades','OK'),
  ('g01_otro_camion','EVAL_LIST_GROUP'),('g02_correcto','OK'),
  ('s01_no_supervisa','false'),('s02_anular_cerrada','EVAL_LIST_LOCKED'),('s03_supervisa','true'),('s04_autor_falso','EVAL_ACTOR'),('s05_sin_motivo','EVAL_INVALID_ANNULMENT'),('s06_anula','OK'),('s07_original_se_conserva','EVAL_CAPTURE_IMMUTABLE'),
  ('k01_operador_lee','false'),('k02_operador_no_edita','CRATE_DENIED'),('k03_alta','OK'),('k04_duplicado','CRATE_DUPLICATE'),('k05_pendiente_activa','CRATE_PENDING'),('k06_tara_invalida','CRATE_TARE'),
  ('k07_se_fija','CRATE_FIXED'),('k08_desactiva','OK'),('k09_inactiva_no_pesa','EVAL_TARE'),('k10_pendientes_sin_tara','CI:-:false,JR:-:false')
 ) e(k,v) left join public.results r on r.k=e.k where r.v is distinct from e.v;
 if bad is not null then raise exception 'EVAL_PES_B %',bad; end if;
 if (select count(*) from f2_eval_private.crate_tare_history where code='ZZ')<>2 then raise exception 'EVAL_PES_B_AUDIT'; end if;
 raise notice 'EVAL_PES_B_PASS %',(select count(*) from public.results);
end$$;

-- Las reversas se niegan mientras haya datos que perderian.
\set ON_ERROR_STOP off
\ir ../../supabase/candidates/20261229110000_f2_eval_crate_master.rollback.sql
rollback;
\ir ../../supabase/candidates/20261229100000_f2_eval_manual_capture_and_grouping.rollback.sql
rollback;
reset role;
\set ON_ERROR_STOP on
do $$begin
 if to_regclass('f2_eval_private.crate_tare_history') is null or to_regprocedure('f2_eval_private.capture_trace_trigger()') is null then raise exception 'EVAL_PES_B_GUARDED_ROLLBACK'; end if;
 raise notice 'EVAL_PES_B_GUARD_PASS';
end$$;

-- Sin esos datos (base desechable) las tres reversas se aplican y el guardado vuelve a las reglas anteriores.
delete from f2_eval_private.receipts; delete from f2_eval_private.session_history; delete from f2_eval_private.session_current;
delete from f2_eval_private.crate_tare_history;
\ir ../../supabase/candidates/20261229120000_f2_eval_supervision_read.rollback.sql
\ir ../../supabase/candidates/20261229110000_f2_eval_crate_master.rollback.sql
\ir ../../supabase/candidates/20261229100000_f2_eval_manual_capture_and_grouping.rollback.sql
set session authorization authenticator; set role authenticated;
insert into public.results select 'r01_manual_ya_no',public.t_save(0,30,public.p(jsonb_build_array(public.c('c1'))));
-- Sin los candidatos, los campos nuevos de la pantalla (torre, densidad, opciones del día, grupo) se siguen aceptando.
insert into public.results select 'r02_simulada_sigue',public.t_save(0,31,public.p(jsonb_build_array(public.c('c1','{"source":"simulator","scaleId":"BAL-01","tower":1,"birdSuggested":"H8","birdReason":"ajuste"}')-'manual'),
 '{"dayConfig":{"offBirds":["M7"]},"lists":[{"code":"T-1","customer":"C","captureIds":["c1"],"closedAt":"t","group":{"day":"2026-12-01","orderId":"o","lineId":"l","trailer":"T1","originId":""}}]}'));
reset role; reset session authorization;
do $$begin
 if (select v from public.results where k='r01_manual_ya_no')<>'EVAL_INVALID_CAPTURE' or (select v from public.results where k='r02_simulada_sigue')<>'OK' then
  raise exception 'EVAL_PES_B_ROLLBACK %',(select string_agg(k||'='||v,' ') from public.results where k like 'r0%'); end if;
 if to_regprocedure('public.f2_eval_crate_types()') is not null or to_regprocedure('public.f2_eval_can_supervise(date)') is not null
    or has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_PES_B_ROLLBACK_LEFTOVER'; end if;
 raise notice 'EVAL_PES_B_ROLLBACK_PASS';
end$$;
