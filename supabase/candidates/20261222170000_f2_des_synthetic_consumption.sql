-- Synthetic-only DES-02A.4: consumption is atomic with the persisted exit event.
-- Requires the action and synthetic availability candidates; never accepts productive buckets.
begin;
set local lock_timeout='5s';
set local statement_timeout='30s';
do $$begin
 if to_regclass('f2_eval_private.des_excess_claims') is null or to_regclass('f2_eval_private.des_action_intents') is null then raise exception 'DES_CONSUMPTION_PREREQUISITE';end if;
end$$;
create table f2_eval_private.des_synthetic_ordinary_sources(
 owner uuid not null, day date not null, capture_id text not null,
 source_id uuid not null references f2_eval_private.des_excess_sources(id),
 primary key(owner,day,capture_id));
create table f2_eval_private.des_synthetic_consumptions(
 owner uuid not null,day date not null,capture_id text not null,source_id uuid not null references f2_eval_private.des_excess_sources(id),
 bucket_id uuid not null references t2.inventory_buckets(id),receipt_key text not null references t2.inventory_receipts(business_key),
 quantity bigint not null check(quantity>0),kind text not null check(kind in ('ordinary','excess')),
 closure_code text not null,created_at timestamptz not null default now(),primary key(owner,day,capture_id,kind));
alter table f2_eval_private.des_synthetic_ordinary_sources enable row level security;
alter table f2_eval_private.des_synthetic_consumptions enable row level security;
revoke all on f2_eval_private.des_synthetic_ordinary_sources,f2_eval_private.des_synthetic_consumptions from public,anon,authenticated,service_role;
alter table f2_eval_private.des_excess_claims drop constraint des_excess_claims_status_check;
alter table f2_eval_private.des_excess_claims add constraint des_excess_claims_status_check check(status in ('reserved','released','consumed'));
-- Existing functions must continue recognising consumed claims and deduct ordinary receipt consumption.
do $patch$
declare d text;n text;
begin
 d:=pg_get_functiondef('f2_eval_private.des_synthetic_claim(uuid,date,jsonb,numeric,jsonb)'::regprocedure);
 n:=replace(d,'prior.status=''reserved''','prior.status in (''reserved'',''consumed'')');
 n:=replace(n,'receipt_key=s.receipt_key and status=''reserved''','receipt_key=s.receipt_key and status in (''reserved'',''consumed'')');
 n:=replace(n,'if used+p_quantity>receipt_qty','select used+coalesce(sum(quantity),0) into used from f2_eval_private.des_synthetic_consumptions where receipt_key=s.receipt_key and kind=''ordinary''; if used+p_quantity>receipt_qty');
 if n=d or position('consumed' in n)=0 then raise exception 'DES_CONSUMPTION_CLAIM_PATCH';end if;execute n;
 d:=pg_get_functiondef('f2_eval_private.des_origin_excess_valid(jsonb,text,numeric)'::regprocedure);
 n:=replace(d,'q.status=''reserved''','q.status in (''reserved'',''consumed'')');if n=d then raise exception 'DES_CONSUMPTION_ORIGIN_PATCH';end if;execute n;
 d:=pg_get_functiondef('public.f2_eval_excess_sources(date,text)'::regprocedure);
 n:=replace(d,'q.status=''reserved''','q.status in (''reserved'',''consumed'')');
 n:=replace(n,'r.quantity-coalesce((select sum(q.quantity) from f2_eval_private.des_excess_claims q where q.receipt_key=s.receipt_key and q.status in (''reserved'',''consumed'')),0)', 'r.quantity-coalesce((select sum(q.quantity) from f2_eval_private.des_excess_claims q where q.receipt_key=s.receipt_key and q.status in (''reserved'',''consumed'')),0)-coalesce((select sum(z.quantity) from f2_eval_private.des_synthetic_consumptions z where z.receipt_key=s.receipt_key and z.kind=''ordinary''),0)');
 if n=d or position('des_synthetic_consumptions' in n)=0 then raise exception 'DES_CONSUMPTION_SOURCE_PATCH';end if;execute n;
