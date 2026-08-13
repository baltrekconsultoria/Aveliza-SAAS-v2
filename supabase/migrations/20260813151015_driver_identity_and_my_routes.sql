-- =============================================================================
-- Migration: driver_identity_and_my_routes
--
-- Adds the missing Auth identity link for public.drivers, plus the minimal
-- Driver-facing read model ("Mi Carga"): a Driver may list and open only
-- their own Routes, resolved exclusively from auth.uid() (never a frontend-
-- supplied driver_id), and with no financial fields (price_per_kg,
-- price_category, default_price_category, reference amounts). This is
-- deliberately separate from list_routes_operational/route_detail, which
-- remain administrator/t1_programmer-only and keep their commercial fields
-- unchanged.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. drivers.profile_id: at most one Driver per Profile, at most one Profile
--    per Driver. NULL for Drivers that don't have an Auth user yet.
-- -----------------------------------------------------------------------------
alter table public.drivers add column profile_id uuid;

alter table public.drivers
  add constraint drivers_profile_id_fkey
    foreign key (profile_id)
    references public.profiles (id)
    on update restrict
    on delete set null,
  add constraint drivers_profile_id_key
    unique (profile_id);

comment on column public.drivers.profile_id is
  'Optional link to the Auth profile that may log in as this Driver. NULL for Drivers without an Auth user yet. Unique: one Profile links to at most one Driver.';

grant update (profile_id) on table public.drivers to authenticated;

-- -----------------------------------------------------------------------------
-- 2. driver_my_routes: Route summary list for the calling Driver only.
-- -----------------------------------------------------------------------------
create function public.driver_my_routes(p_payload jsonb)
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
  if not public.is_active_user()
     or public.current_user_role() <> 'driver'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  select d.id into v_driver_id from public.drivers d where d.profile_id = auth.uid();
  if v_driver_id is null then
    raise exception using errcode = 'P0001', message = 'driver.profile_not_linked';
  end if;

  with mine as (
    select r.*,
           coalesce((select pg_catalog.sum(rl.assigned_crates) from public.route_lines rl where rl.route_id = r.id), 0) as assigned_crates_total
      from public.routes r
     where r.driver_id = v_driver_id
     order by r.route_date desc, r.departure_order asc, r.created_at desc, r.id desc
     limit 200
  )
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', m.id, 'code', m.code, 'status', m.status,
      'route_date', m.route_date, 'departure_order', m.departure_order,
      'origin', m.origin, 'destination', m.destination_snapshot,
      'supplier_name', m.supplier_name_snapshot,
      'farm_name', m.farm_name_snapshot, 'farm_zone', m.farm_zone_snapshot,
      'driver_name', m.driver_name_snapshot,
      'fleet_unit_code', m.fleet_unit_code_snapshot, 'fleet_unit_plate', m.fleet_unit_plate_snapshot,
      'trailer_code', m.trailer_code_snapshot, 'trailer_plate', m.trailer_plate_snapshot,
      'assigned_crates_total', m.assigned_crates_total,
      'observations', m.observations
    ) order by m.route_date desc, m.departure_order asc, m.created_at desc, m.id desc), '[]'::jsonb)
    into v_items
    from mine m;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object('items', v_items),
    'warnings', '[]'::jsonb);
end;
$$;

alter function public.driver_my_routes(jsonb) owner to postgres;
comment on function public.driver_my_routes(jsonb) is
  'Read-only Route summary for the calling Driver only, resolved via drivers.profile_id = auth.uid(); never accepts a driver_id from the client. No financial fields.';
revoke execute on function public.driver_my_routes(jsonb) from public, anon, service_role;
grant execute on function public.driver_my_routes(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. driver_route_detail: single-Route detail for the calling Driver only.
--    Returns route.not_found both when the Route does not exist and when it
--    exists but belongs to a different Driver, so a Driver can never probe
--    for the existence of another Driver's Route.
-- -----------------------------------------------------------------------------
create function public.driver_route_detail(p_payload jsonb)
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
      'id', l.id, 'product_code', l.product_code_snapshot, 'product_name', l.product_name_snapshot,
      'assigned_crates', l.assigned_crates, 'actual_crates', l.actual_crates,
      'birds_per_crate', l.birds_per_crate_snapshot,
      'planned_average_weight_kg', l.planned_average_weight_kg, 'actual_average_weight_kg', l.actual_average_weight_kg,
      'observations', l.observations, 'display_order', l.display_order
    ) order by l.display_order asc, l.id asc), '[]'::jsonb) into v_lines
    from public.route_lines l where l.route_id = v_route_id;

  -- Chunked with || for the same 100-argument-per-call reason as route_detail.
  v_route_json :=
    pg_catalog.jsonb_build_object(
      'id', v_route.id, 'code', v_route.code, 'status', v_route.status,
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
    || pg_catalog.jsonb_build_object('lines', v_lines);

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object('route', v_route_json),
    'warnings', '[]'::jsonb);
end;
$$;

alter function public.driver_route_detail(jsonb) owner to postgres;
comment on function public.driver_route_detail(jsonb) is
  'Read-only single-Route detail for the calling Driver only; validates route.driver_id matches the resolved driver. No financial fields, no events.';
revoke execute on function public.driver_route_detail(jsonb) from public, anon, service_role;
grant execute on function public.driver_route_detail(jsonb) to authenticated;

commit;
