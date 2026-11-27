-- Cuerpos versionados; CREATE OR REPLACE permite restaurar el fixture.
create or replace function public.farm_driver_has_route_to_farm(p_farm_id uuid)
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

create or replace function public.farm_driver_can_upload_media(p_farm_id uuid)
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

create or replace function public.mileage_log_owned_by_current_driver(p_log_id uuid)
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

create or replace function public.mileage_log_photo_path_authorized(p_log_id uuid, p_path_fleet_unit_id uuid)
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
