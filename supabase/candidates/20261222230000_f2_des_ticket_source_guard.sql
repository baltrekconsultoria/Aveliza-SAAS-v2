-- Confirmed QA criterion: a newly emitted ticket may only include covered live captures.
-- Existing issued tickets remain unchanged; this gate affects new emissions only.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin if to_regprocedure('public.f2_eval_bind_synthetic_source(date,text,uuid)') is null or to_regprocedure('f2_eval_private.des_list_closed_guard()') is null then raise exception 'DES_TICKET_SOURCE_PREREQUISITE';end if;end$$;
create function f2_eval_private.des_ticket_source_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare e jsonb;cap jsonb;cid text;qty bigint;extra bigint;ordinary bigint;site uuid;
begin
 for e in select x from jsonb_array_elements(coalesce(new.payload->'issuedTickets','[]'::jsonb)) x where not exists(select 1 from jsonb_array_elements(coalesce(old.payload->'issuedTickets','[]'::jsonb)) prior where prior=x) loop
  site:=(e->>'siteId')::uuid;
  for cid in select jsonb_array_elements_text(e->'captureIds') loop
   select c into cap from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) c where c->>'id'=cid;
   if cap is null or f2_eval_private.annulled(new.payload,cid) or cap->>'trailer' is distinct from e->>'trailer' or coalesce(cap->>'crates','') !~ '^[0-9]+$' then raise exception 'DES_TICKET_SOURCE_UNCOVERED' using errcode='23514';end if;
   qty:=(cap->>'crates')::bigint;if qty<=0 then raise exception 'DES_TICKET_SOURCE_UNCOVERED' using errcode='23514';end if;
   if exists(select 1 from f2_eval_private.des_excess_claims q where q.owner=new.actor and q.day=new.day and q.capture_id=cid and (q.status<>'reserved' or q.source_id::text is distinct from cap->>'excessSourceId')) then raise exception 'DES_TICKET_SOURCE_UNCOVERED' using errcode='23514';end if;
   select coalesce(sum(q.quantity),0) into extra from f2_eval_private.des_excess_claims q join f2_eval_private.des_excess_sources s on s.id=q.source_id and s.owner=q.owner and s.day=q.day and s.site_id=site and s.assignment_id=cap->>'assignmentId' and s.bucket_id=q.bucket_id and s.receipt_key=q.receipt_key join t2.inventory_buckets b on b.id=q.bucket_id and b.scope_id='SYNTHETIC_QA' and b.unit='JABAS' and b.product_ref=s.product_ref and b.reserved_qty>=q.quantity join t2.inventory_receipts r on r.business_key=q.receipt_key and r.bucket_id=q.bucket_id where q.owner=new.actor and q.day=new.day and q.capture_id=cid and q.status='reserved';
   if extra>qty or (cap ? 'excessSourceId' and extra=0) then raise exception 'DES_TICKET_SOURCE_UNCOVERED' using errcode='23514';end if;
   ordinary:=qty-extra;
   if ordinary>0 and not exists(select 1 from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources s on s.id=m.source_id and s.owner=m.owner and s.day=m.day and s.site_id=site and s.assignment_id=cap->>'assignmentId' and s.plan_origin_id is not distinct from cap->>'originId' join t2.inventory_buckets b on b.id=s.bucket_id and b.scope_id='SYNTHETIC_QA' and b.unit='JABAS' and b.product_ref=s.product_ref and b.reserved_qty>=m.quantity join t2.inventory_receipts r on r.business_key=s.receipt_key and r.bucket_id=b.id where m.owner=new.actor and m.day=new.day and m.capture_id=cid and m.status='reserved' and m.quantity=ordinary) then raise exception 'DES_TICKET_SOURCE_UNCOVERED' using errcode='23514';end if;
  end loop;
 end loop;return new;
end$$;
revoke all on function f2_eval_private.des_ticket_source_guard() from public,anon,authenticated,service_role;
grant execute on function f2_eval_private.des_ticket_source_guard() to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create trigger f2_eval_d_des_ticket_source before update on f2_eval_private.session_current for each row execute function f2_eval_private.des_ticket_source_guard();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
