-- Reversal removes only the prospective guard; ticket and exit history is preserved.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_b_des_ticket_coverage on f2_eval_private.session_current;
reset role;
drop function f2_eval_private.des_ticket_coverage_guard();
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
