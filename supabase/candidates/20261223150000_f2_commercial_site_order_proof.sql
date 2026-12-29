-- FUN-03: automatically attest a successfully verified site-scoped SharePoint order.
-- This is an expiring server-created verification, not an administrative per-order grant.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if to_regprocedure('public.f2_commercial_site_scope(date)') is null or to_regprocedure('public.p07_verified_order_scope_v1(date,text)') is null then raise exception 'FUN03_PROOF_PREREQUISITE';end if;
end$$;
grant create on schema public to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create table f2_eval_private.fun03_site_order_proofs(
 actor uuid not null,day date not null,order_id text not null,site_id uuid not null,zone text not null,
 snapshot jsonb not null,verified_at timestamptz not null,expires_at timestamptz not null,primary key(actor,day,order_id)
);
alter table f2_eval_private.fun03_site_order_proofs enable row level security;
revoke all on f2_eval_private.fun03_site_order_proofs from public,anon,authenticated,service_role;
grant select on f2_eval_private.fun03_site_order_proofs to postgres;
create function f2_eval_private.fun03_site_order_allowed(p_day date,p_order text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;site uuid;
begin
 if me is null or p_day is null or coalesce(p_order,'') !~ '^[1-9][0-9]{0,9}$' or persist07_sales_api.can_read_verified_orders() is not true then return false;end if;
 site:=f2_eval_private.capture_site_current(me);if site is null then return false;end if;
 return exists(select 1 from f2_eval_private.fun03_site_order_proofs a join public.site_commercial_zones z on z.zone_value=a.zone and z.site_id=a.site_id
  where a.actor=me and a.day=p_day and a.order_id=p_order and a.site_id=site and a.expires_at>statement_timestamp());
end$$;
revoke all on function f2_eval_private.fun03_site_order_allowed(date,text) from public,anon,authenticated,service_role;
-- Lets the delivery-zone read accept an order the server has just verified for the caller's own site.
create function public.f2_eval_site_order_readable(p_day date,p_order text) returns boolean
language sql stable security definer set search_path='' as $$select f2_eval_private.fun03_site_order_allowed(p_day,p_order)$$;
revoke all on function public.f2_eval_site_order_readable(date,text) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_site_order_readable(date,text) to authenticated;
create function public.f2_eval_attest_site_order(p_actor uuid,p_day date,p_order text,p_site uuid,p_zone text,p_snapshot jsonb) returns void
language plpgsql volatile security definer set search_path='' as $$
begin
 if p_actor is null or p_day is null or p_site is null or coalesce(p_order,'') !~ '^[1-9][0-9]{0,9}$' or coalesce(p_zone,'')='' or p_zone<>upper(btrim(p_zone)) or length(p_zone)>40 or jsonb_typeof(p_snapshot) is distinct from 'object' or p_snapshot->>'id' is distinct from p_order or p_snapshot->>'deliveryDate' is distinct from p_day::text or jsonb_typeof(p_snapshot->'lines') is distinct from 'array' or jsonb_array_length(p_snapshot->'lines') not between 1 and 20 or pg_column_size(p_snapshot)>65536 then raise exception 'FUN03_PROOF_INVALID' using errcode='22023';end if;
 insert into f2_eval_private.fun03_site_order_proofs(actor,day,order_id,site_id,zone,snapshot,verified_at,expires_at)
 values(p_actor,p_day,p_order,p_site,p_zone,p_snapshot,clock_timestamp(),clock_timestamp()+interval '10 minutes')
 on conflict(actor,day,order_id) do update set site_id=excluded.site_id,zone=excluded.zone,snapshot=excluded.snapshot,verified_at=excluded.verified_at,expires_at=excluded.expires_at;
end$$;
revoke all on function public.f2_eval_attest_site_order(uuid,date,text,uuid,text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_attest_site_order(uuid,date,text,uuid,text,jsonb) to service_role;
-- A confirmed plan keeps the commercial reference observed at confirmation. Never overwrites prior evidence.
create table f2_eval_private.fun03_confirmed_commercial(
 owner uuid not null,day date not null,assignment_id text not null,order_id text not null,site_id uuid not null,
 snapshot jsonb not null,verified_at timestamptz not null,confirmed_at timestamptz not null,primary key(owner,day,assignment_id)
);
alter table f2_eval_private.fun03_confirmed_commercial enable row level security;
revoke all on f2_eval_private.fun03_confirmed_commercial from public,anon,authenticated,service_role;
grant select on f2_eval_private.fun03_confirmed_commercial to postgres;
create function f2_eval_private.fun03_confirmed_snapshot() returns trigger language plpgsql security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;site uuid;p jsonb;prior jsonb;
begin
 if me is null then return new;end if;
 prior:=case when tg_op='UPDATE' then old.payload else '{}'::jsonb end;
 site:=f2_eval_private.des_read_site(me);
 if site is null or f2_eval_private.des_read_site(new.actor) is distinct from site then return new;end if;
 for p in select x from jsonb_array_elements(coalesce(new.payload->'plans','[]'::jsonb)) x where exists(select 1 from f2_eval_private.confirmed_trucks(new.payload) t where t=x->>'trailer') and not exists(select 1 from f2_eval_private.confirmed_trucks(prior) t where t=x->>'trailer') loop
  if f2_eval_private.fun03_site_order_allowed(new.day,p->>'orderId') then
   insert into f2_eval_private.fun03_confirmed_commercial(owner,day,assignment_id,order_id,site_id,snapshot,verified_at,confirmed_at)
    select new.actor,new.day,p->>'id',p->>'orderId',site,a.snapshot,a.verified_at,clock_timestamp() from f2_eval_private.fun03_site_order_proofs a
    where a.actor=me and a.day=new.day and a.order_id=p->>'orderId' and a.site_id=site and a.expires_at>statement_timestamp()
    on conflict(owner,day,assignment_id) do nothing;
  end if;
 end loop;return new;
end$$;
revoke all on function f2_eval_private.fun03_confirmed_snapshot() from public,anon,authenticated,service_role;
create trigger f2_eval_fun03_confirmed_snapshot after insert or update on f2_eval_private.session_current for each row execute function f2_eval_private.fun03_confirmed_snapshot();
-- This exception authorizes only the already confirmed logistics session, never current commercial detail.
create function f2_eval_private.fun03_historical_allowed(p_day date,p_order text) returns boolean language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;own uuid;site uuid;
begin
 if me is null or persist07_sales_api.can_read_verified_orders() is not true then return false;end if;
 own:=f2_eval_private.des_require_scope_readonly(p_day);site:=f2_eval_private.des_read_site(me);
 if site is null or f2_eval_private.des_read_site(own) is distinct from site then return false;end if;
 return exists(select 1 from f2_eval_private.fun03_confirmed_commercial h join f2_eval_private.session_current s on s.actor=h.owner and s.day=h.day
  where h.owner=own and h.day=p_day and h.order_id=p_order and h.site_id=site and exists(select 1 from jsonb_array_elements(coalesce(s.payload->'plans','[]'::jsonb)) p where p->>'id'=h.assignment_id and p->>'orderId'=h.order_id and exists(select 1 from f2_eval_private.confirmed_trucks(s.payload) t where t=p->>'trailer')));
end$$;
revoke all on function f2_eval_private.fun03_historical_allowed(date,text) from public,anon,authenticated,service_role;
create function public.f2_eval_commercial_changes(p_day date) returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;own uuid;site uuid;payload jsonb;rev bigint;changes jsonb;
begin
 own:=f2_eval_private.des_require_scope_readonly(p_day);site:=f2_eval_private.des_read_site(me);
 if site is null or f2_eval_private.des_read_site(own) is distinct from site then raise exception 'FUN03_CHANGES_DENIED' using errcode='42501';end if;
 select s.payload,s.revision into payload,rev from f2_eval_private.session_current s where s.actor=own and s.day=p_day;
 if not found then return jsonb_build_object('revision',0,'changes','[]'::jsonb);end if;
 perform f2_eval_private.des_require_orders_readonly(p_day,payload);
 select coalesce(jsonb_agg(jsonb_build_object('assignmentId',p->>'id','orderId',p->>'orderId','lineId',p->>'lineId',
  'state',case when h.assignment_id is null then 'baseline_unavailable' when not f2_eval_private.fun03_site_order_allowed(p_day,p->>'orderId') then 'verification_unavailable' when h.snapshot=q.snapshot then 'unchanged' else 'changed' end,
  'original',h.snapshot,'current',case when f2_eval_private.fun03_site_order_allowed(p_day,p->>'orderId') then q.snapshot else null end,
  'originalVerifiedAt',h.verified_at,'currentVerifiedAt',case when f2_eval_private.fun03_site_order_allowed(p_day,p->>'orderId') then q.verified_at else null end) order by p->>'id'),'[]'::jsonb) into changes
 from jsonb_array_elements(coalesce(payload->'plans','[]'::jsonb)) p
 left join f2_eval_private.fun03_confirmed_commercial h on h.owner=own and h.day=p_day and h.assignment_id=p->>'id' and h.order_id=p->>'orderId' and h.site_id=site
 left join f2_eval_private.fun03_site_order_proofs q on q.actor=me and q.day=p_day and q.order_id=p->>'orderId' and q.site_id=site
 where exists(select 1 from f2_eval_private.confirmed_trucks(payload) t where t=p->>'trailer');
 return jsonb_build_object('revision',rev,'changes',changes);
end$$;
revoke all on function public.f2_eval_commercial_changes(date) from public,anon,authenticated,service_role;
grant execute on function public.f2_eval_commercial_changes(date) to authenticated;

-- Historical entitlement is for existing logistics only: any new or changed plan/cell needs a fresh site proof.
create function f2_eval_private.fun03_planning_guard() returns trigger language plpgsql security definer set search_path='' as $$
declare prior jsonb;p jsonb;order_id text;
begin
 select s.payload into prior from f2_eval_private.session_current s where s.actor=new.actor and s.day=new.day;
 prior:=coalesce(prior,'{}'::jsonb);
 for p in select x from jsonb_array_elements(coalesce(new.payload->'plans','[]'::jsonb)) x
  where not exists(select 1 from jsonb_array_elements(coalesce(prior->'plans','[]'::jsonb)) o where o=x) loop
  order_id:=p->>'orderId';
  -- A verification of a cancelled order never authorizes new planning. An existing order grant keeps working as before.
  if exists(select 1 from f2_eval_private.fun03_site_order_proofs q where q.actor=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
      and q.day=new.day and q.order_id=p->>'orderId' and coalesce(q.snapshot->>'status','') ~* 'anulad|cancelad') then raise exception 'FUN03_ORDER_CANCELLED' using errcode='23514';end if;
  if f2_eval_private.fun03_site_order_allowed(new.day,order_id) is not true and public.p07_verified_order_scope_v1(new.day,order_id) is distinct from true then raise exception 'FUN03_PLANNING_PROOF_REQUIRED' using errcode='23514';end if;
 end loop;
 for p in select x from jsonb_array_elements(coalesce(new.payload->'gridDistribution'->'cells','[]'::jsonb)) x
  where not exists(select 1 from jsonb_array_elements(coalesce(prior->'gridDistribution'->'cells','[]'::jsonb)) o where o=x) loop
  order_id:=p->>'orderId';
  -- A verification of a cancelled order never authorizes new planning. An existing order grant keeps working as before.
  if exists(select 1 from f2_eval_private.fun03_site_order_proofs q where q.actor=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid
      and q.day=new.day and q.order_id=p->>'orderId' and coalesce(q.snapshot->>'status','') ~* 'anulad|cancelad') then raise exception 'FUN03_ORDER_CANCELLED' using errcode='23514';end if;
  if f2_eval_private.fun03_site_order_allowed(new.day,order_id) is not true and public.p07_verified_order_scope_v1(new.day,order_id) is distinct from true then raise exception 'FUN03_PLANNING_PROOF_REQUIRED' using errcode='23514';end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.fun03_planning_guard() from public,anon,authenticated,service_role;
create trigger f2_eval_fun03_planning_guard before insert or update on f2_eval_private.session_current for each row execute function f2_eval_private.fun03_planning_guard();

create table f2_eval_private.fun03_require_saved_definitions(name text primary key,definition text not null);
alter table f2_eval_private.fun03_require_saved_definitions enable row level security;
revoke all on f2_eval_private.fun03_require_saved_definitions from public,anon,authenticated,service_role;
do $historical_patch$
declare f regprocedure;d text;n text;begin
 foreach f in array array['f2_eval_private.require_order_scopes(date,jsonb)'::regprocedure,'f2_eval_private.des_require_orders_readonly(date,jsonb)'::regprocedure] loop
  d:=pg_get_functiondef(f);
  n:=replace(d,'if public.p07_verified_order_scope_v1(p_day,order_id) is distinct from true then', 'if public.p07_verified_order_scope_v1(p_day,order_id) is distinct from true and f2_eval_private.fun03_site_order_allowed(p_day,order_id) is not true and f2_eval_private.fun03_historical_allowed(p_day,order_id) is not true then');
  if n=d then raise exception 'FUN03_HISTORICAL_SCOPE_DRIFT %',f;end if;
  insert into f2_eval_private.fun03_require_saved_definitions values(f::text,d);execute n;
 end loop;
end $historical_patch$;
do $densities_patch$
declare d text;n text;begin
 d:=pg_get_functiondef('public.f2_eval_line_densities(date,jsonb)'::regprocedure);
 n:=replace(d,'public.p07_verified_order_scope_v1(p_day,t.order_id) is true', '(public.p07_verified_order_scope_v1(p_day,t.order_id) is true or f2_eval_private.fun03_site_order_allowed(p_day,t.order_id) is true)');
 if n=d then raise exception 'FUN03_DENSITIES_SCOPE_DRIFT';end if;
 insert into f2_eval_private.fun03_require_saved_definitions values('public.f2_eval_line_densities(date,jsonb)',d);execute n;
end $densities_patch$;
reset role;
do $$begin execute format('revoke f2_eval_executor from %I',current_user);end$$;
revoke create on schema public from f2_eval_executor;
commit;