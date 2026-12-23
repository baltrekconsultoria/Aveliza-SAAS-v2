-- Withdraws the automatic opening. Days already opened stay as they are and expire on their own.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
drop function public.f2_eval_ensure_day(date);
notify pgrst, 'reload schema';
commit;
