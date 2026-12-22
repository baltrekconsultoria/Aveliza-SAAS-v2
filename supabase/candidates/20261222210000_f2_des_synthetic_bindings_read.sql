-- Recovery read only: no reservation, mutation, row lock or advisory lock.
-- Authorization follows a statement snapshot; concurrent revocation is observed by later reads.
begin;
set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin if to_regprocedure('public.f2_eval_bind_synthetic_source(date,text,uuid)') is null then raise exception 'DES_BINDINGS_PREREQUISITE';end if;end$$;
-- Copy the installed checks exactly, omitting only their row lock for this read.
-- An unexpected body stops installation and requires reconciliation.
do $patch$
declare d text;n text;
begin
 d:=pg_get_functiondef('f2_eval_private.require_scope(date)'::regprocedure);
 if d ~* '\m(insert[[:space:]]+into|delete[[:space:]]+from|update[[:space:]]+[a-z_]|set_config|pg_advisory|for[[:space:]]+update)\M' then raise exception 'DES_BINDINGS_AUTH_DRIFT';end if;
 if position(' for share;' in d)=0 or position('session_user' in d)=0 or position('actor_scope' in d)=0 then raise exception 'DES_BINDINGS_AUTH_DRIFT';end if;
 n:=replace(d,'FUNCTION f2_eval_private.require_scope(p_day date)','FUNCTION f2_eval_private.des_require_scope_readonly(p_day date)');
 n:=replace(n,'LANGUAGE plpgsql','LANGUAGE plpgsql STABLE');n:=replace(n,' for share;',';');
 if n=d or position('FUNCTION f2_eval_private.des_require_scope_readonly' in n)=0 or position(' for share;' in n)>0 then raise exception 'DES_BINDINGS_AUTH_DRIFT';end if;execute n;
 d:=pg_get_functiondef('f2_eval_private.day_is_shared(date)'::regprocedure);
 n:=replace(d,'FUNCTION f2_eval_private.day_is_shared(p_day date)','FUNCTION f2_eval_private.des_day_shared_readonly(p_day date)');
 if n=d or position('FUNCTION f2_eval_private.des_day_shared_readonly' in n)=0 then raise exception 'DES_BINDINGS_SHARED_DRIFT';end if;execute n;
 d:=pg_get_functiondef('f2_eval_private.require_order_scopes(date,jsonb)'::regprocedure);
 n:=replace(d,'FUNCTION f2_eval_private.require_order_scopes(p_day date, p_payload jsonb)','FUNCTION f2_eval_private.des_require_orders_readonly(p_day date, p_payload jsonb)');
 n:=replace(n,'LANGUAGE plpgsql','LANGUAGE plpgsql STABLE');n:=replace(n,'f2_eval_private.day_is_shared(','f2_eval_private.des_day_shared_readonly(');
 if n=d or position('FUNCTION f2_eval_private.des_require_orders_readonly' in n)=0 or d ~* '\m(for[[:space:]]+(update|share)|insert[[:space:]]+into|delete[[:space:]]+from|update[[:space:]]+[a-z_]|set_config|pg_advisory)\M' then raise exception 'DES_BINDINGS_ORDERS_DRIFT';end if;execute n;
end $patch$;
revoke all on function f2_eval_private.des_require_scope_readonly(date),f2_eval_private.des_require_orders_readonly(date,jsonb),f2_eval_private.des_day_shared_readonly(date) from public,anon,authenticated,service_role,f2_eval_executor;
-- Site lookup matches the existing explicit assignment / one-active-site fallback.
create function f2_eval_private.des_read_site(p_actor uuid) returns uuid language sql stable security definer set search_path='' as $$
 select case when exists(select 1 from public.site_users u where u.profile_id=p_actor)
 then (select s.id from public.site_users u join public.sites s on s.id=u.site_id and s.is_active where u.profile_id=p_actor limit 1)
 else (select min(s.id::text)::uuid from public.sites s where s.is_active having count(*)=1) end
