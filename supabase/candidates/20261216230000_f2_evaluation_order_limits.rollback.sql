-- Retira la validacion de limites comerciales. No modifica sesiones ni su historial.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_order_limits on f2_eval_private.session_current;
drop function f2_eval_private.order_limits_trigger();
drop function public.f2_eval_record_order_limits(uuid,date,jsonb,jsonb);
drop function public.f2_eval_fresh_order_limits(uuid,date);
drop table f2_eval_private.order_limits;
reset role;
commit;
