-- =============================================================================
-- Migration: fix_farm_media_driver_rls
--
-- HOTFIX for DRIVER-FARM-REFERENCE-LAZY-LOAD + PRIVATE-STORAGE-IMAGE-FIX.
--
-- ROOT CAUSE (confirmed by simulating a real Driver session against Cloud):
-- public.routes and public.drivers have NO select RLS policy at all for the
-- driver role (routes_select_operational_roles/drivers_select_fleet_managers
-- both only cover administrator/t1_programmer - every existing Driver read
-- flows through a SECURITY DEFINER RPC, e.g. driver_route_detail, which
-- bypasses RLS as the function owner). The four farm_reference_media/
-- storage.objects RLS policies written in 20260818140000, by contrast, ran a
-- raw "exists (select 1 from routes r join drivers d ...)" subquery directly
-- inside a policy evaluated AS the plain authenticated role - which is not a
-- SECURITY DEFINER context, so that subquery is itself subject to routes'/
-- drivers' own RLS and silently sees zero rows for every Driver, always.
-- This is what produced the infinite spinner: createSignedUrls() legitimately
-- got denied by Storage RLS for every Driver, with no error surfaced by the
-- old all-or-nothing loading state (fixed separately, on the frontend).
-- The identical bug also silently blocked the Driver INSERT path (Storage
-- upload and the farm_reference_media metadata insert) - never yet reported
-- because no Driver upload had been attempted in Cloud before this fix.
--
-- FIX: two small SECURITY DEFINER helper functions (same pattern as the
-- already-existing farm_reference_summary) that re-run the exact same checks
-- bypassing routes'/drivers' RLS, granted EXECUTE to authenticated (required
-- - a policy still needs privilege to call the function, SECURITY DEFINER
-- only changes whose privileges the function BODY runs with). The four
-- policies are dropped and recreated to call these helpers instead of the
-- broken raw subquery. Authorization scope is unchanged - still exactly
-- "Driver -> Ruta asignada -> Farm -> media" (this fix corrects how that
-- check is evaluated, not what it allows); administrator/t1_programmer
-- branches (which never depended on routes/drivers RLS) are untouched.
-- =============================================================================

begin;

create function public.farm_driver_has_route_to_farm(p_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.routes r
    join public.drivers d on d.id = r.driver_id
    where d.profile_id = auth.uid()
      and r.farm_id = p_farm_id
  );
$$;

alter function public.farm_driver_has_route_to_farm(uuid) owner to postgres;
comment on function public.farm_driver_has_route_to_farm(uuid) is
  'True if the calling Driver (resolved server-side via drivers.profile_id = auth.uid(), bypassing routes''/drivers'' own RLS as SECURITY DEFINER) has ever had a Route to this Granja. Used only to authorize read access to that Granja''s shared reference photos (farm_reference_media table RLS and Storage RLS) - never trusted with farm_id from the client beyond what it checks against.';
revoke execute on function public.farm_driver_has_route_to_farm(uuid) from public, anon, service_role;
grant execute on function public.farm_driver_has_route_to_farm(uuid) to authenticated;

create function public.farm_driver_can_upload_media(p_farm_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.routes r
    join public.drivers d on d.id = r.driver_id
    where d.profile_id = auth.uid()
      and r.farm_id = p_farm_id
      and r.arrived_farm_at is not null
  );
$$;

alter function public.farm_driver_can_upload_media(uuid) owner to postgres;
comment on function public.farm_driver_can_upload_media(uuid) is
  'True if the calling Driver has a Route to this Granja that has reached arrived_farm_at - the same gate as driver_add_farm_note. Used to authorize Driver uploads (farm_reference_media insert and the matching Storage object insert).';
revoke execute on function public.farm_driver_can_upload_media(uuid) from public, anon, service_role;
grant execute on function public.farm_driver_can_upload_media(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- public.farm_reference_media: replace the driver branch of SELECT and the
-- driver INSERT policy to use the helpers above.
-- -----------------------------------------------------------------------------
drop policy farm_reference_media_select_operational_and_shared on public.farm_reference_media;
create policy farm_reference_media_select_operational_and_shared
  on public.farm_reference_media
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and is_active
    and (
      (select public.current_user_role()) in ('administrator'::public.app_role, 't1_programmer'::public.app_role)
      or public.farm_driver_has_route_to_farm(farm_id)
    )
  );

drop policy farm_reference_media_insert_driver on public.farm_reference_media;
create policy farm_reference_media_insert_driver
  on public.farm_reference_media
  for insert
  to authenticated
  with check (
    (select public.current_user_role()) = 'driver'::public.app_role
    and uploaded_by_profile_id = (select auth.uid())
    and route_id is not null
    and public.farm_driver_can_upload_media(farm_id)
  );

-- -----------------------------------------------------------------------------
-- storage.objects (bucket_id = 'farm-reference-media' only): same fix.
-- -----------------------------------------------------------------------------
drop policy farm_reference_media_storage_select on storage.objects;
create policy farm_reference_media_storage_select
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'farm-reference-media'
    and (
      (select public.is_admin())
      or (select public.current_user_role()) = 't1_programmer'::public.app_role
      or public.farm_driver_has_route_to_farm(((storage.foldername(name))[2])::uuid)
    )
  );

drop policy farm_reference_media_storage_insert_driver on storage.objects;
create policy farm_reference_media_storage_insert_driver
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'farm-reference-media'
    and (storage.foldername(name))[1] = 'farms'
    and (storage.foldername(name))[3] = 'references'
    and (select public.current_user_role()) = 'driver'::public.app_role
    and public.farm_driver_can_upload_media(((storage.foldername(name))[2])::uuid)
  );

commit;
