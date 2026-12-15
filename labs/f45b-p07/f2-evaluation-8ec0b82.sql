-- Separate, opt-in evaluation records. No P06, stock, T1 or physical events.
-- Execute the complete file in one transaction (for example, psql -1).
-- Evaluation only: P07 authorization follows its statement snapshot. An
-- already-started operation may finish while a commercial grant is revoked.
-- No actor grants or frontend activation are created by this candidate.
create role f2_eval_executor nologin noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
do $$begin execute format('grant f2_eval_executor to %I with set true',current_user);end$$;
grant usage on schema public,persist07_sales_api to f2_eval_executor;
grant execute on function public.p07_verified_order_scope_v1(date,text),persist07_sales_api.can_read_orders() to f2_eval_executor;
grant create on schema public to f2_eval_executor;
create schema f2_eval_private authorization f2_eval_executor;
set role f2_eval_executor;
revoke all on schema f2_eval_private from public, anon, authenticated;

create table f2_eval_private.actor_scope (
 actor uuid not null, day date not null,
 expires_at timestamptz not null, revoked_at timestamptz,
 primary key(actor,day)
);
create table f2_eval_private.session_current (
 actor uuid not null, day date not null,
 revision bigint not null check(revision>0), payload jsonb not null,
 updated_at timestamptz not null default now(), primary key(actor,day)
);
create table f2_eval_private.session_history (
 actor uuid not null, day date not null, revision bigint not null,
 payload jsonb not null, recorded_at timestamptz not null default now(),
 primary key(actor,day,revision)
);
create table f2_eval_private.receipts (
 actor uuid not null, request_id uuid not null, day date not null,
 expected_revision bigint not null, payload jsonb not null, revision bigint not null,
 primary key(actor,request_id)
);
alter table f2_eval_private.actor_scope enable row level security;
alter table f2_eval_private.session_current enable row level security;
alter table f2_eval_private.session_history enable row level security;
alter table f2_eval_private.receipts enable row level security;
revoke all on all tables in schema f2_eval_private from public, anon, authenticated;

-- All public calls derive the actor and session from the JWT; a separate,
-- finite, revocable actor/day scope must have been provisioned by an operator.
create function f2_eval_private.require_scope(p_day date) returns uuid
language plpgsql security definer set search_path='' as $$
declare a uuid; sid uuid; token_exp double precision; claims jsonb; scope_row f2_eval_private.actor_scope%rowtype;
begin
 begin claims:=current_setting('request.jwt.claims',true)::jsonb;a:=(claims->>'sub')::uuid;sid:=(claims->>'session_id')::uuid;token_exp:=(claims->>'exp')::double precision; exception when others then raise exception 'EVAL_DENIED' using errcode='42501'; end;
 if session_user<>'authenticator' or current_setting('role',true) is distinct from 'authenticated'
    or claims->>'role' is distinct from 'authenticated' or claims->>'aud' is distinct from 'authenticated'
    or claims->'is_anonymous' is distinct from 'false'::jsonb
    or claims->>'sub' is distinct from a::text
    or a is null or sid is null or token_exp is null or token_exp<=extract(epoch from clock_timestamp()) or p_day is null then
  raise exception 'EVAL_DENIED' using errcode='42501';
 end if;
 if persist07_sales_api.can_read_orders() is distinct from true then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 select * into scope_row from f2_eval_private.actor_scope where actor=a and day=p_day for share;
 if not found or scope_row.revoked_at is not null or scope_row.expires_at<=clock_timestamp() then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 return a;
end $$;
revoke all on function f2_eval_private.require_scope(date) from public,anon,authenticated;

