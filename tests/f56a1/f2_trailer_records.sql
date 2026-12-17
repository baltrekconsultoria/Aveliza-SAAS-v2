-- Registros por trailer (20261217100000): solo se agregan y un trailer cerrado no admite mas. Aisla este disparador.
reset role; reset session authorization;
\ir ../../supabase/candidates/20261217100000_f2_evaluation_trailer_records.sql
alter table f2_eval_private.session_current disable trigger user;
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
declare a jsonb:='{"type":"received","routeId":"r1"}'; c jsonb:='{"type":"close","routeId":"r1"}'; b jsonb:='{"type":"guide","routeId":"r2"}'; got text;
begin
 got:=concat_ws(' ',
  public.t_trailer(jsonb_build_array(a)),
  public.t_trailer(jsonb_build_array(a,c)),
  public.t_trailer(jsonb_build_array(a,c,b)),
  public.t_trailer(jsonb_build_array(a,c,b,a)),
  public.t_trailer(jsonb_build_array(a,c,b,c)),
  public.t_trailer(jsonb_build_array(c,a,b)),
  public.t_trailer(jsonb_build_array(a,c)),
  public.t_trailer(null),
  public.t_trailer('{}'::jsonb),
  public.t_trailer(jsonb_build_array(a,c,b,'{"type":"reopen","routeId":"r3"}'::jsonb)));
 if got<>'OK OK OK EVAL_TRAILER_CLOSED EVAL_TRAILER_CLOSED EVAL_TRAILER_HISTORY EVAL_TRAILER_HISTORY EVAL_TRAILER_HISTORY EVAL_TRAILER EVAL_TRAILER' then
  raise exception 'EVAL_TRAILER_FAIL %',got; end if;
 raise notice 'EVAL_TRAILER_PASS %',got;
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
\ir ../../supabase/candidates/20261217100000_f2_evaluation_trailer_records.rollback.sql
alter table f2_eval_private.session_current enable trigger user;
do $$begin
 if to_regprocedure('f2_eval_private.trailer_records_trigger()') is not null then raise exception 'EVAL_TRAILER_ROLLBACK_FAIL'; end if;
 raise notice 'EVAL_TRAILER_ROLLBACK_PASS';
end$$;
