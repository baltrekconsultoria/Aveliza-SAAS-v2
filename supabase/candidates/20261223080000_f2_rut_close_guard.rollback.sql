begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger rut_closure_stop_guard on f2_eval_private.rut_route_closures;
drop function f2_eval_private.rut_closure_stop_guard();
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
commit;
