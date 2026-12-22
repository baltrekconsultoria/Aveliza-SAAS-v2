-- DES-02A.5 synthetic-only ordinary source binding and reservation.
-- Existing captures remain valid; installation stops if old manual bindings exist.
begin;
set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if to_regprocedure('f2_eval_private.des_synthetic_departure()') is null or to_regclass('f2_eval_private.des_synthetic_ordinary_sources') is null then raise exception 'DES_ORDINARY_PREREQUISITE';end if;
 if exists(select 1 from f2_eval_private.des_synthetic_ordinary_sources) then raise exception 'DES_ORDINARY_BINDINGS_PRESENT';end if;
end$$;
alter table f2_eval_private.des_synthetic_ordinary_sources add column quantity bigint not null check(quantity>0),add column status text not null check(status in ('reserved','consumed','released'));
create table f2_eval_private.des_ordinary_saved_definitions(name text primary key,body text not null);
alter table f2_eval_private.des_ordinary_saved_definitions enable row level security;
revoke all on f2_eval_private.des_ordinary_saved_definitions from public,anon,authenticated,service_role;
insert into f2_eval_private.des_ordinary_saved_definitions values
 ('departure',pg_get_functiondef('f2_eval_private.des_synthetic_departure()'::regprocedure)),
 ('claim',pg_get_functiondef('f2_eval_private.des_synthetic_claim(uuid,date,jsonb,numeric,jsonb)'::regprocedure)),
 ('sources',pg_get_functiondef('public.f2_eval_excess_sources(date,text)'::regprocedure));
do $patch$
declare d text;n text;
begin
 select body into d from f2_eval_private.des_ordinary_saved_definitions where name='departure';
 n:=replace(d,'if ordinary>0 then', $body$if ordinary>0 then
    select m.source_id into sid from f2_eval_private.des_synthetic_ordinary_sources m where m.owner=new.actor and m.day=new.day and m.capture_id=cid and m.quantity=ordinary and m.status='reserved' for update;
    if not found then raise exception 'DES_ORDINARY_RESERVATION_REQUIRED' using errcode='23514';end if;
    update t2.inventory_buckets set reserved_qty=reserved_qty-ordinary where id=(select bucket_id from f2_eval_private.des_excess_sources where id=sid) and scope_id='SYNTHETIC_QA' and reserved_qty>=ordinary;
    if not found then raise exception 'DES_ORDINARY_RESERVATION_INVALID' using errcode='23514';end if;
    update f2_eval_private.des_synthetic_ordinary_sources set status='consumed' where owner=new.actor and day=new.day and capture_id=cid;
 $body$);
 n:=replace(n,'select used+coalesce(sum(quantity),0) into used from f2_eval_private.des_synthetic_consumptions where receipt_key=s.receipt_key and kind=''ordinary'';', $body$select used+coalesce(sum(quantity),0) into used from f2_eval_private.des_synthetic_consumptions where receipt_key=s.receipt_key and kind='ordinary';
    select used+coalesce(sum(m.quantity),0) into used from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources a on a.id=m.source_id where a.receipt_key=s.receipt_key and m.status='reserved';$body$);
 if n=d or position('DES_ORDINARY_RESERVATION_REQUIRED' in n)=0 or position('m.status=''reserved''' in n)=0 then raise exception 'DES_ORDINARY_DEPARTURE_PATCH';end if;execute n;
 select body into d from f2_eval_private.des_ordinary_saved_definitions where name='claim';
 n:=replace(d,'if used+p_quantity>receipt_qty', $body$select used+coalesce(sum(m.quantity),0) into used from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources a on a.id=m.source_id where a.receipt_key=s.receipt_key and m.status='reserved'; if used+p_quantity>receipt_qty$body$);
 if n=d then raise exception 'DES_ORDINARY_CLAIM_PATCH';end if;execute n;
 select body into d from f2_eval_private.des_ordinary_saved_definitions where name='sources';
 n:=replace(d,'-coalesce((select sum(z.quantity) from f2_eval_private.des_synthetic_consumptions z where z.receipt_key=s.receipt_key and z.kind=''ordinary''),0)', $body$-coalesce((select sum(z.quantity) from f2_eval_private.des_synthetic_consumptions z where z.receipt_key=s.receipt_key and z.kind='ordinary'),0)-coalesce((select sum(m.quantity) from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources a on a.id=m.source_id where a.receipt_key=s.receipt_key and m.status='reserved'),0)$body$);
 if n=d then raise exception 'DES_ORDINARY_SOURCES_PATCH';end if;execute n;
