begin;
do $$begin
 if to_regprocedure('f2_eval_private.des_list_closed_guard()') is not null then raise exception 'DES_LIST_CLOSED_DEPENDENCY';end if;
 if to_regprocedure('f2_eval_private.des_ticket_coverage_guard()') is not null then raise exception 'DES_TICKET_COVERAGE_DEPENDENCY';end if;
 if to_regprocedure('f2_eval_private.des_synthetic_departure()') is not null then raise exception 'DES_CONSUMPTION_DEPENDENCY';end if;
 if exists(select 1 from f2_eval_private.des_action_requests) or exists(select 1 from f2_eval_private.des_ticket_captures) or exists(select 1 from f2_eval_private.des_action_intents) or exists(select 1 from f2_eval_private.des_exit_scope) then raise exception 'DES_ACTION_DATA_PRESENT';end if;
end$$;
drop function public.f2_eval_authorize_departure(date,bigint,uuid,text);
drop function public.f2_eval_emit_ticket(date,bigint,uuid,text,text);
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_u_des_actions on f2_eval_private.session_current;
drop function f2_eval_private.des_action_guard();
drop table f2_eval_private.des_action_intents,f2_eval_private.des_action_requests,f2_eval_private.des_ticket_captures,f2_eval_private.des_exit_scope;
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
