-- =============================================================================
-- Migration: farm_geolocation_and_driver_notes
--
-- Checkpoint FARM-GEOLOCATION + TRAVEL-REFERENCE + DRIVER-LOCATION-KNOWLEDGE.
--
-- 1. public.farms gains six nullable master fields: latitude/longitude
--    (map position) and estimated_outbound_minutes/estimated_return_minutes/
--    outbound_distance_km/return_distance_km (referential travel data set
--    once on the Granja, independent of any single Route - never written
--    automatically onto routes.estimated_to_farm_minutes/distance_km, and no
--    existing Route is touched by this migration). All six are optional;
--    every existing farm keeps reading as NULL until an administrator fills
--    them in. Editable by the exact same role that can already update a
--    farm today (administrator only, via the existing farms_update_
--    administrators RLS policy - unchanged here, only the column grant
--    widens).
--
-- 2. public.farm_driver_notes: shared, append-only location knowledge left
--    by Drivers for whoever visits that Granja next (never a single
--    farms.notes column, which would let one Driver overwrite another's
--    text). A Driver may add a note only for the Granja of a Route that is
--    actually theirs (route.driver_id, resolved server-side from auth.uid()
--    via drivers.profile_id - never trusted from the client) and only once
--    that Route has actually reached the farm (arrived_farm_at is not
--    null - covers at_farm/loading/moving-to-destination/completed and any
--    future terminal state reached from there). Enforced by the new
--    driver_add_farm_note(jsonb) RPC, the only write path (no direct INSERT
--    grant on the table). RLS SELECT policies exist as defense-in-depth
--    only, matching purchase_orders'/routes' own posture - no direct table
--    SELECT is granted either; every read in this checkpoint flows through
--    farm_reference_summary(), reused identically by driver_route_detail
--    (with notes) and route_detail (without notes, per the checkpoint's own
--    T1 scope - T1 sees location/eta/km as read-only master reference, not
--    Driver-to-Driver notes).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Farm geolocation + travel reference columns.
-- -----------------------------------------------------------------------------
alter table public.farms
  add column latitude numeric,
  add column longitude numeric,
  add column estimated_outbound_minutes integer,
  add column estimated_return_minutes integer,
  add column outbound_distance_km numeric,
  add column return_distance_km numeric;

alter table public.farms
  add constraint farms_latitude_range_check
    check (latitude is null or (latitude >= -90 and latitude <= 90)),
  add constraint farms_longitude_range_check
    check (longitude is null or (longitude >= -180 and longitude <= 180)),
  add constraint farms_coordinates_pair_check
    check ((latitude is null) = (longitude is null)),
  add constraint farms_estimated_outbound_minutes_check
    check (estimated_outbound_minutes is null or estimated_outbound_minutes >= 0),
  add constraint farms_estimated_return_minutes_check
    check (estimated_return_minutes is null or estimated_return_minutes >= 0),
  add constraint farms_outbound_distance_km_check
    check (outbound_distance_km is null or outbound_distance_km >= 0),
  add constraint farms_return_distance_km_check
    check (return_distance_km is null or return_distance_km >= 0);

comment on column public.farms.latitude is 'Optional map latitude, [-90, 90]. NULL means the exact location has not been registered yet - never a fabricated default.';
comment on column public.farms.longitude is 'Optional map longitude, [-180, 180]. Always NULL exactly when latitude is NULL (farms_coordinates_pair_check).';
comment on column public.farms.estimated_outbound_minutes is 'Referential one-way travel time to this Granja, in minutes. Master data on the Granja, independent of any single Route - never copied automatically onto routes.estimated_to_farm_minutes.';
comment on column public.farms.estimated_return_minutes is 'Referential one-way return travel time from this Granja, in minutes.';
comment on column public.farms.outbound_distance_km is 'Referential one-way outbound distance to this Granja, in km.';
comment on column public.farms.return_distance_km is 'Referential one-way return distance from this Granja, in km.';

grant update (
  latitude, longitude,
  estimated_outbound_minutes, estimated_return_minutes,
  outbound_distance_km, return_distance_km
) on table public.farms to authenticated;
grant insert (
  latitude, longitude,
  estimated_outbound_minutes, estimated_return_minutes,
  outbound_distance_km, return_distance_km
) on table public.farms to authenticated;

