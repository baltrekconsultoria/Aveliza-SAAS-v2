-- Closed primitives: no RPC exposure, no application grants and no authorization
-- decisions based on browser-supplied actor, destination names, or QA scopes.
create table f56_planning.destination_policy (
  singleton boolean primary key default true check (singleton),
  destination_id uuid not null references public.destinations(id) on delete restrict
);
alter table f56_planning.destination_policy enable row level security;
revoke all on f56_planning.destination_policy from public, anon, authenticated, service_role;

-- The row is deliberately absent until an authorized installation binds the
-- verified Bambues destination. This only verifies identity, not authorization.
create function f56_planning.require_live_identity() returns uuid
language plpgsql security invoker set search_path='' as $$
declare claims jsonb; actor uuid; session_id uuid; expiry numeric;
begin
  if session_user <> 'authenticator' or current_setting('role',true) is distinct from 'authenticated' then
    raise exception 'planning.identity_denied' using errcode='42501';
  end if;
  begin
    claims := nullif(current_setting('request.jwt.claims',true),'')::jsonb;
    if jsonb_typeof(claims) is distinct from 'object'
       or claims->>'role' is distinct from 'authenticated'
       or claims->>'aud' is distinct from 'authenticated'
       or claims->'is_anonymous' is distinct from 'false'::jsonb
       or jsonb_typeof(claims->'exp') is distinct from 'number' then
      raise exception 'planning.identity_denied' using errcode='42501';
    end if;
    expiry := (claims->>'exp')::numeric;
    actor := (claims->>'sub')::uuid;
    session_id := (claims->>'session_id')::uuid;
  exception when invalid_text_representation or numeric_value_out_of_range then
    raise exception 'planning.identity_denied' using errcode='42501';
  end;
  if actor is null or session_id is null or expiry <= extract(epoch from clock_timestamp()) then
    raise exception 'planning.identity_denied' using errcode='42501';
  end if;
  -- Concurrent deletion/revocation of either existing row waits until commit.
  perform 1 from auth.sessions s where s.id=session_id and s.user_id=actor
    and (s.not_after is null or s.not_after>clock_timestamp()) for share;
  if not found then raise exception 'planning.identity_denied' using errcode='42501'; end if;
  perform 1 from public.profiles p where p.id=actor and p.is_active for share;
  if not found then raise exception 'planning.identity_denied' using errcode='42501'; end if;
  return actor;
end $$;
revoke all on function f56_planning.require_live_identity() from public, anon, authenticated, service_role;

-- Cooperating F56 writers acquire one transaction-wide lock before the F56A.2
-- request/day locks. This prevents cross-day F56 writer lock cycles, but does
-- not claim to coordinate external T1, session revokers, P06 or future captures.
alter function f56_planning.save_batch(uuid,uuid,date,jsonb) rename to save_batch_core_f56a2;
create function f56_planning.save_batch(p_actor uuid,p_request uuid,p_day date,p_items jsonb)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare destination uuid; dist jsonb;
begin
  perform pg_advisory_xact_lock(31856, 3);
  select destination_id into destination from f56_planning.destination_policy where singleton for share;
  if destination is null then raise exception 'planning.destination_not_configured' using errcode='42501'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' then raise exception 'planning.invalid_batch' using errcode='22023'; end if;
  for dist in select d from jsonb_array_elements(p_items) i cross join lateral jsonb_array_elements(i->'distributions') d loop
    if (dist->>'destination_id')::uuid is distinct from destination then
      raise exception 'planning.destination_denied' using errcode='42501';
    end if;
  end loop;
  return f56_planning.save_batch_core_f56a2(p_actor,p_request,p_day,p_items);
end $$;
revoke all on function f56_planning.save_batch(uuid,uuid,date,jsonb) from public, anon, authenticated, service_role;
revoke all on function f56_planning.save_batch_core_f56a2(uuid,uuid,date,jsonb) from public, anon, authenticated, service_role;
