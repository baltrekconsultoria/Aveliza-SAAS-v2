-- FUN-04B: prepare an already approved synthetic source before an excess capture.
-- No stock or reservation is created here: the existing save guard reserves the excess atomically.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin if to_regprocedure('public.f2_eval_accredit_qa_capture(date,text,text)') is null or to_regprocedure('public.f2_eval_excess_sources(date,text)') is null then raise exception 'FUN04B_PREREQUISITE';end if;end$$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create function public.f2_eval_prepare_qa_excess(p_day date,p_assignment text,p_origin text default null,p_receipt text default null)
returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;k uuid;payload jsonb;plan jsonb;origin_row text:='';sc f2_eval_private.des_qa_receipt_scopes%rowtype;src f2_eval_private.des_excess_sources%rowtype;b t2.inventory_buckets%rowtype;received bigint;result jsonb;opts jsonb;
begin
 if p_day is null or coalesce(btrim(p_assignment),'')='' or (p_origin is not null and btrim(p_origin)='') or (p_receipt is not null and btrim(p_receipt)='') then raise exception 'FUN04B_INVALID' using errcode='22023';end if;
 own:=f2_eval_private.require_scope(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(own::text,0));perform f2_eval_private.require_scope(p_day);
 select x.payload into payload from f2_eval_private.session_current x where x.actor=own and x.day=p_day for update;
 if not found then raise exception 'FUN04B_DENIED' using errcode='42501';end if;
 perform f2_eval_private.require_order_scopes(p_day,payload);
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 if not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'FUN04B_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,own]) x where x is not null order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);
 if site is null or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'FUN04B_DENIED' using errcode='42501';end if;
 select p into plan from jsonb_array_elements(coalesce(payload->'plans','[]'::jsonb)) p where p->>'id'=p_assignment;
 if plan is null or not exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=plan->>'trailer')
 or exists(select 1 from jsonb_array_elements(coalesce(payload->'loadClosures','[]'::jsonb)) l where l->>'trailer'=plan->>'trailer')
 or exists(select 1 from jsonb_array_elements(coalesce(payload->'exitAuthorizations','[]'::jsonb)) e where e->>'trailer'=plan->>'trailer') then raise exception 'FUN04B_ASSIGNMENT_INVALID' using errcode='23514';end if;
 if p_origin is not null then
  select o->>'rowId' into origin_row from jsonb_array_elements(coalesce(payload->'origins','[]'::jsonb)) o where o->>'id'=p_origin and o->>'assignmentId'=p_assignment;
  if coalesce(btrim(origin_row),'')='' then raise exception 'FUN04B_ORIGIN_UNACCREDITED' using errcode='23514';end if;
 end if;
 if p_receipt is null then
  select coalesce(jsonb_agg(jsonb_build_object('receipt',a.receipt_key,'product',a.product_ref,'category',a.category,'originId',p_origin) order by a.receipt_key),'[]'::jsonb) into opts
  from f2_eval_private.des_qa_receipt_scopes a join t2.inventory_buckets inv on inv.id=a.bucket_id and inv.scope_id='SYNTHETIC_QA' and inv.unit='JABAS' and inv.product_ref=a.product_ref
  join t2.inventory_receipts r on r.business_key=a.receipt_key and r.bucket_id=inv.id join t2.inventory_arrivals ar on ar.arrival_ref=r.arrival_ref and ar.bucket_id=inv.id and ar.lot_ref=inv.lot_ref
  where a.owner=own and a.day=p_day and a.site_id=site and a.order_id=plan->>'orderId' and a.line_id=plan->>'lineId' and a.origin_row_id=origin_row and a.active;
  return jsonb_build_object('assignmentId',p_assignment,'originId',p_origin,'options',opts);
 end if;
 select * into sc from f2_eval_private.des_qa_receipt_scopes a where a.owner=own and a.day=p_day and a.site_id=site and a.order_id=plan->>'orderId' and a.line_id=plan->>'lineId' and a.origin_row_id=origin_row and a.receipt_key=p_receipt and a.active for share;
 if not found then raise exception 'FUN04B_RECEIPT_DENIED' using errcode='42501';end if;
 select * into b from t2.inventory_buckets where id=sc.bucket_id for update;
 select r.quantity into received from t2.inventory_receipts r join t2.inventory_arrivals a on a.arrival_ref=r.arrival_ref and a.bucket_id=r.bucket_id and a.lot_ref=b.lot_ref where r.business_key=sc.receipt_key and r.bucket_id=b.id;
 if b.id is null or b.scope_id<>'SYNTHETIC_QA' or b.unit<>'JABAS' or b.product_ref is distinct from sc.product_ref or received is null then raise exception 'FUN04B_RECEIPT_INVALID' using errcode='23514';end if;
 select * into src from f2_eval_private.des_excess_sources s where s.owner=own and s.day=p_day and s.site_id=site and s.assignment_id=p_assignment and s.bucket_id=b.id and s.receipt_key=sc.receipt_key and s.plan_origin_id is not distinct from p_origin;
 if not found then
  insert into f2_eval_private.des_excess_sources values(gen_random_uuid(),own,p_day,site,p_assignment,'QA:'||sc.receipt_key,p_origin,b.id,sc.receipt_key,sc.product_ref) returning * into src;
 elsif src.product_ref is distinct from sc.product_ref then raise exception 'FUN04B_SOURCE_CONFLICT' using errcode='23505';end if;
 insert into f2_eval_private.rut_synthetic_source_categories(source_id,category) values(src.id,sc.category) on conflict(source_id) do nothing;
 if (select category from f2_eval_private.rut_synthetic_source_categories where source_id=src.id) is distinct from sc.category then raise exception 'FUN04B_CATEGORY_CONFLICT' using errcode='23505';end if;
 select x into result from jsonb_array_elements(public.f2_eval_excess_sources(p_day,p_assignment)) x where x->>'id'=src.id::text;
 if result is null then raise exception 'FUN04B_NO_AVAILABLE_BALANCE' using errcode='23514';end if;
 return jsonb_build_object('assignmentId',p_assignment,'receipt',sc.receipt_key,'product',sc.product_ref,'category',sc.category,'source',result);
end$$;
revoke all on function public.f2_eval_prepare_qa_excess(date,text,text,text) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_prepare_qa_excess(date,text,text,text) to authenticated;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;

