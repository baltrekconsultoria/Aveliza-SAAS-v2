-- =============================================================================
-- Migration: mileage_fuel_tracking
--
-- Checkpoint DRIVER-MILEAGE-FUEL-LOGS + ADMIN-MONTHLY-MILEAGE-FUEL-REPORT.
--
-- New, independent operational module: "Kilometraje y combustible". Never
-- touches Route lifecycle/status, capacity, Purchase Orders, or financial
-- data - fuel quantity/consumption is operational, never a cost/price.
--
-- MODEL: cabecera (vehicle_mileage_fuel_logs, one per Driver submission,
-- always exactly one vehicle) + detail (vehicle_mileage_fuel_log_routes, one
-- row per selected Route), never a single ambiguous total across several
-- Routes. distance_km/fuel_quantity_liters/efficiency_km_per_liter on the
-- detail table are GENERATED ALWAYS ... STORED columns - not merely
-- validated, but structurally impossible to diverge from
-- odometer/fuel_quantity/fuel_unit regardless of what any RPC or future
-- write path computes. Gallon conversion uses the US liquid gallon
-- (1 gallon = 3.785411784 liters), documented here per the checkpoint's own
-- instruction - no prior conversion constant existed in this codebase.
--
-- FUEL CATALOG: no existing fuel/combustible concept was found anywhere in
-- this schema (grepped every migration before writing this one), so a
-- minimal fuel_types catalog + fleet_unit_fuel_types (N:M) junction is
-- introduced, exactly per the checkpoint's own preference over a single
-- fleet_units.fuel_type text column (a vehicle can have more than one
-- compatible fuel type). Applies to public.fleet_units only (motorized
-- vehicles) - never to public.trailers, which do not consume fuel on their
-- own. Seeded with two technical codes (diesel/gasoline) and every existing
-- fleet_unit associated with diesel only, documented in section 6 below -
-- not a UI-managed catalog in this checkpoint (no admin CRUD screen is
-- built for it; scope note per the checkpoint's own section 14).
--
-- ACCESS: exactly like driver_my_routes/driver_route_detail/
-- farm_driver_notes before it, every real read/write goes through a
-- SECURITY DEFINER RPC - never a raw client query. This is a deliberate,
-- hard-learned choice: public.routes/public.drivers have NO select RLS
-- policy for the driver role at all (confirmed while fixing the farm-photo
-- Storage RLS bug in the previous checkpoint), so any RLS policy on these
-- new tables that tried to validate "is this the Driver's own Route/
-- vehicle" via a raw subquery against routes/drivers would silently deny
-- every Driver, always. RPCs sidestep this entirely by running as their
-- SECURITY DEFINER owner.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. fuel_types: minimal technical catalog. RLS enabled, zero grants/
--    policies - every real read flows through the RPCs below (SECURITY
--    DEFINER bypasses RLS). No admin management UI in this checkpoint.
-- -----------------------------------------------------------------------------
create table public.fuel_types (
  id         uuid        not null default gen_random_uuid(),
  code       text        not null,
  name       text        not null,
  is_active  boolean     not null default true,
  created_at timestamptz not null default now(),

  constraint fuel_types_pkey primary key (id),
  constraint fuel_types_code_key unique (code),
  constraint fuel_types_code_check check (code = pg_catalog.lower(code) and code = pg_catalog.btrim(code)),
  constraint fuel_types_name_check check (name = pg_catalog.btrim(name) and pg_catalog.char_length(name) between 1 and 100)
);

alter table public.fuel_types owner to postgres;
comment on table public.fuel_types is 'Technical fuel-type catalog for the Kilometraje y combustible module. Applies to public.fleet_units (motorized) only, never public.trailers. No admin management UI in this checkpoint - maintained by migration only.';

alter table public.fuel_types enable row level security;

-- -----------------------------------------------------------------------------
-- 2. fleet_unit_fuel_types: N:M, which fuel types a given fleet_unit may
--    log against. Same access posture as fuel_types.
-- -----------------------------------------------------------------------------
create table public.fleet_unit_fuel_types (
  fleet_unit_id uuid        not null,
  fuel_type_id  uuid        not null,
  created_at    timestamptz not null default now(),

  constraint fleet_unit_fuel_types_pkey primary key (fleet_unit_id, fuel_type_id),
  constraint fleet_unit_fuel_types_fleet_unit_id_fkey
    foreign key (fleet_unit_id) references public.fleet_units (id)
    on update restrict on delete restrict,
  constraint fleet_unit_fuel_types_fuel_type_id_fkey
    foreign key (fuel_type_id) references public.fuel_types (id)
    on update restrict on delete restrict
);

alter table public.fleet_unit_fuel_types owner to postgres;
comment on table public.fleet_unit_fuel_types is 'Which fuel_types a fleet_unit may log mileage/fuel against. A unit with exactly one row here auto-selects that fuel type on the Driver form; more than one shows a selector restricted to these options; zero rows blocks the Driver from completing a log for that unit.';

create index fleet_unit_fuel_types_fuel_type_id_idx on public.fleet_unit_fuel_types (fuel_type_id);

alter table public.fleet_unit_fuel_types enable row level security;

-- -----------------------------------------------------------------------------
-- 3. vehicle_mileage_fuel_logs: cabecera. One per Driver submission
--    (log_date + vehicle + fuel type + optional notes); always exactly one
--    vehicle even when it covers several Routes (see section 4/17 of the
--    checkpoint - Routes with different vehicles must be logged separately,
--    enforced in driver_create_mileage_fuel_log below, not by a DB
--    constraint, since it depends on the *selected Routes'* vehicles, not a
--    column on this table).
-- -----------------------------------------------------------------------------
create table public.vehicle_mileage_fuel_logs (
  id                     uuid        not null default gen_random_uuid(),
  driver_id              uuid        not null,
  fleet_unit_id          uuid        not null,
  log_date               date        not null,
  fuel_type_id           uuid        not null,
  status                 text        not null default 'confirmed',
  notes                  text,
  created_by_profile_id  uuid        not null,
  created_at             timestamptz not null default now(),
  updated_at             timestamptz,

  constraint vehicle_mileage_fuel_logs_pkey primary key (id),
  constraint vehicle_mileage_fuel_logs_driver_id_fkey
    foreign key (driver_id) references public.drivers (id)
    on update restrict on delete restrict,
  constraint vehicle_mileage_fuel_logs_fleet_unit_id_fkey
    foreign key (fleet_unit_id) references public.fleet_units (id)
    on update restrict on delete restrict,
  constraint vehicle_mileage_fuel_logs_fuel_type_id_fkey
    foreign key (fuel_type_id) references public.fuel_types (id)
    on update restrict on delete restrict,
  constraint vehicle_mileage_fuel_logs_created_by_profile_id_fkey
    foreign key (created_by_profile_id) references public.profiles (id)
    on update restrict on delete restrict,
  constraint vehicle_mileage_fuel_logs_status_check check (status = 'confirmed'),
  constraint vehicle_mileage_fuel_logs_log_date_check check (log_date <= current_date),
  constraint vehicle_mileage_fuel_logs_notes_check
    check (notes is null or (notes = pg_catalog.btrim(notes) and pg_catalog.char_length(notes) <= 1000))
);

alter table public.vehicle_mileage_fuel_logs owner to postgres;
comment on table public.vehicle_mileage_fuel_logs is 'Cabecera of a Driver mileage/fuel submission. status is fixed at ''confirmed'' in this checkpoint - no edit/correction workflow yet (section 45). Never alters Route status, capacity, weights, or any Purchase Order.';

create index vehicle_mileage_fuel_logs_driver_id_idx on public.vehicle_mileage_fuel_logs (driver_id);
create index vehicle_mileage_fuel_logs_fleet_unit_id_idx on public.vehicle_mileage_fuel_logs (fleet_unit_id);
create index vehicle_mileage_fuel_logs_log_date_idx on public.vehicle_mileage_fuel_logs (log_date);

alter table public.vehicle_mileage_fuel_logs enable row level security;

-- Defense-in-depth only, matching farm_driver_notes' posture: no direct
-- grant is given below, so these are never actually reachable from the
-- client - every read/write flows through the RPCs in section 7.
create policy vehicle_mileage_fuel_logs_select_administrator
  on public.vehicle_mileage_fuel_logs
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) = 'administrator'::public.app_role
  );

