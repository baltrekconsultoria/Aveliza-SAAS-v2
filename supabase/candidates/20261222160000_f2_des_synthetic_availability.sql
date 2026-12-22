-- DES-02A availability bridge: SYNTHETIC_QA ONLY. Never accepts productivo/f2 buckets.
-- Requires existing T2 inventory bucket/receipt contracts and DES-02A.2.
begin;
do $$begin
 if to_regclass('t2.inventory_buckets') is null or to_regclass('t2.inventory_receipts') is null
 or to_regprocedure('f2_eval_private.des_reserve_available_excess(uuid,date,jsonb,numeric,jsonb)') is null then raise exception 'DES_AVAILABILITY_PREREQUISITE';end if;
end$$;
create table f2_eval_private.des_excess_sources(
 id uuid primary key,owner uuid not null,day date not null,site_id uuid not null,assignment_id text not null,
 origin_ref text not null,plan_origin_id text,bucket_id uuid not null references t2.inventory_buckets(id),
 receipt_key text not null references t2.inventory_receipts(business_key),product_ref text not null,
 check(length(btrim(origin_ref))>0),check(length(btrim(assignment_id))>0));
create table f2_eval_private.des_excess_claims(
 owner uuid not null,day date not null,capture_id text not null,source_id uuid not null references f2_eval_private.des_excess_sources(id),
 bucket_id uuid not null references t2.inventory_buckets(id),receipt_key text not null references t2.inventory_receipts(business_key),
 quantity bigint not null check(quantity>0),status text not null check(status in ('reserved','released')),
 primary key(owner,day,capture_id));
create table f2_eval_private.des_excess_context(tx bigint not null,owner uuid not null,day date not null,primary key(tx,owner,day));
alter table f2_eval_private.des_excess_sources enable row level security;
alter table f2_eval_private.des_excess_claims enable row level security;
alter table f2_eval_private.des_excess_context enable row level security;
revoke all on f2_eval_private.des_excess_sources,f2_eval_private.des_excess_claims,f2_eval_private.des_excess_context from public,anon,authenticated,service_role;

create function f2_eval_private.des_synthetic_claim(p_owner uuid,p_day date,p_capture jsonb,p_quantity numeric,p_payload jsonb)
returns boolean language plpgsql volatile security definer set search_path='' as $$
declare me uuid;site uuid;k uuid;s f2_eval_private.des_excess_sources%rowtype; b t2.inventory_buckets%rowtype;receipt_qty bigint;prior f2_eval_private.des_excess_claims%rowtype;used numeric;
begin
 if p_owner is null or p_day is null or p_quantity<=0 or trunc(p_quantity)<>p_quantity or p_quantity>2147483647
 or coalesce(p_capture->>'id','')='' or coalesce(p_capture->>'excessSourceId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then return false;end if;
 me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,p_owner]) x where x is not null order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);
 if site is null or f2_eval_private.capture_site_current(p_owner) is distinct from site then return false;end if;
 -- Lock all source buckets in deterministic order, so different payload ordering cannot double-reserve.
 perform b0.id from t2.inventory_buckets b0 where b0.id in (
  select s0.bucket_id from f2_eval_private.des_excess_sources s0
   join jsonb_array_elements(coalesce(p_payload->'captures','[]'::jsonb)) c0 on c0->>'excessSourceId'=s0.id::text
   where s0.owner=p_owner and s0.day=p_day) or b0.id in (select q0.bucket_id from f2_eval_private.des_excess_claims q0 where q0.owner=p_owner and q0.day=p_day and q0.status='reserved' and f2_eval_private.annulled(p_payload,q0.capture_id)) order by b0.id for update;
 select * into s from f2_eval_private.des_excess_sources where id=(p_capture->>'excessSourceId')::uuid and owner=p_owner and day=p_day and site_id=site and assignment_id=p_capture->>'assignmentId';
 if not found or (p_capture ? 'originId' and s.plan_origin_id is distinct from p_capture->>'originId') then return false;end if;
 select * into b from t2.inventory_buckets where id=s.bucket_id for update;
 if not found or b.scope_id<>'SYNTHETIC_QA' or b.unit<>'JABAS' or b.product_ref is distinct from s.product_ref then return false;end if;
 select r.quantity into receipt_qty from t2.inventory_receipts r where r.business_key=s.receipt_key and r.bucket_id=b.id;
 if not found then return false;end if;
 select * into prior from f2_eval_private.des_excess_claims where owner=p_owner and day=p_day and capture_id=p_capture->>'id';
 if found then return prior.source_id=s.id and prior.bucket_id=b.id and prior.quantity=p_quantity and prior.status='reserved';end if;
 select coalesce(sum(quantity),0) into used from f2_eval_private.des_excess_claims where receipt_key=s.receipt_key and status='reserved';
 if used+p_quantity>receipt_qty or b.physical_qty-b.reserved_qty<p_quantity then return false;end if;
 update t2.inventory_buckets set reserved_qty=reserved_qty+p_quantity::bigint,version=version+1 where id=b.id;
 insert into f2_eval_private.des_excess_claims values(p_owner,p_day,p_capture->>'id',s.id,b.id,s.receipt_key,p_quantity::bigint,'reserved');
 return true;
