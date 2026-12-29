-- Reversa de 20261229120000. No hay datos que conservar.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop function public.f2_eval_can_supervise(date);
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
notify pgrst, 'reload schema';
commit;
