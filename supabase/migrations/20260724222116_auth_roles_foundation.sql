-- =============================================================================
-- Migration: auth_roles_foundation
-- Phase 3 of the Aveliza SaaS backend — Auth & roles foundation.
--
-- Scope (exclusive): app_role enum, profiles, profile_access_audit, triggers,
-- security-definer helpers, admin/user RPCs, RLS and least-privilege grants.
--
-- This migration intentionally contains NO business tables (purchase_orders,
-- routes, route_load_lines, drivers, catalogs) and NO seed / bootstrap data.
-- The Cloud project is empty; this is the first productive migration.
--
-- Security conventions used throughout:
--   * Every function pins `SET search_path = ''` and fully-qualifies objects.
--   * SECURITY DEFINER is used ONLY where a caller with restricted table
--     privileges must perform a controlled write, or where a helper must read
--     `public.profiles` without triggering RLS recursion.
--   * EXECUTE is revoked from PUBLIC; granted back only to `authenticated`
--     for the helpers used by RLS and for the explicitly invocable RPCs.
--   * Table privileges are reduced to SELECT for `authenticated`; all writes
--     flow exclusively through the SECURITY DEFINER RPCs.
--   * `anon` and `service_role` receive no direct table or function privileges.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Role enumeration
-- -----------------------------------------------------------------------------
create type public.app_role as enum (
  'administrator',
  'buyer',
  't1_programmer',
  'driver'
);

-- -----------------------------------------------------------------------------
-- 2. profiles
--    One row per auth.users row (1:1). Role is NULL and is_active is false
--    until an administrator provisions the account. A profile can only be
--    active if it has a role (DB-enforced invariant).
-- -----------------------------------------------------------------------------
create table public.profiles (
  id                uuid primary key
                        references auth.users (id) on delete cascade,
  display_name      text,
  role              public.app_role,
  is_active         boolean     not null default false,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  role_changed_at   timestamptz,
  status_changed_at timestamptz,
  updated_by        uuid references auth.users (id) on delete set null,
  constraint profiles_active_requires_role
    check (is_active = false or role is not null)
);

comment on table public.profiles is
  'Application profile mirrored 1:1 from auth.users. Email is NOT stored here: auth.users is the single source of truth (self reads it from the session; admins read others via a future admin Edge Function). Role/status are assigned by administrators only, never self-service, never from JWT metadata.';
comment on column public.profiles.role is
  'NULL means no operational access. Assigned exclusively via admin_set_user_role().';
comment on column public.profiles.is_active is
  'Operational gate. false = denied everywhere (equivalent to default-deny). Toggled only via admin_set_user_active().';

-- -----------------------------------------------------------------------------
-- 3. profile_access_audit
--    Append-only trail of privileged changes (role / status only). profile_id
--    and actor_user_id are deliberately NOT foreign keys: they are technical
--    identity snapshots that must survive even if the referenced auth.users or
--    profiles rows are later deleted. No ON DELETE behaviour can erase them.
-- -----------------------------------------------------------------------------
create table public.profile_access_audit (
  id             uuid        primary key default gen_random_uuid(),
  profile_id     uuid        not null,   -- identity snapshot of the subject (no FK)
  actor_user_id  uuid        not null,   -- identity snapshot of the acting admin (no FK)
  action         text        not null
                   check (action in ('set_role', 'set_active')),
  old_role       public.app_role,
  new_role       public.app_role,
  old_is_active  boolean,
  new_is_active  boolean,
  correlation_id uuid,
  created_at     timestamptz not null default now()
);

comment on table public.profile_access_audit is
  'Immutable audit of privileged profile changes. Written only by SECURITY DEFINER RPCs; readable only by active administrators.';

create index profile_access_audit_profile_id_idx
  on public.profile_access_audit (profile_id);
create index profile_access_audit_created_at_idx
  on public.profile_access_audit (created_at);

-- -----------------------------------------------------------------------------
-- 4. updated_at trigger
-- -----------------------------------------------------------------------------
create function public.tg_set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger set_updated_at
  before update on public.profiles
  for each row
  execute function public.tg_set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. New-user handler: AFTER INSERT on auth.users
--    Fail-closed: if the profile cannot be created the auth.users insert is
--    rolled back, so no authenticated identity can exist without a profile.
--    display_name is copied from metadata as a *display-only* hint; role and
--    is_active are hard-coded (never derived from metadata) to prevent any
--    privilege injection through the sign-up payload. Email is intentionally
--    NOT copied: auth.users remains the single source of truth for it.
-- -----------------------------------------------------------------------------
create function public.tg_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, role, is_active)
  values (
    new.id,
    nullif(trim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), ''),
    null,   -- role: never assigned automatically
    false   -- is_active: never activated automatically
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.tg_handle_new_user();

