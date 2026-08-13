-- =============================================================================
-- Migration: driver_route_detail_lifecycle_compat
--
-- Hotfix: driver_route_detail's response shape predates STAGE8-DRIVER-LIFECYCLE
-- and is missing two fields the lifecycle frontend now requires:
--   - route.version (needed as expected_route_version for the 5 transition RPCs)
--   - each line's purchase_order_item_id (the line identifier finish_loading_
--     and_depart's payload actually uses; route_lines.id is a different id and
--     must never be silently substituted for it)
--
-- CREATE OR REPLACE only, against the already-deployed driver_route_detail
-- defined in 20260813151015_driver_identity_and_my_routes.sql (not edited).
-- Every other field, the security posture (stable/security definer/search_path
-- ''/owner postgres/driver-only/route ownership check/route.not_found on
-- mismatch), and the absence of financial fields are unchanged.
-- =============================================================================

begin;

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

  -- Chunked with || for the same 100-argument-per-call reason as route_detail.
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
  'Read-only single-Route detail for the calling Driver only; validates route.driver_id matches the resolved driver. No financial fields, no events. Includes version (expected_route_version for the lifecycle transition RPCs) and each line''s purchase_order_item_id (the line identifier finish_loading_and_depart uses).';
revoke execute on function public.driver_route_detail(jsonb) from public, anon, service_role;
grant execute on function public.driver_route_detail(jsonb) to authenticated;

commit;
