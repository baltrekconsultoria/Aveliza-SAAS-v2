-- F56A.4 closed authorization primitives. No client grants or write activation.
-- Scopes here are an additive candidate, not a replacement for P07/NET09 grants.
create table f56_planning.reference_scopes (
 actor_id uuid not null references auth.users(id) on delete restrict,
 operational_date date not null,
 operation text not null check(operation in ('READ','WRITE')),
 kind text not null check(kind in ('day','program','demand','route','route_line','purchase','purchase_item','destination','resource')),
 reference text not null check(length(reference) between 1 and 500),
 expires_at timestamptz not null,
 revoked_at timestamptz,
 primary key(actor_id,operational_date,operation,kind,reference)
);
alter table f56_planning.reference_scopes enable row level security;
revoke all on f56_planning.reference_scopes from public,anon,authenticated,service_role;

-- Invoker must be a trusted future boundary. Row locks preserve the scope
-- through this transaction; revocation paths must use the same lock protocol.
create function f56_planning.require_reference(p_actor uuid,p_day date,p_operation text,p_kind text,p_reference text)
returns void language plpgsql security invoker set search_path='' as $$
begin
 if p_actor is null or p_day is null or p_operation not in ('READ','WRITE') or p_kind is null or p_reference is null then
  raise exception 'planning.scope_denied' using errcode='42501';
 end if;
 perform 1 from f56_planning.reference_scopes s
 where s.actor_id=p_actor and s.operational_date=p_day and s.operation=p_operation
   and s.kind=p_kind and s.reference=p_reference and s.revoked_at is null and s.expires_at>clock_timestamp()
 for share;
 if not found then raise exception 'planning.scope_denied' using errcode='42501'; end if;
end $$;
revoke all on function f56_planning.require_reference(uuid,date,text,text,text) from public,anon,authenticated,service_role;

-- Binds actor to the live session, and validates both submitted and previous
-- references in one deterministic order. This function does not write plans.
create function f56_planning.check_batch_references(p_day date,p_items jsonb,p_operation text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare actor uuid; ref record;
begin
 if p_operation is null or p_operation not in ('READ','WRITE') or p_day is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 20 then
  raise exception 'planning.invalid_batch' using errcode='22023';
 end if;
 if exists(select 1 from jsonb_array_elements(p_items) i where jsonb_typeof(i)<>'object' or jsonb_typeof(i->'distributions') is distinct from 'array'
   or exists(select 1 from jsonb_array_elements(i->'distributions') d where jsonb_typeof(d->'assignments') is distinct from 'array')) then
  raise exception 'planning.invalid_batch' using errcode='22023';
 end if;
 -- Same advisory key as F56A.3 cooperating writers, acquired before identity.
 perform pg_advisory_xact_lock(31856,3);
 actor:=f56_planning.require_live_identity();
 perform f56_planning.require_reference(actor,p_day,p_operation,'day',p_day::text);
 for ref in
  with submitted as (select i from jsonb_array_elements(p_items) i),
  current_distributions as (
   select d.* from f56_planning.distributions d join f56_planning.programs p on p.id=d.program_id
    join f56_planning.days dy on dy.id=p.day_id
   where dy.operational_date=p_day and p.id in(select (i->>'id')::uuid from submitted)
    and d.revision=(select max(r.revision) from f56_planning.revisions r where r.program_id=p.id)
  ), refs as (
   select 'program'::text kind,((i->>'id')::uuid)::text reference from submitted
   union select 'demand',((d->>'demand_id')::uuid)::text from submitted cross join lateral jsonb_array_elements(i->'distributions') d
   union select 'route',((d->>'route_id')::uuid)::text from submitted cross join lateral jsonb_array_elements(i->'distributions') d
   union select 'route_line',((d->>'route_line_id')::uuid)::text from submitted cross join lateral jsonb_array_elements(i->'distributions') d
   union select 'purchase',((d->>'purchase_order_id')::uuid)::text from submitted cross join lateral jsonb_array_elements(i->'distributions') d
   union select 'purchase_item',((d->>'purchase_order_item_id')::uuid)::text from submitted cross join lateral jsonb_array_elements(i->'distributions') d
   union select 'destination',((d->>'destination_id')::uuid)::text from submitted cross join lateral jsonb_array_elements(i->'distributions') d
   union select 'resource',jsonb_build_array(a->>'resource_system',a->>'resource_id')::text from submitted cross join lateral jsonb_array_elements(i->'distributions') d cross join lateral jsonb_array_elements(d->'assignments') a
   union select 'demand',demand_id::text from current_distributions
   union select 'route',route_id::text from current_distributions
   union select 'route_line',route_line_id::text from current_distributions
   union select 'purchase',purchase_order_id::text from current_distributions
   union select 'purchase_item',purchase_order_item_id::text from current_distributions
   union select 'destination',destination_id::text from current_distributions
   union select 'resource',jsonb_build_array(a.resource_system,a.resource_id)::text from current_distributions d join f56_planning.assignments a on a.program_id=d.program_id and a.revision=d.revision and a.distribution_id=d.id
  ) select kind,reference from refs order by kind collate "C",reference collate "C"
 loop
  perform f56_planning.require_reference(actor,p_day,p_operation,ref.kind,ref.reference);
 end loop;
 return actor;
end $$;
revoke all on function f56_planning.check_batch_references(date,jsonb,text) from public,anon,authenticated,service_role;
create function f56_planning.check_batch_scope(p_day date,p_items jsonb) returns uuid
language sql volatile security invoker set search_path='' as $$
 select f56_planning.check_batch_references(p_day,p_items,'WRITE')
$$;
revoke all on function f56_planning.check_batch_scope(date,jsonb) from public,anon,authenticated,service_role;

-- Receipt checks use the stored payload, never a replacement supplied by a client.
create function f56_planning.check_receipt_scope(p_day date,p_request uuid) returns uuid
language plpgsql security invoker set search_path='' as $$
declare actor uuid; checked uuid; original_items jsonb;
begin
 if p_day is null or p_request is null then raise exception 'planning.scope_denied' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(31856,3);
 actor:=f56_planning.require_live_identity();
 select r.request_payload->'items' into original_items from f56_planning.receipts r
 join f56_planning.days d on d.id=r.day_id
 where r.actor_id=actor and r.request_id=p_request and d.operational_date=p_day;
 if not found then raise exception 'planning.scope_denied' using errcode='42501'; end if;
 checked:=f56_planning.check_batch_references(p_day,original_items,'READ');
 if checked is distinct from actor then raise exception 'planning.scope_denied' using errcode='42501'; end if;
 return actor;
end $$;
revoke all on function f56_planning.check_receipt_scope(date,uuid) from public,anon,authenticated,service_role;

-- No public writer is created: commercial scope, aggregate limits and dispatch
-- weighing/correction ownership are still required before activation.