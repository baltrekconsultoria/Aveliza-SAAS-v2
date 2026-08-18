-- =============================================================================
-- Migration: mileage_fuel_single_reading
--
-- Checkpoint MILEAGE-FUEL-LOGS-V2. The module built in 20260819090000 is
-- still in development (no QA continued past that checkpoint) and is
-- redesigned here per a confirmed business-rule change, BEFORE any real
-- data exists. This migration is purely additive on top of the already-
-- applied 20260819090000 - that file is never edited.
--
-- ONE TEST ROW EXISTED from manual QA of the prior design (odometer
-- 1500->3200 across RT via the old start/end model, created 2026-08-18
-- 21:35 by the Carlos Medina Salazar test driver) - deleted below, since
-- the old two-odometer-per-route shape has no meaningful 1:1 mapping onto
-- the new single-reading model. Disclosed explicitly in this checkpoint's
-- report.
--
-- MODEL CHANGE: odometer_start_km/odometer_end_km per Route -> a single
-- odometer_km reading per submission, on the cabecera (vehicle_mileage_
-- fuel_logs), compared only against the previous CONFIRMED reading of the
-- SAME fleet_unit_id (never a Route's own estimated distance, never a
-- farm's referential travel km). vehicle_mileage_fuel_log_routes becomes a
-- pure optional link table (0, 1 or many Routes may be tied to a reading,
-- purely for traceability - never a source of distance/fuel data, which
-- always belongs to the reading as a whole).
--
-- previous_odometer_km/distance_km/efficiency_km_per_liter can no longer
-- be plain GENERATED columns (a generated expression cannot look at other
-- rows), so a BEFORE INSERT trigger computes them instead - unconditionally
-- overwriting whatever the inserting RPC supplied, under an advisory lock
-- keyed by fleet_unit_id so two concurrent readings for the same vehicle
-- can never both compute against the same "previous" row (section 43).
-- fuel_quantity_liters remains a true GENERATED column - it only needs the
-- same row's fuel_quantity/fuel_unit, exactly as before.
--
-- PHOTO EVIDENCE: new private bucket 'mileage-fuel-evidence', separate
-- from farm-reference-media per the checkpoint's own instruction (verified
-- no existing bucket already covers this before creating it). Authorization
-- again goes through small SECURITY DEFINER helpers rather than a raw
-- policy subquery against routes/drivers/vehicle_mileage_fuel_logs directly
-- - the same lesson from the farm-photo Storage RLS bug two checkpoints
-- ago (public.drivers/public.routes have no SELECT RLS for the driver
-- role at all).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 0. Remove the one pre-existing test row (see header comment).
-- -----------------------------------------------------------------------------
delete from public.vehicle_mileage_fuel_log_routes
 where log_id in (select id from public.vehicle_mileage_fuel_logs);
delete from public.vehicle_mileage_fuel_logs;

-- -----------------------------------------------------------------------------
-- 1. vehicle_mileage_fuel_log_routes becomes a pure link table.
-- -----------------------------------------------------------------------------
alter table public.vehicle_mileage_fuel_log_routes
  drop constraint vehicle_mileage_fuel_log_routes_trip_direction_check,
  drop constraint vehicle_mileage_fuel_log_routes_fuel_unit_check,
  drop constraint vehicle_mileage_fuel_log_routes_odometer_start_check,
  drop constraint vehicle_mileage_fuel_log_routes_odometer_end_check,
  drop constraint vehicle_mileage_fuel_log_routes_fuel_quantity_check;

alter table public.vehicle_mileage_fuel_log_routes
  drop column distance_km,
  drop column efficiency_km_per_liter,
  drop column fuel_quantity_liters,
  drop column trip_direction,
  drop column odometer_start_km,
  drop column odometer_end_km,
  drop column fuel_quantity,
  drop column fuel_unit;

alter table public.vehicle_mileage_fuel_log_routes
  add constraint vehicle_mileage_fuel_log_routes_log_route_key unique (log_id, route_id);

comment on table public.vehicle_mileage_fuel_log_routes is 'Optional traceability link: which Route(s), if any, a mileage/fuel reading (vehicle_mileage_fuel_logs) relates to. Carries no numeric data of its own - odometer/distance/fuel always belong to the reading as a whole, never split or duplicated per Route.';