end$$;
revoke all on function f2_eval_private.des_synthetic_claim(uuid,date,jsonb,numeric,jsonb) from public,anon,authenticated,service_role;
grant execute on function f2_eval_private.des_synthetic_claim(uuid,date,jsonb,numeric,jsonb) to f2_eval_executor;

-- Only synthetic source references are exposed; real inventory remains unavailable.
create function public.f2_eval_excess_sources(p_day date,p_assignment text) returns jsonb
language plpgsql volatile security definer set search_path='' as $$
declare own uuid;me uuid;site uuid;k uuid;payload jsonb;plan jsonb;
begin
 if coalesce(btrim(p_assignment),'')='' then raise exception 'DES_EXCESS_INVALID' using errcode='22023';end if;
 own:=f2_eval_private.require_scope(p_day);me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
 perform pg_advisory_xact_lock(hashtextextended(own::text,0));
 select s.payload into payload from f2_eval_private.session_current s where s.actor=own and s.day=p_day;
 if payload is null then raise exception 'DES_EXCESS_DENIED' using errcode='42501';end if;
 perform f2_eval_private.require_order_scopes(p_day,payload);
 perform 1 from f2_eval_private.day_members where actor=me and day=p_day for share;
 perform 1 from f2_eval_private.supervisor_scope where actor=me and day=p_day for share;
 if not f2_eval_private.confirm_allowed(me,p_day) then raise exception 'DES_EXCESS_DENIED' using errcode='42501';end if;
 perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
 for k in select distinct x from unnest(array[me,own]) x order by x loop perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));end loop;
 site:=f2_eval_private.capture_site_current(me);if site is null or f2_eval_private.capture_site_current(own) is distinct from site then raise exception 'DES_EXCESS_DENIED' using errcode='42501';end if;
 select p into plan from jsonb_array_elements(payload->'plans') p where p->>'id'=p_assignment;
 if plan is null or not exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=plan->>'trailer') then raise exception 'DES_EXCESS_DENIED' using errcode='42501';end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',v.id,'originRef',v.origin_ref,'originId',v.plan_origin_id,'available',v.available,'version',v.version) order by v.origin_ref,v.id) from (
  select s.id,s.origin_ref,s.plan_origin_id,b.version,least(b.physical_qty-b.reserved_qty,r.quantity-coalesce((select sum(q.quantity) from f2_eval_private.des_excess_claims q where q.receipt_key=s.receipt_key and q.status='reserved'),0)) available
  from f2_eval_private.des_excess_sources s join t2.inventory_buckets b on b.id=s.bucket_id join t2.inventory_receipts r on r.business_key=s.receipt_key and r.bucket_id=b.id
  where s.owner=own and s.day=p_day and s.site_id=site and s.assignment_id=p_assignment and b.scope_id='SYNTHETIC_QA' and b.unit='JABAS' and b.product_ref=s.product_ref
 ) v where v.available>0),'[]'::jsonb);
end$$;
revoke all on function public.f2_eval_excess_sources(date,text) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_excess_sources(date,text) to authenticated;

