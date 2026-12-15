-- Vuelta atras de 20261215240000. Conserva datos guardados y la tabla hardware_scope (sin uso).
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;
create or replace function f2_eval_private.origins_trigger() returns trigger
language plpgsql set search_path='' as $$
declare previous jsonb;
begin
 select payload into previous from f2_eval_private.session_current where actor=new.actor and day=new.day;
 perform f2_eval_private.validate_origins(previous,new.payload);
 return new;
end $$;
do $patch$
declare d text; n text;
begin
 d:=pg_get_functiondef('public.f2_eval_session_save(date,bigint,uuid,jsonb)'::regprocedure);
 n:=replace(d,'not f2_eval_private.capture_source_allowed(c,old_row.payload,a,p_day)','c->>''source'' is distinct from ''simulator''');
 if n=d then raise exception 'EVAL_ROLLBACK_NOT_APPLIED'; end if;
 execute n;
end $patch$;
drop function f2_eval_private.require_bambues_origins(jsonb,jsonb);
drop function f2_eval_private.capture_source_allowed(jsonb,jsonb,uuid,date);
reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
grant aveliza_net09_reader to current_user with inherit true, set false;
revoke execute on function net09_t1_private.route_supply(uuid,integer) from f2_eval_executor;
grant aveliza_net09_reader to current_user with inherit false, set false;
revoke usage on schema net09_t1_private from f2_eval_executor;
commit;