-- -----------------------------------------------------------------------------
-- 2. farm_driver_notes: shared, append-only Driver knowledge per Granja.
-- -----------------------------------------------------------------------------
create table public.farm_driver_notes (
  id          uuid        not null default gen_random_uuid(),
  farm_id     uuid        not null,
  driver_id   uuid        not null,
  route_id    uuid,
  note        text        not null,
  is_active   boolean     not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz,

  constraint farm_driver_notes_pkey primary key (id),
  constraint farm_driver_notes_farm_id_fkey
    foreign key (farm_id) references public.farms (id)
    on update restrict on delete restrict,
  constraint farm_driver_notes_driver_id_fkey
    foreign key (driver_id) references public.drivers (id)
    on update restrict on delete restrict,
  constraint farm_driver_notes_route_id_fkey
    foreign key (route_id) references public.routes (id)
    on update restrict on delete restrict,
  constraint farm_driver_notes_note_check
    check (note = pg_catalog.btrim(note) and pg_catalog.char_length(note) between 1 and 1000)
);

alter table public.farm_driver_notes owner to postgres;
comment on table public.farm_driver_notes is 'Append-only, shared Driver-to-Driver knowledge about a Granja (access notes, seasonal instructions, etc). One row per note; a Driver never edits another Driver''s note. is_active exists for future moderation (e.g. administrator soft-hide) - no UI in this checkpoint sets it false.';
comment on column public.farm_driver_notes.route_id is 'The Route the Driver was on when the note was added, for traceability. Nullable so a future moderation/administrative note path is not forced to fabricate a Route.';

create index farm_driver_notes_farm_id_idx on public.farm_driver_notes (farm_id);
create index farm_driver_notes_driver_id_idx on public.farm_driver_notes (driver_id);
create index farm_driver_notes_route_id_idx on public.farm_driver_notes (route_id) where route_id is not null;
create index farm_driver_notes_farm_active_idx on public.farm_driver_notes (farm_id) where is_active;

alter table public.farm_driver_notes enable row level security;

-- Defense-in-depth only, matching purchase_orders'/routes' own posture:
-- no direct table grant is given below, so these policies are never actually
-- reachable from the client - every read flows through farm_reference_summary().
create policy farm_driver_notes_select_operational_roles
  on public.farm_driver_notes
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) in ('administrator'::public.app_role, 't1_programmer'::public.app_role)
  );

create policy farm_driver_notes_select_driver_shared_location
  on public.farm_driver_notes
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) = 'driver'::public.app_role
    and exists (
      select 1
      from public.routes r
      join public.drivers d on d.id = r.driver_id
      where d.profile_id = auth.uid()
        and r.farm_id = farm_driver_notes.farm_id
    )
  );

revoke all on table public.farm_driver_notes from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 3. farm_reference_summary(): private helper shared by driver_route_detail
--    (with notes) and route_detail (without notes). Never granted to
--    authenticated - only callable from other SECURITY DEFINER functions.
-- -----------------------------------------------------------------------------
create function public.farm_reference_summary(p_farm_id uuid, p_include_notes boolean default false)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_farm public.farms%rowtype;
  v_notes jsonb := '[]'::jsonb;
begin
  select * into v_farm from public.farms where id = p_farm_id;
  if not found then
    return null;
  end if;
  if p_include_notes then
    select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', n.id, 'driver_name', d.full_name, 'note', n.note, 'created_at', n.created_at
      ) order by n.created_at desc), '[]'::jsonb) into v_notes
      from public.farm_driver_notes n
      join public.drivers d on d.id = n.driver_id
     where n.farm_id = p_farm_id and n.is_active;
  end if;
  return pg_catalog.jsonb_build_object(
    'latitude', v_farm.latitude,
    'longitude', v_farm.longitude,
    'estimated_outbound_minutes', v_farm.estimated_outbound_minutes,
    'estimated_return_minutes', v_farm.estimated_return_minutes,
    'outbound_distance_km', v_farm.outbound_distance_km,
    'return_distance_km', v_farm.return_distance_km,
    'notes', v_notes
  );
end;
$$;

alter function public.farm_reference_summary(uuid, boolean) owner to postgres;
comment on function public.farm_reference_summary(uuid, boolean) is
  'Private helper: master geolocation/travel-reference fields for a Granja, optionally with its active shared Driver notes. Never financial. Not granted to authenticated - only callable from other SECURITY DEFINER route-detail RPCs, which apply their own role checks first.';
