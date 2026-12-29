-- FUN-06: additional orders created by the weigher from Pesadas.
-- The order has its own identifier (never a commercial one), its customer comes from a server-verified master search and its
-- quantities are only the weighings. Each weighing appends its own line to the confirmed truck and is accredited and reserved
-- in the same transaction: without accredited availability nothing is stored. Availability is configured by a trusted setup.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if to_regprocedure('public.f2_commercial_site_scope(date)') is null or to_regprocedure('public.f2_eval_commercial_changes(date)') is null
   or to_regprocedure('public.f2_eval_accredit_qa_capture(date,text,text)') is null or to_regclass('f2_eval_private.des_qa_receipt_scopes') is null
  then raise exception 'FUN06_PREREQUISITE';end if;
end$$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;

create table f2_eval_private.fun06_customer_proofs(
 actor uuid not null,day date not null,customer_id text not null,site_id uuid not null,name text not null,expires_at timestamptz not null,
 primary key(actor,day,customer_id));
create table f2_eval_private.fun06_orders(
 id text primary key check(id ~ '^ADC-[0-9a-f]{32}$'),owner uuid not null,day date not null,site_id uuid not null,trailer text not null,
 customer_id text not null,customer_name text not null,created_by uuid not null,created_at timestamptz not null default clock_timestamp());
create table f2_eval_private.fun06_captures(
 owner uuid not null,request_id uuid not null,day date not null,actor uuid not null,order_id text not null references f2_eval_private.fun06_orders(id),
 line_id text not null,capture_id text not null,product text not null,bird text,input jsonb not null,result jsonb not null,
 created_at timestamptz not null default clock_timestamp(),primary key(owner,request_id),unique(order_id,line_id));
-- Explicit accredited availability for additional orders of a day and site. Never derived from commercial relations.
create table f2_eval_private.fun06_availability(
 day date not null,site_id uuid not null,product text not null check(btrim(product)<>''),bucket_id uuid not null,
 receipt_key text not null,product_ref text not null,category text not null,active boolean not null default true,
 primary key(day,site_id,product,receipt_key));
-- Marks, only inside the writing transaction, what this function is appending.
create table f2_eval_private.fun06_context(tx bigint not null,plan_id text not null,primary key(tx,plan_id));
do $$declare t text;begin foreach t in array array['fun06_customer_proofs','fun06_orders','fun06_captures','fun06_availability','fun06_context'] loop
 execute format('alter table f2_eval_private.%I enable row level security',t);
 execute format('revoke all on f2_eval_private.%I from public,anon,authenticated,service_role',t);
end loop;end$$;
grant select,insert,update on f2_eval_private.fun06_availability to postgres;
grant select on f2_eval_private.fun06_orders,f2_eval_private.fun06_captures to postgres;