create policy vehicle_mileage_fuel_logs_select_own_driver
  on public.vehicle_mileage_fuel_logs
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) = 'driver'::public.app_role
    and exists (
      select 1 from public.drivers d
      where d.id = vehicle_mileage_fuel_logs.driver_id
        and d.profile_id = (select auth.uid())
    )
  );

revoke all on table public.vehicle_mileage_fuel_logs from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 4. vehicle_mileage_fuel_log_routes: detalle, one row per selected Route.
--    distance_km/fuel_quantity_liters/efficiency_km_per_liter are GENERATED
--    ALWAYS ... STORED - a write path can only ever supply the raw
--    odometer/fuel_quantity/fuel_unit columns; Postgres computes and
--    guarantees these three every time, so no RPC or future write path can
--    ever persist a value that disagrees with them (verified empirically
--    against Cloud before writing this migration - a generated column
--    cannot reference another generated column in Postgres, so each
--    expression below is fully self-contained rather than chained).
--    US liquid gallon conversion (1 gal = 3.785411784 L) - no prior
--    definition existed in this codebase; documented here per the
--    checkpoint's explicit instruction, imperial gallon deliberately not
--    used.
-- -----------------------------------------------------------------------------
create table public.vehicle_mileage_fuel_log_routes (
  id                       uuid        not null default gen_random_uuid(),
  log_id                   uuid        not null,
  route_id                 uuid        not null,
  trip_direction           text        not null,
  odometer_start_km        numeric     not null,
  odometer_end_km          numeric     not null,
  distance_km              numeric generated always as (odometer_end_km - odometer_start_km) stored,
  fuel_quantity            numeric     not null,
  fuel_unit                text        not null,
  fuel_quantity_liters     numeric generated always as (
                             case when fuel_unit = 'liter' then fuel_quantity
                                  else fuel_quantity * 3.785411784 end
                           ) stored,
  efficiency_km_per_liter  numeric generated always as (
                             case
                               when (case when fuel_unit = 'liter' then fuel_quantity else fuel_quantity * 3.785411784 end) > 0
                               then (odometer_end_km - odometer_start_km)
                                    / (case when fuel_unit = 'liter' then fuel_quantity else fuel_quantity * 3.785411784 end)
                               else null
                             end
                           ) stored,
  created_at               timestamptz not null default now(),

  constraint vehicle_mileage_fuel_log_routes_pkey primary key (id),
  constraint vehicle_mileage_fuel_log_routes_log_id_fkey
    foreign key (log_id) references public.vehicle_mileage_fuel_logs (id)
    on update restrict on delete restrict,
  constraint vehicle_mileage_fuel_log_routes_route_id_fkey
    foreign key (route_id) references public.routes (id)
    on update restrict on delete restrict,
  constraint vehicle_mileage_fuel_log_routes_trip_direction_check
    check (trip_direction in ('outbound', 'return', 'round_trip')),
  constraint vehicle_mileage_fuel_log_routes_fuel_unit_check
    check (fuel_unit in ('liter', 'gallon')),
  constraint vehicle_mileage_fuel_log_routes_odometer_start_check
    check (odometer_start_km >= 0),
  constraint vehicle_mileage_fuel_log_routes_odometer_end_check
    check (odometer_end_km >= odometer_start_km),
  constraint vehicle_mileage_fuel_log_routes_fuel_quantity_check
    check (fuel_quantity > 0)
);