-- -----------------------------------------------------------------------------
-- 2. vehicle_mileage_fuel_logs: single odometer reading + fuel + optional
--    trip_direction metadata + optional photo evidence pointer. Table is
--    empty (row 0 removed above), so NOT NULL columns are added directly,
--    no backfill needed.
-- -----------------------------------------------------------------------------
alter table public.vehicle_mileage_fuel_logs
  add column recorded_at timestamptz not null,
  add column odometer_km numeric not null,
  add column previous_odometer_km numeric,
  add column distance_km numeric,
  add column fuel_quantity numeric not null,
  add column fuel_unit text not null,
  add column fuel_quantity_liters numeric generated always as (
    case when fuel_unit = 'liter' then fuel_quantity else fuel_quantity * 3.785411784 end
  ) stored,
  add column efficiency_km_per_liter numeric,
  add column trip_direction text,
  add column odometer_photo_bucket text,
  add column odometer_photo_path text;

alter table public.vehicle_mileage_fuel_logs
  add constraint vehicle_mileage_fuel_logs_odometer_km_check check (odometer_km >= 0),
  add constraint vehicle_mileage_fuel_logs_previous_odometer_km_check check (previous_odometer_km is null or previous_odometer_km >= 0),
  add constraint vehicle_mileage_fuel_logs_distance_km_check check (distance_km is null or distance_km >= 0),
  add constraint vehicle_mileage_fuel_logs_fuel_quantity_check check (fuel_quantity > 0),
  add constraint vehicle_mileage_fuel_logs_fuel_unit_check check (fuel_unit in ('liter', 'gallon')),
  add constraint vehicle_mileage_fuel_logs_trip_direction_check check (trip_direction is null or trip_direction in ('outbound', 'return', 'round_trip')),
  add constraint vehicle_mileage_fuel_logs_photo_pair_check check ((odometer_photo_bucket is null) = (odometer_photo_path is null)),
  add constraint vehicle_mileage_fuel_logs_photo_bucket_check check (odometer_photo_bucket is null or odometer_photo_bucket = 'mileage-fuel-evidence');

comment on column public.vehicle_mileage_fuel_logs.odometer_km is 'The single odometer reading for this submission. Any value > 0 is valid - a vehicle is never assumed to start from 0 (section 10).';
comment on column public.vehicle_mileage_fuel_logs.previous_odometer_km is 'The previous CONFIRMED reading''s odometer_km for the same fleet_unit_id, resolved and locked by the BEFORE INSERT trigger below - never accepted from the client. NULL means this is the vehicle''s baseline (first-ever reading).';
comment on column public.vehicle_mileage_fuel_logs.distance_km is 'odometer_km - previous_odometer_km, computed by the trigger. NULL (never 0) when there is no previous reading - 0 would falsely mean "no distance travelled" when the real meaning is "no reference yet" (section 8).';
comment on column public.vehicle_mileage_fuel_logs.trip_direction is 'Operational metadata only (section 17) - never affects distance_km, which always comes from the odometer delta.';
comment on column public.vehicle_mileage_fuel_logs.odometer_photo_path is 'Path within the private mileage-fuel-evidence bucket. Never a signed URL (those are always resolved on demand, client-side, and never persisted).';

create index vehicle_mileage_fuel_logs_fleet_unit_recorded_idx on public.vehicle_mileage_fuel_logs (fleet_unit_id, recorded_at desc);

grant update (odometer_photo_bucket, odometer_photo_path) on table public.vehicle_mileage_fuel_logs to authenticated;

-- -----------------------------------------------------------------------------
-- 3. BEFORE INSERT trigger: resolves previous_odometer_km/distance_km/
--    efficiency_km_per_liter server-side, unconditionally overwriting
--    whatever the inserting statement supplied, and blocks a reading that
--    is lower than the last confirmed one for the same vehicle (section 9).
--    Locked per fleet_unit_id so two concurrent inserts for the same
--    vehicle serialize instead of racing against the same "previous" row
--    (section 43) - same pg_advisory_xact_lock pattern already used for
--    automatic daily departure_order assignment.
-- -----------------------------------------------------------------------------
create function public.vehicle_mileage_fuel_logs_compute_reading()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_previous public.vehicle_mileage_fuel_logs%rowtype;
  v_liters numeric;
begin
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('vehicle_mileage_fuel_logs'),
    pg_catalog.hashtext(new.fleet_unit_id::text)
  );

  select * into v_previous
    from public.vehicle_mileage_fuel_logs
   where fleet_unit_id = new.fleet_unit_id
     and status = 'confirmed'
   order by recorded_at desc, created_at desc, id desc
   limit 1;

  if v_previous.id is null then
    new.previous_odometer_km := null;
    new.distance_km := null;
  else
    if new.odometer_km < v_previous.odometer_km then
      raise exception using errcode = 'P0001', message = 'mileage_log.odometer_below_previous';
    end if;
    new.previous_odometer_km := v_previous.odometer_km;
    new.distance_km := new.odometer_km - v_previous.odometer_km;
  end if;

  v_liters := case when new.fuel_unit = 'liter' then new.fuel_quantity else new.fuel_quantity * 3.785411784 end;
  if new.distance_km is not null and v_liters > 0 then
    new.efficiency_km_per_liter := new.distance_km / v_liters;
  else
    new.efficiency_km_per_liter := null;
  end if;

  return new;
