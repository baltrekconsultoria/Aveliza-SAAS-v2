-- =============================================================================
-- Migration: admin_mileage_report_r2_evidence_ids
--
-- Checkpoint 4C.2. Extiende public.admin_monthly_mileage_fuel_report(jsonb)
-- (definida en 20260819100000_mileage_fuel_single_reading.sql) para exponer,
-- por cada fila de detalle, el id de la evidencia R2 lista (status='ready')
-- en public.file_assets para ese log, si existe:
--   - odometer_file_id      entity_type='mileage_fuel_log', purpose='odometer'
--   - fuel_receipt_file_id  entity_type='mileage_fuel_log', purpose='fuel_receipt'
--
-- Ambos son unicamente el file_assets.id (uuid) o null -- nunca object_key,
-- bucket, uploaded_by, failure_reason ni ninguna URL. El frontend usara ese
-- id contra la Edge Function r2-access (ya productiva, checkpoint 4C.1) para
-- obtener una URL de lectura temporal on-demand, nunca aqui.
--
-- odometer_photo_bucket / odometer_photo_path (legacy Supabase Storage) se
-- preservan exactamente -- siguen siendo necesarios para registros
-- historicos previos a la migracion a R2.
--
-- No se toca: summary, monthly_series, vehicle_summary, filtros, orden,
-- calculos, permisos (grants/revokes identicos a la definicion anterior).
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
           ) as routes,
           -- R2 evidence ids (checkpoint 4C.2). At most one status='ready'
           -- row per (entity_id, purpose) is guaranteed by
           -- file_assets_mileage_fuel_ready_purpose_key; limit 1 is a
           -- defensive belt-and-suspenders, not a correctness requirement.
           -- Only the file_assets.id is exposed here -- never object_key,
           -- bucket, uploaded_by, or failure_reason.
           (
             select fa.id
               from public.file_assets fa
              where fa.entity_type = 'mileage_fuel_log'
                and fa.entity_id = l.id
                and fa.purpose = 'odometer'
                and fa.status = 'ready'
              limit 1
           ) as odometer_file_id,
           (
             select fa.id
               from public.file_assets fa
              where fa.entity_type = 'mileage_fuel_log'
                and fa.entity_id = l.id
                and fa.purpose = 'fuel_receipt'
                and fa.status = 'ready'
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
  'Administrator-only. year required; month optional (narrows summary/details; monthly_series always covers all 12 months of year). distance_total_km/the efficiency numerator naturally exclude baseline readings (distance_km is NULL there). fuel_total_liters (the plain KPI) includes baseline fuel; the efficiency ratio''s own denominator only sums fuel_quantity_liters from rows with a non-null distance_km, so baseline fuel never distorts km/L (documented decision). Each detail row also carries odometer_file_id/fuel_receipt_file_id (file_assets.id or null) for any status=ready R2 evidence of that log -- object_key/bucket/uploaded_by/failure_reason are never exposed; the frontend resolves a temporary access URL on demand via the r2-access Edge Function. No financial fields anywhere in the response.';
revoke execute on function public.admin_monthly_mileage_fuel_report(jsonb) from public, anon, service_role;
grant execute on function public.admin_monthly_mileage_fuel_report(jsonb) to authenticated;

commit;

-- =============================================================================
-- End of migration.
-- =============================================================================