end $patch$;
create function f2_eval_private.des_synthetic_departure() returns trigger language plpgsql security definer set search_path='' as $$
declare ev jsonb; closure jsonb; cap jsonb; cid text; sid uuid; q f2_eval_private.des_excess_claims%rowtype; s f2_eval_private.des_excess_sources%rowtype; b t2.inventory_buckets%rowtype; ordinary bigint; used numeric; received bigint; qty bigint; oldpayload jsonb; site uuid;
begin
 oldpayload:=case when tg_op='UPDATE' then old.payload else '{}'::jsonb end;
 -- Closure freezes the capture set and identity until an explicit reopening contract exists.
 for closure in select l from jsonb_array_elements(coalesce(oldpayload->'loadClosures','[]'::jsonb)) l loop
  if not exists(select 1 from jsonb_array_elements(coalesce(new.payload->'loadClosures','[]'::jsonb)) l where l=closure) or
   exists((select c from jsonb_array_elements(coalesce(oldpayload->'captures','[]'::jsonb)) c where c->>'trailer'=closure->>'trailer' and not f2_eval_private.annulled(oldpayload,c->>'id') except select c from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) c where c->>'trailer'=closure->>'trailer' and not f2_eval_private.annulled(new.payload,c->>'id')) union all (select c from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) c where c->>'trailer'=closure->>'trailer' and not f2_eval_private.annulled(new.payload,c->>'id') except select c from jsonb_array_elements(coalesce(oldpayload->'captures','[]'::jsonb)) c where c->>'trailer'=closure->>'trailer' and not f2_eval_private.annulled(oldpayload,c->>'id'))) then raise exception 'DES_CLOSED_LOAD_IMMUTABLE' using errcode='23514';end if;
 end loop;
 -- A consumed capture is immutable; there is no invented post-departure reversal.
 if exists(select 1 from f2_eval_private.des_synthetic_consumptions z where z.owner=new.actor and z.day=new.day and
  (f2_eval_private.annulled(new.payload,z.capture_id) or not exists(select 1 from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) c where c->>'id'=z.capture_id))) then raise exception 'DES_CONSUMED_CAPTURE_IMMUTABLE' using errcode='23514';end if;
 for ev in select e from jsonb_array_elements(coalesce(new.payload->'exitAuthorizations','[]'::jsonb)) e where not exists(select 1 from jsonb_array_elements(coalesce(oldpayload->'exitAuthorizations','[]'::jsonb)) o where o=e) loop
  if not exists(select 1 from f2_eval_private.des_action_intents i where i.tx=txid_current() and i.owner=new.actor and i.day=new.day and i.kind='exitAuthorizations' and i.event=ev) then raise exception 'DES_ACTION_RPC_REQUIRED' using errcode='23514';end if;
  select c into closure from jsonb_array_elements(coalesce(new.payload->'loadClosures','[]'::jsonb)) c where c->>'code'=ev->>'closureCode' and c->>'trailer'=ev->>'trailer';
  if closure is null or jsonb_typeof(closure->'captureIds') is distinct from 'array' or jsonb_array_length(closure->'captureIds')=0 then raise exception 'DES_CONSUMPTION_CLOSURE_INVALID' using errcode='23514';end if;
  site:=(ev->>'siteId')::uuid;
  -- Lock every referenced bucket before processing, in a stable order.
  perform b0.id from t2.inventory_buckets b0 where b0.id in (
   select q0.bucket_id from f2_eval_private.des_excess_claims q0 where q0.owner=new.actor and q0.day=new.day and q0.capture_id in (select jsonb_array_elements_text(closure->'captureIds'))
   union select s0.bucket_id from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources s0 on s0.id=m.source_id where m.owner=new.actor and m.day=new.day and m.capture_id in (select jsonb_array_elements_text(closure->'captureIds'))
  ) order by b0.id for update;
  for cid in select jsonb_array_elements_text(closure->'captureIds') order by 1 loop
   select c into cap from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) c where c->>'id'=cid;
   if cap is null or cap->>'trailer' is distinct from ev->>'trailer' or f2_eval_private.annulled(new.payload,cid) or coalesce(cap->>'crates','') !~ '^[0-9]+$' then raise exception 'DES_CONSUMPTION_CAPTURE_INVALID' using errcode='23514';end if;
   qty:=(cap->>'crates')::bigint;if qty<=0 then raise exception 'DES_CONSUMPTION_CAPTURE_INVALID' using errcode='23514';end if;
   select * into q from f2_eval_private.des_excess_claims where owner=new.actor and day=new.day and capture_id=cid;
   ordinary:=qty;
   if found then
    if q.status<>'reserved' or q.quantity>qty or q.source_id::text is distinct from cap->>'excessSourceId' then raise exception 'DES_CONSUMPTION_CLAIM_INVALID' using errcode='23514';end if;
    select * into s from f2_eval_private.des_excess_sources where id=q.source_id and owner=new.actor and day=new.day and site_id=site and assignment_id=cap->>'assignmentId';
    if not found or s.bucket_id<>q.bucket_id or s.receipt_key<>q.receipt_key then raise exception 'DES_CONSUMPTION_CLAIM_INVALID' using errcode='23514';end if;
    update t2.inventory_buckets set physical_qty=physical_qty-q.quantity,reserved_qty=reserved_qty-q.quantity,version=version+1 where id=q.bucket_id and scope_id='SYNTHETIC_QA' and unit='JABAS' and product_ref=s.product_ref and physical_qty>=q.quantity and reserved_qty>=q.quantity;
    if not found then raise exception 'DES_CONSUMPTION_BALANCE_INVALID' using errcode='23514';end if;
    update f2_eval_private.des_excess_claims set status='consumed' where owner=new.actor and day=new.day and capture_id=cid;
    insert into f2_eval_private.des_synthetic_consumptions values(new.actor,new.day,cid,s.id,q.bucket_id,q.receipt_key,q.quantity,'excess',closure->>'code',clock_timestamp());
    ordinary:=ordinary-q.quantity;
   end if;
   if ordinary>0 then
    select source_id into sid from f2_eval_private.des_synthetic_ordinary_sources where owner=new.actor and day=new.day and capture_id=cid;
    select * into s from f2_eval_private.des_excess_sources where id=sid and owner=new.actor and day=new.day and site_id=site and assignment_id=cap->>'assignmentId' and plan_origin_id is not distinct from cap->>'originId';
    if not found then raise exception 'DES_CONSUMPTION_SOURCE_REQUIRED' using errcode='23514';end if;
    select * into b from t2.inventory_buckets where id=s.bucket_id;
    select quantity into received from t2.inventory_receipts where business_key=s.receipt_key and bucket_id=s.bucket_id;
    if b.id is null or b.scope_id<>'SYNTHETIC_QA' or b.unit<>'JABAS' or b.product_ref is distinct from s.product_ref or received is null then raise exception 'DES_CONSUMPTION_SOURCE_INVALID' using errcode='23514';end if;
    select coalesce(sum(quantity),0) into used from f2_eval_private.des_excess_claims where receipt_key=s.receipt_key and status in ('reserved','consumed');
    select used+coalesce(sum(quantity),0) into used from f2_eval_private.des_synthetic_consumptions where receipt_key=s.receipt_key and kind='ordinary';
    if used+ordinary>received then raise exception 'DES_CONSUMPTION_UNAVAILABLE' using errcode='23514';end if;
    update t2.inventory_buckets set physical_qty=physical_qty-ordinary,version=version+1 where id=s.bucket_id and scope_id='SYNTHETIC_QA' and physical_qty-reserved_qty>=ordinary;
    if not found then raise exception 'DES_CONSUMPTION_UNAVAILABLE' using errcode='23514';end if;
    insert into f2_eval_private.des_synthetic_consumptions values(new.actor,new.day,cid,s.id,s.bucket_id,s.receipt_key,ordinary,'ordinary',closure->>'code',clock_timestamp());
   end if;
  end loop;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.des_synthetic_departure() from public,anon,authenticated,service_role; grant execute on function f2_eval_private.des_synthetic_departure() to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create trigger f2_eval_a_des_synthetic_departure before update on f2_eval_private.session_current for each row execute function f2_eval_private.des_synthetic_departure();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