-- P07 certifies only the header grant; it does not certify line provenance.
-- Include references retained by prior captures and client-supplied history.
create function f2_eval_private.require_order_scopes(p_day date,p_payload jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare order_id text;
begin
 for order_id in
  select distinct id collate "C" from (
   select x->>'orderId' id from jsonb_array_elements(p_payload->'plans') x
   union all select x->>'orderId' from jsonb_array_elements(p_payload->'captures') x
   union all select x->'before'->>'orderId' from jsonb_array_elements(p_payload->'history') x
   union all select x->'after'->>'orderId' from jsonb_array_elements(p_payload->'history') x
  ) refs where id is not null order by id collate "C"
 loop
  if public.p07_verified_order_scope_v1(p_day,order_id) is distinct from true then raise exception 'EVAL_DENIED' using errcode='42501'; end if;
 end loop;
end $$;
revoke all on function f2_eval_private.require_order_scopes(date,jsonb) from public,anon,authenticated;

create function public.f2_eval_session_load(p_day date) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; r f2_eval_private.session_current%rowtype;
begin
 perform set_config('lock_timeout','3s',true);
 a:=f2_eval_private.require_scope(p_day);
 select * into r from f2_eval_private.session_current where actor=a and day=p_day;
 if not found then return jsonb_build_object('mode','evaluation','day',p_day,'revision',0,'payload',null); end if;
 perform f2_eval_private.require_order_scopes(p_day,r.payload);
 perform f2_eval_private.require_scope(p_day);
 return jsonb_build_object('mode','evaluation','day',p_day,'revision',r.revision,'payload',r.payload);
end $$;

-- Snapshot is an evaluation document, not proof of source, compatibility,
-- stock, receipt or a physical weighing. Persisted captures are immutable.
create function public.f2_eval_session_save(p_day date,p_expected bigint,p_request uuid,p_payload jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; old_row f2_eval_private.session_current%rowtype; receipt f2_eval_private.receipts%rowtype;
 rev bigint; p jsonb; c jsonb; previous_capture jsonb; previous_plan jsonb; current_plan jsonb; combined_refs jsonb; total numeric; i integer;
begin
 perform set_config('lock_timeout','3s',true);
 a:=f2_eval_private.require_scope(p_day);
 if p_request is null or p_expected is null or p_expected<0 or jsonb_typeof(p_payload) is distinct from 'object'
    or jsonb_typeof(p_payload->'plans') is distinct from 'array' or jsonb_typeof(p_payload->'captures') is distinct from 'array'
    or jsonb_typeof(p_payload->'history') is distinct from 'array' or jsonb_typeof(p_payload->'trailers') is distinct from 'array' or pg_column_size(p_payload)>1048576
    or jsonb_array_length(p_payload->'plans')>500 or jsonb_array_length(p_payload->'captures')>2000
    or jsonb_array_length(p_payload->'history')>5000 or jsonb_array_length(p_payload->'trailers')>500 then raise exception 'EVAL_INVALID' using errcode='22023'; end if;
 -- One actor lock covers request-id replay across days as well as snapshots.
 perform pg_advisory_xact_lock(hashtextextended(a::text,0));
 perform f2_eval_private.require_scope(p_day);
 select * into receipt from f2_eval_private.receipts where actor=a and request_id=p_request;
 if found then
  if receipt.day<>p_day or receipt.expected_revision<>p_expected or receipt.payload<>p_payload then raise exception 'EVAL_REQUEST_CONFLICT' using errcode='23505'; end if;
  perform f2_eval_private.require_order_scopes(p_day,receipt.payload);
  perform f2_eval_private.require_scope(p_day);
  return jsonb_build_object('mode','evaluation','revision',receipt.revision,'replayed',true);
 end if;
 select * into old_row from f2_eval_private.session_current where actor=a and day=p_day for update;
 rev:=coalesce(old_row.revision,0);
 if rev<>p_expected then raise exception 'EVAL_REVISION_CONFLICT' using errcode='40001'; end if;
 combined_refs:=jsonb_build_object(
  'plans',coalesce(old_row.payload->'plans','[]'::jsonb)||(p_payload->'plans'),
  'captures',coalesce(old_row.payload->'captures','[]'::jsonb)||(p_payload->'captures'),
  'history',coalesce(old_row.payload->'history','[]'::jsonb)||(p_payload->'history'));
 perform f2_eval_private.require_order_scopes(p_day,combined_refs);
 if (select count(*)<>count(distinct x->>'id') from jsonb_array_elements(p_payload->'plans') x)
    or (select count(*)<>count(distinct x->>'id') from jsonb_array_elements(p_payload->'captures') x) then raise exception 'EVAL_DUPLICATE' using errcode='22023'; end if;
 for p in select value from jsonb_array_elements(p_payload->'plans') loop
  if jsonb_typeof(p) is distinct from 'object' or coalesce(p->>'id','')='' or coalesce(p->>'orderId','')='' or coalesce(p->>'lineId','')=''
     or jsonb_typeof(p->'crates') is distinct from 'number' or (p->>'crates')::numeric<1 or trunc((p->>'crates')::numeric)<>(p->>'crates')::numeric then raise exception 'EVAL_INVALID_PLAN' using errcode='22023'; end if;
  if coalesce(p->'male','null'::jsonb)<>'null'::jsonb and (jsonb_typeof(p->'male')<>'number' or (p->>'male')::numeric<0 or trunc((p->>'male')::numeric)<>(p->>'male')::numeric) then raise exception 'EVAL_INVALID_COMPONENT' using errcode='22023'; end if;
  if coalesce(p->'female','null'::jsonb)<>'null'::jsonb and (jsonb_typeof(p->'female')<>'number' or (p->>'female')::numeric<0 or trunc((p->>'female')::numeric)<>(p->>'female')::numeric) then raise exception 'EVAL_INVALID_COMPONENT' using errcode='22023'; end if;
 end loop;
 for c in select value from jsonb_array_elements(p_payload->'captures') loop
  if jsonb_typeof(c) is distinct from 'object' or coalesce(c->>'id','')='' or c->>'source' is distinct from 'simulator' or coalesce(c->>'assignmentId','')=''
     or jsonb_typeof(c->'crates') is distinct from 'number' or (c->>'crates')::numeric<1 or trunc((c->>'crates')::numeric)<>(c->>'crates')::numeric then raise exception 'EVAL_INVALID_CAPTURE' using errcode='22023'; end if;
  select x into current_plan from jsonb_array_elements(p_payload->'plans') x where x->>'id'=c->>'assignmentId';
  if current_plan is null or current_plan->>'orderId' is distinct from c->>'orderId' or current_plan->>'lineId' is distinct from c->>'lineId' then raise exception 'EVAL_CAPTURE_LINK' using errcode='22023'; end if;
  select sum((x->>'crates')::numeric) into total from jsonb_array_elements(p_payload->'captures') x where x->>'assignmentId'=c->>'assignmentId';
  if total>(current_plan->>'crates')::numeric then raise exception 'EVAL_CAPTURE_LIMIT' using errcode='22023'; end if;
 end loop;
 if rev>0 then
  if jsonb_array_length(p_payload->'history')<jsonb_array_length(old_row.payload->'history') then raise exception 'EVAL_HISTORY_IMMUTABLE' using errcode='23514'; end if;
  if jsonb_array_length(old_row.payload->'history')>0 then
   for i in 0..jsonb_array_length(old_row.payload->'history')-1 loop
    if (p_payload->'history'->i) is distinct from (old_row.payload->'history'->i) then raise exception 'EVAL_HISTORY_IMMUTABLE' using errcode='23514'; end if;
   end loop;
  end if;
  for previous_capture in select value from jsonb_array_elements(old_row.payload->'captures') loop
   if not exists(select 1 from jsonb_array_elements(p_payload->'captures') x where x=previous_capture) then raise exception 'EVAL_CAPTURE_IMMUTABLE' using errcode='23514'; end if;
   select x into previous_plan from jsonb_array_elements(old_row.payload->'plans') x where x->>'id'=previous_capture->>'assignmentId';
   select x into current_plan from jsonb_array_elements(p_payload->'plans') x where x->>'id'=previous_capture->>'assignmentId';
   if previous_plan is distinct from current_plan then raise exception 'EVAL_CAPTURED_PLAN_LOCKED' using errcode='23514'; end if;
  end loop;
 end if;
 perform f2_eval_private.require_scope(p_day);
 perform f2_eval_private.require_order_scopes(p_day,combined_refs);
 rev:=rev+1;
 insert into f2_eval_private.session_current(actor,day,revision,payload) values(a,p_day,rev,p_payload)
 on conflict(actor,day) do update set revision=excluded.revision,payload=excluded.payload,updated_at=now();
 insert into f2_eval_private.session_history(actor,day,revision,payload) values(a,p_day,rev,p_payload);
 insert into f2_eval_private.receipts(actor,request_id,day,expected_revision,payload,revision) values(a,p_request,p_day,p_expected,p_payload,rev);
 return jsonb_build_object('mode','evaluation','revision',rev,'replayed',false);
end $$;
create function public.f2_eval_session_receipt(p_day date,p_request uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare a uuid; receipt f2_eval_private.receipts%rowtype;
begin
 perform set_config('lock_timeout','3s',true);
 a:=f2_eval_private.require_scope(p_day);
 if p_request is null then raise exception 'EVAL_INVALID' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(a::text,0));
 perform f2_eval_private.require_scope(p_day);
 select * into receipt from f2_eval_private.receipts where actor=a and day=p_day and request_id=p_request;
 if not found then return jsonb_build_object('mode','evaluation','found',false); end if;
 perform f2_eval_private.require_order_scopes(p_day,receipt.payload);
 perform f2_eval_private.require_scope(p_day);
 return jsonb_build_object('mode','evaluation','found',true,'revision',receipt.revision);
end $$;
revoke all on function public.f2_eval_session_load(date),public.f2_eval_session_save(date,bigint,uuid,jsonb),public.f2_eval_session_receipt(date,uuid) from public,anon,authenticated;
grant execute on function public.f2_eval_session_load(date),public.f2_eval_session_save(date,bigint,uuid,jsonb),public.f2_eval_session_receipt(date,uuid) to authenticated;
reset role;
revoke create on schema public from f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
-- An installer that cannot subsequently administer the role cannot safely
-- maintain or reverse this candidate. Run the entire script transactionally.
do $$begin
 if not coalesce((select rolsuper from pg_catalog.pg_roles where rolname=current_user),false)
 and not exists (select 1 from pg_catalog.pg_auth_members m
   join pg_catalog.pg_roles r on r.oid=m.roleid
   join pg_catalog.pg_roles u on u.oid=m.member
   where r.rolname='f2_eval_executor' and u.rolname=current_user
     and m.admin_option and not m.inherit_option and not m.set_option) then
  raise exception 'EVAL_INSTALLER_ROLE_ADMIN_REQUIRED' using errcode='42501';
 end if;
end$$;