alter table public.vehicle_mileage_fuel_log_routes owner to postgres;
comment on table public.vehicle_mileage_fuel_log_routes is 'One row per Route selected in a mileage/fuel submission. trip_direction is descriptive/operational only - the source of truth for real distance is always odometer_end_km - odometer_start_km (distance_km, generated). fuel_quantity_liters/efficiency_km_per_liter are also generated, never trusted from any write path.';
comment on column public.vehicle_mileage_fuel_log_routes.fuel_quantity_liters is 'fuel_quantity normalized to liters. Gallon = US liquid gallon (3.785411784 L) - documented decision, no prior conversion existed in this codebase; imperial gallon not used.';

create index vehicle_mileage_fuel_log_routes_log_id_idx on public.vehicle_mileage_fuel_log_routes (log_id);
create index vehicle_mileage_fuel_log_routes_route_id_idx on public.vehicle_mileage_fuel_log_routes (route_id);

alter table public.vehicle_mileage_fuel_log_routes enable row level security;

create policy vehicle_mileage_fuel_log_routes_select_administrator
  on public.vehicle_mileage_fuel_log_routes
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) = 'administrator'::public.app_role
  );

create policy vehicle_mileage_fuel_log_routes_select_own_driver
  on public.vehicle_mileage_fuel_log_routes
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) = 'driver'::public.app_role
    and exists (
      select 1
      from public.vehicle_mileage_fuel_logs l
      join public.drivers d on d.id = l.driver_id
      where l.id = vehicle_mileage_fuel_log_routes.log_id
        and d.profile_id = (select auth.uid())
    )
  );