create function f2_eval_private.des_excess_context_begin() returns trigger language plpgsql security definer set search_path='' as $$
declare rec record;
begin
 insert into f2_eval_private.des_excess_context values(txid_current(),new.actor,new.day) on conflict do nothing;
 -- An annulled excess releases only its own reservation; later validation may still reject and roll back everything.
 for rec in select b.id,sum(q.quantity)::bigint qty from t2.inventory_buckets b join f2_eval_private.des_excess_claims q on q.bucket_id=b.id
  where q.owner=new.actor and q.day=new.day and q.status='reserved' and f2_eval_private.annulled(new.payload,q.capture_id) group by b.id order by b.id loop
  update t2.inventory_buckets set reserved_qty=reserved_qty-rec.qty,version=version+1 where id=rec.id and reserved_qty>=rec.qty and scope_id='SYNTHETIC_QA';
  if not found then raise exception 'DES_EXCESS_RELEASE_INVALID' using errcode='23514';end if;
 end loop;
 update f2_eval_private.des_excess_claims q set status='released' where q.owner=new.actor and q.day=new.day and q.status='reserved' and f2_eval_private.annulled(new.payload,q.capture_id);
 return new;
end$$;
create function f2_eval_private.des_excess_context_end() returns trigger language plpgsql security definer set search_path='' as $$
begin delete from f2_eval_private.des_excess_context where tx=txid_current() and owner=new.actor and day=new.day;return new;end$$;
create function f2_eval_private.des_origin_excess_valid(p jsonb,p_origin text,p_limit numeric) returns boolean language plpgsql volatile security definer set search_path='' as $$
declare own uuid;d date;n int;actual numeric;reserved numeric;
begin
 select count(*) into n from f2_eval_private.des_excess_context where tx=txid_current();if n<>1 then return false;end if;
 select owner,day into own,d from f2_eval_private.des_excess_context where tx=txid_current();
 select coalesce(sum((c->>'crates')::numeric),0),coalesce(sum(case when s.id is not null then q.quantity else 0 end),0) into actual,reserved
 from jsonb_array_elements(coalesce(p->'captures','[]'::jsonb)) c
 left join f2_eval_private.des_excess_claims q on q.owner=own and q.day=d and q.capture_id=c->>'id' and q.source_id::text=c->>'excessSourceId' and q.status='reserved'
 left join f2_eval_private.des_excess_sources s on s.id=q.source_id and s.plan_origin_id=p_origin
 where c->>'originId'=p_origin and not f2_eval_private.annulled(p,c->>'id');
 return actual<=p_limit+reserved;
end$$;
revoke all on function f2_eval_private.des_excess_context_begin(),f2_eval_private.des_excess_context_end(),f2_eval_private.des_origin_excess_valid(jsonb,text,numeric) from public,anon,authenticated,service_role;
grant execute on function f2_eval_private.des_origin_excess_valid(jsonb,text,numeric),f2_eval_private.des_excess_context_begin(),f2_eval_private.des_excess_context_end() to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create or replace function f2_eval_private.des_reserve_available_excess(p_owner uuid,p_day date,p_capture jsonb,p_quantity numeric,p_payload jsonb) returns boolean language sql volatile set search_path='' as $$ select f2_eval_private.des_synthetic_claim(p_owner,p_day,p_capture,p_quantity,p_payload) $$;
create trigger f2_eval_t_des_excess_context before insert or update on f2_eval_private.session_current for each row execute function f2_eval_private.des_excess_context_begin();
create trigger f2_eval_des_excess_context_end after insert or update on f2_eval_private.session_current for each row execute function f2_eval_private.des_excess_context_end();
do $patch$ declare d text;n text;begin
 d:=pg_get_functiondef('f2_eval_private.validate_origins(jsonb,jsonb)'::regprocedure);
 n:=replace(d,'if sc>(o->>''crates'')::numeric then raise exception ''EVAL_ORIGIN_LIMIT''','if sc>(o->>''crates'')::numeric and not f2_eval_private.des_origin_excess_valid(p_new,c->>''originId'',(o->>''crates'')::numeric) then raise exception ''EVAL_ORIGIN_LIMIT''');
 if n=d then raise exception 'DES_AVAILABILITY_ORIGIN_PATCH_FAILED';end if;execute n;
end $patch$;
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
