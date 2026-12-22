begin;
do $$begin
 if to_regprocedure('public.f2_eval_close_load(date,bigint,uuid,text,uuid,jsonb)') is not null or to_regprocedure('public.f2_eval_emit_ticket(date,bigint,uuid,text,text)') is not null then raise exception 'DES_CLOSE_DEPENDENCY';end if;
 if exists(select 1 from f2_eval_private.des_close_requests) or exists(select 1 from f2_eval_private.des_close_intents) then raise exception 'DES_CLOSE_DATA_PRESENT';end if;
end$$;
drop function public.f2_eval_close_load(date,bigint,uuid,text,uuid);
drop function public.f2_eval_t2_drivers(date);
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_w_des_close on f2_eval_private.session_current;
drop function f2_eval_private.des_close_guard();
drop table f2_eval_private.des_close_intents,f2_eval_private.des_close_requests;
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
