-- Roles y asociaciones sintéticas; se ejecuta después de pruebas_local.sql.
\set ON_ERROR_STOP on
set session authorization authenticator;
set role authenticated;
-- Comparación del helper con su definición original para los cinco roles y nulos.
do $$ declare x record; actual boolean; expected boolean; begin
 for x in select * from (values
  ('00000000-0000-4000-8000-000000000005',true), -- administrator
  ('00000000-0000-4000-8000-000000000009',true), -- buyer
  ('00000000-0000-4000-8000-000000000011',true), -- t1_programmer
  ('00000000-0000-4000-8000-000000000010',true), -- driver
  ('00000000-0000-4000-8000-000000000006',true), -- qa_viewer
  ('00000000-0000-4000-8000-000000000012',true), -- activo sin rol
  ('00000000-0000-4000-8000-000000000013',false), -- inactivo sin rol
  ('00000000-0000-4000-8000-000000000003',false), -- inactivo dedicado
  ('00000000-0000-4000-8000-000000000001',false), -- dedicado con grants
  ('00000000-0000-4000-8000-000000000004',false), -- dedicado sin grant vigente
  ('00000000-0000-4000-8000-000000000099',false)  -- sin perfil
 ) as v(id,want) loop
  perform set_config('request.jwt.claims',json_build_object('sub',x.id)::text,false);
  actual:=public.is_active_user();expected:=x.want;
  if actual is distinct from expected then raise exception 'F3A_HELPER_BEHAVIOR %',x.id;end if;
 end loop;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000001"}',false);
do $$ declare changed int; begin
 if not exists(select 1 from public.profiles where id=auth.uid()) then raise exception 'F3A_SELF_PROFILE';end if;
 if jsonb_array_length(public.t1_ro_routes_by_date_v1('2030-01-15',20,0)->'items')<>20 then raise exception 'F3A_NET09_NOT_INDEPENDENT';end if;
 if exists(select 1 from public.notifications) then raise exception 'F3A_NOTIFICATION_READ';end if;
 update public.notifications set read_at=now();get diagnostics changed=row_count;if changed<>0 then raise exception 'F3A_NOTIFICATION_WRITE';end if;
 if public.farm_driver_has_route_to_farm(md5('farm')::uuid) or public.farm_driver_can_upload_media(md5('farm')::uuid) or public.mileage_log_owned_by_current_driver(md5('old-log')::uuid) or public.mileage_log_photo_path_authorized(md5('old-log')::uuid,md5('unit')::uuid) then raise exception 'F3A_LEGACY_ASSOCIATION_HELPER';end if;
 if exists(select 1 from storage.objects) then raise exception 'F3A_STORAGE_READ';end if;
 begin insert into storage.objects values(md5('attack')::uuid,'farm-reference-media','farms/'||md5('farm')::uuid||'/references/attack.jpg');raise exception 'F3A_STORAGE_WRITE';exception when insufficient_privilege then null;end;
 if exists(select 1 from public.file_assets) or public.file_asset_can_upload('mileage_fuel_log',md5('old-log')::uuid)<>'forbidden' or public.file_asset_can_view('mileage_fuel_log',md5('old-log')::uuid)<>'forbidden' or public.file_asset_can_finalize(md5('old-file')::uuid)<>'forbidden' then raise exception 'F3A_FILE_ACCESS';end if;
 if has_table_privilege('authenticated','net09_t1_private.route_grants','INSERT') or has_table_privilege('authenticated','net09_t1_private.route_grants','UPDATE') then raise exception 'F3A_GRANTS_ADMIN';end if;
 begin perform public.admin_set_user_role(auth.uid(),'administrator'::public.app_role,null);raise exception 'F3A_ROLE_ADMIN';exception when insufficient_privilege then null;end;
 begin perform public.admin_set_user_active(auth.uid(),true,null);raise exception 'F3A_STATUS_ADMIN';exception when insufficient_privilege then null;end;
 begin perform public.purchase_order_commercial_list();raise exception 'F3A_COMMERCIAL_LIST';exception when raise_exception then if sqlerrm<>'purchase_order.forbidden' then raise;end if;end;
 begin perform public.purchase_order_operational_list();raise exception 'F3A_OPERATIONAL_LIST';exception when raise_exception then if sqlerrm<>'purchase_order.forbidden' then raise;end if;end;
end $$;
-- La regresión positiva usa el mismo cuerpo heredado con una identidad driver real del fixture.
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000010"}',false);
do $$ declare changed int; begin
 if not public.is_active_user() or not public.farm_driver_has_route_to_farm(md5('farm')::uuid) or not public.farm_driver_can_upload_media(md5('farm')::uuid) or not public.mileage_log_owned_by_current_driver(md5('driver-log')::uuid) or not public.mileage_log_photo_path_authorized(md5('driver-log')::uuid,md5('unit')::uuid) then raise exception 'F3A_DRIVER_REGRESSION';end if;
 if (select count(*) from storage.objects)<>2 or (select count(*) from public.notifications)<>1 or not exists(select 1 from public.file_assets where id=md5('driver-file')::uuid) then raise exception 'F3A_DRIVER_READ_REGRESSION';end if;
 if public.file_asset_can_view('mileage_fuel_log',md5('driver-log')::uuid)<>'allowed' then raise exception 'F3A_DRIVER_FILE_REGRESSION';end if;
 update public.notifications set read_at=now();get diagnostics changed=row_count;if changed<>1 then raise exception 'F3A_DRIVER_WRITE_REGRESSION';end if;
end $$;
reset role;
reset session authorization;
-- El administrador heredado puede asignar el nuevo enum; no crea concesiones.
begin;
set local session authorization authenticator;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000005"}',true);
select public.admin_set_user_role('00000000-0000-4000-8000-000000000013','net09_viewer'::public.app_role,null);
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000013"}',true);
do $$ begin if public.current_user_role()::text<>'net09_viewer' or public.is_active_user() then raise exception 'F3A_ADMIN_ASSIGNMENT';end if;end $$;
rollback;
select 'NET09 F3A legacy security regression PASS' as result;
