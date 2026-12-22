-- AVZ-RUT-02A: conciliacion de evaluacion y cierre con recibos esperados.
-- El retorno es pendiente de recepcion; no escribe inventario ni almacenes.
begin;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
alter function public.f2_rut_route(date) rename to f2_rut_route_dispatch;
revoke all on function public.f2_rut_route_dispatch(date) from public,anon,authenticated,service_role;
create function public.f2_rut_route(p_day date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare base jsonb; r jsonb; cap jsonb; routes jsonb:='[]'::jsonb; balances jsonb; events jsonb; closing jsonb;
 loaded numeric; accepted numeric; rejected numeric; presented numeric; returned numeric; relocated numeric; remaining numeric; pending numeric; dim text; dim_loaded numeric; dim_accepted numeric; dim_rejected numeric; dim_returned numeric; dim_relocated numeric; dim_remaining numeric; unknowns bigint; u bigint; dimensions jsonb; provenance jsonb;
begin
 base:=public.f2_rut_route_dispatch(p_day);
 for r in select value from jsonb_array_elements(base->'routes') loop
  balances:='[]'::jsonb;
  for cap in select value from jsonb_array_elements(r->'captures') loop
   loaded:=case when jsonb_typeof(cap->'crates')='number' then (cap->>'crates')::numeric else null end;
   select coalesce(sum(d.accepted_crates),0),coalesce(sum(d.rejected_crates),0),coalesce(sum(d.accepted_crates+d.rejected_crates),0) into accepted,rejected,presented
    from f2_eval_private.rut_delivery_lines d join f2_eval_private.rut_operations o on o.actor=d.actor and o.operation_id=d.operation_id
    where o.day=p_day and o.route_id=r->>'routeId' and d.capture_id=cap->>'id';
   select coalesce(sum(f2_eval_private.rut_quantity_dimension(v.quantity,'crates')),0) into returned from f2_eval_private.rut_rejections v join f2_eval_private.rut_operations o on o.actor=v.actor and o.operation_id=v.operation_id
    where o.day=p_day and o.route_id=r->>'routeId' and o.kind='RETURN' and v.capture_id=cap->>'id';
   select coalesce(sum(f2_eval_private.rut_quantity_dimension(o.envelope->'quantity','crates')),0) into relocated from f2_eval_private.rut_operations o
    join f2_eval_private.rut_rejections v on v.actor=o.actor and v.return_id=(o.envelope->'source'->>'returnOperationId')::uuid
    where o.day=p_day and o.route_id=r->>'routeId' and o.kind='RELOCATION' and v.capture_id=cap->>'id';
   remaining:=loaded-accepted+returned-relocated;pending:=rejected+returned-relocated;
   if remaining<0 or pending<0 or presented>loaded then raise exception 'RUT_BALANCE_INVALID' using errcode='23514';end if;
   select coalesce(jsonb_agg(jsonb_build_object('scope','SYNTHETIC_QA','sourceId',c.source_id,'bucketId',c.bucket_id,'receiptKey',c.receipt_key,'productRef',s.product_ref,'syntheticCategory',sc.category,'quantity',c.quantity,'kind',c.kind) order by c.kind,c.source_id),'[]'::jsonb) into provenance
    from f2_eval_private.des_synthetic_consumptions c join f2_eval_private.des_excess_sources s on s.id=c.source_id
    left join f2_eval_private.rut_synthetic_source_categories sc on sc.source_id=c.source_id
    join t2.inventory_buckets b on b.id=c.bucket_id and b.scope_id='SYNTHETIC_QA'
    where c.day=p_day and c.closure_code=r->>'routeId' and c.capture_id=cap->>'id';
   dimensions:='{}'::jsonb;
   foreach dim in array array['kg','birds'] loop
    dim_loaded:=case when dim='kg' and jsonb_typeof(cap->'net')='number' then (cap->>'net')::numeric when dim='birds' and jsonb_typeof(cap->'units')='number' and cap->>'unitsSource' in ('registered','calculated') then (cap->>'units')::numeric else null end;
    select coalesce(sum(case when d.accepted=0 then 0 else f2_eval_private.rut_quantity_dimension(d.detail->'accepted',dim) end),0),coalesce(sum(case when d.rejected=0 then 0 else f2_eval_private.rut_quantity_dimension(d.detail->'rejection'->'quantity',dim) end),0),
     count(*) filter(where (d.accepted>0 and f2_eval_private.rut_quantity_dimension(d.detail->'accepted',dim) is null) or (d.rejected>0 and f2_eval_private.rut_quantity_dimension(d.detail->'rejection'->'quantity',dim) is null))
     into dim_accepted,dim_rejected,unknowns from f2_eval_private.rut_delivery_lines d join f2_eval_private.rut_operations o on o.actor=d.actor and o.operation_id=d.operation_id where o.day=p_day and o.route_id=r->>'routeId' and d.capture_id=cap->>'id';
    select coalesce(sum(f2_eval_private.rut_quantity_dimension(v.quantity,dim)),0),count(*) filter(where f2_eval_private.rut_quantity_dimension(v.quantity,dim) is null) into dim_returned,u
     from f2_eval_private.rut_rejections v join f2_eval_private.rut_operations o on o.actor=v.actor and o.operation_id=v.operation_id where o.day=p_day and o.route_id=r->>'routeId' and o.kind='RETURN' and v.capture_id=cap->>'id';unknowns:=unknowns+u;
    select coalesce(sum(f2_eval_private.rut_quantity_dimension(o.envelope->'quantity',dim)),0),count(*) filter(where f2_eval_private.rut_quantity_dimension(o.envelope->'quantity',dim) is null) into dim_relocated,u
     from f2_eval_private.rut_operations o join f2_eval_private.rut_rejections v on v.actor=o.actor and v.return_id=(o.envelope->'source'->>'returnOperationId')::uuid where o.day=p_day and o.route_id=r->>'routeId' and o.kind='RELOCATION' and v.capture_id=cap->>'id';unknowns:=unknowns+u;
    dim_remaining:=case when dim_loaded is not null and unknowns=0 then dim_loaded-dim_accepted+dim_returned-dim_relocated end;
    if dim_remaining<0 or (unknowns=0 and dim_loaded is not null and dim_accepted+dim_rejected>dim_loaded) then raise exception 'RUT_BALANCE_INVALID' using errcode='23514';end if;
    dimensions:=dimensions||jsonb_build_object(dim,jsonb_build_object('loaded',dim_loaded,'accepted',case when unknowns=0 then dim_accepted end,'rejected',case when unknowns=0 then dim_rejected end,'returned',case when unknowns=0 then dim_returned end,'relocated',case when unknowns=0 then dim_relocated end,'physicalRemaining',dim_remaining));
   end loop;
   balances:=balances||jsonb_build_array(jsonb_build_object('captureId',cap->>'id','orderId',cap->>'orderId','lineId',cap->>'lineId',
    'unit','jabas','loaded',loaded,'accepted',accepted,'rejected',rejected,'presented',presented,
    'returned',returned,'relocated',relocated,'unpresented',case when loaded is null then null else loaded-presented end,
    'physicalRemaining',remaining,'returnBalance',pending,'pendingWarehouseReceipt',remaining,'dimensions',dimensions,'provenance',provenance,
    'kgRemaining',(dimensions->'kg'->>'physicalRemaining')::numeric,
    'birdsRemaining',(dimensions->'birds'->>'physicalRemaining')::numeric));
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('operationId',o.operation_id,'receiptId',o.receipt_id,'actorId',o.actor,'kind',o.kind,'stopId',o.stop_id,'deviceTime',o.envelope->>'deviceTime','receivedAt',o.received_at,'payload',o.envelope) order by o.received_at,o.receipt_id),'[]'::jsonb) into events
   from f2_eval_private.rut_operations o where o.day=p_day and o.route_id=r->>'routeId';
  select x.result into closing from f2_eval_private.rut_route_closures x where x.day=p_day and x.route_id=r->>'routeId';
  routes:=routes||jsonb_build_array(r||jsonb_build_object('balances',balances,'operations',events,'routeClosure',closing));
 end loop;
 return base||jsonb_build_object('routes',routes,'integrationReady',false);
