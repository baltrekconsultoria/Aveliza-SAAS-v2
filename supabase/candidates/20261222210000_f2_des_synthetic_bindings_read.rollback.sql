begin;
drop function public.f2_eval_synthetic_bindings(date);
drop function f2_eval_private.des_read_site(uuid);
drop function f2_eval_private.des_require_orders_readonly(date,jsonb);
drop function f2_eval_private.des_day_shared_readonly(date);
drop function f2_eval_private.des_require_scope_readonly(date);
commit;
