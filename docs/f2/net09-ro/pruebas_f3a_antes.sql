-- Demuestra las vías previas con una asociación histórica sintética.
\set ON_ERROR_STOP on
begin;
set local session authorization authenticator;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001"}',true);
do $$ declare changed int; begin
 if not public.is_active_user() or not public.farm_driver_has_route_to_farm(md5('farm')::uuid) or not public.farm_driver_can_upload_media(md5('farm')::uuid) or not public.mileage_log_owned_by_current_driver(md5('old-log')::uuid) or not public.mileage_log_photo_path_authorized(md5('old-log')::uuid,md5('unit')::uuid) then raise exception 'F3A_BASELINE_HELPERS';end if;
 if (select count(*) from storage.objects)<>2 or (select count(*) from public.notifications)<>1 or (select count(*) from public.file_assets)<>1 then raise exception 'F3A_BASELINE_ACCESS';end if;
 update public.notifications set read_at=now();get diagnostics changed=row_count;if changed<>1 then raise exception 'F3A_BASELINE_WRITE';end if;
end $$;
rollback;
select 'NET09 F3A baseline association paths reproduced PASS' as result;