revoke execute on function public.farm_reference_summary(uuid, boolean) from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. driver_add_farm_note(jsonb): the only write path for farm_driver_notes.
--    driver_id and farm_id are always resolved server-side; the payload only
--    ever contributes route_id and note.
-- -----------------------------------------------------------------------------
create function public.driver_add_farm_note(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_driver_id uuid;
  v_route_id uuid;
  v_route public.routes%rowtype;
  v_note text;
  v_id uuid;
  v_created_at timestamptz;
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
  if not p_payload ? 'route_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_id') <> 'string'
     or p_payload ->> 'route_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_route_id := (p_payload ->> 'route_id')::uuid;
  if not p_payload ? 'note' or pg_catalog.jsonb_typeof(p_payload -> 'note') <> 'string' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_note := pg_catalog.btrim(p_payload ->> 'note');
  if pg_catalog.char_length(v_note) < 1 or pg_catalog.char_length(v_note) > 1000 then
    raise exception using errcode = 'P0001', message = 'farm_note.invalid_note';
  end if;

  select * into v_route from public.routes where id = v_route_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;
  if v_route.driver_id is distinct from v_driver_id then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  if v_route.arrived_farm_at is null then
    raise exception using errcode = 'P0001', message = 'farm_note.route_not_arrived';
  end if;

  insert into public.farm_driver_notes (farm_id, driver_id, route_id, note)
  values (v_route.farm_id, v_driver_id, v_route_id, v_note)
  returning id, created_at into v_id, v_created_at;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'id', v_id,
      'farm_id', v_route.farm_id,
      'route_id', v_route_id,
      'driver_name', (select full_name from public.drivers where id = v_driver_id),
      'note', v_note,
      'created_at', v_created_at
    )
  );
end;
$$;

alter function public.driver_add_farm_note(jsonb) owner to postgres;
comment on function public.driver_add_farm_note(jsonb) is
  'Driver-only: adds a shared, append-only note for the Granja of one of the caller''s own Routes. driver_id and farm_id are always resolved server-side (drivers.profile_id = auth.uid(), routes.farm_id) - never trusted from the payload. Requires the Route to have actually arrived at the farm (arrived_farm_at is not null); this also covers loading, moving-to-destination and completed.';
revoke execute on function public.driver_add_farm_note(jsonb) from public, anon, service_role;
grant execute on function public.driver_add_farm_note(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. driver_route_detail: add farm_reference (with notes). Every other line
--    is byte-for-byte identical to
--    20260813222156_route_effective_capacity_rpcs.sql, the true latest prior
--    definition (verified by grepping every migration that touches this
--    function before writing this one).
-- -----------------------------------------------------------------------------
create or replace function public.driver_route_detail(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_driver_id uuid;
  v_route_id uuid;
  v_route public.routes%rowtype;
  v_assigned_crates_total bigint;
  v_lines jsonb;
  v_route_json jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() <> 'driver'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_id') <> 'string'
     or p_payload ->> 'route_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_route_id := (p_payload ->> 'route_id')::uuid;

  select d.id into v_driver_id from public.drivers d where d.profile_id = auth.uid();
  if v_driver_id is null then
    raise exception using errcode = 'P0001', message = 'driver.profile_not_linked';
  end if;

  select * into v_route from public.routes where id = v_route_id;
  if not found or v_route.driver_id is distinct from v_driver_id then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  select coalesce(pg_catalog.sum(rl.assigned_crates), 0) into v_assigned_crates_total
    from public.route_lines rl where rl.route_id = v_route_id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', l.id, 'purchase_order_item_id', l.purchase_order_item_id,
      'product_code', l.product_code_snapshot, 'product_name', l.product_name_snapshot,
      'assigned_crates', l.assigned_crates, 'actual_crates', l.actual_crates,
      'birds_per_crate', l.birds_per_crate_snapshot,
      'planned_average_weight_kg', l.planned_average_weight_kg, 'actual_average_weight_kg', l.actual_average_weight_kg,
      'observations', l.observations, 'display_order', l.display_order
    ) order by l.display_order asc, l.id asc), '[]'::jsonb) into v_lines
    from public.route_lines l where l.route_id = v_route_id;

  v_route_json :=
    pg_catalog.jsonb_build_object(
      'id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version,
      'route_date', v_route.route_date, 'departure_order', v_route.departure_order,
      'origin', v_route.origin, 'destination', v_route.destination_snapshot,
      'supplier_name', v_route.supplier_name_snapshot,
      'farm_name', v_route.farm_name_snapshot, 'farm_zone', v_route.farm_zone_snapshot,
      'driver_name', v_route.driver_name_snapshot
    )
    || pg_catalog.jsonb_build_object(
      'fleet_unit_code', v_route.fleet_unit_code_snapshot, 'fleet_unit_plate', v_route.fleet_unit_plate_snapshot,
      'trailer_code', v_route.trailer_code_snapshot, 'trailer_plate', v_route.trailer_plate_snapshot,
      'assigned_crates_total', v_assigned_crates_total,
      'effective_capacity_crates', v_route.effective_capacity_crates_snapshot,
      'effective_max_payload_kg', v_route.effective_max_payload_kg_snapshot,
      'planned_load_weight_kg', v_route.planned_load_weight_kg_snapshot,
      'observations', v_route.observations,
      'estimated_to_farm_minutes', v_route.estimated_to_farm_minutes,
      'estimated_to_destination_minutes', v_route.estimated_to_destination_minutes,
      'distance_km', v_route.distance_km
    )
    || pg_catalog.jsonb_build_object(
      'departed_origin_at', v_route.departed_origin_at,
      'arrived_farm_at', v_route.arrived_farm_at,
      'loading_started_at', v_route.loading_started_at,
      'loading_completed_at', v_route.loading_completed_at,
      'departed_farm_at', v_route.departed_farm_at,
      'arrived_destination_at', v_route.arrived_destination_at,
      'completed_at', v_route.completed_at,
      'cancelled_at', v_route.cancelled_at, 'cancel_reason', v_route.cancel_reason,
      'annulled_at', v_route.annulled_at, 'annul_reason', v_route.annul_reason
    )
    || pg_catalog.jsonb_build_object(
      'lines', v_lines,
      'farm_reference', public.farm_reference_summary(v_route.farm_id, true)
    );

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object('route', v_route_json),
    'warnings', '[]'::jsonb);