create function f2_eval_private.fun06_appending(p_plan text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from f2_eval_private.fun06_context c where c.tx=txid_current() and c.plan_id=p_plan)$$;
create function f2_eval_private.fun06_order_allowed(p_day date,p_order text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
begin
 if me is null or coalesce(p_order,'') !~ '^ADC-' then return false;end if;
 return exists(select 1 from f2_eval_private.fun06_orders o where o.id=p_order and o.day=p_day and o.site_id=f2_eval_private.des_read_site(me));
end$$;

create function public.f2_eval_attest_customers(p_actor uuid,p_day date,p_site uuid,p_customers jsonb) returns void
language plpgsql volatile security definer set search_path='' as $$
declare c jsonb;
begin
 if p_actor is null or p_day is null or p_site is null or jsonb_typeof(p_customers) is distinct from 'array' or jsonb_array_length(p_customers)>20 then raise exception 'FUN06_INVALID' using errcode='22023';end if;
 for c in select x from jsonb_array_elements(p_customers) x loop
  if coalesce(c->>'id','') !~ '^[1-9][0-9]{0,9}$' or length(btrim(coalesce(c->>'name',''))) not between 1 and 200 then raise exception 'FUN06_INVALID' using errcode='22023';end if;
  insert into f2_eval_private.fun06_customer_proofs(actor,day,customer_id,site_id,name,expires_at)
   values(p_actor,p_day,c->>'id',p_site,btrim(c->>'name'),clock_timestamp()+interval '30 minutes')
   on conflict(actor,day,customer_id) do update set site_id=excluded.site_id,name=excluded.name,expires_at=excluded.expires_at;
 end loop;
end$$;

create function public.f2_eval_additional_weighing(p_day date,p_expected bigint,p_request uuid,p_input jsonb) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;k uuid;payload jsonb;rev bigint;prior f2_eval_private.fun06_captures%rowtype;
 ord f2_eval_private.fun06_orders%rowtype;av f2_eval_private.fun06_availability%rowtype;
 truck text:=p_input->>'trailer';v_product text:=btrim(coalesce(p_input->>'product',''));v_bird text:=nullif(btrim(coalesce(p_input->>'bird','')),'');
 v_crate text:=p_input->>'crate';qty integer;tare numeric;gross numeric;v_order text;v_line text;v_plan text;v_capture text;customer text;
 plan jsonb;cap jsonb;accredited jsonb;last_error text;reply jsonb;n integer;
begin
 if p_day is null or p_expected is null or p_expected<0 or p_request is null or jsonb_typeof(p_input) is distinct from 'object'
   or pg_column_size(p_input)>4096 or coalesce(btrim(truck),'')='' or length(v_product) not between 1 and 120 or length(coalesce(v_bird,''))>20
   or coalesce(v_crate,'') !~ '^[A-Z]{1,6}$' or coalesce(p_input->>'crates','') !~ '^[1-9][0-9]{0,2}$'
   or jsonb_typeof(p_input->'gross') is distinct from 'number' or jsonb_typeof(p_input->'tarePerCrate') is distinct from 'number'
   or length(coalesce(p_input->>'scaleId','')) not between 1 and 40 or length(coalesce(p_input->>'capturedAt','')) not between 10 and 40 then
  raise exception 'FUN06_INVALID' using errcode='22023';end if;
 qty:=(p_input->>'crates')::integer;tare:=(p_input->>'tarePerCrate')::numeric;gross:=(p_input->>'gross')::numeric;
 if tare<0 or gross<=qty*tare or gross>100000 then raise exception 'FUN06_INVALID' using errcode='22023';end if;
 own:=f2_eval_private.require_scope(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(own::text,0));perform f2_eval_private.require_scope(p_day);
 select s.revision,s.payload into rev,payload from f2_eval_private.session_current s where s.actor=own and s.day=p_day for update;
 if not found then raise exception 'FUN06_DENIED' using errcode='42501';end if;
 perform 1 from f2_eval_private.day_members m where m.actor=me and m.day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope s where s.actor=me and s.day=p_day for share;
 if not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'FUN06_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,own]) x where x is not null order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);
 if site is null or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'FUN06_DENIED' using errcode='42501';end if;
 select * into prior from f2_eval_private.fun06_captures c where c.owner=own and c.request_id=p_request;
 if found then
  if prior.day<>p_day or prior.actor<>me or prior.input<>p_input then raise exception 'FUN06_REQUEST_CONFLICT' using errcode='23505';end if;
  return prior.result||jsonb_build_object('replayed',true);
 end if;
 if rev<>p_expected then raise exception 'EVAL_REVISION_CONFLICT' using errcode='PT409';end if;
 if not exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=truck)
   or exists(select 1 from jsonb_array_elements(coalesce(payload->'loadClosures','[]'::jsonb)) l where l->>'trailer'=truck)
   or exists(select 1 from jsonb_array_elements(coalesce(payload->'exitAuthorizations','[]'::jsonb)) e where e->>'trailer'=truck) then
  raise exception 'FUN06_TRUCK_NOT_OPEN' using errcode='23514';end if;
 if nullif(p_input->>'orderId','') is not null then
  select * into ord from f2_eval_private.fun06_orders o where o.id=p_input->>'orderId' and o.owner=own and o.day=p_day and o.site_id=site and o.trailer=truck for update;
  if not found then raise exception 'FUN06_ORDER_UNKNOWN' using errcode='23514';end if;
 else
  select name into customer from f2_eval_private.fun06_customer_proofs q where q.actor=me and q.day=p_day and q.customer_id=p_input->>'customerId' and q.site_id=site and q.expires_at>clock_timestamp();
  if not found then raise exception 'FUN06_CUSTOMER_UNVERIFIED' using errcode='23514';end if;
  insert into f2_eval_private.fun06_orders(id,owner,day,site_id,trailer,customer_id,customer_name,created_by)
   values('ADC-'||replace(p_request::text,'-',''),own,p_day,site,truck,p_input->>'customerId',customer,me) returning * into ord;
 end if;
 if not exists(select 1 from f2_eval_private.fun06_availability a where a.day=p_day and a.site_id=site and a.product=v_product and a.active) then
  raise exception 'FUN06_NO_AVAILABILITY' using errcode='23514';end if;
 select count(*)+1 into n from f2_eval_private.fun06_captures c where c.order_id=ord.id;
 v_order:=ord.id;v_line:=ord.id||':'||n;v_plan:='adc-'||replace(p_request::text,'-','');v_capture:=p_request::text;
 insert into f2_eval_private.fun06_context values(txid_current(),v_plan);
 insert into f2_eval_private.order_limits(actor,day,order_id,line_id,quantity,male,female,general,general_crates,male_crates,female_crates,crate_limit,expires_at)
  values(me,p_day,v_order,v_line,qty,0,0,qty,qty,0,0,qty,clock_timestamp()+interval '10 minutes');
 select coalesce(max(coalesce((p->>'position')::integer,i::integer)),0)+1 into n from jsonb_array_elements(coalesce(payload->'plans','[]'::jsonb)) with ordinality x(p,i);
 plan:=jsonb_build_object('id',v_plan,'orderId',v_order,'lineId',v_line,'trailer',truck,'crate',v_crate,'crates',qty,'male',null,'female',null,'position',n);
 cap:=jsonb_build_object('id',v_capture,'assignmentId',v_plan,'orderId',v_order,'lineId',v_line,
  'assignmentLabel','Pedido adicional · '||v_product||coalesce(' · '||v_bird,''),'customer',ord.customer_name,'trailer',truck,
  'crate',v_crate,'crates',qty,'tarePerCrate',tare,'gross',gross,'net',gross-qty*tare,'scaleId',p_input->>'scaleId','capturedAt',p_input->>'capturedAt','source','simulator');
 -- Two revisions, as in any weighing: the assignment exists before its capture (tickets require that order).
 payload:=jsonb_set(payload,'{plans}',coalesce(payload->'plans','[]'::jsonb)||plan);
 perform public.f2_eval_session_save(p_day,p_expected,md5(p_request::text||':assignment')::uuid,payload);
 perform public.f2_eval_session_save(p_day,p_expected+1,p_request,jsonb_set(payload,'{captures}',coalesce(payload->'captures','[]'::jsonb)||cap));
 -- Accredit and reserve against the first configured receipt with balance. Any failure undoes the whole weighing.
 for av in select * from f2_eval_private.fun06_availability a where a.day=p_day and a.site_id=site and a.product=v_product and a.active order by a.receipt_key loop
  begin
   insert into f2_eval_private.des_qa_receipt_scopes(owner,day,site_id,order_id,line_id,bucket_id,receipt_key,product_ref,category)
    values(own,p_day,site,v_order,v_line,av.bucket_id,av.receipt_key,av.product_ref,av.category) on conflict do nothing;
   accredited:=public.f2_eval_accredit_qa_capture(p_day,v_capture,av.receipt_key);
   exit;
  exception when others then last_error:=sqlerrm;accredited:=null;
  end;
 end loop;
 if accredited is null then raise exception 'FUN06_NO_AVAILABILITY' using errcode='23514',detail=coalesce(last_error,'');end if;
 delete from f2_eval_private.fun06_context c where c.tx=txid_current();
 select s.revision into rev from f2_eval_private.session_current s where s.actor=own and s.day=p_day;
 reply:=jsonb_build_object('mode','evaluation','revision',rev,'replayed',false,'orderId',v_order,'lineId',v_line,'captureId',v_capture,'receipt',accredited->>'receipt');
 insert into f2_eval_private.fun06_captures(owner,request_id,day,actor,order_id,line_id,capture_id,product,bird,input,result)
  values(own,p_request,p_day,me,v_order,v_line,v_capture,v_product,v_bird,p_input,reply);
 return reply;
