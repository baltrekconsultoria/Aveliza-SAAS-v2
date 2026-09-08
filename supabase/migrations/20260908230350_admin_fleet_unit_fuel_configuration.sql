-- =============================================================================
-- Migration: admin_fleet_unit_fuel_configuration
--
-- Checkpoint 4D.1. Administrative read/write access to which fuel_types a
-- given fleet_unit may log mileage/fuel against. The model already exists
-- (20260819090000_mileage_fuel_tracking.sql): public.fuel_types (technical
-- catalog) and public.fleet_unit_fuel_types (N:M, PK (fleet_unit_id,
-- fuel_type_id)). Neither table has ever had a direct grant to
-- authenticated, and this migration does not change that -- both RPCs below
-- are the ONLY administrative contract for this configuration; every real
-- read/write still flows through a SECURITY DEFINER function, exactly like
-- the rest of the Kilometraje y combustible module. No new columns, no new
-- policies, N:M support preserved exactly as-is. UI is a later checkpoint
-- (4D.2).
--
-- public.admin_fleet_unit_fuel_config(jsonb)       read-only
-- public.admin_set_fleet_unit_fuel_types(jsonb)    read-write, transactional
--
-- BUSINESS RULE (both RPCs, enforced authoritatively in the setter): a
-- fleet_unit must end up with AT LEAST ONE currently-active compatible fuel
-- type -- driver_create_mileage_fuel_log already blocks a Driver from
-- logging mileage for a unit with no active, associated fuel type, so the
-- setter must never leave a unit in that state. A fuel_type already
-- associated with a unit, even if later deactivated, may be kept selected
-- (so a historical assignment never silently disappears from the Editar
-- unidad screen), but an inactive fuel_type can never be newly attached to
-- ANY unit that did not already have it.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. admin_fleet_unit_fuel_config -- read-only. Returns every active
--    fuel_type plus any fuel_type currently associated with the unit even
--    if inactive (so a historical/inactive assignment does not silently
--    vanish from the Editar unidad screen), each flagged with whether it is
--    currently selected for this unit.
-- -----------------------------------------------------------------------------
create function public.admin_fleet_unit_fuel_config(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_fleet_unit_id uuid;
  v_fuel_types jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user() or public.current_user_role() <> 'administrator'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  -- Strict: exactly {fleet_unit_id}, no more, no less.
  for v_key in select key from pg_catalog.jsonb_object_keys(p_payload) as key loop
    if v_key <> 'fleet_unit_id' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
  end loop;
  if not p_payload ? 'fleet_unit_id' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  if pg_catalog.jsonb_typeof(p_payload -> 'fleet_unit_id') <> 'string'
     or p_payload ->> 'fleet_unit_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_fleet_unit_id := (p_payload ->> 'fleet_unit_id')::uuid;

  if not exists (select 1 from public.fleet_units u where u.id = v_fleet_unit_id) then
    raise exception using errcode = 'P0001', message = 'fleet_unit.not_found';
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', ft.id, 'code', ft.code, 'name', ft.name,
      'is_active', ft.is_active,
      'selected', (fuft.fuel_type_id is not null)
    ) order by ft.is_active desc, ft.name, ft.code), '[]'::jsonb)
    into v_fuel_types
    from public.fuel_types ft
    left join public.fleet_unit_fuel_types fuft
      on fuft.fuel_type_id = ft.id and fuft.fleet_unit_id = v_fleet_unit_id
   where ft.is_active or fuft.fleet_unit_id is not null;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'fleet_unit_id', v_fleet_unit_id,
      'fuel_types', v_fuel_types
    )
  );
end;
$$;

comment on function public.admin_fleet_unit_fuel_config(jsonb) is
  'Administrator-only, read-only. Returns every active fuel_type plus any fuel_type currently associated with the given fleet_unit even if inactive (so a historical/deactivated assignment never silently disappears from the Editar unidad screen) -- each row carries selected=true when currently associated with this unit. Ordered is_active desc, then name/code for a stable display order. fleet_units.id must exist (fleet_unit.not_found otherwise). public.fuel_types/public.fleet_unit_fuel_types keep zero direct grants to authenticated -- this RPC (SECURITY DEFINER) is the only read contract.';
