-- Devuelve las puertas de lectura a can_read_orders y revoca las funciones T2. No borra registros;
-- la lista de funciones queda ampliada, sin efecto.
begin;
do $$
declare f regprocedure; body text;
begin
 execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);
 foreach f in array array['public.p07_verified_order_scope_v1(date,text)'::regprocedure,'public.p07_verified_order_granted_ids_v1(date,text)'::regprocedure] loop
  execute replace(pg_get_functiondef(f),'persist07_sales_api.can_read_verified_orders()','persist07_sales_api.can_read_orders()');
 end loop;
 execute 'set local role f2_eval_executor';
 select pg_get_functiondef('f2_eval_private.require_scope(date)'::regprocedure) into body;
 execute replace(body,'persist07_sales_api.can_read_verified_orders()','persist07_sales_api.can_read_orders()');
 execute 'reset role';
 execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);
end$$;
update t2.operational_duties set revoked_at=clock_timestamp(),revoked_by=coalesce(assigned_by,profile_id) where duty_code like 'T2\_%' and revoked_at is null;
drop function persist07_sales_api.can_read_verified_orders();
commit;
