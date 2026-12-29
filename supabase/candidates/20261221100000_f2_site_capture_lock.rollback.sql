begin;
do $$begin
 if exists(select 1 from pg_catalog.pg_trigger where tgrelid='f2_eval_private.session_current'::regclass
  and tgname='f2_eval_zz_t2_vehicle_availability' and not tgisinternal) then
  raise exception 'F2_SITE_MASTER_DEPENDENCY';
 end if;
end$$;
drop trigger f2_eval_site_admin_user_order on public.site_users;
drop trigger f2_eval_site_admin_set_order on public.sites;
drop trigger f2_eval_site_user_barrier on public.site_users;
drop trigger f2_eval_site_set_barrier on public.sites;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_x_site_capture on f2_eval_private.session_current;
drop function f2_eval_private.capture_site_barrier();
drop function f2_eval_private.site_user_writer_barrier();
drop function f2_eval_private.site_set_writer_barrier();
drop function f2_eval_private.site_admin_writer_order();
reset role;
drop function f2_eval_private.capture_site_current(uuid);
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
