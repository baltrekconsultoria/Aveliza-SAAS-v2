-- AVZ-ENTREGA-02B: parada NO ATENDIDA con motivo obligatorio (regla confirmada). Un registro aparte: no es entrega,
-- rechazo ni devolucion y no mueve cantidades. Es el antecedente de una visita fallida, con su hora, motivo e identidad:
-- mientras la ruta siga abierta, la parada admite despues su atencion efectiva (registro propio, mismo pedido), dentro
-- del saldo acreditado. El antecedente no se reemplaza. Requiere 20261223080000.
begin;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create table f2_eval_private.rut_unattended_stops(
 day date not null, route_id text not null, stop_id text not null, actor uuid not null, request_id uuid not null,
 reason text not null check(length(btrim(reason))>0), receipt_id uuid not null default gen_random_uuid() unique, device_time timestamptz not null, marked_at timestamptz not null default clock_timestamp(),
 primary key(day,route_id,stop_id), unique(actor,request_id)
);
alter table f2_eval_private.rut_unattended_stops enable row level security;
revoke all on f2_eval_private.rut_unattended_stops from public,anon,authenticated,service_role;
create function public.f2_rut_mark_unattended(p_day date,p_route text,p_stop text,p_request uuid,p_reason text,p_time timestamptz) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; r jsonb; prior f2_eval_private.rut_unattended_stops%rowtype; receipt uuid;
begin
 a:=public.f2_rut_session_actor_internal();
 if p_day is null or p_request is null or p_time is null or coalesce(btrim(p_reason),'')='' then raise exception 'RUT_UNATTENDED_INVALID' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended('f2:rut:route:'||p_day::text||':'||p_route,0));
 select x into r from jsonb_array_elements(public.f2_rut_route(p_day)->'routes') x where x->>'routeId'=p_route;
 if r is null or not exists(select 1 from jsonb_array_elements(r->'stops') s where s->>'stopId'=p_stop) then raise exception 'RUT_ROUTE_DENIED' using errcode='42501';end if;
 select * into prior from f2_eval_private.rut_unattended_stops where day=p_day and route_id=p_route and stop_id=p_stop;
 if found then
  if prior.actor<>a or prior.request_id<>p_request or prior.reason<>btrim(p_reason) or prior.device_time<>p_time then raise exception 'RUT_UNATTENDED_CONFLICT' using errcode='23505';end if;
  return jsonb_build_object('stopId',p_stop,'receiptId',prior.receipt_id,'replayed',true);
 end if;
 if r->'routeClosure' is distinct from 'null'::jsonb then raise exception 'RUT_ROUTE_CLOSED' using errcode='23514';end if;
 if exists(select 1 from f2_eval_private.rut_operations where day=p_day and route_id=p_route and stop_id=p_stop and kind='DELIVERY' and (envelope->>'deviceTime')::timestamptz<=p_time) then raise exception 'RUT_ATTENTION_EXISTS' using errcode='23514';end if;
 if exists(select 1 from f2_eval_private.rut_operations where day=p_day and route_id=p_route and kind='RELOCATION' and envelope->>'receiverCustomerId'=p_stop and (envelope->>'deviceTime')::timestamptz<=p_time) then raise exception 'RUT_ATTENTION_EXISTS' using errcode='23514';end if;
 insert into f2_eval_private.rut_unattended_stops(day,route_id,stop_id,actor,request_id,reason,device_time) values(p_day,p_route,p_stop,a,p_request,btrim(p_reason),p_time) returning receipt_id into receipt;
 return jsonb_build_object('stopId',p_stop,'receiptId',receipt,'replayed',false);
end$$;
revoke all on function public.f2_rut_mark_unattended(date,text,text,uuid,text,timestamptz) from public,anon,authenticated,service_role;
grant execute on function public.f2_rut_mark_unattended(date,text,text,uuid,text,timestamptz) to authenticated;
create or replace function f2_eval_private.rut_closure_stop_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from jsonb_array_elements(new.result->'balances') b where not exists(
   select 1 from f2_eval_private.rut_delivery_lines d join f2_eval_private.rut_operations o on o.actor=d.actor and o.operation_id=d.operation_id
    where o.day=new.day and o.route_id=new.route_id and d.order_id=b->>'orderId' and d.presented>0)
   and not exists(select 1 from f2_eval_private.rut_unattended_stops u where u.day=new.day and u.route_id=new.route_id and u.stop_id='order:'||(b->>'orderId'))) then
  raise exception 'RUT_STOPS_PENDING' using errcode='PT409';
 end if;
 return new;
end$$;
-- La ruta informa las paradas marcadas, para recuperarlas y conciliar sus acuses.
alter function public.f2_rut_route(date) rename to f2_rut_route_availability;
revoke all on function public.f2_rut_route_availability(date) from public,anon,authenticated,service_role;
create function public.f2_rut_route(p_day date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb; routes jsonb;
begin
 base:=public.f2_rut_route_availability(p_day);
 select coalesce(jsonb_agg(r.value||jsonb_build_object('unattended',coalesce((select jsonb_agg(jsonb_build_object('stopId',u.stop_id,'reason',u.reason,'receiptId',u.receipt_id,'deviceTime',u.device_time,'markedAt',u.marked_at) order by u.stop_id)
   from f2_eval_private.rut_unattended_stops u where u.day=p_day and u.route_id=r.value->>'routeId'),'[]'::jsonb)) order by r.ord),'[]'::jsonb)
  into routes from jsonb_array_elements(base->'routes') with ordinality r(value,ord);
 return base||jsonb_build_object('routes',routes);
end$$;
revoke all on function public.f2_rut_route(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_rut_route(date) to authenticated;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;
