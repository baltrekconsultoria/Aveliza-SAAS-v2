-- Fixture adicional para ejercitar cuerpos y políticas versionados; solo local.
\set ON_ERROR_STOP on
set role postgres;
alter table public.profiles add column role_changed_at timestamptz, add column status_changed_at timestamptz, add column updated_by uuid;
create table public.profile_access_audit(profile_id uuid,actor_user_id uuid,action text,old_role public.app_role,new_role public.app_role,old_is_active boolean,new_is_active boolean,correlation_id uuid);
\ir rpc_heredadas_local.sql
alter table public.routes add column driver_id uuid, add column farm_id uuid, add column arrived_farm_at timestamptz;
create table public.drivers(id uuid primary key,profile_id uuid);
create table public.vehicle_mileage_fuel_logs(id uuid primary key,driver_id uuid,fleet_unit_id uuid,created_by_profile_id uuid);
create table public.notifications(id uuid primary key,recipient_profile_id uuid,read_at timestamptz);
alter table public.notifications enable row level security;
create policy notifications_select_own on public.notifications for select to authenticated using (recipient_profile_id = (select auth.uid()));
create policy notifications_mark_read_own on public.notifications for update to authenticated using (recipient_profile_id = (select auth.uid())) with check (recipient_profile_id = (select auth.uid()));
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$select coalesce((select p.is_active and p.role='administrator'::public.app_role from public.profiles p where p.id=auth.uid()),false)$$;
create table public.file_assets(id uuid primary key,entity_type text,entity_id uuid,uploaded_by uuid,status text);
alter table public.file_assets enable row level security;
\ir file_assets_heredado_local.sql
create policy file_assets_select_scoped on public.file_assets for select to authenticated using ((select public.is_active_user()) and ((select public.is_admin()) or (uploaded_by=(select auth.uid()) and status in ('pending','failed')) or (status='ready' and public.file_asset_can_view(entity_type,entity_id)='allowed')));
grant select on public.file_assets to authenticated;
\ir helpers_heredados_local.sql
revoke execute on function public.farm_driver_has_route_to_farm(uuid),public.farm_driver_can_upload_media(uuid),public.mileage_log_owned_by_current_driver(uuid),public.mileage_log_photo_path_authorized(uuid,uuid) from public,anon,service_role;
grant execute on function public.farm_driver_has_route_to_farm(uuid),public.farm_driver_can_upload_media(uuid),public.mileage_log_owned_by_current_driver(uuid),public.mileage_log_photo_path_authorized(uuid,uuid) to authenticated;
create schema storage;
grant usage on schema storage to authenticated;
create table storage.objects(id uuid primary key,bucket_id text,name text);
alter table storage.objects enable row level security;
grant select,insert on storage.objects to authenticated;
create function storage.foldername(name text) returns text[] language sql immutable as $$select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1]$$;
-- Predicados idénticos a los de las migraciones Storage versionadas.
create policy farm_reference_media_storage_select on storage.objects for select to authenticated using (bucket_id='farm-reference-media' and ((select public.is_admin()) or (select public.current_user_role())='t1_programmer'::public.app_role or public.farm_driver_has_route_to_farm(((storage.foldername(name))[2])::uuid)));
create policy farm_reference_media_storage_insert_driver on storage.objects for insert to authenticated with check (bucket_id='farm-reference-media' and (storage.foldername(name))[1]='farms' and (storage.foldername(name))[3]='references' and (select public.current_user_role())='driver'::public.app_role and public.farm_driver_can_upload_media(((storage.foldername(name))[2])::uuid));
create policy mileage_fuel_evidence_storage_select on storage.objects for select to authenticated using (bucket_id='mileage-fuel-evidence' and ((select public.is_admin()) or public.mileage_log_photo_path_authorized(((storage.foldername(name))[3])::uuid,((storage.foldername(name))[2])::uuid)));
create policy mileage_fuel_evidence_storage_insert on storage.objects for insert to authenticated with check (bucket_id='mileage-fuel-evidence' and (storage.foldername(name))[1]='mileage-fuel' and (select public.current_user_role())='driver'::public.app_role and public.mileage_log_photo_path_authorized(((storage.foldername(name))[3])::uuid,((storage.foldername(name))[2])::uuid));
insert into public.profiles(id,is_active,role) values
 ('00000000-0000-4000-8000-000000000009',true,'buyer'),('00000000-0000-4000-8000-000000000010',true,'driver'),('00000000-0000-4000-8000-000000000011',true,'t1_programmer'),('00000000-0000-4000-8000-000000000012',true,null),('00000000-0000-4000-8000-000000000013',false,null);
insert into public.drivers values(md5('old-driver')::uuid,'00000000-0000-4000-8000-000000000001'),(md5('driver')::uuid,'00000000-0000-4000-8000-000000000010');
update public.routes set driver_id=md5('old-driver')::uuid,farm_id=md5('farm')::uuid,arrived_farm_at=now() where id=md5('route-1')::uuid;
update public.routes set driver_id=md5('driver')::uuid,farm_id=md5('farm')::uuid,arrived_farm_at=now() where id=md5('route-2')::uuid;
insert into public.vehicle_mileage_fuel_logs values(md5('old-log')::uuid,md5('old-driver')::uuid,md5('unit')::uuid,'00000000-0000-4000-8000-000000000001'),(md5('driver-log')::uuid,md5('driver')::uuid,md5('unit')::uuid,'00000000-0000-4000-8000-000000000010');
insert into public.file_assets values(md5('old-file')::uuid,'mileage_fuel_log',md5('old-log')::uuid,'00000000-0000-4000-8000-000000000001','pending'),(md5('driver-file')::uuid,'mileage_fuel_log',md5('driver-log')::uuid,'00000000-0000-4000-8000-000000000010','ready');
insert into public.notifications values(md5('old-notice')::uuid,'00000000-0000-4000-8000-000000000001',null),(md5('driver-notice')::uuid,'00000000-0000-4000-8000-000000000010',null);
insert into storage.objects values(md5('farm-object')::uuid,'farm-reference-media','farms/'||md5('farm')::uuid||'/references/synthetic.jpg'),(md5('mileage-object')::uuid,'mileage-fuel-evidence','mileage-fuel/'||md5('unit')::uuid||'/'||md5('old-log')::uuid||'/odometer.jpg'),(md5('driver-object')::uuid,'mileage-fuel-evidence','mileage-fuel/'||md5('unit')::uuid||'/'||md5('driver-log')::uuid||'/odometer.jpg');
reset role;
