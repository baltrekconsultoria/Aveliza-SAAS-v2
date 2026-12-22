-- AVZ-RUT-02A: primera escritura de atencion de evaluacion; RETURN y RELOCATION aun temporales.
-- No instala inventario, ni habilita cierre de ruta o anulacion.
begin;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
grant update(revoked_at) on public.f2_rut_driver_links to f2_eval_executor;
create policy f2_rut_executor_link_lock on public.f2_rut_driver_links for update to f2_eval_executor using(true) with check(false);
set role f2_eval_executor;
-- Category attestations are provisioned only by an operator in the synthetic QA environment.
create table f2_eval_private.rut_synthetic_source_categories(
 source_id uuid primary key references f2_eval_private.des_excess_sources(id),
 category text not null check(length(btrim(category))>0),created_at timestamptz not null default clock_timestamp()
);
alter table f2_eval_private.rut_synthetic_source_categories enable row level security;
revoke all on f2_eval_private.rut_synthetic_source_categories from public,anon,authenticated,service_role;
create function f2_eval_private.rut_synthetic_category_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from f2_eval_private.des_excess_sources s join t2.inventory_buckets b on b.id=s.bucket_id where s.id=new.source_id and b.scope_id='SYNTHETIC_QA') then raise exception 'RUT_SYNTHETIC_SOURCE_REQUIRED' using errcode='23514';end if;
 return new;
end$$;
create trigger rut_synthetic_category_guard before insert or update on f2_eval_private.rut_synthetic_source_categories for each row execute function f2_eval_private.rut_synthetic_category_guard();
revoke all on function f2_eval_private.rut_synthetic_category_guard() from public,anon,authenticated,service_role;
create table f2_eval_private.rut_operations(
 actor uuid not null, operation_id uuid not null, day date not null, route_id text not null,
 stop_id text not null, kind text not null, envelope jsonb not null, receipt_id uuid not null default gen_random_uuid(),
 received_at timestamptz not null default clock_timestamp(), primary key(actor,operation_id), unique(receipt_id)
);
create unique index rut_one_attention on f2_eval_private.rut_operations(day,route_id,stop_id) where kind='DELIVERY';
create table f2_eval_private.rut_route_closures(
 actor uuid not null,request_id uuid not null,day date not null,route_id text not null,
 expected_operations uuid[] not null, result jsonb not null,closed_at timestamptz not null default clock_timestamp(),
 primary key(actor,request_id),unique(day,route_id)
);
alter table f2_eval_private.rut_route_closures enable row level security;
revoke all on f2_eval_private.rut_route_closures from public,anon,authenticated,service_role;
create table f2_eval_private.rut_rejections(
 actor uuid not null, operation_id uuid not null, return_id uuid not null,
 order_id text not null, line_id text not null, capture_id text not null, quantity jsonb not null, reasons jsonb not null,
 primary key(actor,return_id), foreign key(actor,operation_id) references f2_eval_private.rut_operations(actor,operation_id)
);
create table f2_eval_private.rut_delivery_lines(
 actor uuid not null,operation_id uuid not null,order_id text not null,line_id text not null,capture_id text not null,
 unit text not null,accepted numeric not null,rejected numeric not null,presented numeric not null,accepted_crates numeric not null,rejected_crates numeric not null,
 capture_snapshot jsonb not null,detail jsonb not null,
 primary key(actor,operation_id,capture_id),foreign key(actor,operation_id) references f2_eval_private.rut_operations(actor,operation_id),
 check(accepted>=0 and rejected>=0 and presented=accepted+rejected)
);
alter table f2_eval_private.rut_delivery_lines enable row level security;
revoke all on f2_eval_private.rut_delivery_lines from public,anon,authenticated,service_role;
create function f2_eval_private.rut_photo_operation_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if exists(select 1 from f2_eval_private.rut_operations where actor=new.actor and operation_id=new.operation_id) then raise exception 'RUT_OPERATION_IMMUTABLE' using errcode='23514';end if;
 return new;
