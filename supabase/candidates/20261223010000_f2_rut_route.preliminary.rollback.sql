begin;
drop function public.f2_rut_route(date);
drop function public.f2_rut_session_actor_internal();
drop policy f2_rut_executor_link_read on public.f2_rut_driver_links;
revoke select on public.f2_rut_driver_links from f2_eval_executor;
commit;