end$$;
revoke all on function public.f2_rut_route(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_rut_route(date) to authenticated;
create function public.f2_rut_close_route(p_day date,p_route text,p_request uuid,p_expected_receipts uuid[]) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; b jsonb; r jsonb; prior f2_eval_private.rut_route_closures%rowtype; actual uuid[]; expected uuid[]; result jsonb;
begin
 a:=public.f2_rut_session_actor_internal();
 if p_day is null or coalesce(p_route,'')='' or p_request is null or p_expected_receipts is null or array_position(p_expected_receipts,null) is not null then raise exception 'RUT_CLOSE_INVALID' using errcode='22023';end if;
 b:=public.f2_rut_route(p_day);select x into r from jsonb_array_elements(b->'routes') x where x->>'routeId'=p_route;
 if r is null then raise exception 'RUT_ROUTE_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('f2:rut:route:'||p_day::text||':'||p_route,0));
 perform 1 from public.f2_rut_driver_links l join public.f2_drivers d on d.id=l.driver_id where l.profile_id=a and l.revoked_at is null and d.status='active' for share of l,d;
 if not found then raise exception 'RUT_ROUTE_DENIED' using errcode='42501';end if;
 perform public.f2_rut_session_actor_internal();
 b:=public.f2_rut_route(p_day);select x into r from jsonb_array_elements(b->'routes') x where x->>'routeId'=p_route;
 if r is null then raise exception 'RUT_ROUTE_DENIED' using errcode='42501';end if;
 select coalesce(array_agg(x order by x),'{}'::uuid[]) into expected from unnest(p_expected_receipts) x;
 if cardinality(expected)<>(select count(distinct x) from unnest(expected) x) then raise exception 'RUT_CLOSE_INVALID' using errcode='22023';end if;
 select * into prior from f2_eval_private.rut_route_closures where actor=a and request_id=p_request;
 if found then
  if prior.day<>p_day or prior.route_id<>p_route or prior.expected_operations<>expected then raise exception 'RUT_CLOSE_CONFLICT' using errcode='23505';end if;
  return prior.result||jsonb_build_object('replayed',true);
 end if;
 if exists(select 1 from f2_eval_private.rut_route_closures where day=p_day and route_id=p_route) then raise exception 'RUT_ROUTE_CLOSED' using errcode='23514';end if;
 select coalesce(array_agg(receipt_id order by receipt_id),'{}'::uuid[]) into actual from f2_eval_private.rut_operations where day=p_day and route_id=p_route;
 if actual<>expected then raise exception 'RUT_SYNC_PENDING' using errcode='PT409';end if;
 if exists(select 1 from jsonb_array_elements(r->'balances') x where x->>'loaded' is null or x->>'physicalRemaining' is null or coalesce(x->>'captureId','')='' or coalesce(x->>'orderId','')='' or coalesce(x->>'lineId','')='' or (select coalesce(sum((p->>'quantity')::numeric),0) from jsonb_array_elements(x->'provenance') p)<>(x->>'loaded')::numeric) then raise exception 'RUT_BALANCE_PENDING' using errcode='PT503';end if;
 result:=jsonb_build_object('routeId',p_route,'day',p_day,'actorId',a,'requestId',p_request,'closedAt',clock_timestamp(),
  'balances',r->'balances','pendingWarehouseReceipt',true,'warehouseRequest',jsonb_build_object('contract','RETURN_REQUEST','submitted',false),'inventoryApplied',false,'replayed',false);
 insert into f2_eval_private.rut_route_closures(actor,request_id,day,route_id,expected_operations,result) values(a,p_request,p_day,p_route,expected,result);
 return result;
end$$;
revoke all on function public.f2_rut_close_route(date,text,uuid,uuid[]) from public,anon,authenticated,service_role;
grant execute on function public.f2_rut_close_route(date,text,uuid,uuid[]) to authenticated;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;