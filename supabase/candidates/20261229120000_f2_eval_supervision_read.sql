-- Evaluacion PES-F2 bloque B (B6). CANDIDATO: no aplicado en remoto.
-- Solo lectura: indica si quien consulta tiene supervision vigente en la jornada, para ofrecer la anulacion de una
-- pesada ya cerrada. No crea roles ni permisos; el guardado sigue exigiendolo (EVAL_LIST_LOCKED).
-- Requiere 20261216200000. Ejecutar completo en una transaccion.
begin;
do $$begin
 if to_regprocedure('f2_eval_private.supervisor_allowed(uuid,date)') is null then raise exception 'EVAL_PREREQUISITE'; end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set role f2_eval_executor;

create function public.f2_eval_can_supervise(p_day date) returns boolean
language plpgsql security definer set search_path='' as $$
begin
 return f2_eval_private.supervisor_allowed(f2_eval_private.require_scope(p_day),p_day);
end$$;
revoke all on function public.f2_eval_can_supervise(date) from public,anon,authenticated;
grant execute on function public.f2_eval_can_supervise(date) to authenticated;

reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
notify pgrst, 'reload schema';
commit;
