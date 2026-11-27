-- Cuerpos extraídos de migraciones versionadas.
create or replace function public.admin_set_user_role(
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

create or replace function public.admin_set_user_active(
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

create or replace function public.purchase_order_commercial_list()
returns setof jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception using errcode='P0001', message='purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,'buyer'::public.app_role,'t1_programmer'::public.app_role) then raise exception using errcode='P0001', message='purchase_order.forbidden'; end if;
  for v_id in select id from public.purchase_orders order by dispatch_date desc, code desc loop return next public.purchase_order_commercial_detail(v_id::text); end loop;
end;
$$;

create or replace function public.purchase_order_operational_list()
returns setof jsonb language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception using errcode='P0001', message='purchase_order.unauthenticated'; end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,'t1_programmer'::public.app_role) then raise exception using errcode='P0001', message='purchase_order.forbidden'; end if;
  for v_id in select id from public.purchase_orders order by dispatch_date desc, code desc loop return next public.purchase_order_operational_detail(v_id::text); end loop;
end;
$$;
revoke execute on function public.admin_set_user_role(uuid,public.app_role,uuid),public.admin_set_user_active(uuid,boolean,uuid),public.purchase_order_commercial_list(),public.purchase_order_operational_list() from public,anon,service_role;
grant execute on function public.admin_set_user_role(uuid,public.app_role,uuid),public.admin_set_user_active(uuid,boolean,uuid),public.purchase_order_commercial_list(),public.purchase_order_operational_list() to authenticated;
