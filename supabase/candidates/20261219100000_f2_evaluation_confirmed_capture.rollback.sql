-- Remove only AVZ-PES-02 guard; does not change stored sessions or captures.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_y_confirmed_capture on f2_eval_private.session_current;
drop function f2_eval_private.confirmed_capture_guard();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
