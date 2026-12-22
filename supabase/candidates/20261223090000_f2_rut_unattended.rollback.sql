-- Solo sin historial: no se borran paradas registradas para revertir.
begin;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
do $$begin if exists(select 1 from f2_eval_private.rut_unattended_stops) then raise exception 'RUT_ROLLBACK_HAS_HISTORY';end if;end$$;
create or replace function f2_eval_private.rut_closure_stop_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from jsonb_array_elements(new.result->'balances') b where not exists(
   select 1 from f2_eval_private.rut_delivery_lines d join f2_eval_private.rut_operations o on o.actor=d.actor and o.operation_id=d.operation_id
    where o.day=new.day and o.route_id=new.route_id and d.order_id=b->>'orderId' and d.presented>0)) then
  raise exception 'RUT_STOPS_PENDING' using errcode='PT409';
 end if;
 return new;
end$$;
drop function public.f2_rut_route(date);
alter function public.f2_rut_route_availability(date) rename to f2_rut_route;
grant execute on function public.f2_rut_route(date) to authenticated;
drop trigger rut_unattended_operation_guard on f2_eval_private.rut_operations;
drop function f2_eval_private.rut_unattended_operation_guard();
drop function public.f2_rut_mark_unattended(date,text,text,uuid,text);
drop table f2_eval_private.rut_unattended_stops;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;
