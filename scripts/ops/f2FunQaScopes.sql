-- FUN-04C: one-time explicit synthetic compatibility scopes. No session, inventory or grant changes persist.
-- psql -v ON_ERROR_STOP=1 -v args='<approved JSON>' -v apply=false -f f2FunQaScopes.sql
-- apply defaults false. Set true only after coordinating installation and reviewing the dry-run result.
\if :{?apply}
\else
\set apply false
\endif
begin;set local lock_timeout='5s';set local statement_timeout='30s';
select set_config('fun04c.args',:'args',true) is not null as ready;
do $scope$
declare a jsonb:=current_setting('fun04c.args')::jsonb;own uuid:=(a->>'owner')::uuid;d date:=(a->>'day')::date;site uuid:=(a->>'siteId')::uuid;
 receipt text:=a->>'receipt';product text:=a->>'product';approval text:=a->>'approvalRef';x jsonb;bucket uuid;r record;prior record;transient boolean:=false;old_members text;created int:=0;
begin
 if own is null or d is null or site is null or coalesce(btrim(receipt),'')='' or coalesce(btrim(product),'')='' or coalesce(btrim(approval),'')='' or jsonb_typeof(a->'authorizedLines') is distinct from 'array' or jsonb_array_length(a->'authorizedLines')=0 then raise exception 'FUN04C_SCOPE_INPUT_INVALID';end if;
 if to_regclass('f2_eval_private.des_qa_receipt_scopes') is null then raise exception 'FUN04C_SCOPE_PREREQUISITE';end if;
 select coalesce(string_agg(format('%s|%s|%s|%s|%s',member,grantor,admin_option,inherit_option,set_option),';' order by member,grantor),'') into old_members from pg_auth_members where roleid='f2_eval_executor'::regrole;
 if not pg_has_role(current_user,'f2_eval_executor','USAGE') and not (select rolsuper from pg_roles where rolname=current_user) then
  select inherit_option,set_option,admin_option into prior from pg_auth_members where roleid='f2_eval_executor'::regrole and member=current_user::regrole and grantor=current_user::regrole;
  execute format('grant f2_eval_executor to %I with inherit true, set false',current_user);transient:=true;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(own::text,0));
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||own::text,0));
 if not exists(select 1 from f2_eval_private.actor_scope where actor=own and day=d and revoked_at is null and expires_at>clock_timestamp()) or not exists(select 1 from f2_eval_private.day_members where actor=own and owner=own and day=d and revoked_at is null and expires_at>clock_timestamp()) or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'FUN04C_SCOPE_DAY_DENIED';end if;
 select b.id into bucket from t2.inventory_receipts z join t2.inventory_buckets b on b.id=z.bucket_id join t2.inventory_arrivals ar on ar.arrival_ref=z.arrival_ref and ar.bucket_id=b.id and ar.lot_ref=b.lot_ref where z.business_key=receipt and b.scope_id='SYNTHETIC_QA' and b.unit='JABAS' and b.product_ref=product;
 if bucket is null then raise exception 'FUN04C_SCOPE_RECEIPT_INVALID';end if;
 for x in select value from jsonb_array_elements(a->'authorizedLines') loop
  if coalesce(btrim(x->>'orderId'),'')='' or coalesce(btrim(x->>'lineId'),'')='' or coalesce(btrim(x->>'category'),'')='' or coalesce((x->>'approved')::boolean,false) is not true then raise exception 'FUN04C_SCOPE_LINE_NOT_APPROVED';end if;
  if not exists(select 1 from f2_eval_private.order_limits l where l.actor=own and l.day=d and l.order_id=x->>'orderId' and l.line_id=x->>'lineId' and l.expires_at>clock_timestamp()) then raise exception 'FUN04C_SCOPE_LINE_UNVERIFIED';end if;
  insert into f2_eval_private.des_qa_receipt_scopes(owner,day,site_id,order_id,line_id,bucket_id,receipt_key,product_ref,category,origin_row_id)
   values(own,d,site,x->>'orderId',x->>'lineId',bucket,receipt,product,x->>'category',coalesce(x->>'originRowId','')) on conflict do nothing;
  get diagnostics created=ROW_COUNT;
  if not exists(select 1 from f2_eval_private.des_qa_receipt_scopes s where s.owner=own and s.day=d and s.site_id=site and s.order_id=x->>'orderId' and s.line_id=x->>'lineId' and s.bucket_id=bucket and s.receipt_key=receipt and s.product_ref=product and s.category=x->>'category' and s.origin_row_id=coalesce(x->>'originRowId','') and s.active) then raise exception 'FUN04C_SCOPE_CONFLICT';end if;
 end loop;
 if transient then
  if prior is null then execute format('revoke f2_eval_executor from %I granted by %I',current_user,current_user);
  else execute format('grant f2_eval_executor to %I with inherit %s, set %s',current_user,case when prior.inherit_option then 'true' else 'false' end,case when prior.set_option then 'true' else 'false' end);end if;
 end if;
 if old_members is distinct from (select coalesce(string_agg(format('%s|%s|%s|%s|%s',member,grantor,admin_option,inherit_option,set_option),';' order by member,grantor),'') from pg_auth_members where roleid='f2_eval_executor'::regrole) then raise exception 'FUN04C_SCOPE_MEMBERSHIP_CHANGED';end if;
 perform set_config('fun04c.result',jsonb_build_object('day',d,'owner',own,'site',site,'receipt',receipt,'product',product,'approvalRef',approval,'reviewedLines',jsonb_array_length(a->'authorizedLines'))::text,true);
end $scope$;
select current_setting('fun04c.result');
\if :apply
commit;
\else
rollback;
\endif