end;
$$;

alter function public.vehicle_mileage_fuel_logs_compute_reading() owner to postgres;
comment on function public.vehicle_mileage_fuel_logs_compute_reading() is
  'BEFORE INSERT: resolves previous_odometer_km/distance_km/efficiency_km_per_liter against the last confirmed reading of the same fleet_unit_id, under a per-vehicle advisory lock. Blocks odometer_km < previous (raises mileage_log.odometer_below_previous); an equal reading is allowed through (the calling RPC surfaces it as a non-blocking warning, not this trigger).';

create trigger vehicle_mileage_fuel_logs_compute_reading_trigger
  before insert on public.vehicle_mileage_fuel_logs
  for each row execute function public.vehicle_mileage_fuel_logs_compute_reading();

-- -----------------------------------------------------------------------------
-- 4. Ownership helpers (SECURITY DEFINER - bypass routes/drivers/
--    vehicle_mileage_fuel_logs RLS exactly like farm_reference_summary/
--    farm_driver_has_route_to_farm before them). Used by the corrected RLS
--    policies below and by the Storage policies in section 6.
-- -----------------------------------------------------------------------------
create function public.mileage_log_owned_by_current_driver(p_log_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.vehicle_mileage_fuel_logs l
    join public.drivers d on d.id = l.driver_id
    where l.id = p_log_id
      and d.profile_id = auth.uid()
  );
$$;

alter function public.mileage_log_owned_by_current_driver(uuid) owner to postgres;
comment on function public.mileage_log_owned_by_current_driver(uuid) is
  'True if the calling Driver (resolved via drivers.profile_id = auth.uid(), bypassing RLS as SECURITY DEFINER) owns this mileage/fuel log. Used for the Driver''s own-row RLS and the photo-evidence Storage SELECT policy.';
revoke execute on function public.mileage_log_owned_by_current_driver(uuid) from public, anon, service_role;
grant execute on function public.mileage_log_owned_by_current_driver(uuid) to authenticated;

create function public.mileage_log_photo_path_authorized(p_log_id uuid, p_path_fleet_unit_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.vehicle_mileage_fuel_logs l
    join public.drivers d on d.id = l.driver_id
    where l.id = p_log_id
      and l.fleet_unit_id = p_path_fleet_unit_id
      and d.profile_id = auth.uid()
  );
$$;

alter function public.mileage_log_photo_path_authorized(uuid, uuid) owner to postgres;
comment on function public.mileage_log_photo_path_authorized(uuid, uuid) is
  'True if the calling Driver owns log p_log_id AND that log''s real fleet_unit_id matches p_path_fleet_unit_id - the second check defends against a crafted Storage path whose fleet_unit_id segment does not match the log actually being written to. Used by the mileage-fuel-evidence Storage INSERT/SELECT (Driver branch) policies.';
revoke execute on function public.mileage_log_photo_path_authorized(uuid, uuid) from public, anon, service_role;
grant execute on function public.mileage_log_photo_path_authorized(uuid, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. Fix the two defense-in-depth SELECT policies from 20260819090000,
--    which had the exact same raw-subquery-against-drivers bug as the
--    farm-photo Storage policies before this checkpoint (never actually
--    exploitable so far - nothing in the app calls these tables directly,
--    every read goes through an RPC - but corrected now while this code is
--    already open, to avoid the same class of bug resurfacing later).
-- -----------------------------------------------------------------------------
drop policy vehicle_mileage_fuel_logs_select_own_driver on public.vehicle_mileage_fuel_logs;
create policy vehicle_mileage_fuel_logs_select_own_driver
  on public.vehicle_mileage_fuel_logs
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) = 'driver'::public.app_role
    and public.mileage_log_owned_by_current_driver(id)
  );

drop policy vehicle_mileage_fuel_log_routes_select_own_driver on public.vehicle_mileage_fuel_log_routes;
create policy vehicle_mileage_fuel_log_routes_select_own_driver
  on public.vehicle_mileage_fuel_log_routes
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) = 'driver'::public.app_role
    and public.mileage_log_owned_by_current_driver(log_id)
  );