end$$;
create trigger rut_photo_operation_guard before insert on f2_eval_private.rut_photos for each row execute function f2_eval_private.rut_photo_operation_guard();
revoke all on function f2_eval_private.rut_photo_operation_guard() from public,anon,authenticated,service_role;
alter table f2_eval_private.rut_operations enable row level security;
alter table f2_eval_private.rut_rejections enable row level security;
revoke all on f2_eval_private.rut_operations,f2_eval_private.rut_rejections from public,anon,authenticated,service_role;
create function f2_eval_private.rut_quantity_valid(q jsonb) returns boolean language plpgsql immutable set search_path='' as $$
declare dim text; n numeric; u text;
begin
 if jsonb_typeof(q) is distinct from 'object' or jsonb_typeof(q->'quantity') is distinct from 'number' or jsonb_typeof(q->'unit') is distinct from 'string' then return false;end if;
 n:=(q->>'quantity')::numeric;u:=lower(q->>'unit');
 if n<0 or u not in ('kg','jabas','aves','unidades') or (u in ('jabas','aves','unidades') and n<>trunc(n)) then return false;end if;
 foreach dim in array array['kg','birds','crates'] loop
  if q->dim is not null and q->dim<>'null'::jsonb then
   if jsonb_typeof(q->dim) is distinct from 'number' or (q->>dim)::numeric<0 or (dim in ('birds','crates') and (q->>dim)::numeric<>trunc((q->>dim)::numeric)) then return false;end if;
  end if;
 end loop;
 if u='kg' and q->>'kg' is not null and (q->>'kg')::numeric<>n then return false;end if;
 if u='jabas' and q->>'crates' is not null and (q->>'crates')::numeric<>n then return false;end if;
 if u in ('aves','unidades') and q->>'birds' is not null and (q->>'birds')::numeric<>n then return false;end if;
 return true;
exception when others then return false;
end$$;
revoke all on function f2_eval_private.rut_quantity_valid(jsonb) from public,anon,authenticated,service_role;
create function f2_eval_private.rut_quantity_dimension(q jsonb,dim text) returns numeric language sql immutable set search_path='' as $$
 select case when (lower(q->>'unit')='jabas' and dim='crates') or (lower(q->>'unit')='kg' and dim='kg') or (lower(q->>'unit')='aves' and dim='birds') then (q->>'quantity')::numeric when jsonb_typeof(q->dim)='number' then (q->>dim)::numeric else null end