revoke all on table public.vehicle_mileage_fuel_log_routes from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 5. fuel_types/fleet_unit_fuel_types: no direct grants at all (unlike the
--    log tables above, there is no meaningful per-role SELECT distinction
--    for a technical catalog, so no policies are defined either - RLS
--    enabled with zero policies denies everything by default; every real
--    read is via the RPCs below, which run as the SECURITY DEFINER owner).
-- -----------------------------------------------------------------------------
revoke all on table public.fuel_types from public, anon, authenticated, service_role;
revoke all on table public.fleet_unit_fuel_types from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 6. Seed data (documented, controlled, per the checkpoint's own section 53
--    - no fabricated commercial data). Two technical fuel types; every
--    existing fleet_unit (truck and tractor alike, per section 55 - fuel
--    applies to the motorized vehicle regardless of truck/tractor, never to
--    a trailer) associated with diesel only, the typical default for this
--    fleet. Nothing about routes/drivers/other catalogs is touched.
-- -----------------------------------------------------------------------------
insert into public.fuel_types (code, name) values
  ('diesel', 'Diesel'),
  ('gasoline', 'Gasolina');

insert into public.fleet_unit_fuel_types (fleet_unit_id, fuel_type_id)
select u.id, (select id from public.fuel_types where code = 'diesel')
  from public.fleet_units u;

-- -----------------------------------------------------------------------------
-- 7. RPCs. driver_id/fleet_unit_id are always resolved/validated server-side
--    (auth.uid() -> drivers.profile_id -> the selected Routes' own
--    driver_id/fleet_unit_id) - never accepted from the payload, per the
--    checkpoint's own instruction. distance_km/fuel_quantity_liters/
--    efficiency_km_per_liter are never accepted from the client either - the
--    GENERATED columns above make that structurally impossible regardless.
-- -----------------------------------------------------------------------------

-- 7a. Read-only: given a set of the caller's own Route ids, resolves the
--     single vehicle they must share, its compatible fuel types, and the
--     last recorded odometer for that vehicle (continuity hint, section 23).
create function public.driver_resolve_mileage_log_vehicle(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_driver_id uuid;
  v_route_ids uuid[] := '{}';
  v_route_id_text text;
  v_fleet_unit_id uuid;
  v_fleet_unit public.fleet_units%rowtype;
  v_distinct_fleet_unit_count integer;
  v_null_fleet_unit_count integer;
  v_fuel_types jsonb;
  v_last_odometer numeric;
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

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_ids' or pg_catalog.jsonb_typeof(p_payload -> 'route_ids') <> 'array' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  for v_route_id_text in select value from pg_catalog.jsonb_array_elements_text(p_payload -> 'route_ids') as value loop
    if v_route_id_text !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_route_ids := v_route_ids || v_route_id_text::uuid;
  end loop;
  if pg_catalog.array_length(v_route_ids, 1) is null then
    raise exception using errcode = 'P0001', message = 'mileage_log.no_routes_selected';
  end if;

  if exists (
    select 1 from unnest(v_route_ids) as rid(id)
    where not exists (select 1 from public.routes r where r.id = rid.id and r.driver_id = v_driver_id)
  ) then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;

  select count(distinct r.fleet_unit_id), count(*) filter (where r.fleet_unit_id is null)
    into v_distinct_fleet_unit_count, v_null_fleet_unit_count
    from public.routes r
   where r.id = any(v_route_ids);

  if v_null_fleet_unit_count > 0 then
    raise exception using errcode = 'P0001', message = 'mileage_log.vehicle_not_assigned';
  end if;
  if v_distinct_fleet_unit_count <> 1 then
    raise exception using errcode = 'P0001', message = 'mileage_log.vehicle_mismatch';
  end if;

  select r.fleet_unit_id into v_fleet_unit_id from public.routes r where r.id = v_route_ids[1];
  select * into v_fleet_unit from public.fleet_units where id = v_fleet_unit_id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', ft.id, 'code', ft.code, 'name', ft.name
    ) order by ft.name), '[]'::jsonb)
    into v_fuel_types
    from public.fleet_unit_fuel_types fuft
    join public.fuel_types ft on ft.id = fuft.fuel_type_id
   where fuft.fleet_unit_id = v_fleet_unit_id and ft.is_active;

  select r.odometer_end_km into v_last_odometer
    from public.vehicle_mileage_fuel_log_routes r
    join public.vehicle_mileage_fuel_logs l on l.id = r.log_id
   where l.fleet_unit_id = v_fleet_unit_id
   order by l.log_date desc, r.created_at desc, r.id desc
   limit 1;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'fleet_unit_id', v_fleet_unit.id,
      'fleet_unit_code', v_fleet_unit.code,
      'fleet_unit_plate', v_fleet_unit.plate,
      'vehicle_type', v_fleet_unit.vehicle_type,
      'fuel_types', v_fuel_types,
      'last_odometer_km', v_last_odometer
    )
  );