end $patch$;
-- Privileged provisioning only: links an existing synthetic receipt, never creates stock.
create unique index des_qa_source_identity on f2_eval_private.des_excess_sources(owner,day,site_id,assignment_id,bucket_id,receipt_key,plan_origin_id) nulls not distinct;
create function f2_eval_private.des_qa_provision_source(p_id uuid,p_owner uuid,p_day date,p_site uuid,p_assignment text,p_origin_ref text,p_plan_origin text,p_bucket uuid,p_receipt text,p_product text) returns jsonb language plpgsql volatile set search_path='' as $$
declare payload jsonb;plan jsonb;b t2.inventory_buckets%rowtype;s f2_eval_private.des_excess_sources%rowtype;received bigint;used numeric;
begin
 if p_id is null or p_owner is null or p_day is null or p_site is null or p_bucket is null or coalesce(btrim(p_assignment),'')='' or coalesce(p_origin_ref,'') not like 'QA:%' or coalesce(btrim(p_receipt),'')='' or coalesce(btrim(p_product),'')='' then raise exception 'DES_QA_SOURCE_INVALID' using errcode='22023';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_owner::text,0));
 select x.payload into payload from f2_eval_private.session_current x where x.actor=p_owner and x.day=p_day for update;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||p_owner::text,0));
 if payload is null or f2_eval_private.capture_site_current(p_owner) is distinct from p_site then raise exception 'DES_QA_SOURCE_SCOPE' using errcode='23514';end if;
 select x into plan from jsonb_array_elements(coalesce(payload->'plans','[]'::jsonb)) x where x->>'id'=p_assignment;
 if plan is null or not exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=plan->>'trailer') or exists(select 1 from jsonb_array_elements(coalesce(payload->'exitAuthorizations','[]'::jsonb)) e where e->>'trailer'=plan->>'trailer') or (p_plan_origin is not null and not exists(select 1 from jsonb_array_elements(coalesce(payload->'origins','[]'::jsonb)) o where o->>'id'=p_plan_origin and o->>'assignmentId'=p_assignment)) then raise exception 'DES_QA_SOURCE_SCOPE' using errcode='23514';end if;
 select * into b from t2.inventory_buckets where id=p_bucket for update;
 select r.quantity into received from t2.inventory_receipts r join t2.inventory_arrivals a on a.arrival_ref=r.arrival_ref and a.bucket_id=r.bucket_id and a.lot_ref=b.lot_ref where r.business_key=p_receipt and r.bucket_id=p_bucket;
 if b.id is null or b.scope_id<>'SYNTHETIC_QA' or b.unit<>'JABAS' or b.product_ref is distinct from p_product or received is null then raise exception 'DES_QA_SOURCE_UNAVAILABLE' using errcode='23514';end if;
 select * into s from f2_eval_private.des_excess_sources where id=p_id;
 if found then
  if s.owner<>p_owner or s.day<>p_day or s.site_id<>p_site or s.assignment_id<>p_assignment or s.origin_ref<>p_origin_ref or s.plan_origin_id is distinct from p_plan_origin or s.bucket_id<>p_bucket or s.receipt_key<>p_receipt or s.product_ref<>p_product then raise exception 'DES_QA_SOURCE_CONFLICT' using errcode='23505';end if;
  return jsonb_build_object('id',p_id,'replayed',true);
 end if;
 select coalesce(sum(quantity),0) into used from f2_eval_private.des_excess_claims where receipt_key=p_receipt and status in ('reserved','consumed');
 select used+coalesce(sum(quantity),0) into used from f2_eval_private.des_synthetic_consumptions where receipt_key=p_receipt and kind='ordinary';
 select used+coalesce(sum(m.quantity),0) into used from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources a on a.id=m.source_id where a.receipt_key=p_receipt and m.status='reserved';
 if b.physical_qty<=b.reserved_qty or used>=received then raise exception 'DES_QA_SOURCE_UNAVAILABLE' using errcode='23514';end if;
 insert into f2_eval_private.des_excess_sources values(p_id,p_owner,p_day,p_site,p_assignment,p_origin_ref,p_plan_origin,p_bucket,p_receipt,p_product);
 return jsonb_build_object('id',p_id,'replayed',false);
end$$;
revoke all on function f2_eval_private.des_qa_provision_source(uuid,uuid,date,uuid,text,text,text,uuid,text,text) from public,anon,authenticated,service_role,f2_eval_executor;

