-- AVZ-FUN-04: acreditacion de pesadas sinteticas mediante recepciones previamente habilitadas.
begin;
set local lock_timeout='5s'; set local statement_timeout='30s';
do $$begin
 if to_regprocedure('public.f2_eval_bind_synthetic_source(date,text,uuid)') is null or to_regclass('f2_eval_private.rut_synthetic_source_categories') is null or to_regprocedure('f2_eval_private.des_source_outstanding(uuid)') is null then raise exception 'FUN04_PREREQUISITE'; end if;
end$$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
-- Only a trusted QA setup can create an explicit scope. It is not editable by API roles.
create table f2_eval_private.des_qa_receipt_scopes(
 owner uuid not null, day date not null, site_id uuid not null, order_id text not null check(btrim(order_id)<>''),
 line_id text not null check(btrim(line_id)<>''), bucket_id uuid not null,
 receipt_key text not null check(btrim(receipt_key)<>''), product_ref text not null check(btrim(product_ref)<>''),
 category text not null check(btrim(category)<>''), origin_row_id text not null default '', active boolean not null default true,
 primary key(owner,day,site_id,order_id,line_id,bucket_id,receipt_key,origin_row_id)
);
alter table f2_eval_private.des_qa_receipt_scopes enable row level security;
revoke all on f2_eval_private.des_qa_receipt_scopes from public,anon,authenticated,service_role;
-- Null receipt lists explicitly accredited synthetic options. Otherwise provision and reserve atomically.
create function public.f2_eval_accredit_qa_capture(p_day date,p_capture text,p_receipt text default null)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;k uuid;payload jsonb;cap jsonb;plan jsonb;sc f2_eval_private.des_qa_receipt_scopes%rowtype;src f2_eval_private.des_excess_sources%rowtype;b t2.inventory_buckets%rowtype;received bigint;used numeric;binding jsonb;opts jsonb;origin_row text:='';
begin
 if p_day is null or coalesce(btrim(p_capture),'')='' or (p_receipt is not null and btrim(p_receipt)='') then raise exception 'FUN04_INVALID' using errcode='22023';end if;
 own:=f2_eval_private.require_scope(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(own::text,0));perform f2_eval_private.require_scope(p_day);
 select x.payload into payload from f2_eval_private.session_current x where x.actor=own and x.day=p_day for update;
 if not found then raise exception 'FUN04_DENIED' using errcode='42501';end if;
 perform f2_eval_private.require_order_scopes(p_day,payload);
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 if not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'FUN04_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,own]) x where x is not null order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);
 if site is null or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'FUN04_DENIED' using errcode='42501';end if;
 select c into cap from jsonb_array_elements(coalesce(payload->'captures','[]'::jsonb)) c where c->>'id'=p_capture;
 select p into plan from jsonb_array_elements(coalesce(payload->'plans','[]'::jsonb)) p where p->>'id'=cap->>'assignmentId';
 if cap is null or plan is null or cap->>'orderId' is distinct from plan->>'orderId' or cap->>'lineId' is distinct from plan->>'lineId' or cap->>'trailer' is distinct from plan->>'trailer' or f2_eval_private.annulled(payload,p_capture)
 or not exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=cap->>'trailer')
 or exists(select 1 from jsonb_array_elements(coalesce(payload->'exitAuthorizations','[]'::jsonb)) e where e->>'trailer'=cap->>'trailer')
 or (cap->>'originId' is not null and not exists(select 1 from jsonb_array_elements(coalesce(payload->'origins','[]'::jsonb)) o where o->>'id'=cap->>'originId' and o->>'assignmentId'=cap->>'assignmentId')) then raise exception 'FUN04_CAPTURE_INVALID' using errcode='23514';end if;
 if cap->>'originId' is not null then
  select o->>'rowId' into origin_row from jsonb_array_elements(coalesce(payload->'origins','[]'::jsonb)) o where o->>'id'=cap->>'originId' and o->>'assignmentId'=cap->>'assignmentId';
  if coalesce(btrim(origin_row),'')='' then raise exception 'FUN04_ORIGIN_UNACCREDITED' using errcode='23514';end if;
 end if;
 if p_receipt is null then
  select coalesce(jsonb_agg(jsonb_build_object('receipt',a.receipt_key,'product',a.product_ref,'category',a.category,'originId',cap->>'originId') order by a.receipt_key),'[]'::jsonb) into opts
  from f2_eval_private.des_qa_receipt_scopes a join t2.inventory_buckets x on x.id=a.bucket_id and x.scope_id='SYNTHETIC_QA' and x.unit='JABAS' and x.product_ref=a.product_ref
  join t2.inventory_receipts r on r.business_key=a.receipt_key and r.bucket_id=x.id
  join t2.inventory_arrivals ar on ar.arrival_ref=r.arrival_ref and ar.bucket_id=x.id and ar.lot_ref=x.lot_ref
  where a.owner=own and a.day=p_day and a.site_id=site and a.order_id=cap->>'orderId' and a.line_id=cap->>'lineId' and a.origin_row_id=origin_row and a.active
   and (nullif(cap->>'productCode','') is null or cap->>'productCode'=a.product_ref) and (nullif(cap->>'priceCategory','') is null or cap->>'priceCategory'=a.category);
  return jsonb_build_object('captureId',p_capture,'options',opts);
 end if;
 select * into sc from f2_eval_private.des_qa_receipt_scopes a where a.owner=own and a.day=p_day and a.site_id=site and a.order_id=cap->>'orderId' and a.line_id=cap->>'lineId' and a.receipt_key=p_receipt and a.origin_row_id=origin_row and a.active
 and (nullif(cap->>'productCode','') is null or cap->>'productCode'=a.product_ref) and (nullif(cap->>'priceCategory','') is null or cap->>'priceCategory'=a.category) for share;
 if not found then raise exception 'FUN04_RECEIPT_DENIED' using errcode='42501';end if;
 select * into b from t2.inventory_buckets where id=sc.bucket_id for update;
 select r.quantity into received from t2.inventory_receipts r join t2.inventory_arrivals a on a.arrival_ref=r.arrival_ref and a.bucket_id=r.bucket_id and a.lot_ref=b.lot_ref where r.business_key=sc.receipt_key and r.bucket_id=b.id;
 if b.id is null or b.scope_id<>'SYNTHETIC_QA' or b.unit<>'JABAS' or b.product_ref is distinct from sc.product_ref or received is null then raise exception 'FUN04_RECEIPT_INVALID' using errcode='23514';end if;
 select * into src from f2_eval_private.des_excess_sources s where s.owner=own and s.day=p_day and s.site_id=site and s.assignment_id=cap->>'assignmentId' and s.bucket_id=b.id and s.receipt_key=sc.receipt_key and s.plan_origin_id is not distinct from cap->>'originId';
 if not found then
  select coalesce(sum(quantity),0) into used from f2_eval_private.des_excess_claims where receipt_key=sc.receipt_key and status in ('reserved','consumed');
  select used+coalesce(sum(quantity),0) into used from f2_eval_private.des_synthetic_consumptions where receipt_key=sc.receipt_key and kind='ordinary';
  select used+coalesce(sum(m.quantity),0) into used from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources s on s.id=m.source_id where s.receipt_key=sc.receipt_key and m.status='reserved';
  if b.physical_qty<=b.reserved_qty or used>=received then raise exception 'FUN04_RECEIPT_UNAVAILABLE' using errcode='23514';end if;
  insert into f2_eval_private.des_excess_sources values(gen_random_uuid(),own,p_day,site,cap->>'assignmentId','QA:'||sc.receipt_key,cap->>'originId',b.id,sc.receipt_key,sc.product_ref) returning * into src;
 elsif src.product_ref is distinct from sc.product_ref then raise exception 'FUN04_SOURCE_CONFLICT' using errcode='23505';end if;
 insert into f2_eval_private.rut_synthetic_source_categories(source_id,category) values(src.id,sc.category) on conflict(source_id) do nothing;
 if (select category from f2_eval_private.rut_synthetic_source_categories where source_id=src.id) is distinct from sc.category then raise exception 'FUN04_CATEGORY_CONFLICT' using errcode='23505';end if;
 binding:=public.f2_eval_bind_synthetic_source(p_day,p_capture,src.id);
 return binding||jsonb_build_object('receipt',sc.receipt_key,'product',sc.product_ref,'category',sc.category,'originId',cap->>'originId');
end$$;
revoke all on function public.f2_eval_accredit_qa_capture(date,text,text) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_accredit_qa_capture(date,text,text) to authenticated;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;