end;
$$;

comment on function public.driver_resolve_mileage_log_vehicle(jsonb) is
  'Driver-only, read-only. Given the caller''s own Route ids, validates they share exactly one vehicle (fleet_unit) and returns it, its compatible fuel types, and the last recorded odometer for that vehicle (continuity hint). Never trusts a client-supplied vehicle id.';
revoke execute on function public.driver_resolve_mileage_log_vehicle(jsonb) from public, anon, service_role;
grant execute on function public.driver_resolve_mileage_log_vehicle(jsonb) to authenticated;

-- 7b. Write: creates the cabecera + one detalle row per selected Route.
create function public.driver_create_mileage_fuel_log(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_driver_id uuid;
  v_log_date date;
  v_fuel_type_id uuid;
  v_notes text;
  v_routes jsonb;
  v_route_count integer;
  v_route_ids uuid[] := '{}';
  v_route_id uuid;
  v_item jsonb;
  v_trip_direction text;
  v_odometer_start numeric;
  v_odometer_end numeric;
  v_fuel_quantity numeric;
  v_fuel_unit text;
  v_distinct_fleet_unit_count integer;
  v_null_fleet_unit_count integer;
  v_fleet_unit_id uuid;
  v_last_odometer numeric;
  v_min_new_start numeric;
  v_log_id uuid;
  v_route_row public.routes%rowtype;
  v_detail_json jsonb;
  v_result_routes jsonb := '[]'::jsonb;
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

  if not p_payload ? 'log_date' or pg_catalog.jsonb_typeof(p_payload -> 'log_date') <> 'string' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  begin
    v_log_date := (p_payload ->> 'log_date')::date;
  exception when others then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end;
  if v_log_date > current_date then
    raise exception using errcode = 'P0001', message = 'mileage_log.future_date';
  end if;

  if not p_payload ? 'fuel_type_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'fuel_type_id') <> 'string'
     or p_payload ->> 'fuel_type_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_fuel_type_id := (p_payload ->> 'fuel_type_id')::uuid;

  if p_payload ? 'notes' and pg_catalog.jsonb_typeof(p_payload -> 'notes') = 'string' then
    v_notes := pg_catalog.btrim(p_payload ->> 'notes');
    if pg_catalog.char_length(v_notes) > 1000 then
      raise exception using errcode = 'P0001', message = 'mileage_log.invalid_notes';
    end if;
    if v_notes = '' then v_notes := null; end if;
  else
    v_notes := null;
  end if;

  if not p_payload ? 'routes' or pg_catalog.jsonb_typeof(p_payload -> 'routes') <> 'array' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_routes := p_payload -> 'routes';
  v_route_count := pg_catalog.jsonb_array_length(v_routes);
  if v_route_count < 1 then
    raise exception using errcode = 'P0001', message = 'mileage_log.no_routes_selected';
  end if;

  -- Pass 1: validate shape + per-row constraints, collect route_ids.
  for v_item in select value from pg_catalog.jsonb_array_elements(v_routes) as value loop
    if pg_catalog.jsonb_typeof(v_item) <> 'object' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    if not v_item ? 'route_id'
       or pg_catalog.jsonb_typeof(v_item -> 'route_id') <> 'string'
       or v_item ->> 'route_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_route_id := (v_item ->> 'route_id')::uuid;
    if v_route_id = any(v_route_ids) then
      raise exception using errcode = 'P0001', message = 'mileage_log.duplicate_route';
    end if;
    v_route_ids := v_route_ids || v_route_id;

    if not v_item ? 'trip_direction' or pg_catalog.jsonb_typeof(v_item -> 'trip_direction') <> 'string'
       or (v_item ->> 'trip_direction') not in ('outbound', 'return', 'round_trip') then
      raise exception using errcode = 'P0001', message = 'mileage_log.invalid_trip_direction';
    end if;

    if not v_item ? 'odometer_start_km' or pg_catalog.jsonb_typeof(v_item -> 'odometer_start_km') <> 'number'
       or not v_item ? 'odometer_end_km' or pg_catalog.jsonb_typeof(v_item -> 'odometer_end_km') <> 'number' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_odometer_start := (v_item ->> 'odometer_start_km')::numeric;
    v_odometer_end := (v_item ->> 'odometer_end_km')::numeric;
    if v_odometer_start < 0 or v_odometer_end < 0 or v_odometer_end < v_odometer_start then
      raise exception using errcode = 'P0001', message = 'mileage_log.invalid_odometer';
    end if;

    if not v_item ? 'fuel_quantity' or pg_catalog.jsonb_typeof(v_item -> 'fuel_quantity') <> 'number' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_fuel_quantity := (v_item ->> 'fuel_quantity')::numeric;
    if v_fuel_quantity <= 0 then
      raise exception using errcode = 'P0001', message = 'mileage_log.invalid_fuel_quantity';
    end if;

    if not v_item ? 'fuel_unit' or pg_catalog.jsonb_typeof(v_item -> 'fuel_unit') <> 'string'
       or (v_item ->> 'fuel_unit') not in ('liter', 'gallon') then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
  end loop;

  -- Ownership + same-vehicle validation (section 17/22).
  if exists (
    select 1 from unnest(v_route_ids) as rid(id)
    where not exists (select 1 from public.routes r where r.id = rid.id and r.driver_id = v_driver_id)
  ) then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;

  select count(distinct r.fleet_unit_id), count(*) filter (where r.fleet_unit_id is null)
    into v_distinct_fleet_unit_count, v_null_fleet_unit_count
    from public.routes r
   where r.id = any(v_route_ids);

  if v_null_fleet_unit_count > 0 then
    raise exception using errcode = 'P0001', message = 'mileage_log.vehicle_not_assigned';
  end if;
  if v_distinct_fleet_unit_count <> 1 then
    raise exception using errcode = 'P0001', message = 'mileage_log.vehicle_mismatch';
  end if;

  select r.fleet_unit_id into v_fleet_unit_id from public.routes r where r.id = v_route_ids[1];

  if not exists (
    select 1 from public.fleet_unit_fuel_types fuft
    join public.fuel_types ft on ft.id = fuft.fuel_type_id
    where fuft.fleet_unit_id = v_fleet_unit_id and fuft.fuel_type_id = v_fuel_type_id and ft.is_active
  ) then
    raise exception using errcode = 'P0001', message = 'mileage_log.fuel_type_incompatible';
  end if;

  -- Odometer continuity vs the last confirmed log for this vehicle (section 23).
  select r.odometer_end_km into v_last_odometer
    from public.vehicle_mileage_fuel_log_routes r
    join public.vehicle_mileage_fuel_logs l on l.id = r.log_id
   where l.fleet_unit_id = v_fleet_unit_id
   order by l.log_date desc, r.created_at desc, r.id desc
   limit 1;

  select min((value ->> 'odometer_start_km')::numeric) into v_min_new_start
    from pg_catalog.jsonb_array_elements(v_routes) as value;

  if v_last_odometer is not null and v_min_new_start < v_last_odometer then
    raise exception using errcode = 'P0001', message = 'mileage_log.odometer_continuity_violation';
  end if;

  insert into public.vehicle_mileage_fuel_logs
    (driver_id, fleet_unit_id, log_date, fuel_type_id, notes, created_by_profile_id)
  values
    (v_driver_id, v_fleet_unit_id, v_log_date, v_fuel_type_id, v_notes, v_actor)
  returning id into v_log_id;

  for v_item in select value from pg_catalog.jsonb_array_elements(v_routes) as value loop
    v_route_id := (v_item ->> 'route_id')::uuid;
    v_trip_direction := v_item ->> 'trip_direction';
    v_odometer_start := (v_item ->> 'odometer_start_km')::numeric;
    v_odometer_end := (v_item ->> 'odometer_end_km')::numeric;
    v_fuel_quantity := (v_item ->> 'fuel_quantity')::numeric;
    v_fuel_unit := v_item ->> 'fuel_unit';

    select * into v_route_row from public.routes where id = v_route_id;

    insert into public.vehicle_mileage_fuel_log_routes
      (log_id, route_id, trip_direction, odometer_start_km, odometer_end_km, fuel_quantity, fuel_unit)
    values
      (v_log_id, v_route_id, v_trip_direction, v_odometer_start, v_odometer_end, v_fuel_quantity, v_fuel_unit)
    returning pg_catalog.jsonb_build_object(
      'id', id, 'route_id', route_id, 'route_code', v_route_row.code,
      'trip_direction', trip_direction,
      'odometer_start_km', odometer_start_km, 'odometer_end_km', odometer_end_km,
      'distance_km', distance_km,
      'fuel_quantity', fuel_quantity, 'fuel_unit', fuel_unit,
      'fuel_quantity_liters', fuel_quantity_liters,
      'efficiency_km_per_liter', efficiency_km_per_liter
    ) into v_detail_json;

    v_result_routes := v_result_routes || pg_catalog.jsonb_build_array(v_detail_json);
  end loop;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'log', pg_catalog.jsonb_build_object(
        'id', v_log_id,
        'log_date', v_log_date,
        'fleet_unit_id', v_fleet_unit_id,
        'fuel_type_id', v_fuel_type_id,
        'notes', v_notes,
        'routes', v_result_routes
      )
    )
  );
