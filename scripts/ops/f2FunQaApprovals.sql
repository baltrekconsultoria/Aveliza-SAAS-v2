-- FUN-04D: registra por adelantado relaciones QA aprobadas. No crea disponibilidad, reservas ni compatibilidades activas:
-- la activacion la hace el servidor al verificar cada pedido. Requiere 20261223140000.
-- psql -v ON_ERROR_STOP=1 -v args='<JSON privado>' -v apply=false -f f2FunQaApprovals.sql
-- args.action: approve (por defecto) | revoke | status. apply=false por defecto (ensayo sin cambios).
\if :{?apply}
\else
\set apply false
\endif
begin;set local lock_timeout='5s';set local statement_timeout='30s';
select set_config('fun04d.args',:'args',true) is not null as ready;
do $approvals$
declare a jsonb:=current_setting('fun04d.args')::jsonb;own uuid:=(a->>'owner')::uuid;d date:=(a->>'day')::date;site uuid:=(a->>'siteId')::uuid;
 receipt text:=a->>'receipt';product text:=a->>'product';approval text:=a->>'approvalRef';act text:=coalesce(a->>'action','approve');
 x jsonb;until timestamptz;prior record;transient boolean:=false;old_members text;touched integer:=0;n integer;
begin
 if own is null or d is null or act not in ('approve','revoke','status') then raise exception 'FUN04D_INPUT_INVALID';end if;
 if to_regclass('f2_eval_private.des_qa_relation_approvals') is null then raise exception 'FUN04D_PREREQUISITE';end if;
 select coalesce(string_agg(format('%s|%s|%s|%s|%s',member,grantor,admin_option,inherit_option,set_option),';' order by member,grantor),'') into old_members from pg_auth_members where roleid='f2_eval_executor'::regrole;
 if not pg_has_role(current_user,'f2_eval_executor','USAGE') and not (select rolsuper from pg_roles where rolname=current_user) then
  select inherit_option,set_option,admin_option into prior from pg_auth_members where roleid='f2_eval_executor'::regrole and member=current_user::regrole and grantor=current_user::regrole;
  execute format('grant f2_eval_executor to %I with inherit true, set false',current_user);transient:=true;
 end if;
 if act<>'status' then
  if site is null or coalesce(btrim(receipt),'')='' or coalesce(btrim(product),'')='' or coalesce(btrim(approval),'')=''
   or jsonb_typeof(a->'authorizedLines') is distinct from 'array' or jsonb_array_length(a->'authorizedLines')=0 then raise exception 'FUN04D_INPUT_INVALID';end if;
  perform pg_advisory_xact_lock(hashtextextended(own::text,0));
 end if;
 if act='approve' then
  select s.expires_at into until from f2_eval_private.actor_scope s where s.actor=own and s.day=d and s.revoked_at is null and s.expires_at>clock_timestamp();
  if until is null or not exists(select 1 from f2_eval_private.day_members m where m.actor=own and m.owner=own and m.day=d and m.revoked_at is null and m.expires_at>clock_timestamp())
   or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'FUN04D_DAY_DENIED';end if;
  until:=least(until,coalesce((a->>'expiresAt')::timestamptz,until));
  if not exists(select 1 from t2.inventory_receipts z join t2.inventory_buckets b on b.id=z.bucket_id join t2.inventory_arrivals ar on ar.arrival_ref=z.arrival_ref and ar.bucket_id=b.id and ar.lot_ref=b.lot_ref
    where z.business_key=receipt and b.scope_id='SYNTHETIC_QA' and b.unit='JABAS' and b.product_ref=product) then raise exception 'FUN04D_RECEIPT_INVALID';end if;
 end if;
 for x in select value from jsonb_array_elements(case when act='status' then '[]'::jsonb else a->'authorizedLines' end) loop
  if coalesce(btrim(x->>'orderId'),'')='' or coalesce(btrim(x->>'lineId'),'')='' then raise exception 'FUN04D_INPUT_INVALID';end if;
  if act='revoke' then
   update f2_eval_private.des_qa_relation_approvals r set state='revoked',reason='REVOKED',checked_at=clock_timestamp()
    where r.owner=own and r.day=d and r.order_id=x->>'orderId' and r.line_id=x->>'lineId' and r.receipt_key=receipt and r.origin_row_id=coalesce(x->>'originRowId','');
   get diagnostics n=row_count;if n<>1 then raise exception 'FUN04D_APPROVAL_UNKNOWN';end if;
   update f2_eval_private.des_qa_receipt_scopes s set active=false where s.owner=own and s.day=d and s.order_id=x->>'orderId' and s.line_id=x->>'lineId'
    and s.receipt_key=receipt and s.origin_row_id=coalesce(x->>'originRowId','');
  else
   if coalesce((x->>'approved')::boolean,false) is not true then raise exception 'FUN04D_LINE_NOT_APPROVED';end if;
   if coalesce(btrim(x->>'category'),'')='' or coalesce(btrim(x->>'lineUnit'),'')='' or coalesce(btrim(x->>'lineProduct'),'')='' or not (x ? 'lineBird') or not (x ? 'lineSupplier') then raise exception 'FUN04D_LINE_INCOMPLETE';end if;
   insert into f2_eval_private.des_qa_relation_approvals(owner,day,site_id,order_id,line_id,receipt_key,product_ref,category,origin_row_id,line_unit,line_product,line_bird,line_supplier,approval_ref,expires_at)
    values(own,d,site,x->>'orderId',x->>'lineId',receipt,product,x->>'category',coalesce(x->>'originRowId',''),x->>'lineUnit',x->>'lineProduct',coalesce(x->>'lineBird',''),coalesce(x->>'lineSupplier',''),approval,until)
    on conflict do nothing;
   if not exists(select 1 from f2_eval_private.des_qa_relation_approvals r where r.owner=own and r.day=d and r.site_id=site and r.order_id=x->>'orderId' and r.line_id=x->>'lineId' and r.receipt_key=receipt
     and r.origin_row_id=coalesce(x->>'originRowId','') and r.product_ref=product and r.category=x->>'category' and r.line_unit=x->>'lineUnit' and r.line_product=x->>'lineProduct'
     and r.line_bird=coalesce(x->>'lineBird','') and r.line_supplier=coalesce(x->>'lineSupplier','') and r.state<>'revoked') then raise exception 'FUN04D_APPROVAL_CONFLICT';end if;
  end if;
  touched:=touched+1;
 end loop;
 perform set_config('fun04d.result',jsonb_build_object('action',act,'day',d,'lines',touched,'expiresAt',until,
  'relations',(select coalesce(jsonb_agg(jsonb_build_object('orderId',r.order_id,'lineId',r.line_id,'state',r.state,'reason',r.reason,'expiresAt',r.expires_at) order by r.order_id,r.line_id),'[]'::jsonb)
    from f2_eval_private.des_qa_relation_approvals r where r.owner=own and r.day=d))::text,true);
 if transient then
  if prior is null then execute format('revoke f2_eval_executor from %I granted by %I',current_user,current_user);
  else execute format('grant f2_eval_executor to %I with inherit %s, set %s',current_user,case when prior.inherit_option then 'true' else 'false' end,case when prior.set_option then 'true' else 'false' end);end if;
 end if;
 if old_members is distinct from (select coalesce(string_agg(format('%s|%s|%s|%s|%s',member,grantor,admin_option,inherit_option,set_option),';' order by member,grantor),'') from pg_auth_members where roleid='f2_eval_executor'::regrole) then raise exception 'FUN04D_MEMBERSHIP_CHANGED';end if;
end $approvals$;
select current_setting('fun04d.result');
\if :apply
commit;
\else
rollback;
\endif
