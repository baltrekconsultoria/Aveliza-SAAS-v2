-- AVZ-ENTREGA-02: guarda conservadora de cierre. No se cierra una ruta con paradas sin resolver. Resuelta = el pedido
-- tiene una atencion con producto presentado (aceptado o rechazado); un rechazo total la resuelve, una atencion en
-- cero no. Regla pendiente de confirmacion funcional.
begin;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create function f2_eval_private.rut_closure_stop_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from jsonb_array_elements(new.result->'balances') b where not exists(
   select 1 from f2_eval_private.rut_delivery_lines d join f2_eval_private.rut_operations o on o.actor=d.actor and o.operation_id=d.operation_id
    where o.day=new.day and o.route_id=new.route_id and d.order_id=b->>'orderId' and d.presented>0)) then
  raise exception 'RUT_STOPS_PENDING' using errcode='PT409';
 end if;
 return new;
end$$;
revoke all on function f2_eval_private.rut_closure_stop_guard() from public,anon,authenticated,service_role;
create trigger rut_closure_stop_guard before insert on f2_eval_private.rut_route_closures for each row execute function f2_eval_private.rut_closure_stop_guard();
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
commit;
