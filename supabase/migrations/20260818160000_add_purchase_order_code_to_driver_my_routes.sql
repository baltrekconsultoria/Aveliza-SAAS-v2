-- =============================================================================
-- Migration: add_purchase_order_code_to_driver_my_routes
--
-- Checkpoint FARM-REFERENCE-PHOTOS-SUPABASE-STORAGE + MI-CARGA-SEARCH-AND-
-- FILTERS, Part B section 40: Mi Carga's search needs purchase_order_code
-- (operational data, already surfaced elsewhere to Driver - never a
-- financial field) and driver_my_routes did not return it. Every other
-- line is byte-for-byte identical to 20260813154955_driver_route_lifecycle
-- .sql, the true latest prior definition (verified by grepping every
-- migration that touches this function before writing this one).
-- =============================================================================

begin;

create or replace function public.driver_my_routes(p_payload jsonb)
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
      'id', m.id, 'code', m.code, 'status', m.status, 'version', m.version,
      'route_date', m.route_date, 'departure_order', m.departure_order,
      'origin', m.origin, 'destination', m.destination_snapshot,
      'purchase_order_code', m.purchase_order_code_snapshot,
      'supplier_name', m.supplier_name_snapshot,
      'farm_name', m.farm_name_snapshot, 'farm_zone', m.farm_zone_snapshot,
      'driver_name', m.driver_name_snapshot,
      'fleet_unit_code', m.fleet_unit_code_snapshot, 'fleet_unit_plate', m.fleet_unit_plate_snapshot,
      'trailer_code', m.trailer_code_snapshot, 'trailer_plate', m.trailer_plate_snapshot,
      'assigned_crates_total', m.assigned_crates_total,
      'observations', m.observations, 'departed_farm_at', m.departed_farm_at
    ) order by m.route_date desc, m.departure_order asc, m.created_at desc, m.id desc), '[]'::jsonb)
    into v_items
    from mine m;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object('items', v_items),
    'warnings', '[]'::jsonb);
end;
$$;

comment on function public.driver_my_routes(jsonb) is
  'Read-only list (max 200, most recent first) of the calling Driver''s own Routes for Mi Carga - identity resolved server-side via drivers.profile_id = auth.uid(). Includes purchase_order_code as safe operational data for client-side search/filtering; no financial fields.';

commit;
