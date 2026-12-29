-- Preparacion cerrada: no crea RPC, politica de escritura ni permiso de anulacion.
-- La futura autorizacion debera registrar sustitucion y efectos compensatorios atomicamente.
begin;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create table f2_eval_private.rut_cancellation_links(
 requested_by uuid not null,request_id uuid not null,
 original_actor uuid not null,original_operation_id uuid not null,
 replacement_actor uuid not null,replacement_operation_id uuid not null,
 reason text not null check(length(btrim(reason))>0),occurred_at timestamptz not null default clock_timestamp(),
 primary key(requested_by,request_id),unique(original_actor,original_operation_id),unique(replacement_actor,replacement_operation_id),
 foreign key(original_actor,original_operation_id) references f2_eval_private.rut_operations(actor,operation_id),
 foreign key(replacement_actor,replacement_operation_id) references f2_eval_private.rut_operations(actor,operation_id),
 check(original_actor<>replacement_actor or original_operation_id<>replacement_operation_id)
);
alter table f2_eval_private.rut_cancellation_links enable row level security;
revoke all on f2_eval_private.rut_cancellation_links from public,anon,authenticated,service_role;
create function f2_eval_private.rut_cancellation_closed_guard() returns trigger language plpgsql set search_path='' as $$
declare old_op f2_eval_private.rut_operations%rowtype; new_op f2_eval_private.rut_operations%rowtype;
begin
 if tg_op<>'INSERT' then raise exception 'RUT_CANCELLATION_IMMUTABLE' using errcode='23514';end if;
 select * into old_op from f2_eval_private.rut_operations where actor=new.original_actor and operation_id=new.original_operation_id;
 select * into new_op from f2_eval_private.rut_operations where actor=new.replacement_actor and operation_id=new.replacement_operation_id;
 if old_op.kind is distinct from 'DELIVERY' or new_op.kind is distinct from 'DELIVERY' or old_op.day is distinct from new_op.day or old_op.route_id is distinct from new_op.route_id or old_op.stop_id is distinct from new_op.stop_id then raise exception 'RUT_CANCELLATION_SCOPE_INVALID' using errcode='23514';end if;
 if exists(select 1 from f2_eval_private.rut_route_closures where day=old_op.day and route_id=old_op.route_id)
  or exists(select 1 from f2_eval_private.rut_rejections where actor=old_op.actor and operation_id=old_op.operation_id)
  or exists(select 1 from f2_eval_private.rut_operations o where o.day=old_op.day and o.route_id=old_op.route_id and o.envelope->>'sourceOperationId'=old_op.operation_id::text)
  then raise exception 'RUT_CANCELLATION_DEPENDENCY' using errcode='23514';end if;
 return new;
end$$;
create trigger rut_cancellation_closed_guard before insert or update or delete on f2_eval_private.rut_cancellation_links for each row execute function f2_eval_private.rut_cancellation_closed_guard();
revoke all on function f2_eval_private.rut_cancellation_closed_guard() from public,anon,authenticated,service_role;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;