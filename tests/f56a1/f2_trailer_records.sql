-- Registros por trailer (20261217100000): solo se agregan, bien formados, y un trailer cerrado no admite mas.
reset role; reset session authorization;
create table public.before_install as select actor,day,revision,md5(payload::text) h from f2_eval_private.session_current;
\ir ../../supabase/candidates/20261217100000_f2_evaluation_trailer_records.sql
do $$begin
 if exists(select 1 from f2_eval_private.session_current s full join public.before_install b on b.actor=s.actor and b.day=s.day
   where s.revision is distinct from b.revision or md5(s.payload::text) is distinct from b.h) then raise exception 'EVAL_TRAILER_INSTALL_CHANGED_ROWS'; end if;
 raise notice 'EVAL_TRAILER_INSTALL_PRESERVES_PASS';
end$$;
drop table public.before_install;
alter table f2_eval_private.session_current disable trigger user;
-- Parte sin registros: otras pruebas anteriores dejan los suyos en esta sesion.
update f2_eval_private.session_current set payload=payload-'trailerEvents';
alter table f2_eval_private.session_current enable trigger f2_eval_trailer_records;
create function public.t_trailer(events jsonb) returns text language plpgsql as $$
begin
 update f2_eval_private.session_current set payload=case when events is null then payload-'trailerEvents' else jsonb_set(payload,'{trailerEvents}',events) end
  where actor='70000000-0000-4000-8000-000000000001' and day='2026-12-01';
 if not found then return 'SIN_SESION'; end if;
 return 'OK';
exception when check_violation then return sqlerrm;
end$$;
do $$
declare
 a jsonb:='{"type":"received","routeId":"r1","route":"R-1","at":"t","by":"u","reason":"","lines":[{"product":"P","crates":5}]}';
 m jsonb:='{"type":"mix","routeId":"r1","route":"R-1","at":"t","product":"P","mix":[{"type":"JA","crates":3},{"type":"BA","crates":null}]}';
 c jsonb:='{"type":"close","routeId":"r1","route":"R-1","at":"t","supplier":"S","plate":"X","driver":"D","guide":{"number":"","grossKg":null,"netKg":null},"lines":[{"product":"P","programmed":5,"declared":0,"received":5,"mix":[],"density":8,"priceCategory":null}]}';
 b jsonb:='{"type":"guide","routeId":"r2","route":"R-2","at":"t","number":"7","grossKg":4.5,"netKg":null}';
 got text; bad jsonb; n int:=0;
begin
 got:=concat_ws(' ',
  public.t_trailer(jsonb_build_array(a,m)),
  public.t_trailer(jsonb_build_array(a,m,c)),
  public.t_trailer(jsonb_build_array(a,m,c,b)),
  public.t_trailer(jsonb_build_array(a,m,c,b,a)),
  public.t_trailer(jsonb_build_array(a,m,c,b,c)),
  public.t_trailer(jsonb_build_array(c,a,m,b)),
  public.t_trailer(jsonb_build_array(a,m,c)),
  public.t_trailer(null),
  public.t_trailer('{}'::jsonb));
 if got<>'OK OK OK EVAL_TRAILER_CLOSED EVAL_TRAILER_CLOSED EVAL_TRAILER_HISTORY EVAL_TRAILER_HISTORY EVAL_TRAILER_HISTORY EVAL_TRAILER' then
  raise exception 'EVAL_TRAILER_FAIL %',got; end if;
 foreach bad in array array[
  b-'routeId', b-'route', b-'at', b||'{"type":"reopen"}', b||'{"by":""}', b-'netKg', b||'{"grossKg":-1}', b||'{"netKg":"3"}', b||'{"number":7}',
  a-'reason', a||'{"lines":[]}', a||'{"lines":[{"product":"P","crates":-1}]}', a||'{"lines":[{"product":"P","crates":1.5}]}', a||'{"lines":[{"crates":1}]}',
  m-'product', m||'{"mix":[{"type":"JA"}]}', m||'{"mix":{}}', c-'guide', c||'{"supplier":null}', c||'{"lines":[{"product":"P","declared":0,"received":5,"mix":[]}]}',
  '"texto"'::jsonb ] loop
  bad:=case when jsonb_typeof(bad)='object' and bad?'routeId' then bad||'{"routeId":"r9"}' else bad end;
  n:=n+1;
  got:=public.t_trailer(jsonb_build_array(a,m,c,b,bad));
  if got<>'EVAL_TRAILER' then raise exception 'EVAL_TRAILER_SHAPE_FAIL caso % %',n,got; end if;
 end loop;
 raise notice 'EVAL_TRAILER_PASS % casos mal formados rechazados',n;
