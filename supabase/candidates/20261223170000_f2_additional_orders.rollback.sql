-- Withdraws additional orders only while none has been recorded; recorded operations are never deleted.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin if exists(select 1 from f2_eval_private.fun06_orders) then raise exception 'FUN06_HISTORY_EXISTS';end if;end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant create on schema public to f2_eval_executor;
set local role f2_eval_executor;
do $restore$ declare r record;begin
 for r in select definition from f2_eval_private.fun06_saved_definitions order by name loop execute r.definition;end loop;
end $restore$;
drop trigger f2_eval_fun06_guard on f2_eval_private.session_current;
drop function f2_eval_private.fun06_guard();
drop function public.f2_eval_additional_orders(date);
drop function public.f2_eval_additional_weighing(date,bigint,uuid,jsonb);
drop function public.f2_eval_attest_customers(uuid,date,uuid,jsonb);
drop function f2_eval_private.fun06_order_allowed(date,text);
drop function f2_eval_private.fun06_appending(text);
drop table f2_eval_private.fun06_context,f2_eval_private.fun06_availability,f2_eval_private.fun06_captures,f2_eval_private.fun06_orders,f2_eval_private.fun06_customer_proofs;
drop table f2_eval_private.fun06_saved_definitions;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
notify pgrst, 'reload schema';
commit;
