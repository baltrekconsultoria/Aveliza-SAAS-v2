-- AVZ-DES-06. Roberto Sheldon confirmó el 24/12/2026 que quien autoriza la salida del camión es el pesador.
-- El permiso de salida se deriva de la función operativa vigente (pesador o supervisión) en la jornada, sin concesión
-- individual por día. No cambia las demás validaciones (jornada y sede, pertenencia, carga cerrada con chofer, tickets,
-- diferencias, disponibilidad, revisión, duplicidad) ni las guardas de escritura. Una concesión individual vigente
-- sigue valiendo y una revocada sigue negando. Ajustes de carga y anulaciones no cambian. Reversión: .rollback.sql.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if to_regprocedure('public.f2_eval_authorize_departure(date,bigint,uuid,text)') is null or to_regprocedure('public.f2_t2_duty_holders()') is null
    or to_regprocedure('f2_eval_private.exit_allowed(uuid,date)') is not null then raise exception 'DES06_PREREQUISITE';end if;
end$$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create function f2_eval_private.exit_allowed(p_actor uuid,p_day date) returns boolean language sql volatile set search_path='' as $$
 select not exists(select 1 from f2_eval_private.des_exit_scope x where x.actor=p_actor and x.day=p_day and x.revoked_at is not null)
  and (exists(select 1 from f2_eval_private.des_exit_scope x where x.actor=p_actor and x.day=p_day and x.expires_at>clock_timestamp())
    or (p_day>=(statement_timestamp() at time zone 'America/Lima')::date-1
        and exists(select 1 from public.f2_t2_duty_holders() h where h.actor=p_actor)))
$$;
revoke all on function f2_eval_private.exit_allowed(uuid,date) from public;
do $$declare d text;n text;begin
 d:=pg_get_functiondef('public.f2_eval_authorize_departure(date,bigint,uuid,text)'::regprocedure);
 n:=regexp_replace(d,'perform 1 from f2_eval_private\.des_exit_scope where actor=me and day=p_day and revoked_at is null and expires_at>clock_timestamp\(\) for share;(\s*)if not found or not f2_eval_private\.confirm_allowed\(me,p_day\) then',
  'perform 1 from f2_eval_private.des_exit_scope where actor=me and day=p_day for share;\1if not f2_eval_private.exit_allowed(me,p_day) or not f2_eval_private.confirm_allowed(me,p_day) then');
 if n=d then raise exception 'DES06_EXIT_PATCH';end if;
 execute n;
end$$;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
do $$begin
 if has_schema_privilege('f2_eval_executor','public','create') then raise exception 'EVAL_INSTALLER_ROLE_OPEN';end if;
end$$;
commit;
