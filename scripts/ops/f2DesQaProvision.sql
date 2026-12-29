-- AVZ-ENTREGA-01: accredits one synthetic receipt for the confirmed assignments of a QA day, through the existing
-- private function. One transaction; reads :args (JSON). It never writes inventory and leaves memberships as found.
begin;
set local lock_timeout='5s';set local statement_timeout='30s';
select set_config('des.args',:'args',true) is not null as ready;
do $provision$
declare
 a jsonb:=current_setting('des.args')::jsonb;
 v_day date:=(a->>'day')::date; v_receipt text:=a->>'receipt'; v_product text:=a->>'product';
 v_ref text:=coalesce(a->>'originRef','QA:'||(a->>'receipt'));
 direct boolean; prior record; memberships text; transient boolean:=false;
 v_owner uuid; v_site uuid; payload jsonb; plan jsonb; origin text; origins text[]; bucket t2.inventory_buckets%rowtype;
 received bigint; used numeric; covered numeric; captured numeric; required numeric:=0; v_category text:=nullif(btrim(a->>'category'),'');
 targets jsonb[]:='{}'; report jsonb:='[]'; v_id uuid; v_origin_ref text; reply jsonb;
begin
 if v_day is null or coalesce(v_receipt,'')='' or coalesce(v_product,'')='' or v_ref not like 'QA:%' then raise exception 'DES_QA_PROVISION_ARGUMENTS';end if;
 if to_regprocedure('f2_eval_private.des_qa_provision_source(uuid,uuid,date,uuid,text,text,text,uuid,text,text)') is null then raise exception 'DES_QA_PROVISION_NOT_INSTALLED';end if;
 select rolsuper or pg_has_role(current_user,'f2_eval_executor','usage') into direct from pg_roles where rolname=current_user;
 select coalesce(string_agg(format('%s|%s|%s|%s|%s',member,grantor,admin_option,inherit_option,set_option),';' order by member,grantor),'') into memberships
  from pg_auth_members where roleid='f2_eval_executor'::regrole;
 if not direct then
  if coalesce((a->>'transientRole')::boolean,false) is not true then raise exception 'DES_QA_PROVISION_NEEDS_TRANSIENT_ROLE';end if;
  select inherit_option,set_option,admin_option into prior from pg_auth_members
   where roleid='f2_eval_executor'::regrole and member=current_user::regrole and grantor=current_user::regrole;
  transient:=true;
  execute format('grant f2_eval_executor to %I with inherit true, set false',current_user);
 end if;

 -- The session of an authorised evaluation day.
 if (a->>'owner') is null and (select count(*) from f2_eval_private.session_current s where s.day=v_day)>1 then raise exception 'DES_QA_PROVISION_OWNER_REQUIRED';end if;
 select s.actor,s.payload into v_owner,payload from f2_eval_private.session_current s where s.day=v_day and s.actor=coalesce((a->>'owner')::uuid,s.actor);
 if v_owner is null then raise exception 'DES_QA_PROVISION_NO_SESSION';end if;
 if not exists(select 1 from f2_eval_private.actor_scope s where s.actor=v_owner and s.day=v_day and s.revoked_at is null and s.expires_at>clock_timestamp()) then raise exception 'DES_QA_PROVISION_DAY_NOT_AUTHORIZED';end if;
 v_site:=f2_eval_private.capture_site_current(v_owner);
 if v_site is null then raise exception 'DES_QA_PROVISION_NO_SITE';end if;

 -- A synthetic receipt whose product and unit match.
 select b.* into bucket from t2.inventory_receipts r join t2.inventory_buckets b on b.id=r.bucket_id where r.business_key=v_receipt;
 if bucket.id is null or bucket.scope_id<>'SYNTHETIC_QA' or bucket.unit<>'JABAS' then raise exception 'DES_QA_PROVISION_RECEIPT_NOT_SYNTHETIC';end if;
 if bucket.product_ref is distinct from v_product then raise exception 'DES_QA_PROVISION_PRODUCT_MISMATCH';end if;
 select quantity into received from t2.inventory_receipts where business_key=v_receipt and bucket_id=bucket.id;

 -- Confirmed assignments without departure, and the crates each one still lacks.
 for plan in select x from jsonb_array_elements(coalesce(payload->'plans','[]'::jsonb)) x
   where exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=x->>'trailer')
    and not exists(select 1 from jsonb_array_elements(coalesce(payload->'exitAuthorizations','[]'::jsonb)) e where e->>'trailer'=x->>'trailer')
    and (a->'lines' is null or (a->'lines') ? (x->>'lineId'))
   order by x->>'id' loop
  select coalesce(sum((c->>'crates')::numeric),0) into captured from jsonb_array_elements(coalesce(payload->'captures','[]'::jsonb)) c
   where c->>'assignmentId'=plan->>'id' and not f2_eval_private.annulled(payload,c->>'id');
  select coalesce(sum(q.quantity),0) into covered from (
    select m.quantity,m.source_id from f2_eval_private.des_synthetic_ordinary_sources m where m.status in ('reserved','consumed')
    union all select c.quantity,c.source_id from f2_eval_private.des_excess_claims c where c.status in ('reserved','consumed')) q
   join f2_eval_private.des_excess_sources s on s.id=q.source_id where s.owner=v_owner and s.day=v_day and s.assignment_id=plan->>'id';
  required:=required+greatest(greatest((plan->>'crates')::numeric,captured)-covered,0);
  targets:=targets||plan;
 end loop;
 if cardinality(targets)=0 then raise exception 'DES_QA_PROVISION_NO_ASSIGNMENTS';end if;

 select coalesce(sum(quantity),0) into used from f2_eval_private.des_excess_claims where receipt_key=v_receipt and status in ('reserved','consumed');
 select used+coalesce(sum(quantity),0) into used from f2_eval_private.des_synthetic_consumptions where receipt_key=v_receipt and kind='ordinary';
 select used+coalesce(sum(m.quantity),0) into used from f2_eval_private.des_synthetic_ordinary_sources m join f2_eval_private.des_excess_sources s on s.id=m.source_id where s.receipt_key=v_receipt and m.status='reserved';
 if required>received-used or required>bucket.physical_qty-bucket.reserved_qty then
  raise exception 'DES_QA_PROVISION_BALANCE required=% available=%',required,least(received-used,bucket.physical_qty-bucket.reserved_qty);end if;

 foreach plan in array targets loop
  -- One source per plan origin, plus one without origin when there is none or a weighing lacks it.
  select coalesce(array_agg(o->>'id' order by o->>'id'),'{}') into origins from jsonb_array_elements(coalesce(payload->'origins','[]'::jsonb)) o where o->>'assignmentId'=plan->>'id';
  if cardinality(origins)=0 or exists(select 1 from jsonb_array_elements(coalesce(payload->'captures','[]'::jsonb)) c where c->>'assignmentId'=plan->>'id' and c->>'originId' is null) then origins:=origins||array[null::text];end if;
  foreach origin in array origins loop
   v_id:=null;
   select s.id,s.origin_ref into v_id,v_origin_ref from f2_eval_private.des_excess_sources s
    where s.owner=v_owner and s.day=v_day and s.site_id=v_site and s.assignment_id=plan->>'id' and s.bucket_id=bucket.id and s.receipt_key=v_receipt and s.plan_origin_id is not distinct from origin;
   if v_id is null then v_id:=md5(concat_ws('|','des-qa-source',v_owner,v_day,v_site,plan->>'id',bucket.id,v_receipt,origin))::uuid;v_origin_ref:=v_ref;end if;
   reply:=f2_eval_private.des_qa_provision_source(v_id,v_owner,v_day,v_site,plan->>'id',v_origin_ref,origin,bucket.id,v_receipt,v_product);
   if v_category is not null then
    insert into f2_eval_private.rut_synthetic_source_categories(source_id,category) values(v_id,v_category) on conflict(source_id) do nothing;
    if (select category from f2_eval_private.rut_synthetic_source_categories where source_id=v_id) is distinct from v_category then raise exception 'DES_QA_PROVISION_CATEGORY_CONFLICT';end if;
   end if;
   report:=report||jsonb_build_object('trailer',plan->>'trailer','orderId',plan->>'orderId','lineId',plan->>'lineId','crates',(plan->>'crates')::numeric,'originId',origin,'sourceId',v_id,'replayed',reply->'replayed');
  end loop;
 end loop;

 if transient then
  if prior is null then execute format('revoke f2_eval_executor from %I granted by %I',current_user,current_user);
  else execute format('grant f2_eval_executor to %I with inherit %s, set %s',current_user,case when prior.inherit_option then 'true' else 'false' end,case when prior.set_option then 'true' else 'false' end);end if;
 end if;
 if memberships is distinct from (select coalesce(string_agg(format('%s|%s|%s|%s|%s',member,grantor,admin_option,inherit_option,set_option),';' order by member,grantor),'')
   from pg_auth_members where roleid='f2_eval_executor'::regrole) then raise exception 'DES_QA_PROVISION_MEMBERSHIP_CHANGED';end if;
 perform set_config('des.result',jsonb_build_object('day',v_day,'receipt',v_receipt,'transientRole',transient,'required',required,'available',received-used,'sources',report)::text,true);
end
$provision$;
select current_setting('des.result');
\if :apply
commit;
\else
rollback;
\endif
