-- Remove only AVZ-PES-02 guard; does not change stored sessions or captures.
begin;
do $$begin
 if exists(select 1 from pg_catalog.pg_trigger where tgrelid='f2_eval_private.session_current'::regclass
  and tgname in ('f2_eval_x_site_capture','f2_eval_zz_t2_vehicle_availability') and not tgisinternal) then
  raise exception 'F2_CAPTURE_DEPENDENCY';
 end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_y_confirmed_capture on f2_eval_private.session_current;
drop function f2_eval_private.confirmed_capture_guard();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