end$$;
drop function public.t_trailer(jsonb);
-- El procedimiento de comprobacion posterior a la instalacion termina en error a proposito y no deja nada.
\set ON_ERROR_STOP off
\ir ../../supabase/candidates/20261217100000_f2_evaluation_trailer_records.verify.sql
\set verify_message :LAST_ERROR_MESSAGE
\set ON_ERROR_STOP on
select set_config('test.verify',:'verify_message',false);
do $$begin
 if current_setting('test.verify') not like 'VERIFY_OK %' then raise exception 'EVAL_TRAILER_VERIFY_FAIL %',current_setting('test.verify'); end if;
 if exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid join pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user and (m.set_option or m.inherit_option)) then raise exception 'EVAL_TRAILER_VERIFY_ROLE_OPEN'; end if;
 raise notice 'EVAL_TRAILER_VERIFY_PASS';
end$$;
-- Registros tal como los genera la pantalla (salida de scripts/qa/f2Operations.qa.mjs): el servidor debe aceptarlos.
do $$
declare events jsonb:='[{"routeId":"rt","route":"RT-1","at":"2026-12-17T16:48:47.783Z","by":"u-1","type":"received","lines":[{"product":"PROD-006 · Pollo Hembra","crates":96},{"product":"PROD-005 · Pollo Macho","crates":38}],"reason":""},{"routeId":"rt","route":"RT-1","at":"2026-12-17T16:48:47.924Z","by":"u-1","type":"mix","product":"PROD-006 · Pollo Hembra","mix":[{"type":"JC","crates":50},{"type":"M","crates":null}]},{"routeId":"rt","route":"RT-1","at":"2026-12-17T16:48:47.985Z","by":"u-1","type":"guide","number":"G-001","grossKg":null,"netKg":null},{"routeId":"rt","route":"RT-1","at":"2026-12-17T16:48:48.043Z","by":"u-1","type":"close","supplier":"PROV","plate":"ABC-123","driver":"sin dato","guide":{"number":"G-001","grossKg":5200.5,"netKg":4100},"lines":[{"product":"PROD-006 · Pollo Hembra","programmed":100,"declared":96,"received":90,"mix":[{"type":"JC","crates":50},{"type":"M","crates":null}],"density":8,"priceCategory":null},{"product":"PROD-005 · Pollo Macho","programmed":40,"declared":0,"received":38,"mix":[],"density":7,"priceCategory":null}]}]';
begin
 if (select bool_and(f2_eval_private.trailer_event_valid(e)) from jsonb_array_elements(events) e) is distinct from true then raise exception 'EVAL_TRAILER_CLIENT_SHAPE_FAIL'; end if;
 raise notice 'EVAL_TRAILER_CLIENT_SHAPE_PASS';
end$$;
\ir ../../supabase/candidates/20261217100000_f2_evaluation_trailer_records.rollback.sql
alter table f2_eval_private.session_current enable trigger user;
do $$begin
 if to_regprocedure('f2_eval_private.trailer_records_trigger()') is not null or to_regprocedure('f2_eval_private.trailer_event_valid(jsonb)') is not null then
  raise exception 'EVAL_TRAILER_ROLLBACK_FAIL'; end if;
 raise notice 'EVAL_TRAILER_ROLLBACK_PASS';
end$$;
-- Operacion para compartir la jornada 01/12 (dos personas habilitadas, una con sesion guardada).
reset role; reset session authorization;
do $$begin
 update f2_eval_private.day_members set revoked_at=clock_timestamp() where day='2026-12-01';
 delete from f2_eval_private.day_members where day='2026-12-01';
 update f2_eval_private.actor_scope set revoked_at=clock_timestamp() where day='2026-12-01'
   and actor not in ('70000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002');
 update f2_eval_private.actor_scope set revoked_at=null,expires_at=clock_timestamp()+interval '1 hour' where day='2026-12-01'
   and actor in ('70000000-0000-4000-8000-000000000001','70000000-0000-4000-8000-000000000002');
end$$;
\ir ../../supabase/operations/f2_share_evaluation_day_20261201.sql
do $$begin
 if (select count(*) from f2_eval_private.day_members where day='2026-12-01' and revoked_at is null and level='operador'
   and actor='70000000-0000-4000-8000-000000000002' and owner='70000000-0000-4000-8000-000000000001')<>1 then raise exception 'EVAL_SHARE_OPERATION_FAIL'; end if;
end$$;
\ir ../../supabase/operations/f2_share_evaluation_day_20261201.revoke.sql
do $$begin
 if exists(select 1 from f2_eval_private.day_members where day='2026-12-01' and revoked_at is null) then raise exception 'EVAL_SHARE_REVOKE_FAIL'; end if;
 raise notice 'EVAL_SHARE_OPERATION_PASS';
end$$;
