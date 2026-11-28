-- Solo para fixture PG18 desechable. Los cuerpos y políticas proceden de archivos versionados.
\set ON_ERROR_STOP on
begin;
do $$ declare a uuid := '00000000-0000-4000-8000-000000000001'; d uuid := '00000000-0000-4000-8000-000000000010'; adm uuid := '00000000-0000-4000-8000-000000000005'; t1 uuid := '00000000-0000-4000-8000-000000000011'; op text; begin
 for op in select unnest(array['view','upload','finalize']) loop
  if public.file_asset_entity_authorized(a,'mileage_fuel_log',md5('old-log')::uuid,op)<>'forbidden' or public.file_asset_entity_authorized(a,'farm',md5('farm')::uuid,op)<>'forbidden' then raise exception 'NET09_ENTITY_%',op; end if;
 end loop;
 if public.file_asset_entity_authorized(d,'mileage_fuel_log',md5('driver-log')::uuid,'upload')<>'allowed' or public.file_asset_entity_authorized(d,'mileage_fuel_log',md5('driver-log')::uuid,'finalize')<>'allowed' then raise exception 'DRIVER_ENTITY'; end if;
 if public.file_asset_entity_authorized(adm,'mileage_fuel_log',md5('driver-log')::uuid,'view')<>'allowed' or public.file_asset_entity_authorized(t1,'mileage_fuel_log',md5('driver-log')::uuid,'view')<>'allowed' or public.file_asset_entity_authorized(t1,'mileage_fuel_log',md5('driver-log')::uuid,'upload')<>'forbidden' then raise exception 'ADMIN_T1_ENTITY'; end if;
end $$;
set local session authorization authenticator;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001"}',true);
do $$ begin
 if exists(select from public.file_assets) or public.file_asset_can_upload('mileage_fuel_log',md5('old-log')::uuid)<>'forbidden' or public.file_asset_can_view('mileage_fuel_log',md5('old-log')::uuid)<>'forbidden' or public.file_asset_can_finalize(md5('old-file')::uuid)<>'forbidden' then raise exception 'NET09_FILES'; end if;
 if exists(select from storage.objects where bucket_id='mileage-fuel-evidence') then raise exception 'NET09_MILEAGE_READ';end if;
 begin insert into storage.objects values(md5('bad')::uuid,'mileage-fuel-evidence','mileage-fuel/'||md5('unit')::uuid||'/'||md5('old-log')::uuid||'/attack.png'); raise exception 'NET09_MILEAGE_WRITE'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000010"}',true);
do $$ begin
 if not exists(select from public.file_assets where id=md5('driver-file')::uuid) or public.file_asset_can_view('mileage_fuel_log',md5('driver-log')::uuid)<>'allowed' or public.file_asset_can_upload('mileage_fuel_log',md5('driver-log')::uuid)<>'allowed' or public.file_asset_can_finalize(md5('driver-file')::uuid)<>'allowed' then raise exception 'DRIVER_FILES'; end if;
 if not exists(select from storage.objects where bucket_id='mileage-fuel-evidence') then raise exception 'DRIVER_MILEAGE_READ';end if;
 insert into storage.objects values(md5('good')::uuid,'mileage-fuel-evidence','mileage-fuel/'||md5('unit')::uuid||'/'||md5('driver-log')::uuid||'/new.png');
end $$;
rollback;
select 'F3C3 fixture file assets and mileage ACL PASS' as result;