end;
$$;

comment on function public.driver_create_mileage_fuel_log(jsonb) is
  'Driver-only. Creates one cabecera + one detalle row per selected Route. driver_id is always resolved from auth.uid(); the single fleet_unit_id is always derived from the selected Routes (never trusted from the payload) and validated to be the same across all of them. distance_km/fuel_quantity_liters/efficiency_km_per_liter are never accepted from the client - they are GENERATED columns on the detail table. Never touches route status/capacity/weights/Purchase Orders.';
revoke execute on function public.driver_create_mileage_fuel_log(jsonb) from public, anon, service_role;
grant execute on function public.driver_create_mileage_fuel_log(jsonb) to authenticated;

-- 7c. Read-only: the caller's own logs, most recent first, with nested
--     per-Route detail for the Mi Carga-style history list.
create function public.driver_my_mileage_fuel_logs(p_payload jsonb)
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
     order by l.log_date desc, l.created_at desc
     limit 200
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', m.id, 'log_date', m.log_date,
      'fleet_unit_code', m.fleet_unit_code, 'fleet_unit_plate', m.fleet_unit_plate, 'vehicle_type', m.vehicle_type,
      'fuel_type_name', m.fuel_type_name,
      'notes', m.notes, 'created_at', m.created_at,
      'routes', (
        select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
            'id', dr.id, 'route_id', dr.route_id, 'route_code', r.code,
            'purchase_order_code', r.purchase_order_code_snapshot,
            'origin', r.origin, 'destination', r.destination_snapshot,
            'trip_direction', dr.trip_direction,
            'odometer_start_km', dr.odometer_start_km, 'odometer_end_km', dr.odometer_end_km,
            'distance_km', dr.distance_km,
            'fuel_quantity', dr.fuel_quantity, 'fuel_unit', dr.fuel_unit,
            'fuel_quantity_liters', dr.fuel_quantity_liters,
            'efficiency_km_per_liter', dr.efficiency_km_per_liter
          ) order by dr.created_at asc), '[]'::jsonb)
        from public.vehicle_mileage_fuel_log_routes dr
        join public.routes r on r.id = dr.route_id
        where dr.log_id = m.id
      )
    ) order by m.log_date desc, m.created_at desc), '[]'::jsonb)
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
  'Read-only list (max 200, most recent first) of the calling Driver''s own mileage/fuel logs, driver_id resolved from auth.uid(). No financial fields.';