end$$;

create function public.f2_eval_additional_orders(p_day date) returns jsonb language plpgsql volatile security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;orders jsonb;products jsonb;
begin
 own:=f2_eval_private.require_scope(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 site:=f2_eval_private.des_read_site(me);
 if site is null or f2_eval_private.des_read_site(own) is distinct from site then raise exception 'FUN06_DENIED' using errcode='42501';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',o.id,'trailer',o.trailer,'customerId',o.customer_id,'customerName',o.customer_name,'createdAt',o.created_at,
   'lines',(select coalesce(jsonb_agg(jsonb_build_object('lineId',c.line_id,'product',c.product,'bird',c.bird) order by c.created_at),'[]'::jsonb) from f2_eval_private.fun06_captures c where c.order_id=o.id))
   order by o.created_at),'[]'::jsonb) into orders from f2_eval_private.fun06_orders o where o.owner=own and o.day=p_day and o.site_id=site;
 select coalesce(jsonb_agg(distinct a.product),'[]'::jsonb) into products from f2_eval_private.fun06_availability a where a.day=p_day and a.site_id=site and a.active;
 return jsonb_build_object('day',p_day,'orders',orders,'availableProducts',products);
end$$;

revoke all on function f2_eval_private.fun06_appending(text),f2_eval_private.fun06_order_allowed(date,text) from public,anon,authenticated,service_role;
revoke all on function public.f2_eval_attest_customers(uuid,date,uuid,jsonb),public.f2_eval_additional_weighing(date,bigint,uuid,jsonb),public.f2_eval_additional_orders(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_attest_customers(uuid,date,uuid,jsonb) to service_role;
grant execute on function public.f2_eval_additional_weighing(date,bigint,uuid,jsonb),public.f2_eval_additional_orders(date) to authenticated;

-- An additional order only grows through its own function: nothing with its identifier can be added or changed by a save.
create function f2_eval_private.fun06_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare prior jsonb;x jsonb;
begin
 select s.payload into prior from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 prior:=coalesce(prior,'{}'::jsonb);
 for x in select p from jsonb_array_elements(coalesce(new.payload->'plans','[]'::jsonb)) p where p->>'orderId' like 'ADC-%'
   and not exists(select 1 from jsonb_array_elements(coalesce(prior->'plans','[]'::jsonb)) o where o=p) loop
  if not f2_eval_private.fun06_appending(x->>'id') then raise exception 'FUN06_ADDITIONAL_ONLY' using errcode='23514';end if;
 end loop;
 for x in select c from jsonb_array_elements(coalesce(new.payload->'captures','[]'::jsonb)) c where c->>'orderId' like 'ADC-%'
   and not exists(select 1 from jsonb_array_elements(coalesce(prior->'captures','[]'::jsonb)) o where o=c) loop
  if not f2_eval_private.fun06_appending(x->>'assignmentId') then raise exception 'FUN06_ADDITIONAL_ONLY' using errcode='23514';end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.fun06_guard() from public,anon,authenticated,service_role;
create trigger f2_eval_fun06_guard before insert or update on f2_eval_private.session_current for each row execute function f2_eval_private.fun06_guard();
-- Minimal additions to the existing guards. Each previous definition is kept for the rollback.
create table f2_eval_private.fun06_saved_definitions(name text primary key,definition text not null);
alter table f2_eval_private.fun06_saved_definitions enable row level security;
revoke all on f2_eval_private.fun06_saved_definitions from public,anon,authenticated,service_role;
do $patch$
declare spec record;d text;n text;
begin
 for spec in select * from (values
  ('f2_eval_private.require_order_scopes(date,jsonb)','if public.p07_verified_order_scope_v1(p_day,order_id) is distinct from true and ','if f2_eval_private.fun06_order_allowed(p_day,order_id) is not true and public.p07_verified_order_scope_v1(p_day,order_id) is distinct from true and '),
  ('f2_eval_private.des_require_orders_readonly(date,jsonb)','if public.p07_verified_order_scope_v1(p_day,order_id) is distinct from true and ','if f2_eval_private.fun06_order_allowed(p_day,order_id) is not true and public.p07_verified_order_scope_v1(p_day,order_id) is distinct from true and '),
  ('f2_eval_private.fun03_planning_guard()','  order_id:=p->>''orderId'';'||chr(10),'  order_id:=p->>''orderId'';'||chr(10)||'  if f2_eval_private.fun06_order_allowed(new.day,order_id) then continue;end if;'||chr(10)),
  ('f2_eval_private.truck_confirmation_trigger()','from jsonb_array_elements(new.payload->''plans'') with ordinality x(p,i) where p->>''trailer''=truck)','from jsonb_array_elements(new.payload->''plans'') with ordinality x(p,i) where p->>''trailer''=truck and not f2_eval_private.fun06_appending(p->>''id''))'),
  ('f2_eval_private.truck_confirmation_trigger()','from jsonb_array_elements(old_payload->''plans'') with ordinality x(p,i) where p->>''trailer''=truck)','from jsonb_array_elements(old_payload->''plans'') with ordinality x(p,i) where p->>''trailer''=truck and not f2_eval_private.fun06_appending(p->>''id''))')
 ) v(signature,old_text,new_text) loop
  d:=replace(pg_get_functiondef(spec.signature::regprocedure),chr(13),'');
  n:=replace(d,spec.old_text,spec.new_text);
  if n=d then raise exception 'FUN06_PATCH_DRIFT %',spec.signature;end if;
  insert into f2_eval_private.fun06_saved_definitions values(spec.signature,pg_get_functiondef(spec.signature::regprocedure)) on conflict do nothing;
  execute n;
 end loop;
end $patch$;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
notify pgrst, 'reload schema';
commit;
