begin;set local lock_timeout='5s';set local statement_timeout='30s';
drop function public.f2_commercial_site_scope(date);
drop policy f2_fun03_executor_zones on public.site_commercial_zones;
revoke select on public.site_commercial_zones from f2_eval_executor;
commit;
