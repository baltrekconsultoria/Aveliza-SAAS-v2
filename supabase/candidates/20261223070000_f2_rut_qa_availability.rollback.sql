begin;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop function public.f2_rut_route(date);
alter function public.f2_rut_route_ledger(date) rename to f2_rut_route;
grant execute on function public.f2_rut_route(date) to authenticated;
do $$
declare def text:=pg_get_functiondef('f2_eval_private.rut_submit_followup(uuid,date,jsonb,jsonb)'::regprocedure);
begin
 execute replace(def,'p->>''productCodeSource'' in (''capture'',''synthetic-receipt'')','p->>''productCodeSource''=''capture''');
end$$;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;
