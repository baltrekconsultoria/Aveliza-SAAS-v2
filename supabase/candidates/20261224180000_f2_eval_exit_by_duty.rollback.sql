-- Reversión de AVZ-DES-06: la salida vuelve a exigir la concesión individual. No borra autorizaciones ni salidas registradas.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if to_regprocedure('f2_eval_private.exit_allowed(uuid,date)') is null then raise exception 'DES06_NOT_INSTALLED';end if;
end$$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
do $$declare d text;n text;begin
 d:=pg_get_functiondef('public.f2_eval_authorize_departure(date,bigint,uuid,text)'::regprocedure);
 n:=regexp_replace(d,'perform 1 from f2_eval_private\.des_exit_scope where actor=me and day=p_day for share;(\s*)if not f2_eval_private\.exit_allowed\(me,p_day\) or not f2_eval_private\.confirm_allowed\(me,p_day\) then',
  'perform 1 from f2_eval_private.des_exit_scope where actor=me and day=p_day and revoked_at is null and expires_at>clock_timestamp() for share;\1if not found or not f2_eval_private.confirm_allowed(me,p_day) then');
 if n=d then raise exception 'DES06_EXIT_PATCH';end if;
 execute n;
end$$;
drop function f2_eval_private.exit_allowed(uuid,date);
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
do $$begin
 if has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_INSTALLER_ROLE_OPEN';end if;
end$$;
commit;
