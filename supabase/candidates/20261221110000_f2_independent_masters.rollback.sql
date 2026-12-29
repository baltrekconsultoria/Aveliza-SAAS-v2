-- Restores certified T1-only vehicle lookup. Do not roll back if T2 vehicle IDs are already referenced.
begin;
do $$begin
 if exists(select 1 from public.f2_vehicles) or exists(select 1 from public.f2_drivers) or exists(select 1 from public.f2_driver_vehicle_assignments) then raise exception 'F2_MASTER_DATA_PRESENT'; end if;
 if exists(select 1 from f2_eval_private.session_current s cross join lateral jsonb_each_text(coalesce(s.payload->'trailerVehicles','{}'::jsonb)) v where v.value like 't2:%') or exists(select 1 from f2_eval_private.session_history s cross join lateral jsonb_each_text(coalesce(s.payload->'trailerVehicles','{}'::jsonb)) v where v.value like 't2:%') or exists(select 1 from f2_eval_private.receipts s cross join lateral jsonb_each_text(coalesce(s.payload->'trailerVehicles','{}'::jsonb)) v where v.value like 't2:%') then raise exception 'F2_MASTER_REFERENCED'; end if;
end$$;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
drop trigger f2_eval_zz_t2_vehicle_availability on f2_eval_private.session_current;
reset role;
drop function f2_eval_private.t2_vehicle_availability_guard();
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
create or replace function public.f2_eval_vehicle_active(p_vehicle text) returns boolean
language plpgsql stable security definer set search_path='' as $$
begin
 return exists(select 1 from public.fleet_units where id::text=p_vehicle and status='active' and vehicle_type='truck');
end$$;
create or replace function public.f2_eval_vehicle_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',u.id,'plate',u.plate,'capacity',coalesce(u.capacity_crates,0)) order by u.plate)
   from public.fleet_units u where u.status='active' and u.vehicle_type='truck'),'[]'::jsonb);
end$$;
drop table public.f2_driver_vehicle_assignments,public.f2_driver_sites,public.f2_vehicle_sites,public.f2_drivers,public.f2_vehicles;
drop function public.f2_master_assignment_history_guard();
drop function public.f2_master_assignment_available();
commit;