create function public.f2_eval_bind_synthetic_source(p_day date,p_capture text,p_source uuid) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;k uuid;payload jsonb;cap jsonb;s f2_eval_private.des_excess_sources%rowtype;b t2.inventory_buckets%rowtype;q f2_eval_private.des_excess_claims%rowtype;prior f2_eval_private.des_synthetic_ordinary_sources%rowtype;qty bigint;received bigint;used numeric;
begin
 if p_source is null or coalesce(btrim(p_capture),'')='' then raise exception 'DES_ORDINARY_INVALID' using errcode='22023';end if;
 own:=f2_eval_private.require_scope(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(own::text,0));perform f2_eval_private.require_scope(p_day);
 select x.payload into payload from f2_eval_private.session_current x where x.actor=own and x.day=p_day for update;
 if not found then raise exception 'DES_ORDINARY_DENIED' using errcode='42501';end if;
 perform f2_eval_private.require_order_scopes(p_day,payload);
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 if not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'DES_ORDINARY_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,own]) x where x is not null order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);if site is null or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'DES_ORDINARY_DENIED' using errcode='42501';end if;
 select c into cap from jsonb_array_elements(coalesce(payload->'captures','[]'::jsonb)) c where c->>'id'=p_capture;
 if cap is null or f2_eval_private.annulled(payload,p_capture) or not exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=cap->>'trailer') or exists(select 1 from jsonb_array_elements(coalesce(payload->'exitAuthorizations','[]'::jsonb)) e where e->>'trailer'=cap->>'trailer') then raise exception 'DES_ORDINARY_CAPTURE_INVALID' using errcode='23514';end if;
 select * into s from f2_eval_private.des_excess_sources where id=p_source and owner=own and day=p_day and site_id=site and assignment_id=cap->>'assignmentId' and plan_origin_id is not distinct from cap->>'originId';
 if not found then raise exception 'DES_ORDINARY_SOURCE_INVALID' using errcode='23514';end if;
 select * into q from f2_eval_private.des_excess_claims where owner=own and day=p_day and capture_id=p_capture;
 if found and q.status<>'reserved' then raise exception 'DES_ORDINARY_CAPTURE_INVALID' using errcode='23514';end if;
 qty:=(cap->>'crates')::bigint-coalesce(q.quantity,0);if qty<=0 then raise exception 'DES_ORDINARY_QUANTITY_INVALID' using errcode='23514';end if;
 select * into prior from f2_eval_private.des_synthetic_ordinary_sources where owner=own and day=p_day and capture_id=p_capture;
 if found then
  if prior.source_id<>p_source or prior.quantity<>qty or prior.status<>'reserved' then raise exception 'DES_ORDINARY_BINDING_CONFLICT' using errcode='23505';end if;
  return jsonb_build_object('captureId',p_capture,'sourceId',p_source,'quantity',qty,'status','reserved','replayed',true);
 end if;
 select * into b from t2.inventory_buckets where id=s.bucket_id for update;
 select quantity into received from t2.inventory_receipts where business_key=s.receipt_key and bucket_id=s.bucket_id;
 if b.id is null or b.scope_id<>'SYNTHETIC_QA' or b.unit<>'JABAS' or b.product_ref is distinct from s.product_ref or received is null then raise exception 'DES_ORDINARY_SOURCE_INVALID' using errcode='23514';end if;
 select coalesce(sum(quantity),0) into used from f2_eval_private.des_excess_claims where receipt_key=s.receipt_key and status in ('reserved','consumed');
 select used+coalesce(sum(quantity),0) into used from f2_eval_private.des_synthetic_consumptions where receipt_key=s.receipt_key and kind='ordinary';
 select used+coalesce(sum(m.quantity),0) into used from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources a on a.id=m.source_id where a.receipt_key=s.receipt_key and m.status='reserved';
 if b.physical_qty-b.reserved_qty<qty or used+qty>received then raise exception 'DES_ORDINARY_UNAVAILABLE' using errcode='23514';end if;
 update t2.inventory_buckets set reserved_qty=reserved_qty+qty,version=version+1 where id=b.id;
 insert into f2_eval_private.des_synthetic_ordinary_sources(owner,day,capture_id,source_id,quantity,status) values(own,p_day,p_capture,p_source,qty,'reserved');
 return jsonb_build_object('captureId',p_capture,'sourceId',p_source,'quantity',qty,'status','reserved','replayed',false);
end$$;
revoke all on function public.f2_eval_bind_synthetic_source(date,text,uuid) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_bind_synthetic_source(date,text,uuid) to authenticated;
create function f2_eval_private.des_ordinary_release() returns trigger language plpgsql security definer set search_path='' as $$
declare r record;
begin
 -- Lock all related ordinary and excess buckets in a deterministic order.
 perform b.id from t2.inventory_buckets b where b.id in (select s.bucket_id from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources s on s.id=m.source_id where m.owner=new.actor and m.day=new.day and m.status='reserved' and f2_eval_private.annulled(new.payload,m.capture_id) union select q.bucket_id from f2_eval_private.des_excess_claims q where q.owner=new.actor and q.day=new.day and q.status='reserved' and f2_eval_private.annulled(new.payload,q.capture_id)) order by b.id for update;
 for r in select s.bucket_id,sum(m.quantity)::bigint qty from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources s on s.id=m.source_id where m.owner=new.actor and m.day=new.day and m.status='reserved' and f2_eval_private.annulled(new.payload,m.capture_id) group by s.bucket_id order by s.bucket_id loop
  update t2.inventory_buckets set reserved_qty=reserved_qty-r.qty,version=version+1 where id=r.bucket_id and scope_id='SYNTHETIC_QA' and reserved_qty>=r.qty;
  if not found then raise exception 'DES_ORDINARY_RELEASE_INVALID' using errcode='23514';end if;
 end loop;
 update f2_eval_private.des_synthetic_ordinary_sources m set status='released' where m.owner=new.actor and m.day=new.day and m.status='reserved' and f2_eval_private.annulled(new.payload,m.capture_id);
 return new;
end$$;
revoke all on function f2_eval_private.des_ordinary_release() from public,anon,authenticated,service_role;
grant execute on function f2_eval_private.des_ordinary_release() to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create trigger f2_eval_s_des_ordinary_release before update on f2_eval_private.session_current for each row execute function f2_eval_private.des_ordinary_release();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
