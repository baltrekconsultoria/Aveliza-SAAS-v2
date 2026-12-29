-- AVZ-ENTREGA-03: configures (or closes) the synthetic QA day: scopes, ticket module, T2 truck and driver, driver
-- link and one synthetic receipt. One transaction; reads :args (JSON). Idempotent; it never deletes and never creates
-- accounts. A conflicting existing row aborts everything. Synthetic inventory only (scope SYNTHETIC_QA).
begin;
set local lock_timeout='5s';set local statement_timeout='30s';
select set_config('des.args',:'args',true) is not null as ready;
do $setup$
declare
 a jsonb:=current_setting('des.args')::jsonb; mode text:=a->>'mode'; c jsonb:=a->'config';
 v_day date:=(c->>'day')::date; v_until timestamptz:=(c->>'expiresAt')::timestamptz; v_site uuid:=(c->>'siteId')::uuid;
 ids jsonb:='{}'; k text; v text; n int; u uuid; done jsonb:='[]'; warn jsonb:='[]';
 op uuid; sup uuid; drv uuid; adm uuid; veh uuid; chofer uuid; bucket uuid; r record; prior record; transient boolean:=false;
 v_line jsonb; v_key text:=c->'receipt'->>'key'; v_product text:=c->'receipt'->>'product'; v_crates int:=(c->'receipt'->>'crates')::int;
 tables text[]:=array['actor_scope','supervisor_scope','day_members','des_exit_scope','des_ticket_modules'];