end;
$$;

comment on function public.driver_route_detail(jsonb) is
  'Read-only single-Route detail for the calling Driver only; validates route.driver_id matches the resolved driver. No financial fields, no events. Includes effective_capacity_crates/effective_max_payload_kg/planned_load_weight_kg as safe operational context, and farm_reference (Granja latitude/longitude, referential outbound/return minutes and km, and every other Driver''s active shared notes for that Granja).';

-- -----------------------------------------------------------------------------
-- 6. route_detail: add farm_reference (location/eta/km only, no notes - see
--    the checkpoint's own T1 scope). Every other line is byte-for-byte
--    identical to 20260817180000_fix_create_route_response_contract.sql,
--    the true latest prior definition (verified the same way).
-- -----------------------------------------------------------------------------
create or replace function public.route_detail(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_route_id uuid;
  v_route public.routes%rowtype;
  v_assigned_crates_total bigint;
  v_lines jsonb;
  v_lines_redacted jsonb;
  v_events jsonb;
  v_route_json jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_id') <> 'string'
     or p_payload ->> 'route_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_route_id := (p_payload ->> 'route_id')::uuid;

  select * into v_route from public.routes where id = v_route_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  select coalesce(pg_catalog.sum(rl.assigned_crates), 0) into v_assigned_crates_total
    from public.route_lines rl where rl.route_id = v_route_id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', l.id, 'purchase_order_item_id', l.purchase_order_item_id,
      'product_id', l.product_id, 'product_code', l.product_code_snapshot, 'product_name', l.product_name_snapshot,
      'ordered_crates', l.ordered_crates_snapshot, 'assigned_crates', l.assigned_crates, 'actual_crates', l.actual_crates,
      'birds_per_crate', l.birds_per_crate_snapshot,
      'minimum_weight_kg', l.minimum_weight_kg_snapshot, 'maximum_weight_kg', l.maximum_weight_kg_snapshot,
      'planned_average_weight_kg', l.planned_average_weight_kg, 'actual_average_weight_kg', l.actual_average_weight_kg,
      'price_per_kg', l.price_per_kg_snapshot, 'price_category', l.price_category,
      'observations', l.observations, 'display_order', l.display_order,
      'created_at', l.created_at, 'updated_at', l.updated_at
    ) order by l.display_order asc, l.id asc), '[]'::jsonb) into v_lines
    from public.route_lines l where l.route_id = v_route_id;

  if public.current_user_role() = 't1_programmer'::public.app_role then
    select coalesce(pg_catalog.jsonb_agg(
        (item.value || pg_catalog.jsonb_build_object('price_per_kg', null))
        order by (item.value ->> 'display_order')::integer
      ), '[]'::jsonb)
      into v_lines_redacted
      from pg_catalog.jsonb_array_elements(v_lines) as item(value);
    v_lines := v_lines_redacted;
  end if;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', e.id, 'event_type', e.event_type, 'from_status', e.from_status, 'to_status', e.to_status,
      'actor_profile_id', e.actor_profile_id, 'occurred_at', e.occurred_at, 'route_version', e.route_version,
      'payload', e.payload, 'created_at', e.created_at
    ) order by e.occurred_at desc, e.id desc), '[]'::jsonb) into v_events
    from public.route_events e where e.route_id = v_route_id;

  v_route_json :=
    pg_catalog.jsonb_build_object(
      'id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version,
      'purchase_order_id', v_route.purchase_order_id, 'purchase_order_code', v_route.purchase_order_code_snapshot,
      'source_commercial_version', v_route.source_commercial_version,
      'route_date', v_route.route_date, 'departure_order', v_route.departure_order,
      'origin', v_route.origin, 'destination', v_route.destination_snapshot,
      'supplier_id', v_route.supplier_id, 'supplier_code', v_route.supplier_code_snapshot, 'supplier_name', v_route.supplier_name_snapshot,
      'farm_id', v_route.farm_id
    )
    || pg_catalog.jsonb_build_object(
      'farm_code', v_route.farm_code_snapshot, 'farm_name', v_route.farm_name_snapshot, 'farm_zone', v_route.farm_zone_snapshot,
      'carrier_id', v_route.carrier_id, 'carrier_code', v_route.carrier_code_snapshot, 'carrier_name', v_route.carrier_name_snapshot,
      'default_price_category', v_route.default_price_category,
      'estimated_to_farm_minutes', v_route.estimated_to_farm_minutes, 'estimated_to_destination_minutes', v_route.estimated_to_destination_minutes,
      'distance_km', v_route.distance_km,
      'driver_id', v_route.driver_id, 'driver_code', v_route.driver_code_snapshot, 'driver_name', v_route.driver_name_snapshot,
      'fleet_unit_id', v_route.fleet_unit_id, 'fleet_unit_code', v_route.fleet_unit_code_snapshot
    )
    || pg_catalog.jsonb_build_object(
      'fleet_unit_plate', v_route.fleet_unit_plate_snapshot,
      'trailer_id', v_route.trailer_id, 'trailer_code', v_route.trailer_code_snapshot, 'trailer_plate', v_route.trailer_plate_snapshot, 'trailer_capacity_crates', v_route.trailer_capacity_crates_snapshot,
      'assigned_crates_total', v_assigned_crates_total,
      'observations', v_route.observations,
      'departed_origin_at', v_route.departed_origin_at, 'started_by', v_route.started_by,
      'arrived_farm_at', v_route.arrived_farm_at, 'arrived_farm_by', v_route.arrived_farm_by,
      'loading_started_at', v_route.loading_started_at, 'loading_started_by', v_route.loading_started_by,
      'loading_completed_at', v_route.loading_completed_at
    )
    || pg_catalog.jsonb_build_object(
      'departed_farm_at', v_route.departed_farm_at, 'departed_farm_by', v_route.departed_farm_by,
      'arrived_destination_at', v_route.arrived_destination_at,
      'completed_at', v_route.completed_at, 'completed_by', v_route.completed_by,
      'cancelled_at', v_route.cancelled_at, 'cancelled_by', v_route.cancelled_by, 'cancel_reason', v_route.cancel_reason,
      'annulled_at', v_route.annulled_at, 'annulled_by', v_route.annulled_by, 'annul_reason', v_route.annul_reason,
      'created_at', v_route.created_at, 'updated_at', v_route.updated_at
    )
    || pg_catalog.jsonb_build_object(
      'lines', v_lines,
      'events', v_events,
      'farm_reference', public.farm_reference_summary(v_route.farm_id, false)
    );

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'route', v_route_json
    ),
    'warnings', '[]'::jsonb);
end;
$$;

comment on function public.route_detail(jsonb) is
  'Read-only single-Route detail for Administrator/T1: full header, all route_lines, all route_events, and farm_reference (Granja latitude/longitude and referential outbound/return minutes/km only - no Driver notes, per this checkpoint''s T1 scope); no writes, no locks. price_per_kg_snapshot is forced to null per line for t1_programmer; price_category is left intact.';

commit;
