-- =============================================================================
-- Migration: t1_mileage_report_read_access
--
-- Grants read-only mileage/fuel report and R2 evidence view access to active
-- t1_programmer profiles. Legacy Supabase Storage evidence is intentionally
-- unchanged: its existing policy remains administrator/owning-driver only.
-- =============================================================================

begin;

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
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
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
           ) as routes,
           (
             select fa.id from public.file_assets fa
              where fa.entity_type = 'mileage_fuel_log' and fa.entity_id = l.id
                and fa.purpose = 'odometer' and fa.status = 'ready'
              limit 1
           ) as odometer_file_id,
           (
             select fa.id from public.file_assets fa
              where fa.entity_type = 'mileage_fuel_log' and fa.entity_id = l.id
                and fa.purpose = 'fuel_receipt' and fa.status = 'ready'
              limit 1
           ) as fuel_receipt_file_id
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
        'odometer_file_id', odometer_file_id, 'fuel_receipt_file_id', fuel_receipt_file_id,
        'routes', routes
      ) order by recorded_at desc), '[]'::jsonb)
  into v_summary, v_details
  from scoped;

  with month_series as (
    select generate_series(1, 12) as month_number
  ), yearly_scoped as (
    select l.log_date, l.distance_km, l.fuel_quantity_liters
      from public.vehicle_mileage_fuel_logs l
     where l.log_date between v_year_start and v_year_end
       and (v_fleet_unit_id is null or l.fleet_unit_id = v_fleet_unit_id)
       and (v_driver_id is null or l.driver_id = v_driver_id)
  ), per_month as (
    select ms.month_number, coalesce(sum(ys.distance_km), 0) as distance_total_km,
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
          select d.full_name from public.vehicle_mileage_fuel_logs l2
          join public.drivers d on d.id = l2.driver_id
          where l2.fleet_unit_id = u.id
          order by l2.log_date desc, l2.created_at desc limit 1
        )
      ) into v_vehicle_summary
      from public.fleet_units u where u.id = v_fleet_unit_id;
  else
    v_vehicle_summary := null;
  end if;

  return pg_catalog.jsonb_build_object('status', 'ok', 'data', pg_catalog.jsonb_build_object(
    'summary', v_summary, 'monthly_series', v_monthly_series, 'details', v_details,
    'vehicle_summary', v_vehicle_summary
  ));
end;
$$;

comment on function public.admin_monthly_mileage_fuel_report(jsonb) is
  'Read-only report for active administrator or t1_programmer. year required; month optional (narrows summary/details; monthly_series always covers all 12 months of year). No financial fields. Detail R2 ids are resolved to short-lived URLs only on demand; object keys, buckets, uploaders and failure reasons are never exposed.';
revoke execute on function public.admin_monthly_mileage_fuel_report(jsonb) from public, anon, service_role;
grant execute on function public.admin_monthly_mileage_fuel_report(jsonb) to authenticated;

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

alter function public.file_asset_entity_authorized(uuid, text, uuid, text) owner to postgres;
comment on function public.file_asset_entity_authorized(uuid, text, uuid, text) is
  'Internal-only. farm is unchanged: active administrator only. mileage_fuel_log: active administrator or t1_programmer may view an existing log only; their upload/finalize actions are forbidden before lookup. Active Driver retains own-log upload/view/finalize behavior and foreign/nonexistent logs remain indistinguishable. No execute grant.';
revoke execute on function public.file_asset_entity_authorized(uuid, text, uuid, text) from public, anon, authenticated, service_role;

comment on function public.file_asset_can_view(text, uuid) is
  'Used by file_assets_select_scoped RLS. mileage_fuel_log ready evidence is viewable by active administrator, active t1_programmer, or owning active Driver; upload/finalize authorization is unchanged.';
comment on policy file_assets_select_scoped on public.file_assets is
  'Ready rows are exposed only when file_asset_can_view(entity_type, entity_id) returns allowed. For mileage_fuel_log this includes active administrator, active t1_programmer (view only), or owning active Driver. Pending/failed visibility and all write policies are unchanged.';

commit;