revoke execute on function public.admin_fleet_unit_fuel_config(jsonb) from public, anon, service_role;
grant execute on function public.admin_fleet_unit_fuel_config(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 2. admin_set_fleet_unit_fuel_types -- read-write, transactional (the
--    entire validate + replace + audit sequence runs inside this single SQL
--    call, so it fails or completes as one unit; no explicit begin/commit
--    needed inside a plpgsql function body).
-- -----------------------------------------------------------------------------
create function public.admin_set_fleet_unit_fuel_types(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_key text;
  v_fleet_unit_id uuid;
  v_fuel_type_ids uuid[] := '{}';
  v_id_text text;
  v_id uuid;
  v_deleted_count integer;
  v_inserted_count integer;
  v_fuel_types jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user() or public.current_user_role() <> 'administrator'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  -- Strict: exactly {fleet_unit_id, fuel_type_ids}, no more, no less.
  for v_key in select key from pg_catalog.jsonb_object_keys(p_payload) as key loop
    if v_key not in ('fleet_unit_id', 'fuel_type_ids') then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
  end loop;
  if not p_payload ? 'fleet_unit_id' or not p_payload ? 'fuel_type_ids' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  if pg_catalog.jsonb_typeof(p_payload -> 'fleet_unit_id') <> 'string'
     or p_payload ->> 'fleet_unit_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_fleet_unit_id := (p_payload ->> 'fleet_unit_id')::uuid;

  -- Row lock on the target fleet_unit, held until end of transaction -- this
  -- doubles as the existence check (one query, not two) and serializes
  -- concurrent admin_set_fleet_unit_fuel_types calls for the SAME unit
  -- (Admin A and Admin B saving UNT-X at once), without blocking any other
  -- unit. Everything below that reads/mutates fleet_unit_fuel_types for
  -- this unit, and the final audit UPDATE on fleet_units itself, happens
  -- only after this lock is held, so no concurrent call can interleave its
  -- own DELETE/INSERT in between. Also coordinates correctly with a normal
  -- concurrent UPDATE of this same fleet_unit row.
  perform 1 from public.fleet_units where id = v_fleet_unit_id for update;
  if not found then
    raise exception using errcode = 'P0001', message = 'fleet_unit.not_found';
  end if;

  if pg_catalog.jsonb_typeof(p_payload -> 'fuel_type_ids') <> 'array' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if pg_catalog.jsonb_array_length(p_payload -> 'fuel_type_ids') < 1 then
    raise exception using errcode = 'P0001', message = 'fleet_unit_fuel.empty_selection';
  end if;
  if pg_catalog.jsonb_array_length(p_payload -> 'fuel_type_ids') > 20 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  for v_id_text in select value from pg_catalog.jsonb_array_elements_text(p_payload -> 'fuel_type_ids') as value loop
    if v_id_text !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_id := v_id_text::uuid;
    if v_id = any(v_fuel_type_ids) then
      raise exception using errcode = 'P0001', message = 'fleet_unit_fuel.duplicate_fuel_type';
    end if;
    v_fuel_type_ids := v_fuel_type_ids || v_id;
  end loop;

  -- Each selected id must exist in fuel_types AND be either active, or
  -- already associated with THIS SAME unit (so a deactivated-but-kept
  -- assignment can be preserved). An inactive fuel_type can never be newly
  -- attached here -- not to this unit, and not to any other.
  if exists (
    select 1 from unnest(v_fuel_type_ids) as selected(id)
    where not exists (
      select 1 from public.fuel_types ft
       where ft.id = selected.id
         and (
           ft.is_active
           or exists (
             select 1 from public.fleet_unit_fuel_types fuft
              where fuft.fleet_unit_id = v_fleet_unit_id
                and fuft.fuel_type_id = selected.id
           )
         )
    )
  ) then
    raise exception using errcode = 'P0001', message = 'fleet_unit_fuel.invalid_selection';
  end if;

  -- The final selection must retain at least one ACTIVE fuel type -- the
  -- Driver form blocks mileage logging entirely for a unit with none.
  if not exists (
    select 1 from unnest(v_fuel_type_ids) as selected(id)
    join public.fuel_types ft on ft.id = selected.id
    where ft.is_active
  ) then
    raise exception using errcode = 'P0001', message = 'fleet_unit_fuel.no_active_fuel';
  end if;

  -- Atomic, surgical replacement: remove only what was deselected, add only
  -- what is newly selected -- never a blind delete-all-then-reinsert-all,
  -- so an untouched association keeps its original created_at.
  delete from public.fleet_unit_fuel_types
   where fleet_unit_id = v_fleet_unit_id
     and fuel_type_id <> all(v_fuel_type_ids);
  get diagnostics v_deleted_count = row_count;

  insert into public.fleet_unit_fuel_types (fleet_unit_id, fuel_type_id)
  select v_fleet_unit_id, selected.id
    from unnest(v_fuel_type_ids) as selected(id)
  on conflict (fleet_unit_id, fuel_type_id) do nothing;
  get diagnostics v_inserted_count = row_count;

  -- Touch fleet_units only when the configuration actually changed, so its
  -- normal audit trigger (fleet_units_normalize_audit, untouched here) marks
  -- updated_at/updated_by -- an innocuous, explicit UPDATE that never sets
  -- id/code/created_at/created_by (the trigger protects those on UPDATE
  -- regardless of what is passed).
  if v_deleted_count > 0 or v_inserted_count > 0 then
    update public.fleet_units set updated_at = now() where id = v_fleet_unit_id;
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', ft.id, 'code', ft.code, 'name', ft.name, 'is_active', ft.is_active
    ) order by ft.is_active desc, ft.name, ft.code), '[]'::jsonb)
    into v_fuel_types
    from public.fleet_unit_fuel_types fuft
    join public.fuel_types ft on ft.id = fuft.fuel_type_id
   where fuft.fleet_unit_id = v_fleet_unit_id;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'fleet_unit_id', v_fleet_unit_id,
      'fuel_types', v_fuel_types
    )
  );
