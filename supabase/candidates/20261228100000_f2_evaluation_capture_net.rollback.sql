-- Retira la comprobacion del neto. No modifica sesiones ni pesadas.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger if exists f2_eval_capture_net on f2_eval_private.session_current;
drop function if exists f2_eval_private.capture_net_trigger();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
