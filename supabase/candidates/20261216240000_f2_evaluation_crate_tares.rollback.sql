-- Retira la validacion de taras. No modifica sesiones ni pesadas.
begin;
drop trigger if exists f2_eval_crate_tares on f2_eval_private.session_current;
drop function if exists f2_eval_private.crate_tares_trigger();
drop table if exists f2_eval_private.crate_tares;
commit;
