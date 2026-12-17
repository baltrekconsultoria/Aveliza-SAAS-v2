-- Retira la proteccion de registros por trailer. No modifica sesiones.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger if exists f2_eval_trailer_records on f2_eval_private.session_current;
drop function if exists f2_eval_private.trailer_records_trigger();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