revoke execute on function public.driver_my_mileage_fuel_logs(jsonb) from public, anon, service_role;
grant execute on function public.driver_my_mileage_fuel_logs(jsonb) to authenticated;

-- 7d. Read-only, administrator-only: monthly report. month is optional -
--     when set, summary/details narrow to that month; when omitted,
--     summary/details cover the whole year. monthly_series always covers
--     all 12 months of the year (zero-filled), independent of the month
--     filter, since a bar+line chart with a single data point would defeat
--     its own purpose - filtered only by fleet_unit_id/driver_id, exactly
--     like every other KPI/table/chart per the checkpoint's section 37/38.
create function public.admin_monthly_mileage_fuel_report(p_payload jsonb)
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
    select l.id as log_id, l.log_date, l.driver_id, l.fleet_unit_id,
           d.full_name as driver_name,
           u.code as fleet_unit_code, u.plate as fleet_unit_plate,
           dr.id as detail_id, dr.route_id, dr.trip_direction,
           dr.odometer_start_km, dr.odometer_end_km, dr.distance_km,
           dr.fuel_quantity, dr.fuel_unit, dr.fuel_quantity_liters, dr.efficiency_km_per_liter,
           r.code as route_code, r.purchase_order_code_snapshot, r.origin, r.destination_snapshot
      from public.vehicle_mileage_fuel_logs l
      join public.vehicle_mileage_fuel_log_routes dr on dr.log_id = l.id
      join public.drivers d on d.id = l.driver_id
      join public.fleet_units u on u.id = l.fleet_unit_id
      join public.routes r on r.id = dr.route_id
     where l.log_date between v_month_start and v_month_end
       and (v_fleet_unit_id is null or l.fleet_unit_id = v_fleet_unit_id)
       and (v_driver_id is null or l.driver_id = v_driver_id)
  )
  select
    pg_catalog.jsonb_build_object(
      'distance_total_km', coalesce(sum(distance_km), 0),
      'fuel_total_liters', coalesce(sum(fuel_quantity_liters), 0),
      'efficiency_km_per_liter',
        case when coalesce(sum(fuel_quantity_liters), 0) > 0
             then sum(distance_km) / sum(fuel_quantity_liters)
             else null end
    ),
    coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'log_id', log_id, 'detail_id', detail_id, 'log_date', log_date,
        'route_id', route_id, 'route_code', route_code,
        'purchase_order_code', purchase_order_code_snapshot,
        'origin', origin, 'destination', destination_snapshot,
        'driver_id', driver_id, 'driver_name', driver_name,
        'fleet_unit_id', fleet_unit_id, 'fleet_unit_code', fleet_unit_code, 'fleet_unit_plate', fleet_unit_plate,
        'trip_direction', trip_direction,
        'odometer_start_km', odometer_start_km, 'odometer_end_km', odometer_end_km, 'distance_km', distance_km,
        'fuel_quantity', fuel_quantity, 'fuel_unit', fuel_unit,
        'fuel_quantity_liters', fuel_quantity_liters, 'efficiency_km_per_liter', efficiency_km_per_liter
      ) order by log_date desc, detail_id desc), '[]'::jsonb)
  into v_summary, v_details
  from scoped;

  with month_series as (
    select generate_series(1, 12) as month_number
  ),
  yearly_scoped as (
    select l.log_date, dr.distance_km, dr.fuel_quantity_liters
      from public.vehicle_mileage_fuel_logs l
      join public.vehicle_mileage_fuel_log_routes dr on dr.log_id = l.id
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
  'Administrator-only. year required; month optional (narrows summary/details to that month; monthly_series always covers all 12 months of year regardless). fleet_unit_id/driver_id optional, applied to summary/details/monthly_series/vehicle_summary alike. efficiency_km_per_liter is always sum(distance_km)/sum(fuel_quantity_liters), never an average of individual efficiencies. No financial fields anywhere in the response.';
revoke execute on function public.admin_monthly_mileage_fuel_report(jsonb) from public, anon, service_role;
grant execute on function public.admin_monthly_mileage_fuel_report(jsonb) to authenticated;

commit;
