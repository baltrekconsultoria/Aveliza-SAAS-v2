-- Retira las funciones de distribucion. Las concesiones ya hechas y su registro se conservan.
begin;
drop function public.f2_assign_day(date,uuid,text[],uuid[],boolean);
drop function public.f2_day_assignments(date);
drop function public.f2_can_list_day(date);
drop function public.f2_day_level(date);
do $$begin
 execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);
 execute 'set local role f2_eval_executor';
 execute 'drop function public.f2_day_team(date)';
 execute 'reset role';
 execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);
end$$;
commit;
