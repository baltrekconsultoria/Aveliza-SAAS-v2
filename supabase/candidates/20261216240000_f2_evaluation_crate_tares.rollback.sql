-- Retira la validacion de taras. No modifica sesiones ni pesadas.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger if exists f2_eval_crate_tares on f2_eval_private.session_current;
drop function if exists f2_eval_private.crate_tares_trigger();
drop table if exists f2_eval_private.crate_tares;
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