begin
 if mode not in ('apply','close') or v_day is null or v_site is null then raise exception 'QA_SETUP_ARGUMENTS';end if;
 if mode='apply' and (v_until is null or v_until<=clock_timestamp() or v_until>clock_timestamp()+interval '72 hours') then raise exception 'QA_SETUP_EXPIRY must be within the next 72 hours';end if;
 if to_regclass('f2_eval_private.des_exit_scope') is null or to_regclass('public.f2_rut_driver_links') is null then raise exception 'QA_SETUP_NOT_INSTALLED';end if;
 -- Accounts by uuid or e-mail; they must already exist.
 foreach k in array array['operator','supervisor','driverAccount','admin'] loop
  v:=btrim(c->>k);
  if coalesce(v,'')='' then raise exception 'QA_SETUP_ACCOUNT_MISSING %',k;end if;
  if v like '%@%' then select count(*) into n from auth.users where lower(email)=lower(v);
   select id into u from auth.users where lower(email)=lower(v) limit 1;
  else u:=v::uuid;n:=1;end if;
  if n<>1 or not exists(select 1 from public.profiles p where p.id=u) then raise exception 'QA_SETUP_ACCOUNT_UNKNOWN %',k;end if;
  ids:=ids||jsonb_build_object(k,u);
 end loop;
 op:=ids->>'operator';sup:=ids->>'supervisor';drv:=ids->>'driverAccount';adm:=ids->>'admin';
 if op=drv or sup=drv or op=sup then raise exception 'QA_SETUP_ACCOUNTS_MUST_DIFFER';end if;
 veh:=(c->'vehicle'->>'id')::uuid;chofer:=(c->'driver'->>'id')::uuid;

 select bool_or(not has_table_privilege(current_user,'f2_eval_private.'||t,p)) into transient from unnest(tables) t, unnest(array['select','insert','update']) p;
 if transient then
  if coalesce((a->>'transientRole')::boolean,false) is not true then raise exception 'QA_SETUP_NEEDS_TRANSIENT_ROLE';end if;
  select inherit_option,set_option into prior from pg_auth_members where roleid='f2_eval_executor'::regrole and member=current_user::regrole and grantor=current_user::regrole;
  execute format('grant f2_eval_executor to %I with inherit true, set false',current_user);
 end if;
 -- The link table stamps and checks its author.
 perform set_config('request.jwt.claims',jsonb_build_object('sub',adm)::text,true);
 if not public.is_admin() then raise exception 'QA_SETUP_ADMIN_REQUIRED';end if;

 if mode='close' then
  update f2_eval_private.actor_scope set revoked_at=clock_timestamp() where day=v_day and actor in (op,sup) and revoked_at is null;get diagnostics n=row_count;done:=done||jsonb_build_object('item','actor_scope','status','revoked','rows',n);
  update f2_eval_private.supervisor_scope set revoked_at=clock_timestamp() where day=v_day and actor=sup and revoked_at is null;get diagnostics n=row_count;done:=done||jsonb_build_object('item','supervisor_scope','status','revoked','rows',n);
  update f2_eval_private.day_members set revoked_at=clock_timestamp() where day=v_day and actor in (op,sup) and revoked_at is null;get diagnostics n=row_count;done:=done||jsonb_build_object('item','day_members','status','revoked','rows',n);
  update f2_eval_private.des_exit_scope set revoked_at=clock_timestamp() where day=v_day and actor=op and revoked_at is null;get diagnostics n=row_count;done:=done||jsonb_build_object('item','des_exit_scope','status','revoked','rows',n);
  update public.f2_rut_driver_links set revoked_at=clock_timestamp(),revoked_by=adm where profile_id=drv and driver_id=chofer and revoked_at is null;get diagnostics n=row_count;done:=done||jsonb_build_object('item','driver_link','status','revoked','rows',n);
  update f2_eval_private.des_ticket_modules set active=false where site_id=v_site and module_code=c->'ticket'->>'moduleCode' and active;get diagnostics n=row_count;done:=done||jsonb_build_object('item','ticket_module','status','deactivated','rows',n);
  update public.f2_vehicle_sites set available=false where vehicle_id=veh and site_id=v_site and available;
  update public.f2_driver_sites set available=false where driver_id=chofer and site_id=v_site and available;
  warn:=warn||to_jsonb('El rol del perfil del chofer y los datos sintéticos registrados se conservan.'::text);
 else
  if not exists(select 1 from public.sites where id=v_site and is_active) then raise exception 'QA_SETUP_SITE_INACTIVE';end if;
  foreach u in array array[op,sup] loop
   if f2_eval_private.capture_site_current(u) is distinct from v_site then raise exception 'QA_SETUP_ACCOUNT_SITE %',case when u=op then 'operator' else 'supervisor' end;end if;
  end loop;
  -- Accounts: only the driver profile changes, and only from no role.
  if exists(select 1 from public.profiles where id in (op,sup,adm) and not is_active) then raise exception 'QA_SETUP_ACCOUNT_INACTIVE';end if;
  if exists(select 1 from public.profiles where id in (op,sup) and role::text='driver') then raise exception 'QA_SETUP_OPERATOR_IS_DRIVER';end if;
  select role::text as role,is_active into r from public.profiles where id=drv for update;
  if r.role is not null and r.role<>'driver' then raise exception 'QA_SETUP_DRIVER_ROLE_IN_USE %',r.role;end if;
  if r.role is distinct from 'driver' or not r.is_active then update public.profiles set role='driver',is_active=true where id=drv;done:=done||'{"item":"driver_profile","status":"role_set"}'::jsonb;
  else done:=done||'{"item":"driver_profile","status":"exists"}'::jsonb;end if;

  foreach u in array array[op,sup] loop
   insert into f2_eval_private.actor_scope(actor,day,expires_at) values(u,v_day,v_until) on conflict(actor,day) do update set expires_at=excluded.expires_at,revoked_at=null;
  end loop;
  insert into f2_eval_private.supervisor_scope(actor,day,expires_at) values(sup,v_day,v_until) on conflict(actor,day) do update set expires_at=excluded.expires_at,revoked_at=null;
  insert into f2_eval_private.des_exit_scope(actor,day,expires_at) values(op,v_day,v_until) on conflict(actor,day) do update set expires_at=excluded.expires_at,revoked_at=null;
  for r in select * from (values(op,'operador'),(sup,'supervisor')) x(actor,level) loop
   if exists(select 1 from f2_eval_private.day_members m where m.day=v_day and m.actor=r.actor and (m.owner<>op or m.level<>r.level)) then raise exception 'QA_SETUP_MEMBER_CONFLICT %',r.level;end if;
   insert into f2_eval_private.day_members(day,actor,owner,level,expires_at) values(v_day,r.actor,op,r.level,v_until) on conflict(day,actor) do update set expires_at=excluded.expires_at,revoked_at=null;
  end loop;
  done:=done||jsonb_build_object('item','day_scopes','status','set','until',v_until);
  select count(*) into n from f2_eval_private.day_members where day=v_day and revoked_at is null and expires_at>clock_timestamp() and actor not in (op,sup);
  if n>0 then warn:=warn||to_jsonb(n||' otro(s) miembro(s) vigente(s) en la jornada; no se tocaron.');end if;

  if exists(select 1 from f2_eval_private.des_ticket_modules where (site_id=v_site and module_code=c->'ticket'->>'moduleCode' and site_code<>c->'ticket'->>'siteCode')
     or (site_code=c->'ticket'->>'siteCode' and module_code=c->'ticket'->>'moduleCode' and site_id<>v_site)) then raise exception 'QA_SETUP_MODULE_CONFLICT';end if;
  insert into f2_eval_private.des_ticket_modules values(v_site,c->'ticket'->>'siteCode',c->'ticket'->>'moduleCode',true) on conflict(site_id,module_code) do update set active=true;
  done:=done||jsonb_build_object('item','ticket_module','status','active','code',(c->'ticket'->>'siteCode')||'-'||(c->'ticket'->>'moduleCode'));

  if exists(select 1 from public.f2_vehicles where upper(btrim(plate))=upper(btrim(c->'vehicle'->>'plate')) and id<>veh) then raise exception 'QA_SETUP_PLATE_IN_USE';end if;
  insert into public.f2_vehicles(id,plate,capacity_crates,status) values(veh,c->'vehicle'->>'plate',(c->'vehicle'->>'capacity')::int,'active') on conflict(id) do nothing;
  if not exists(select 1 from public.f2_vehicles where id=veh and plate=c->'vehicle'->>'plate' and status='active') then raise exception 'QA_SETUP_VEHICLE_CONFLICT';end if;
  insert into public.f2_vehicle_sites values(veh,v_site,true) on conflict(vehicle_id,site_id) do update set available=true;
  insert into public.f2_drivers(id,full_name,status) values(chofer,c->'driver'->>'name','active') on conflict(id) do nothing;
  if not exists(select 1 from public.f2_drivers where id=chofer and full_name=c->'driver'->>'name' and status='active') then raise exception 'QA_SETUP_DRIVER_CONFLICT';end if;
  insert into public.f2_driver_sites values(chofer,v_site,true) on conflict(driver_id,site_id) do update set available=true;
  done:=done||jsonb_build_object('item','truck_and_driver','status','available');

  if exists(select 1 from public.f2_rut_driver_links where revoked_at is null and (profile_id=drv)<>(driver_id=chofer) and (profile_id=drv or driver_id=chofer)) then raise exception 'QA_SETUP_LINK_CONFLICT';end if;
  if exists(select 1 from public.f2_rut_driver_links where revoked_at is null and profile_id=drv and driver_id=chofer) then done:=done||'{"item":"driver_link","status":"exists"}'::jsonb;
  else insert into public.f2_rut_driver_links(profile_id,driver_id) values(drv,chofer);done:=done||'{"item":"driver_link","status":"created"}'::jsonb;end if;

  -- Synthetic receipt: the same rows the synthetic fixture uses; never another scope.
  if coalesce(v_key,'')='' or coalesce(v_product,'')='' or v_crates is null or v_crates not between 1 and 1000 then raise exception 'QA_SETUP_RECEIPT_ARGUMENTS';end if;
  select b.id,b.scope_id,b.product_ref,b.unit,b.physical_qty-b.reserved_qty as free into r from t2.inventory_receipts x join t2.inventory_buckets b on b.id=x.bucket_id where x.business_key=v_key;
  if found then
   if r.scope_id<>'SYNTHETIC_QA' or r.unit<>'JABAS' or r.product_ref<>v_product then raise exception 'QA_SETUP_RECEIPT_CONFLICT';end if;
   bucket:=r.id;done:=done||jsonb_build_object('item','receipt','status','exists','bucketId',bucket,'free',r.free);
  else
   bucket:=md5('des-qa-bucket|'||v_key)::uuid;
   insert into t2.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit,physical_qty,reserved_qty) values(bucket,'SYNTHETIC_QA','QA','STOCK',v_key,v_product,'JABAS',v_crates,0);
   insert into t2.inventory_arrivals(arrival_ref,bucket_id,lot_ref,created_by) values(v_key||':arrival',bucket,v_key,op);
   insert into t2.inventory_receipts(business_key,arrival_ref,bucket_id,quantity,received_by,request_key) values(v_key,v_key||':arrival',bucket,v_crates,op,md5('des-qa-receipt|'||v_key)::uuid);
   done:=done||jsonb_build_object('item','receipt','status','created','bucketId',bucket,'free',v_crates);
  end if;
  -- Explicit, preapproved synthetic receipt-to-order/line/category/origin scope. Never inferred from the order.
  if c->'receipt' ? 'authorizedLines' then
   if to_regclass('f2_eval_private.des_qa_receipt_scopes') is null or jsonb_typeof(c->'receipt'->'authorizedLines')<>'array' then raise exception 'QA_SETUP_RECEIPT_SCOPES_REQUIRED';end if;
   for v_line in select value from jsonb_array_elements(c->'receipt'->'authorizedLines') loop
    if coalesce(btrim(v_line->>'orderId'),'')='' or coalesce(btrim(v_line->>'lineId'),'')='' or coalesce(btrim(v_line->>'category'),'')='' then raise exception 'QA_SETUP_RECEIPT_SCOPE_INVALID';end if;
    insert into f2_eval_private.des_qa_receipt_scopes(owner,day,site_id,order_id,line_id,bucket_id,receipt_key,product_ref,category,origin_row_id)
     values(op,v_day,v_site,v_line->>'orderId',v_line->>'lineId',bucket,v_key,v_product,v_line->>'category',coalesce(v_line->>'originRowId','')) on conflict do nothing;
    if not exists(select 1 from f2_eval_private.des_qa_receipt_scopes a where a.owner=op and a.day=v_day and a.site_id=v_site and a.order_id=v_line->>'orderId' and a.line_id=v_line->>'lineId' and a.bucket_id=bucket and a.receipt_key=v_key and a.product_ref=v_product and a.category=v_line->>'category' and a.origin_row_id=coalesce(v_line->>'originRowId','') and a.active) then raise exception 'QA_SETUP_RECEIPT_SCOPE_CONFLICT';end if;
   end loop;
   done:=done||jsonb_build_object('item','receipt_scopes','status','configured','count',jsonb_array_length(c->'receipt'->'authorizedLines'));
  end if;
 end if;

 if transient then
  if prior is null then execute format('revoke f2_eval_executor from %I granted by %I',current_user,current_user);
  else execute format('grant f2_eval_executor to %I with inherit %s, set %s',current_user,case when prior.inherit_option then 'true' else 'false' end,case when prior.set_option then 'true' else 'false' end);end if;
 end if;
 perform set_config('des.result',jsonb_build_object('day',v_day,'mode',mode,'transientRole',coalesce(transient,false),'items',done,'warnings',warn)::text,true);
end
$setup$;
select current_setting('des.result');
\if :apply
commit;
\else
rollback;
\endif