-- Allows the Driver to attach photo evidence to their own reading after
-- upload (section 46's suggested flow: create row -> upload to Storage ->
-- associate path). The column-level grant above is the real restriction -
-- this role check + ownership helper is the second, independent layer.
create policy vehicle_mileage_fuel_logs_update_own_driver_photo
  on public.vehicle_mileage_fuel_logs
  for update
  to authenticated
  using (
    (select public.current_user_role()) = 'driver'::public.app_role
    and public.mileage_log_owned_by_current_driver(id)
  )
  with check (
    (select public.current_user_role()) = 'driver'::public.app_role
    and public.mileage_log_owned_by_current_driver(id)
  );

-- -----------------------------------------------------------------------------
-- 6. Photo evidence: private bucket, separate from farm-reference-media
--    (verified no existing bucket already served this purpose). Object
--    names follow mileage-fuel/<fleet_unit_id>/<log_id>/odometer.<ext>;
--    storage.foldername(name) yields {'mileage-fuel', '<fleet_unit_id>',
--    '<log_id>'}.
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'mileage-fuel-evidence',
  'mileage-fuel-evidence',
  false,
  10485760,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do nothing;

create policy mileage_fuel_evidence_storage_select
  on storage.objects
  for select
  to authenticated
  using (
    bucket_id = 'mileage-fuel-evidence'
    and (
      (select public.is_admin())
      or public.mileage_log_photo_path_authorized(
           ((storage.foldername(name))[3])::uuid,
           ((storage.foldername(name))[2])::uuid
         )
    )
  );

create policy mileage_fuel_evidence_storage_insert
  on storage.objects
  for insert
  to authenticated
  with check (
    bucket_id = 'mileage-fuel-evidence'
    and (storage.foldername(name))[1] = 'mileage-fuel'
    and (select public.current_user_role()) = 'driver'::public.app_role
    and public.mileage_log_photo_path_authorized(
          ((storage.foldername(name))[3])::uuid,
          ((storage.foldername(name))[2])::uuid
        )
  );

-- No UPDATE/DELETE storage policy: evidence is immutable and never
-- physically removed by this checkpoint, matching the farm-photo pattern.

-- -----------------------------------------------------------------------------
-- 7. RPCs.
-- -----------------------------------------------------------------------------

-- 7a. Replaces driver_resolve_mileage_log_vehicle (Route-derived vehicle no
--     longer exists as a concept). Returns the Driver's currently eligible
--     vehicle(s) from driver_fleet_assignments (today always 0 or 1, per
--     that table's own one-active-assignment-per-driver exclusion index -
--     returned as an array so the UI degrades correctly if that rule is
--     ever relaxed), each with its compatible fuel types and last odometer
--     reading (continuity hint only - the real block is server-side in
--     driver_create_mileage_fuel_log).
drop function if exists public.driver_resolve_mileage_log_vehicle(jsonb);

create function public.driver_mileage_log_vehicle_options(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_driver_id uuid;
  v_vehicles jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user() or public.current_user_role() <> 'driver'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  select d.id into v_driver_id from public.drivers d where d.profile_id = auth.uid();
  if v_driver_id is null then
    raise exception using errcode = 'P0001', message = 'driver.profile_not_linked';
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'fleet_unit_id', u.id, 'fleet_unit_code', u.code, 'fleet_unit_plate', u.plate, 'vehicle_type', u.vehicle_type,
      'fuel_types', (
        select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', ft.id, 'code', ft.code, 'name', ft.name
          ) order by ft.name), '[]'::jsonb)
        from public.fleet_unit_fuel_types fuft
        join public.fuel_types ft on ft.id = fuft.fuel_type_id
        where fuft.fleet_unit_id = u.id and ft.is_active
      ),
      'last_odometer_km', (
        select l.odometer_km
        from public.vehicle_mileage_fuel_logs l
        where l.fleet_unit_id = u.id and l.status = 'confirmed'
        order by l.recorded_at desc, l.created_at desc, l.id desc
        limit 1
      )
    ) order by u.code), '[]'::jsonb)
    into v_vehicles
    from public.driver_fleet_assignments a
    join public.fleet_units u on u.id = a.fleet_unit_id
   where a.driver_id = v_driver_id and a.end_date is null;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object('vehicles', v_vehicles)
  );
end;
$$;

comment on function public.driver_mileage_log_vehicle_options(jsonb) is
  'Driver-only, read-only. Returns the caller''s currently active driver_fleet_assignments vehicle(s) - never accepts a vehicle id from the client for this purpose - each with its compatible fuel types and last recorded odometer.';
revoke execute on function public.driver_mileage_log_vehicle_options(jsonb) from public, anon, service_role;
grant execute on function public.driver_mileage_log_vehicle_options(jsonb) to authenticated;