$$;
revoke all on function f2_eval_private.rut_quantity_dimension(jsonb,text) from public,anon,authenticated,service_role;
create function f2_eval_private.rut_submit_followup(a uuid,p_day date,route jsonb,e jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare op uuid:=(e->>'operationId')::uuid; rt text:=e->>'routeId'; sid text:=e->>'stopId'; k text:=e->>'kind'; q jsonb:=e->'quantity'; source_id uuid; source_op f2_eval_private.rut_operations%rowtype; ret f2_eval_private.rut_rejections%rowtype; ln f2_eval_private.rut_delivery_lines%rowtype; receiver jsonb; prod jsonb; ph jsonb; meta jsonb; n numeric; available numeric; used numeric; total numeric:=0; receipt uuid; dim text; amount_dim numeric; available_dim numeric; used_dim numeric; unknowns integer; source_qty jsonb;
begin
 if k not in ('RETURN','RELOCATION') or not f2_eval_private.rut_quantity_valid(q) or (q->>'quantity')::numeric<=0 then raise exception 'RUT_OPERATION_INVALID' using errcode='22023';end if;
 if lower(q->>'unit')='unidades' then raise exception 'RUT_DIMENSION_PENDING' using errcode='PT503';end if;
 if f2_eval_private.rut_quantity_dimension(q,'crates') is null then raise exception 'RUT_DIMENSION_PENDING' using errcode='PT503';end if;
 n:=(q->>'quantity')::numeric;
 if jsonb_typeof(e->'photos') is distinct from 'array' then raise exception 'RUT_OPERATION_INVALID' using errcode='22023';end if;
 if k='RETURN' then
  begin source_id:=(e->>'sourceOperationId')::uuid;exception when others then raise exception 'RUT_SOURCE_INVALID' using errcode='22023';end;
  if source_id is null then raise exception 'RUT_SOURCE_INVALID' using errcode='22023';end if;
  select * into source_op from f2_eval_private.rut_operations where actor=a and operation_id=source_id and day=p_day and route_id=rt and kind='DELIVERY';
  if not found then raise exception 'RUT_DEPENDENCY_PENDING' using errcode='PT503';end if;
  if source_op.stop_id<>sid then raise exception 'RUT_SOURCE_INVALID' using errcode='22023';end if;
  select * into ln from f2_eval_private.rut_delivery_lines where actor=a and operation_id=source_id and order_id=e->>'orderId' and line_id=e->>'originLineId' and (e->>'captureId' is null or capture_id=e->>'captureId');
  if e->>'captureId' is null and (select count(*) from f2_eval_private.rut_delivery_lines where actor=a and operation_id=source_id and order_id=e->>'orderId' and line_id=e->>'originLineId')>1 then raise exception 'RUT_CAPTURE_ALLOCATION_PENDING' using errcode='PT503';end if;
  if not found or ln.detail->>'productCode' is distinct from e->>'productCode' then raise exception 'RUT_SOURCE_INVALID' using errcode='22023';end if;
  if ln.unit<>lower(q->>'unit') then raise exception 'RUT_DIMENSION_PENDING' using errcode='PT503';end if;
  source_qty:=ln.detail->'accepted';
  if jsonb_typeof(e->'reasons') is distinct from 'array' or jsonb_array_length(e->'photos')=0 then raise exception 'RUT_REASON_INVALID' using errcode='22023';end if;
  if jsonb_array_length(e->'reasons')=0 or exists(select 1 from jsonb_array_elements(e->'reasons') x where coalesce(btrim(x->>'text'),'')='') then raise exception 'RUT_REASON_INVALID' using errcode='22023';end if;
  select coalesce(sum((v.envelope->'quantity'->>'quantity')::numeric),0) into used from f2_eval_private.rut_operations v
   where v.actor=a and v.day=p_day and v.route_id=rt and v.kind='RETURN' and v.envelope->>'sourceOperationId'=source_id::text and v.envelope->>'orderId'=ln.order_id and v.envelope->>'originLineId'=ln.line_id and (v.envelope->>'captureId' is null or v.envelope->>'captureId'=ln.capture_id);
  if used+n>ln.accepted then return jsonb_build_object('status','rejected','receiptId',null,'code','RUT_QUANTITY_EXCEEDED','reason','La devolucion supera lo entregado.');end if;
 else
  if e->'source'->>'type' is distinct from 'RETURN' or coalesce(btrim(e->>'reason'),'')='' then raise exception 'RUT_SOURCE_INVALID' using errcode='22023';end if;
  begin source_id:=(e->'source'->>'returnOperationId')::uuid;exception when others then raise exception 'RUT_SOURCE_INVALID' using errcode='22023';end;
  if source_id is null then raise exception 'RUT_SOURCE_INVALID' using errcode='22023';end if;
  select v.* into ret from f2_eval_private.rut_rejections v join f2_eval_private.rut_operations o on o.actor=v.actor and o.operation_id=v.operation_id where v.actor=a and v.return_id=source_id and o.day=p_day and o.route_id=rt;
  if not found then raise exception 'RUT_DEPENDENCY_PENDING' using errcode='PT503';end if;
  select * into source_op from f2_eval_private.rut_operations where actor=a and operation_id=ret.operation_id;
  if source_op.stop_id<>sid or ret.order_id is distinct from e->>'orderId' or ret.line_id is distinct from e->>'originLineId' then raise exception 'RUT_SOURCE_INVALID' using errcode='22023';end if;
  if e->'quickOrder'='true'::jsonb then raise exception 'RUT_RECEIVER_SCOPE_PENDING' using errcode='PT503';end if;
  select x into receiver from jsonb_array_elements(route->'stops') x where x->>'orderId'=e->>'receiverOrderId' and x->>'stopId'=e->>'receiverCustomerId';
  if receiver is null or receiver->>'orderId'=ret.order_id then raise exception 'RUT_RECEIVER_INVALID' using errcode='22023';end if;
  -- A line reference is not proof that products or suppliers match across orders.
  select p into prod from jsonb_array_elements(receiver->'products') p where p->>'productCodeSource'='capture' and p->>'productCode'=e->>'productCode';
  if prod is null then raise exception 'RUT_PRODUCT_COMPATIBILITY_PENDING' using errcode='PT503';end if;
  select v.* into ln from f2_eval_private.rut_delivery_lines v where v.actor=a and v.operation_id=ret.operation_id and v.capture_id=ret.capture_id;
  if not found then
   select d.* into ln from f2_eval_private.rut_delivery_lines d join f2_eval_private.rut_operations r on r.actor=d.actor and r.operation_id=d.operation_id
    where d.actor=a and d.capture_id=ret.capture_id and r.day=p_day and r.route_id=rt and d.order_id=ret.order_id and d.line_id=ret.line_id limit 1;
  end if;
  -- Compatibility must come from consumed synthetic receipt records, never from client labels.
  -- Same receipt, bucket, product_ref and explicit synthetic category are required; no category is inferred.
  if not found or not exists(
   select 1 from f2_eval_private.des_synthetic_consumptions src
    join f2_eval_private.des_excess_sources ss on ss.id=src.source_id
    join t2.inventory_buckets b on b.id=src.bucket_id and b.scope_id='SYNTHETIC_QA'
    join f2_eval_private.des_synthetic_consumptions dst on dst.owner=src.owner and dst.day=src.day and dst.closure_code=src.closure_code and dst.bucket_id=src.bucket_id and dst.receipt_key=src.receipt_key
    join f2_eval_private.des_excess_sources ds on ds.id=dst.source_id and ds.product_ref=ss.product_ref
    join f2_eval_private.rut_synthetic_source_categories sc on sc.source_id=src.source_id
    join f2_eval_private.rut_synthetic_source_categories dc on dc.source_id=dst.source_id and dc.category=sc.category
   where src.day=p_day and src.closure_code=rt and src.capture_id=ret.capture_id and ss.product_ref=e->>'productCode'
    and exists(select 1 from jsonb_array_elements(prod->'captures') c where c->>'id'=dst.capture_id)
  ) then raise exception 'RUT_PRODUCT_COMPATIBILITY_PENDING' using errcode='PT503';end if;
  if lower(ret.quantity->>'unit')<>lower(q->>'unit') then raise exception 'RUT_DIMENSION_PENDING' using errcode='PT503';end if;
  source_qty:=ret.quantity;
  available:=(ret.quantity->>'quantity')::numeric;
  select coalesce(sum((v.envelope->'quantity'->>'quantity')::numeric),0) into used from f2_eval_private.rut_operations v where v.actor=a and v.day=p_day and v.route_id=rt and v.kind='RELOCATION' and v.envelope->'source'->>'returnOperationId'=source_id::text;
  if n+used>available then return jsonb_build_object('status','rejected','receiptId',null,'code','RUT_QUANTITY_EXCEEDED','reason','La recolocacion supera la devolucion disponible.');end if;
 end if;
 foreach dim in array array['kg','birds','crates'] loop
  amount_dim:=f2_eval_private.rut_quantity_dimension(q,dim);available_dim:=f2_eval_private.rut_quantity_dimension(source_qty,dim);
  if amount_dim is not null and amount_dim>0 then
   if available_dim is null then raise exception 'RUT_DIMENSION_PENDING' using errcode='PT503';end if;
   if k='RETURN' then
    select coalesce(sum(f2_eval_private.rut_quantity_dimension(v.envelope->'quantity',dim)),0),count(*) filter(where f2_eval_private.rut_quantity_dimension(v.envelope->'quantity',dim) is null) into used_dim,unknowns
     from f2_eval_private.rut_operations v where v.actor=a and v.day=p_day and v.route_id=rt and v.kind='RETURN' and v.envelope->>'sourceOperationId'=source_id::text and v.envelope->>'orderId'=ln.order_id and v.envelope->>'originLineId'=ln.line_id and (v.envelope->>'captureId' is null or v.envelope->>'captureId'=ln.capture_id);
   else
    select coalesce(sum(f2_eval_private.rut_quantity_dimension(v.envelope->'quantity',dim)),0),count(*) filter(where f2_eval_private.rut_quantity_dimension(v.envelope->'quantity',dim) is null) into used_dim,unknowns
     from f2_eval_private.rut_operations v where v.actor=a and v.day=p_day and v.route_id=rt and v.kind='RELOCATION' and v.envelope->'source'->>'returnOperationId'=source_id::text;
   end if;
   if unknowns>0 then raise exception 'RUT_DIMENSION_PENDING' using errcode='PT503';end if;
   if used_dim+amount_dim>available_dim then return jsonb_build_object('status','rejected','receiptId',null,'code','RUT_QUANTITY_EXCEEDED','reason','La cantidad supera el origen acreditado.');end if;
  end if;
 end loop;
 for ph in select x from jsonb_array_elements(e->'photos') x loop
  meta:=ph-'bytes';
  if not exists(select 1 from f2_eval_private.rut_photos p where p.actor=a and p.operation_id=op and p.day=p_day and p.route_id=rt and p.photo_id=meta->>'id' and p.metadata=meta) then raise exception 'RUT_EVIDENCE_PENDING' using errcode='PT503';end if;
 end loop;
 insert into f2_eval_private.rut_operations(actor,operation_id,day,route_id,stop_id,kind,envelope) values(a,op,p_day,rt,sid,k,e) returning receipt_id into receipt;
 if k='RETURN' then
  insert into f2_eval_private.rut_rejections(actor,operation_id,return_id,order_id,line_id,capture_id,quantity,reasons) values(a,op,op,ln.order_id,ln.line_id,ln.capture_id,q,e->'reasons');
 end if;
 return jsonb_build_object('status','accepted','receiptId',receipt);
end$$;
revoke all on function f2_eval_private.rut_submit_followup(uuid,date,jsonb,jsonb) from public,anon,authenticated,service_role;
create function public.f2_rut_submit(p_day date,p_envelope jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; op uuid; prior f2_eval_private.rut_operations%rowtype; base jsonb; route jsonb; stop jsonb; line jsonb; cap jsonb; rej jsonb; ph jsonb; meta jsonb; result jsonb;
 rt text; sid text; capture_id text; rid uuid; unit text; actual numeric; rejected numeric; available numeric; given numeric; n numeric; reason_sum numeric; q jsonb; dim text; va numeric; vr numeric; vl numeric; vp numeric; err text; seen text[]:='{}';
begin
 a:=public.f2_rut_session_actor_internal();
 if p_day is null or jsonb_typeof(p_envelope) is distinct from 'object' or p_envelope->'protocol' is distinct from '2'::jsonb or coalesce(p_envelope->>'routeId','')='' or coalesce(p_envelope->>'stopId','')='' or jsonb_typeof(p_envelope->'deviceTime') is distinct from 'string' or coalesce(p_envelope->>'deviceTime','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]+)?Z$' then raise exception 'RUT_INVALID' using errcode='22023';end if;
 begin op:=(p_envelope->>'operationId')::uuid;perform (p_envelope->>'deviceTime')::timestamptz;
 exception when others then raise exception 'RUT_INVALID' using errcode='22023';end;
 if op is null or op::text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$' or jsonb_typeof(p_envelope->'seq') is distinct from 'number' or (p_envelope->>'seq')::numeric<1 or (p_envelope->>'seq')::numeric<>trunc((p_envelope->>'seq')::numeric) then raise exception 'RUT_INVALID' using errcode='22023';end if;
 rt:=p_envelope->>'routeId';sid:=p_envelope->>'stopId';
 base:=public.f2_rut_route(p_day);
 select x into route from jsonb_array_elements(base->'routes') x where x->>'routeId'=rt;
 if route is null then raise exception 'RUT_ROUTE_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock(hashtextextended('f2:rut:route:'||p_day::text||':'||rt,0));
 perform pg_advisory_xact_lock(hashtextextended('f2:rut:operation:'||a::text||':'||op::text,0));
 base:=public.f2_rut_route(p_day);
 select x into route from jsonb_array_elements(base->'routes') x where x->>'routeId'=rt;
 if route is null then raise exception 'RUT_ROUTE_DENIED' using errcode='42501';end if;
 perform 1 from public.f2_rut_driver_links l join public.f2_drivers d on d.id=l.driver_id
  where l.profile_id=a and l.revoked_at is null and d.status='active' for share of l,d;
 if not found then raise exception 'RUT_ROUTE_DENIED' using errcode='42501';end if;
 perform public.f2_rut_session_actor_internal();
 select * into prior from f2_eval_private.rut_operations where actor=a and operation_id=op;
 if found then
  if prior.day<>p_day or prior.envelope<>p_envelope then return jsonb_build_object('status','rejected','receiptId',null,'code','RUT_OPERATION_CONFLICT','reason','La operacion ya existe con otro contenido.');end if;
  return jsonb_build_object('status','duplicate','receiptId',prior.receipt_id);
 end if;
 if exists(select 1 from f2_eval_private.rut_route_closures where day=p_day and route_id=rt) then
  return jsonb_build_object('status','rejected','receiptId',null,'code','RUT_ROUTE_CLOSED','reason','La ruta ya esta cerrada.');
 end if;
 if p_envelope->>'kind' is distinct from 'DELIVERY' then return f2_eval_private.rut_submit_followup(a,p_day,route,p_envelope);end if;
 select x into stop from jsonb_array_elements(route->'stops') x where x->>'stopId'=sid;
 if stop is null then return jsonb_build_object('status','rejected','receiptId',null,'code','RUT_STOP_UNKNOWN','reason','Parada no reconocida.');end if;
 if exists(select 1 from f2_eval_private.rut_operations where day=p_day and route_id=rt and stop_id=sid and kind='DELIVERY') then return jsonb_build_object('status','rejected','receiptId',null,'code','RUT_ATTENTION_EXISTS','reason','La parada ya tiene una atencion.');end if;
 if jsonb_typeof(p_envelope->'lines') is distinct from 'array' or jsonb_array_length(p_envelope->'lines')=0 or jsonb_typeof(p_envelope->'photos') is distinct from 'array' then raise exception 'RUT_INVALID' using errcode='22023';end if;
 for line in select x from jsonb_array_elements(p_envelope->'lines') x loop
  if coalesce(line->>'orderId','')<>stop->>'orderId' or coalesce(line->>'originLineId','')='' or not f2_eval_private.rut_quantity_valid(line->'accepted') then raise exception 'RUT_LINE_INVALID' using errcode='22023';end if;
  select case when line->>'captureId' is not null then max(c->>'id') filter(where c->>'id'=line->>'captureId') when count(*)=1 then min(c->>'id') end into capture_id from jsonb_array_elements(stop->'products') p cross join lateral jsonb_array_elements(p->'captures') c where p->>'originLineId'=line->>'originLineId';
  if capture_id is null then raise exception 'RUT_CAPTURE_ALLOCATION_PENDING' using errcode='PT503';end if;
  if capture_id=any(seen) then raise exception 'RUT_LINE_DUPLICATE' using errcode='22023';end if;seen:=array_append(seen,capture_id);
  select c into cap from jsonb_array_elements(route->'captures') c where c->>'id'=capture_id and c->>'orderId'=line->>'orderId' and c->>'lineId'=line->>'originLineId';
  if cap is null then raise exception 'RUT_LINE_INVALID' using errcode='22023';end if;
  if not exists(select 1 from jsonb_array_elements(stop->'products') p where p->>'originLineId'=line->>'originLineId' and p->>'productCode'=line->>'productCode' and p->>'productCodeSource'<>'ambiguous') then raise exception 'RUT_PRODUCT_INVALID' using errcode='22023';end if;
  q:=line->'accepted';unit:=lower(q->>'unit');actual:=(q->>'quantity')::numeric;rej:=line->'rejection';rejected:=0;
  if rej is not null and rej<>'null'::jsonb then
   if jsonb_typeof(rej) is distinct from 'object' or not f2_eval_private.rut_quantity_valid(rej->'quantity') or lower(rej->'quantity'->>'unit')<>unit or (rej->'quantity'->>'quantity')::numeric<=0 or jsonb_typeof(rej->'reasons') is distinct from 'array' or jsonb_typeof(rej->'photos') is distinct from 'array' or jsonb_array_length(rej->'photos')=0 then raise exception 'RUT_REJECTION_INVALID' using errcode='22023';end if;
   begin rid:=(rej->>'returnOperationId')::uuid;exception when others then raise exception 'RUT_REJECTION_INVALID' using errcode='22023';end;
   if rid is null then raise exception 'RUT_REJECTION_INVALID' using errcode='22023';end if;
   rejected:=(rej->'quantity'->>'quantity')::numeric;reason_sum:=0;
   for ph in select x from jsonb_array_elements(rej->'reasons') x loop
    if coalesce(btrim(ph->>'text'),'')='' or jsonb_typeof(ph->'quantity') is distinct from 'number' or (ph->>'quantity')::numeric<=0 or (unit in ('jabas','aves','unidades') and (ph->>'quantity')::numeric<>trunc((ph->>'quantity')::numeric)) then raise exception 'RUT_REASON_INVALID' using errcode='22023';end if;
    reason_sum:=reason_sum+(ph->>'quantity')::numeric;
   end loop;
   if reason_sum<>rejected then raise exception 'RUT_REASON_INVALID' using errcode='22023';end if;
  end if;
  if line->'presented' is not null and line->'presented'<>'null'::jsonb then
   if not f2_eval_private.rut_quantity_valid(line->'presented') or lower(line->'presented'->>'unit')<>unit or (line->'presented'->>'quantity')::numeric<>actual+rejected then raise exception 'RUT_PRESENTED_INVALID' using errcode='22023';end if;
  end if;
  available:=case when unit='kg' and jsonb_typeof(cap->'net')='number' then (cap->>'net')::numeric when unit='jabas' and jsonb_typeof(cap->'crates')='number' then (cap->>'crates')::numeric when unit in ('aves','unidades') and jsonb_typeof(cap->'units')='number' and cap->>'unitsSource' in ('registered','calculated') then (cap->>'units')::numeric else null end;
  if available is null then raise exception 'RUT_QUANTITY_SOURCE_PENDING' using errcode='PT503';end if;
  if actual+rejected>available then return jsonb_build_object('status','rejected','receiptId',null,'code','RUT_QUANTITY_EXCEEDED','reason','La cantidad presentada supera la carga acreditada.');end if;
  foreach dim in array array['kg','birds','crates'] loop
   va:=case when (unit='kg' and dim='kg') or (unit='jabas' and dim='crates') or (unit in ('aves','unidades') and dim='birds') then actual when jsonb_typeof(q->dim)='number' then (q->>dim)::numeric when actual=0 then 0 else null end;
   vr:=case when rejected=0 then 0 when (unit='kg' and dim='kg') or (unit='jabas' and dim='crates') or (unit in ('aves','unidades') and dim='birds') then rejected when jsonb_typeof(rej->'quantity'->dim)='number' then (rej->'quantity'->>dim)::numeric else null end;
   if (va is null and vr is not null and vr<>0) or (vr is null and va is not null and va<>0 and rejected<>0) then raise exception 'RUT_DIMENSION_PENDING' using errcode='PT503';end if;
   vl:=case when dim='kg' and jsonb_typeof(cap->'net')='number' then (cap->>'net')::numeric when dim='crates' and jsonb_typeof(cap->'crates')='number' then (cap->>'crates')::numeric when dim='birds' and jsonb_typeof(cap->'units')='number' and cap->>'unitsSource' in ('registered','calculated') then (cap->>'units')::numeric else null end;
   if va is not null and vr is not null and va+vr>0 and vl is null then raise exception 'RUT_QUANTITY_SOURCE_PENDING' using errcode='PT503';end if;
   if va is not null and vr is not null and vl is not null and va+vr>vl then return jsonb_build_object('status','rejected','receiptId',null,'code','RUT_QUANTITY_EXCEEDED','reason','Las cantidades superan la carga acreditada.');end if;
   if jsonb_typeof(line->'presented'->dim)='number' then
    vp:=(line->'presented'->>dim)::numeric;
    if va is null or vr is null then raise exception 'RUT_DIMENSION_PENDING' using errcode='PT503';end if;
    if vp<>va+vr then raise exception 'RUT_PRESENTED_INVALID' using errcode='22023';end if;
   end if;
  end loop;
  -- Until the crate difference can be reconciled in every declared dimension, fail closed.
  if unit='unidades' or (unit<>'jabas' and actual>0 and jsonb_typeof(q->'crates') is distinct from 'number') or (unit<>'jabas' and rejected>0 and jsonb_typeof(rej->'quantity'->'crates') is distinct from 'number') then raise exception 'RUT_DIFFERENCE_DIMENSION_PENDING' using errcode='PT503';end if;
 end loop;
 if (select coalesce(sum(jsonb_array_length(p->'captures')),0) from jsonb_array_elements(stop->'products') p)<>cardinality(seen) then raise exception 'RUT_LINE_COVERAGE_PENDING' using errcode='PT503';end if;
 for q in select p from jsonb_array_elements(stop->'products') p loop
  given:=(q->>'assignedCrates')::numeric;
  if given is null then raise exception 'RUT_ASSIGNMENT_PENDING' using errcode='PT503';end if;
  select coalesce(sum(case when lower(z->'accepted'->>'unit')='jabas' then (z->'accepted'->>'quantity')::numeric else coalesce((z->'accepted'->>'crates')::numeric,0) end + case when z->'rejection' is null or z->'rejection'='null'::jsonb then 0 when lower(z->'rejection'->'quantity'->>'unit')='jabas' then (z->'rejection'->'quantity'->>'quantity')::numeric else coalesce((z->'rejection'->'quantity'->>'crates')::numeric,0) end),0) into actual from jsonb_array_elements(p_envelope->'lines') z where z->>'originLineId'=q->>'originLineId';
  select coalesce(sum(greatest((z->>'assigned')::numeric-(z->>'loaded')::numeric,0)) filter(where coalesce(btrim(z->>'reason'),'')<>''),0) into n from jsonb_array_elements(route->'closure'->'lines') z where z->>'orderId'=stop->>'orderId' and z->>'lineId'=q->>'originLineId' and jsonb_typeof(z->'assigned')='number' and jsonb_typeof(z->'loaded')='number';
  if given>actual+n and not exists(select 1 from jsonb_array_elements(p_envelope->'lines') z where z->>'originLineId'=q->>'originLineId' and coalesce(btrim(z->>'differenceReason'),'')<>'') then raise exception 'RUT_DIFFERENCE_REASON_REQUIRED' using errcode='22023';end if;
 end loop;
 for ph in select x from jsonb_array_elements(p_envelope->'photos') x union all select p from jsonb_array_elements(p_envelope->'lines') l cross join lateral jsonb_array_elements(coalesce(l->'rejection'->'photos','[]'::jsonb)) p loop
  meta:=ph-'bytes';
  if not exists(select 1 from f2_eval_private.rut_photos z where z.actor=a and z.operation_id=op and z.day=p_day and z.route_id=rt and z.photo_id=meta->>'id' and z.metadata=meta) then raise exception 'RUT_EVIDENCE_PENDING' using errcode='PT503';end if;
 end loop;
 insert into f2_eval_private.rut_operations(actor,operation_id,day,route_id,stop_id,kind,envelope) values(a,op,p_day,rt,sid,'DELIVERY',p_envelope) returning receipt_id into rid;
 for line in select x from jsonb_array_elements(p_envelope->'lines') x loop
  select c into cap from jsonb_array_elements(stop->'products') p cross join lateral jsonb_array_elements(p->'captures') c where p->>'originLineId'=line->>'originLineId' and (line->>'captureId' is null or c->>'id'=line->>'captureId');
  actual:=(line->'accepted'->>'quantity')::numeric;
  rejected:=case when line->'rejection' is null or line->'rejection'='null'::jsonb then 0 else (line->'rejection'->'quantity'->>'quantity')::numeric end;
  insert into f2_eval_private.rut_delivery_lines(actor,operation_id,order_id,line_id,capture_id,unit,accepted,rejected,presented,accepted_crates,rejected_crates,capture_snapshot,detail)
   values(a,op,line->>'orderId',line->>'originLineId',cap->>'id',lower(line->'accepted'->>'unit'),actual,rejected,actual+rejected,case when lower(line->'accepted'->>'unit')='jabas' then actual else coalesce((line->'accepted'->>'crates')::numeric,0) end,case when lower(line->'accepted'->>'unit')='jabas' then rejected else coalesce((line->'rejection'->'quantity'->>'crates')::numeric,0) end,cap,line);
 end loop;
 for line in select x from jsonb_array_elements(p_envelope->'lines') x where x->'rejection' is not null and x->'rejection'<>'null'::jsonb loop
  select c->>'id' into capture_id from jsonb_array_elements(stop->'products') p cross join lateral jsonb_array_elements(p->'captures') c where p->>'originLineId'=line->>'originLineId' and (line->>'captureId' is null or c->>'id'=line->>'captureId');
  insert into f2_eval_private.rut_rejections(actor,operation_id,return_id,order_id,line_id,capture_id,quantity,reasons) values(a,op,(line->'rejection'->>'returnOperationId')::uuid,line->>'orderId',line->>'originLineId',capture_id,line->'rejection'->'quantity',line->'rejection'->'reasons');
 end loop;
 return jsonb_build_object('status','accepted','receiptId',rid);
exception when sqlstate '22023' or invalid_text_representation or unique_violation then
 get stacked diagnostics err=message_text;
 return jsonb_build_object('status','rejected','receiptId',null,'code',case when err like 'RUT_%' then err else 'RUT_OPERATION_INVALID' end,'reason','La operacion no cumple el contrato de reparto.');
end$$;
revoke all on function public.f2_rut_submit(date,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.f2_rut_submit(date,jsonb) to authenticated;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;