$$;
revoke all on function f2_eval_private.des_read_site(uuid) from public,anon,authenticated,service_role,f2_eval_executor;
create function public.f2_eval_synthetic_bindings(p_day date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;payload jsonb;rev bigint;bindings jsonb;
begin
 own:=f2_eval_private.des_require_scope_readonly(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 select s.revision,s.payload into rev,payload from f2_eval_private.session_current s where s.actor=own and s.day=p_day;
 if not found then raise exception 'DES_BINDINGS_DENIED' using errcode='42501';end if;
 perform f2_eval_private.des_require_orders_readonly(p_day,payload);
 if not (exists(select 1 from f2_eval_private.day_members m where m.actor=me and m.day=p_day and m.revoked_at is null and m.expires_at>clock_timestamp()) or exists(select 1 from f2_eval_private.supervisor_scope a where a.actor=me and a.day=p_day and a.revoked_at is null and a.expires_at>clock_timestamp())) then raise exception 'DES_BINDINGS_DENIED' using errcode='42501';end if;
 site:=f2_eval_private.des_read_site(me);if site is null or f2_eval_private.des_read_site(own) is distinct from site then raise exception 'DES_BINDINGS_DENIED' using errcode='42501';end if;
 -- Every active capture is projected; absent or inconsistent proof is pending.
 with base as (
  select c,case when coalesce(c->>'crates','') ~ '^[0-9]{1,18}$' then (c->>'crates')::bigint else 0 end qty,
   q.capture_id qid,q.quantity extra_qty,q.status extra_status,q.source_id extra_source,
   m.capture_id mid,m.quantity ordinary_qty,m.status ordinary_status,m.source_id ordinary_source,
   (q.capture_id is null and not (c ? 'excessSourceId')) or
    (q.capture_id is not null and q.quantity>0 and q.source_id::text=c->>'excessSourceId' and qs.id is not null and qb.id is not null and qr.business_key is not null and
     ((q.status='reserved' and qb.reserved_qty>=q.quantity) or (q.status='consumed' and exists(select 1 from f2_eval_private.des_synthetic_consumptions z where z.owner=own and z.day=p_day and z.capture_id=c->>'id' and z.kind='excess' and z.source_id=q.source_id and z.quantity=q.quantity)))) qok,
   (m.capture_id is not null and m.quantity>0 and ms.id is not null and mb.id is not null and mr.business_key is not null and
     ((m.status='reserved' and mb.reserved_qty>=m.quantity) or (m.status='consumed' and exists(select 1 from f2_eval_private.des_synthetic_consumptions z where z.owner=own and z.day=p_day and z.capture_id=c->>'id' and z.kind='ordinary' and z.source_id=m.source_id and z.quantity=m.quantity)))) mok
  from jsonb_array_elements(coalesce(payload->'captures','[]'::jsonb)) c
  left join f2_eval_private.des_excess_claims q on q.owner=own and q.day=p_day and q.capture_id=c->>'id'
  left join f2_eval_private.des_excess_sources qs on qs.id=q.source_id and qs.owner=own and qs.day=p_day and qs.site_id=site and qs.assignment_id=c->>'assignmentId' and qs.bucket_id=q.bucket_id and qs.receipt_key=q.receipt_key and (not (c ? 'originId') or qs.plan_origin_id is not distinct from c->>'originId')
  left join t2.inventory_buckets qb on qb.id=qs.bucket_id and qb.scope_id='SYNTHETIC_QA' and qb.unit='JABAS' and qb.product_ref=qs.product_ref
  left join t2.inventory_receipts qr on qr.business_key=qs.receipt_key and qr.bucket_id=qs.bucket_id
  left join f2_eval_private.des_synthetic_ordinary_sources m on m.owner=own and m.day=p_day and m.capture_id=c->>'id'
  left join f2_eval_private.des_excess_sources ms on ms.id=m.source_id and ms.owner=own and ms.day=p_day and ms.site_id=site and ms.assignment_id=c->>'assignmentId' and ms.plan_origin_id is not distinct from c->>'originId'
  left join t2.inventory_buckets mb on mb.id=ms.bucket_id and mb.scope_id='SYNTHETIC_QA' and mb.unit='JABAS' and mb.product_ref=ms.product_ref
  left join t2.inventory_receipts mr on mr.business_key=ms.receipt_key and mr.bucket_id=ms.bucket_id
  where not exists(select 1 from jsonb_array_elements(coalesce(payload->'annulments','[]'::jsonb)) a where a->>'captureId'=c->>'id')
 ), calc as (
  select *,qty-coalesce(extra_qty,0) needed from base
 )
 select coalesce(jsonb_agg(jsonb_build_object('captureId',c->>'id','ordinaryQuantity',case when qok and needed>=0 then needed else null end,
  'ordinarySourceId',case when mok then ordinary_source else null end,'excessQuantity',case when qok then coalesce(extra_qty,0) else null end,
  'excessSourceId',case when qok then extra_source else null end,'status',case
   when qty<=0 or not coalesce(qok,false) or needed<0 or (needed=0 and mid is not null) or (needed>0 and (not coalesce(mok,false) or ordinary_qty<>needed)) then 'pending'
   when (qid is null or extra_status='consumed') and (needed=0 or ordinary_status='consumed') then 'consumed'
   when (qid is null or extra_status='reserved') and (needed=0 or ordinary_status='reserved') then 'covered'
   else 'pending' end) order by c->>'id'),'[]'::jsonb) into bindings from calc;
 return jsonb_build_object('revision',rev,'coverage',bindings);
end$$;
revoke all on function public.f2_eval_synthetic_bindings(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_synthetic_bindings(date) to authenticated;
commit;