-- 7b. Create a single-reading log. fleet_unit_id is validated against
--     driver_fleet_assignments (never blindly trusted); route_ids is
--     optional (section 12/14) and only checked for ownership, never for
--     vehicle consistency (that whole concept is gone in this model).
--     distance_km/previous_odometer_km/efficiency_km_per_liter are never
--     accepted from the client - the BEFORE INSERT trigger (section 3)
--     computes and overwrites them unconditionally.
create or replace function public.driver_create_mileage_fuel_log(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_driver_id uuid;
  v_fleet_unit_id uuid;
  v_odometer_km numeric;
  v_fuel_type_id uuid;
  v_fuel_quantity numeric;
  v_fuel_unit text;
  v_trip_direction text;
  v_notes text;
  v_route_ids uuid[] := '{}';
  v_route_id_text text;
  v_log_id uuid;
  v_log public.vehicle_mileage_fuel_logs%rowtype;
  v_routes_json jsonb;
  v_warnings jsonb := '[]'::jsonb;
begin
  if v_actor is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user() or public.current_user_role() <> 'driver'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  select d.id into v_driver_id from public.drivers d where d.profile_id = v_actor;
  if v_driver_id is null then
    raise exception using errcode = 'P0001', message = 'driver.profile_not_linked';
  end if;

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  if not p_payload ? 'fleet_unit_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'fleet_unit_id') <> 'string'
     or p_payload ->> 'fleet_unit_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_fleet_unit_id := (p_payload ->> 'fleet_unit_id')::uuid;

  if not exists (
    select 1 from public.driver_fleet_assignments a
    where a.driver_id = v_driver_id and a.fleet_unit_id = v_fleet_unit_id and a.end_date is null
  ) then
    raise exception using errcode = 'P0001', message = 'mileage_log.vehicle_not_authorized';
  end if;

  if not p_payload ? 'odometer_km' or pg_catalog.jsonb_typeof(p_payload -> 'odometer_km') <> 'number' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_odometer_km := (p_payload ->> 'odometer_km')::numeric;
  if v_odometer_km < 0 then
    raise exception using errcode = 'P0001', message = 'mileage_log.invalid_odometer';
  end if;

  if not p_payload ? 'fuel_type_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'fuel_type_id') <> 'string'
     or p_payload ->> 'fuel_type_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_fuel_type_id := (p_payload ->> 'fuel_type_id')::uuid;

  if not exists (
    select 1 from public.fleet_unit_fuel_types fuft
    join public.fuel_types ft on ft.id = fuft.fuel_type_id
    where fuft.fleet_unit_id = v_fleet_unit_id and fuft.fuel_type_id = v_fuel_type_id and ft.is_active
  ) then
    raise exception using errcode = 'P0001', message = 'mileage_log.fuel_type_incompatible';
  end if;

  if not p_payload ? 'fuel_quantity' or pg_catalog.jsonb_typeof(p_payload -> 'fuel_quantity') <> 'number' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_fuel_quantity := (p_payload ->> 'fuel_quantity')::numeric;
  if v_fuel_quantity <= 0 then
    raise exception using errcode = 'P0001', message = 'mileage_log.invalid_fuel_quantity';
  end if;

  if not p_payload ? 'fuel_unit' or pg_catalog.jsonb_typeof(p_payload -> 'fuel_unit') <> 'string'
     or (p_payload ->> 'fuel_unit') not in ('liter', 'gallon') then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_fuel_unit := p_payload ->> 'fuel_unit';

  if p_payload ? 'trip_direction' and pg_catalog.jsonb_typeof(p_payload -> 'trip_direction') = 'string' then
    if (p_payload ->> 'trip_direction') not in ('outbound', 'return', 'round_trip') then
      raise exception using errcode = 'P0001', message = 'mileage_log.invalid_trip_direction';
    end if;
    v_trip_direction := p_payload ->> 'trip_direction';
  else
    v_trip_direction := null;
  end if;

  if p_payload ? 'notes' and pg_catalog.jsonb_typeof(p_payload -> 'notes') = 'string' then
    v_notes := pg_catalog.btrim(p_payload ->> 'notes');
    if pg_catalog.char_length(v_notes) > 1000 then
      raise exception using errcode = 'P0001', message = 'mileage_log.invalid_notes';
    end if;
    if v_notes = '' then v_notes := null; end if;
  else
    v_notes := null;
  end if;

  -- route_ids: optional (section 12/14). Only ownership is validated - no
  -- vehicle-consistency check, since Routes no longer determine the vehicle.
  if p_payload ? 'route_ids' then
    if pg_catalog.jsonb_typeof(p_payload -> 'route_ids') <> 'array' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    for v_route_id_text in select value from pg_catalog.jsonb_array_elements_text(p_payload -> 'route_ids') as value loop
      if v_route_id_text !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
        raise exception using errcode = 'P0001', message = 'route.invalid_payload';
      end if;
      if v_route_id_text::uuid = any(v_route_ids) then
        raise exception using errcode = 'P0001', message = 'mileage_log.duplicate_route';
      end if;
      v_route_ids := v_route_ids || v_route_id_text::uuid;
    end loop;
  end if;

  if pg_catalog.array_length(v_route_ids, 1) is not null and exists (
    select 1 from unnest(v_route_ids) as rid(id)
    where not exists (select 1 from public.routes r where r.id = rid.id and r.driver_id = v_driver_id)
  ) then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;

  insert into public.vehicle_mileage_fuel_logs
    (driver_id, fleet_unit_id, log_date, recorded_at, odometer_km, fuel_type_id, fuel_quantity, fuel_unit, trip_direction, notes, created_by_profile_id)
  values
    (v_driver_id, v_fleet_unit_id, current_date, now(), v_odometer_km, v_fuel_type_id, v_fuel_quantity, v_fuel_unit, v_trip_direction, v_notes, v_actor)
  returning * into v_log;

  if v_log.previous_odometer_km is not null and v_log.odometer_km = v_log.previous_odometer_km then
    v_warnings := v_warnings || pg_catalog.jsonb_build_array('mileage_log.odometer_unchanged');
  end if;

  if pg_catalog.array_length(v_route_ids, 1) is not null then
    insert into public.vehicle_mileage_fuel_log_routes (log_id, route_id)
    select v_log.id, rid from unnest(v_route_ids) as rid;
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'route_id', dr.route_id, 'route_code', r.code
    ) order by r.code), '[]'::jsonb)
    into v_routes_json
    from public.vehicle_mileage_fuel_log_routes dr
    join public.routes r on r.id = dr.route_id
   where dr.log_id = v_log.id;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'log', pg_catalog.jsonb_build_object(
        'id', v_log.id,
        'log_date', v_log.log_date,
        'recorded_at', v_log.recorded_at,
        'fleet_unit_id', v_log.fleet_unit_id,
        'odometer_km', v_log.odometer_km,
        'previous_odometer_km', v_log.previous_odometer_km,
        'distance_km', v_log.distance_km,
        'fuel_type_id', v_log.fuel_type_id,
        'fuel_quantity', v_log.fuel_quantity,
        'fuel_unit', v_log.fuel_unit,
        'fuel_quantity_liters', v_log.fuel_quantity_liters,
        'efficiency_km_per_liter', v_log.efficiency_km_per_liter,
        'trip_direction', v_log.trip_direction,
        'notes', v_log.notes,
        'routes', v_routes_json
      )
    ),
    'warnings', v_warnings
  );