end;
$$;

comment on function public.admin_set_fleet_unit_fuel_types(jsonb) is
  'Administrator-only. Replaces, transactionally within this single call, the full set of fuel_types a fleet_unit may log mileage/fuel against. Acquires a FOR UPDATE row lock on the target fleet_units row right after validating fleet_unit_id''s format (also serving as the existence check, fleet_unit.not_found if missing) and before reading/mutating fleet_unit_fuel_types or fleet_units itself -- held until end of transaction, this serializes concurrent admin_set_fleet_unit_fuel_types calls for the SAME unit (never a global lock; other units are unaffected) and coordinates correctly with a concurrent plain UPDATE of that unit. fuel_type_ids: 1..20 unique UUID strings. Each id must exist in fuel_types and be either active or already associated with THIS unit (preserves a deactivated-but-kept historical assignment; never lets an inactive fuel_type be newly attached to any unit) -- fleet_unit_fuel.invalid_selection otherwise. The final selection must keep at least one active fuel_type (fleet_unit_fuel.no_active_fuel otherwise) -- driver_create_mileage_fuel_log already blocks mileage logging entirely for a unit with none. Replacement is surgical (delete only deselected rows, insert only new ones via ON CONFLICT DO NOTHING), never a blind delete-all/reinsert-all. fleet_units is touched with an innocuous UPDATE (protected columns are reset by fleet_units_normalize_audit regardless) only when the configuration actually changed, so its normal audit trigger records updated_at/updated_by. Returns the final selected fuel_types only. public.fuel_types/public.fleet_unit_fuel_types keep zero direct grants to authenticated and no new policies -- this RPC is the only write contract.';
revoke execute on function public.admin_set_fleet_unit_fuel_types(jsonb) from public, anon, service_role;
grant execute on function public.admin_set_fleet_unit_fuel_types(jsonb) to authenticated;

commit;

-- =============================================================================
-- End of migration.
-- =============================================================================
