-- Withdraws the automatic opening. Days already opened stay as they are and expire on their own.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
drop function public.f2_eval_ensure_day(date);
-- Only the reader added by this change is removed; one installed by the operational days stays.
do $$begin if obj_description(to_regprocedure('public.f2_t2_duty_holders()'),'pg_proc')='AVZ-FUN-03' then drop function public.f2_t2_duty_holders();end if;end$$;
notify pgrst, 'reload schema';
commit;