end;
$$;

comment on function public.driver_create_mileage_fuel_log(jsonb) is
  'Driver-only. Creates a single odometer+fuel reading. driver_id resolved from auth.uid(); fleet_unit_id validated against the caller''s active driver_fleet_assignments (never blindly trusted); route_ids is optional and validated only for ownership. previous_odometer_km/distance_km/efficiency_km_per_liter are computed server-side by the BEFORE INSERT trigger, never accepted from the client. Never touches Route status/capacity/weights/Purchase Orders.';
revoke execute on function public.driver_create_mileage_fuel_log(jsonb) from public, anon, service_role;
grant execute on function public.driver_create_mileage_fuel_log(jsonb) to authenticated;

-- 7c. Caller's own logs, most recent first, with optional linked Routes and
--     photo pointer (client resolves a signed URL on demand).
create or replace function public.driver_my_mileage_fuel_logs(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_driver_id uuid;
  v_items jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user() or public.current_user_role() <> 'driver'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  select d.id into v_driver_id from public.drivers d where d.profile_id = auth.uid();
  if v_driver_id is null then
    raise exception using errcode = 'P0001', message = 'driver.profile_not_linked';
  end if;

  with mine as (
    select l.*,
           u.code as fleet_unit_code, u.plate as fleet_unit_plate, u.vehicle_type,
           ft.name as fuel_type_name
      from public.vehicle_mileage_fuel_logs l
      join public.fleet_units u on u.id = l.fleet_unit_id
      join public.fuel_types ft on ft.id = l.fuel_type_id
     where l.driver_id = v_driver_id
     order by l.recorded_at desc, l.created_at desc
     limit 200
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', m.id, 'log_date', m.log_date, 'recorded_at', m.recorded_at,
      'fleet_unit_code', m.fleet_unit_code, 'fleet_unit_plate', m.fleet_unit_plate, 'vehicle_type', m.vehicle_type,
      'odometer_km', m.odometer_km, 'previous_odometer_km', m.previous_odometer_km, 'distance_km', m.distance_km,
      'fuel_type_name', m.fuel_type_name, 'fuel_quantity', m.fuel_quantity, 'fuel_unit', m.fuel_unit,
      'fuel_quantity_liters', m.fuel_quantity_liters, 'efficiency_km_per_liter', m.efficiency_km_per_liter,
      'trip_direction', m.trip_direction, 'notes', m.notes,
      'odometer_photo_bucket', m.odometer_photo_bucket, 'odometer_photo_path', m.odometer_photo_path,
      'routes', (
        select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'route_id', dr.route_id, 'route_code', r.code
          ) order by r.code), '[]'::jsonb)
        from public.vehicle_mileage_fuel_log_routes dr
        join public.routes r on r.id = dr.route_id
        where dr.log_id = m.id
      )
    ) order by m.recorded_at desc), '[]'::jsonb)
  into v_items
  from mine m;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object('items', v_items),
    'warnings', '[]'::jsonb
  );
