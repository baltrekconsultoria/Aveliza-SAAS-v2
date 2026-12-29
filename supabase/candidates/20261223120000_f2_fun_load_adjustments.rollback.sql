begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin if exists(select 1 from f2_eval_private.des_operational_adjustments) then raise exception 'FUN02_HISTORY_EXISTS';end if;end$$;
drop function public.f2_eval_adjust_load(date,bigint,uuid,text,bigint,text);
drop function public.f2_eval_load_adjustments(date);
drop table f2_eval_private.des_operational_adjustments;
commit;
