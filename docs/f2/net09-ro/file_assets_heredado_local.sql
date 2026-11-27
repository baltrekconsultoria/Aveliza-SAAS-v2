-- Cuerpos extraídos de las migraciones versionadas.
create or replace function public.file_asset_entity_authorized(
  p_actor_user_id uuid,
  p_entity_type text,
  p_entity_id uuid,
  p_action text
) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor_ok boolean;
  v_actor_active boolean;
  v_actor_role public.app_role;
begin
  if p_action is null or p_action not in ('upload', 'view', 'finalize') then
    raise exception 'file_asset_entity_authorized_invalid_action: %', p_action using errcode = '22023';
  end if;
  if p_entity_type is distinct from 'farm' and p_entity_type is distinct from 'mileage_fuel_log' then
    return 'invalid_entity_type';
  end if;
  if p_entity_type = 'farm' then
    select (p.is_active and p.role = 'administrator'::public.app_role) into v_actor_ok
      from public.profiles p where p.id = p_actor_user_id;
    if not coalesce(v_actor_ok, false) then return 'forbidden'; end if;
    if not exists (select 1 from public.farms f where f.id = p_entity_id) then return 'entity_not_found'; end if;
    return 'allowed';
  end if;

  select p.is_active, p.role into v_actor_active, v_actor_role
    from public.profiles p where p.id = p_actor_user_id;
  if not coalesce(v_actor_active, false) or v_actor_role is null
     or v_actor_role not in ('administrator'::public.app_role, 't1_programmer'::public.app_role, 'driver'::public.app_role) then
    return 'forbidden';
  end if;

  if v_actor_role in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
    if p_action <> 'view' then return 'forbidden'; end if;
    if not exists (select 1 from public.vehicle_mileage_fuel_logs l where l.id = p_entity_id) then
      return 'entity_not_found';
    end if;
    return 'allowed';
  end if;

  if exists (
    select 1 from public.vehicle_mileage_fuel_logs l
    join public.drivers d on d.id = l.driver_id
    where l.id = p_entity_id and l.created_by_profile_id = p_actor_user_id and d.profile_id = p_actor_user_id
  ) then return 'allowed'; end if;
  return 'forbidden';
end;
$$;

create or replace function public.file_asset_can_upload(
  p_entity_type text,
  p_entity_id   uuid
) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.file_asset_entity_authorized(auth.uid(), p_entity_type, p_entity_id, 'upload');
$$;

create or replace function public.file_asset_can_view(
  p_entity_type text,
  p_entity_id   uuid
) returns text
language sql
stable
security definer
set search_path = ''
as $$
  select public.file_asset_entity_authorized(auth.uid(), p_entity_type, p_entity_id, 'view');
$$;

create or replace function public.file_asset_can_finalize(
  p_file_id uuid
) returns text
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_actor       uuid := auth.uid();
  v_is_active   boolean;
  v_role        public.app_role;
  v_entity_type text;
  v_entity_id   uuid;
begin
  select p.is_active, p.role
    into v_is_active, v_role
    from public.profiles p
   where p.id = v_actor;

  -- role NULL-safe: profiles.role es nullable. "not in (...)" es
  -- null-unsafe (v_role NOT IN (...) evalua a NULL, nunca a TRUE, cuando
  -- v_role es NULL), por lo que "v_role is null or" es obligatorio aqui --
  -- de lo contrario un profile activo con role NULL pasaria este chequeo
  -- sin ser ni administrator ni driver.
  if not found
     or not coalesce(v_is_active, false)
     or v_role is null
     or v_role not in ('administrator'::public.app_role, 'driver'::public.app_role) then
    return 'forbidden';
  end if;

  if v_role = 'administrator'::public.app_role then
    -- Administrator (farm): comportamiento preservado -- consulta la fila
    -- por id, inexistente -> entity_not_found, y delega directo.
    select fa.entity_type, fa.entity_id
      into v_entity_type, v_entity_id
      from public.file_assets fa
     where fa.id = p_file_id;

    if not found then
      return 'entity_not_found';
    end if;

    return public.file_asset_entity_authorized(v_actor, v_entity_type, v_entity_id, 'finalize');
  end if;

  -- Driver: UNICA consulta condicionada por id Y uploaded_by a la vez. Un
  -- file_id inexistente y un file_id ajeno son DELIBERADAMENTE
  -- indistinguibles aqui -- ambos retornan forbidden, sin una segunda
  -- consulta que revele cual de los dos casos ocurrio (cierra el
  -- existence oracle / IDOR vs UUIDs ajenos). Si la fila existe y es suya,
  -- se delega a file_asset_entity_authorized, que vuelve a validar
  -- ownership del mileage log de forma independiente -- nunca se confia
  -- solo en uploaded_by.
  select fa.entity_type, fa.entity_id
    into v_entity_type, v_entity_id
    from public.file_assets fa
   where fa.id = p_file_id
     and fa.uploaded_by = v_actor;

  if not found then
    return 'forbidden';
  end if;

  return public.file_asset_entity_authorized(v_actor, v_entity_type, v_entity_id, 'finalize');
end;
$$;
revoke execute on function public.file_asset_entity_authorized(uuid,text,uuid,text) from public,anon,authenticated,service_role;
revoke execute on function public.file_asset_can_upload(text,uuid),public.file_asset_can_view(text,uuid),public.file_asset_can_finalize(uuid) from public,anon,service_role;
grant execute on function public.file_asset_can_upload(text,uuid),public.file_asset_can_view(text,uuid),public.file_asset_can_finalize(uuid) to authenticated;