end;
$$;

comment on function public.driver_my_mileage_fuel_logs(jsonb) is
  'Read-only list (max 200, most recent first) of the calling Driver''s own mileage/fuel readings, driver_id resolved from auth.uid(). No financial fields.';
revoke execute on function public.driver_my_mileage_fuel_logs(jsonb) from public, anon, service_role;
grant execute on function public.driver_my_mileage_fuel_logs(jsonb) to authenticated;

-- 7d. Administrator-only monthly report, adapted to the single-reading
--     model. distance_total_km / the efficiency numerator naturally
--     exclude baseline rows (their distance_km is NULL, and sum() already
--     ignores NULLs). fuel_total_liters (the plain KPI) still includes
--     baseline fuel - it really was consumed. The efficiency ratio's own
--     denominator, by contrast, only sums fuel_quantity_liters from rows
--     that DO have a distance_km, so baseline fuel never distorts km/L
--     (documented decision, section 39).
create or replace function public.admin_monthly_mileage_fuel_report(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_year integer;
  v_month integer;
  v_fleet_unit_id uuid;
  v_driver_id uuid;
  v_month_start date;
  v_month_end date;
  v_year_start date;
  v_year_end date;
  v_summary jsonb;
  v_details jsonb;
  v_monthly_series jsonb;
  v_vehicle_summary jsonb;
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
  if not p_payload ? 'year' or pg_catalog.jsonb_typeof(p_payload -> 'year') <> 'number' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_year := (p_payload ->> 'year')::integer;
  if v_year < 2000 or v_year > 2100 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  if p_payload ? 'month' and pg_catalog.jsonb_typeof(p_payload -> 'month') = 'number' then
    v_month := (p_payload ->> 'month')::integer;
    if v_month < 1 or v_month > 12 then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
  else
    v_month := null;
  end if;

  if p_payload ? 'fleet_unit_id' and pg_catalog.jsonb_typeof(p_payload -> 'fleet_unit_id') = 'string' then
    if p_payload ->> 'fleet_unit_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_fleet_unit_id := (p_payload ->> 'fleet_unit_id')::uuid;
  else
    v_fleet_unit_id := null;
  end if;

  if p_payload ? 'driver_id' and pg_catalog.jsonb_typeof(p_payload -> 'driver_id') = 'string' then
    if p_payload ->> 'driver_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_driver_id := (p_payload ->> 'driver_id')::uuid;
  else
    v_driver_id := null;
  end if;

  v_year_start := make_date(v_year, 1, 1);
  v_year_end := make_date(v_year, 12, 31);
  if v_month is not null then
    v_month_start := make_date(v_year, v_month, 1);
    v_month_end := (v_month_start + interval '1 month' - interval '1 day')::date;
  else
    v_month_start := v_year_start;
    v_month_end := v_year_end;
  end if;

  with scoped as (
    select l.id as log_id, l.log_date, l.recorded_at, l.driver_id, l.fleet_unit_id, l.trip_direction,
           l.odometer_km, l.previous_odometer_km, l.distance_km,
           l.fuel_quantity, l.fuel_unit, l.fuel_quantity_liters, l.efficiency_km_per_liter,
           l.odometer_photo_bucket, l.odometer_photo_path,
           d.full_name as driver_name,
           u.code as fleet_unit_code, u.plate as fleet_unit_plate,
           (
             select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
                 'route_id', dr.route_id, 'route_code', r.code
               ) order by r.code), '[]'::jsonb)
             from public.vehicle_mileage_fuel_log_routes dr
             join public.routes r on r.id = dr.route_id
             where dr.log_id = l.id
           ) as routes
      from public.vehicle_mileage_fuel_logs l
      join public.drivers d on d.id = l.driver_id
      join public.fleet_units u on u.id = l.fleet_unit_id
     where l.log_date between v_month_start and v_month_end
       and (v_fleet_unit_id is null or l.fleet_unit_id = v_fleet_unit_id)
       and (v_driver_id is null or l.driver_id = v_driver_id)
  )
  select
    pg_catalog.jsonb_build_object(
      'distance_total_km', coalesce(sum(distance_km), 0),
      'fuel_total_liters', coalesce(sum(fuel_quantity_liters), 0),
      'efficiency_km_per_liter',
        case when coalesce(sum(fuel_quantity_liters) filter (where distance_km is not null), 0) > 0
             then sum(distance_km) / sum(fuel_quantity_liters) filter (where distance_km is not null)
             else null end
    ),
    coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'log_id', log_id, 'log_date', log_date, 'recorded_at', recorded_at,
        'driver_id', driver_id, 'driver_name', driver_name,
        'fleet_unit_id', fleet_unit_id, 'fleet_unit_code', fleet_unit_code, 'fleet_unit_plate', fleet_unit_plate,
        'trip_direction', trip_direction,
        'odometer_km', odometer_km, 'previous_odometer_km', previous_odometer_km, 'distance_km', distance_km,
        'fuel_quantity', fuel_quantity, 'fuel_unit', fuel_unit,
        'fuel_quantity_liters', fuel_quantity_liters, 'efficiency_km_per_liter', efficiency_km_per_liter,
        'odometer_photo_bucket', odometer_photo_bucket, 'odometer_photo_path', odometer_photo_path,
        'routes', routes
      ) order by recorded_at desc), '[]'::jsonb)
  into v_summary, v_details
  from scoped;

  with month_series as (
    select generate_series(1, 12) as month_number
  ),
  yearly_scoped as (
    select l.log_date, l.distance_km, l.fuel_quantity_liters
      from public.vehicle_mileage_fuel_logs l
     where l.log_date between v_year_start and v_year_end
       and (v_fleet_unit_id is null or l.fleet_unit_id = v_fleet_unit_id)
       and (v_driver_id is null or l.driver_id = v_driver_id)
  ),
  per_month as (
    select ms.month_number,
           coalesce(sum(ys.distance_km), 0) as distance_total_km,
           coalesce(sum(ys.fuel_quantity_liters), 0) as fuel_total_liters
      from month_series ms
      left join yearly_scoped ys on pg_catalog.date_part('month', ys.log_date)::integer = ms.month_number
     group by ms.month_number
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'month', month_number, 'distance_total_km', distance_total_km, 'fuel_total_liters', fuel_total_liters
    ) order by month_number), '[]'::jsonb)
  into v_monthly_series
  from per_month;

  if v_fleet_unit_id is not null then
    select pg_catalog.jsonb_build_object(
        'fleet_unit_code', u.code, 'fleet_unit_plate', u.plate, 'vehicle_type', u.vehicle_type,
        'fuel_types', (
          select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
              'id', ft.id, 'code', ft.code, 'name', ft.name
            ) order by ft.name), '[]'::jsonb)
          from public.fleet_unit_fuel_types fuft
          join public.fuel_types ft on ft.id = fuft.fuel_type_id
          where fuft.fleet_unit_id = u.id and ft.is_active
        ),
        'most_recent_driver_name', (
          select d.full_name
          from public.vehicle_mileage_fuel_logs l2
          join public.drivers d on d.id = l2.driver_id
          where l2.fleet_unit_id = u.id
          order by l2.log_date desc, l2.created_at desc
          limit 1
        )
      )
      into v_vehicle_summary
      from public.fleet_units u
      where u.id = v_fleet_unit_id;
  else
    v_vehicle_summary := null;
  end if;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'summary', v_summary,
      'monthly_series', v_monthly_series,
      'details', v_details,
      'vehicle_summary', v_vehicle_summary
    )
  );
end;
$$;

comment on function public.admin_monthly_mileage_fuel_report(jsonb) is
  'Administrator-only. year required; month optional (narrows summary/details; monthly_series always covers all 12 months of year). distance_total_km/the efficiency numerator naturally exclude baseline readings (distance_km is NULL there). fuel_total_liters (the plain KPI) includes baseline fuel; the efficiency ratio''s own denominator only sums fuel_quantity_liters from rows with a non-null distance_km, so baseline fuel never distorts km/L (documented decision). No financial fields anywhere in the response.';
revoke execute on function public.admin_monthly_mileage_fuel_report(jsonb) from public, anon, service_role;
grant execute on function public.admin_monthly_mileage_fuel_report(jsonb) to authenticated;

commit;