-- -----------------------------------------------------------------------------
-- 6. Security helpers (SECURITY DEFINER)
--    They read public.profiles as the function owner, which bypasses RLS on
--    profiles and therefore avoids recursive policy evaluation. Each helper is
--    scoped to the *calling* user via auth.uid(); it never exposes other rows.
-- -----------------------------------------------------------------------------
create function public.current_user_role()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select p.role
  from public.profiles p
  where p.id = auth.uid();
$$;

create function public.is_active_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.is_active from public.profiles p where p.id = auth.uid()),
    false
  );
$$;

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select p.is_active and p.role = 'administrator'::public.app_role
       from public.profiles p
      where p.id = auth.uid()),
    false
  );
$$;

-- -----------------------------------------------------------------------------
-- 7. Admin RPC: change role
--    Guards: caller must be an active admin; no self-demotion; never leave the
--    system with zero active administrators. Concurrency is handled by locking
--    the target row and, when demoting an admin, the set of active-admin rows.
-- -----------------------------------------------------------------------------
create function public.admin_set_user_role(
  target_user_id uuid,
  new_role       public.app_role,
  correlation_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor        uuid := auth.uid();
  v_old_role     public.app_role;
  v_old_active   boolean;
  v_other_admins integer;
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  -- Reject a null role explicitly (do not rely on the CHECK constraint).
  -- Deprovisioning a role is done by deactivating first, then reassigning.
  if new_role is null then
    raise exception 'new_role cannot be null' using errcode = '22004';
  end if;

  -- Lock the target row for the duration of the transaction.
  select p.role, p.is_active
    into v_old_role, v_old_active
  from public.profiles p
  where p.id = target_user_id
  for update;

  if not found then
    raise exception 'target profile not found' using errcode = 'P0002';
  end if;

  -- No-op fast path (still authorized above, but nothing to audit).
  if v_old_role is not distinct from new_role then
    return;
  end if;

  -- An admin may not strip their own administrator role.
  if target_user_id = v_actor
     and v_old_role = 'administrator'::public.app_role
     and new_role is distinct from 'administrator'::public.app_role then
    raise exception 'administrators cannot demote themselves'
      using errcode = 'P0001';
  end if;

  -- Never remove the last active administrator.
  if v_old_active
     and v_old_role = 'administrator'::public.app_role
     and new_role is distinct from 'administrator'::public.app_role then
    -- Lock every other active-admin row so concurrent demotions serialize.
    perform 1
    from public.profiles p
    where p.role = 'administrator'::public.app_role
      and p.is_active
      and p.id <> target_user_id
    for update;

    select count(*)
      into v_other_admins
    from public.profiles p
    where p.role = 'administrator'::public.app_role
      and p.is_active
      and p.id <> target_user_id;

    if v_other_admins = 0 then
      raise exception 'cannot remove the last active administrator'
        using errcode = 'P0001';
    end if;
  end if;

  update public.profiles
     set role            = new_role,
         role_changed_at = now(),
         updated_by      = v_actor
   where id = target_user_id;

  insert into public.profile_access_audit
    (profile_id, actor_user_id, action, old_role, new_role, correlation_id)
  values
    (target_user_id, v_actor, 'set_role', v_old_role, new_role, correlation_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. Admin RPC: activate / deactivate
--    Guards: caller must be an active admin; no self-deactivation; activation
--    requires a role; never deactivate the last active administrator.
-- -----------------------------------------------------------------------------
create function public.admin_set_user_active(
  target_user_id uuid,
  active         boolean,
  correlation_id uuid default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_actor        uuid := auth.uid();
  v_old_active   boolean;
  v_role         public.app_role;
  v_other_admins integer;
begin
  if not public.is_admin() then
    raise exception 'not authorized' using errcode = '42501';
  end if;

  select p.is_active, p.role
    into v_old_active, v_role
  from public.profiles p
  where p.id = target_user_id
  for update;

  if not found then
    raise exception 'target profile not found' using errcode = 'P0002';
  end if;

  if v_old_active is not distinct from active then
    return;  -- no change, nothing to audit
  end if;

  -- An admin may not deactivate their own account.
  if target_user_id = v_actor and active = false then
    raise exception 'administrators cannot deactivate themselves'
      using errcode = 'P0001';
  end if;

  -- Activation requires a role (also guarded by the table CHECK constraint).
  if active and v_role is null then
    raise exception 'cannot activate a profile without a role'
      using errcode = 'P0001';
  end if;

  -- Never deactivate the last active administrator.
  if v_old_active and not active
     and v_role = 'administrator'::public.app_role then
    perform 1
    from public.profiles p
    where p.role = 'administrator'::public.app_role
      and p.is_active
      and p.id <> target_user_id
    for update;

    select count(*)
      into v_other_admins
    from public.profiles p
    where p.role = 'administrator'::public.app_role
      and p.is_active
      and p.id <> target_user_id;

    if v_other_admins = 0 then
      raise exception 'cannot deactivate the last active administrator'
        using errcode = 'P0001';
    end if;
  end if;

  update public.profiles
     set is_active         = active,
         status_changed_at = now(),
         updated_by        = v_actor
   where id = target_user_id;

  insert into public.profile_access_audit
    (profile_id, actor_user_id, action, old_is_active, new_is_active, correlation_id)
  values
    (target_user_id, v_actor, 'set_active', v_old_active, active, correlation_id);
end;
$$;

-- -----------------------------------------------------------------------------
-- 9. User RPC: set own display name
--    Only touches display_name of the calling user. Cannot alter email, role
--    or is_active. Validates length and rejects control characters.
-- -----------------------------------------------------------------------------
create function public.set_display_name(new_display_name text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid   uuid := auth.uid();
  v_clean text;
begin
  if v_uid is null then
    raise exception 'not authenticated' using errcode = '42501';
  end if;

  -- Fail-closed: only an existing, active profile may change its display name.
  -- is_active_user() returns false both for a missing profile and an inactive one.
  if not public.is_active_user() then
    raise exception 'inactive or missing profile' using errcode = '42501';
  end if;

  v_clean := trim(new_display_name);

  if v_clean is null or length(v_clean) < 2 or length(v_clean) > 60 then
    raise exception 'display name must be between 2 and 60 characters'
      using errcode = '22023';
  end if;

  -- Reject control characters (unambiguous POSIX class).
  if v_clean ~ '[[:cntrl:]]' then
    raise exception 'display name contains invalid characters'
      using errcode = '22023';
  end if;

  update public.profiles
     set display_name = v_clean
   where id = v_uid;
end;
$$;

-- -----------------------------------------------------------------------------
-- 10. Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles              enable row level security;
alter table public.profile_access_audit  enable row level security;

-- profiles: a user reads their own row; an active admin reads all rows.
-- No INSERT policy  -> direct inserts denied (only the auth trigger writes).
-- No UPDATE policy  -> direct updates denied (only RPCs write).
-- No DELETE policy  -> direct deletes denied (only auth.users cascade removes).
create policy profiles_select_self_or_admin
  on public.profiles
  for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

-- profile_access_audit: readable only by active admins; no client writes.
create policy audit_select_admin
  on public.profile_access_audit
  for select
  to authenticated
  using (public.is_admin());

-- -----------------------------------------------------------------------------
-- 11. Least-privilege grants
-- -----------------------------------------------------------------------------

-- Table privileges: authenticated may only SELECT (further filtered by RLS).
-- All writes go through SECURITY DEFINER RPCs, which run as the table owner
-- and therefore bypass these table grants and RLS. `anon` and `service_role`
-- receive no direct access: in particular, `service_role` must not retain its
-- default TRUNCATE / TRIGGER privileges over the append-only audit trail.
revoke all on table public.profiles             from anon, authenticated, service_role;
revoke all on table public.profile_access_audit from anon, authenticated, service_role;
grant select on table public.profiles             to authenticated;
grant select on table public.profile_access_audit to authenticated;

-- Function privileges: strip the implicit EXECUTE-to-PUBLIC on every function,
-- then grant back the minimum. Trigger functions are never granted (they fire
-- as part of the triggering statement, not via direct EXECUTE).
revoke execute on function public.tg_set_updated_at()               from public;
revoke execute on function public.tg_handle_new_user()              from public;
revoke execute on function public.current_user_role()               from public;
revoke execute on function public.is_active_user()                  from public;
revoke execute on function public.is_admin()                        from public;
revoke execute on function public.admin_set_user_role(uuid, public.app_role, uuid) from public;
revoke execute on function public.admin_set_user_active(uuid, boolean, uuid)       from public;
revoke execute on function public.set_display_name(text)            from public;

-- Helpers must be executable by authenticated because they are referenced by
-- RLS policies (policy predicates run as the querying role). They only reveal
-- the caller's own role/status, so direct invocation is harmless.
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_active_user()    to authenticated;
grant execute on function public.is_admin()          to authenticated;

-- Explicitly invocable RPCs.
grant execute on function public.admin_set_user_role(uuid, public.app_role, uuid) to authenticated;
grant execute on function public.admin_set_user_active(uuid, boolean, uuid)       to authenticated;
grant execute on function public.set_display_name(text)            to authenticated;

-- =============================================================================
-- End of migration.
-- =============================================================================
