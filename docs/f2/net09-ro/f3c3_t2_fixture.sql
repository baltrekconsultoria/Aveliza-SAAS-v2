-- Solo fixture PG18 aislado, no sustituye la migración integral PG17.
\set ON_ERROR_STOP on
begin;
insert into public.profiles(id,is_active,role) values ('00000000-0000-4000-8000-000000000001',true,'net09_viewer'),('00000000-0000-4000-8000-000000000002',true,'administrator');
insert into public.fleet_units(id,status) values('10000000-0000-4000-8000-000000000001','active');
insert into t2.loads(id,fleet_unit_id) values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
insert into t2.operational_duties(profile_id,duty_code,assigned_by) values ('00000000-0000-4000-8000-000000000001','AUXILIAR','00000000-0000-4000-8000-000000000002');
insert into t2.action_grants(id,profile_id,load_id,action_code,grant_mode,granted_by) values ('21000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','load.create_next','MANUAL','00000000-0000-4000-8000-000000000002');
insert into t2.permission_operations(request_key,operation_type,payload_sha256,actor_profile_id,result_json,committed_at) values('30000000-0000-4000-8000-000000000001','load.create_next',encode(extensions.digest(convert_to('load.create_next|{}','UTF8'),'sha256'),'hex'),'00000000-0000-4000-8000-000000000001','{"ok":true}'::jsonb,now());
do $$ declare a uuid:='00000000-0000-4000-8000-000000000001'; adm uuid:='00000000-0000-4000-8000-000000000002'; g uuid:='21000000-0000-4000-8000-000000000001'; preview jsonb; begin
 if t2.private_permission_allowed(a,'20000000-0000-4000-8000-000000000001','load.create_next') then raise exception 'NET09_PERMISSION';end if;
 begin perform t2.private_revoke_preview(a,g,'SUBTREE');raise exception 'NET09_PREVIEW_ALLOWED';exception when raise_exception then if sqlerrm<>'T2_FORBIDDEN' then raise;end if;end;
 begin perform t2.private_permission_command(a,'load.create_next','{}'::jsonb,'30000000-0000-4000-8000-000000000001');raise exception 'NET09_REPLAY_ALLOWED';exception when raise_exception then if sqlerrm<>'T2_FORBIDDEN' then raise;end if;end;
 begin perform t2.private_permission_command(adm,'duty.assign',jsonb_build_object('profile_id',a,'duty_code','AUXILIAR'),'30000000-0000-4000-8000-000000000002');raise exception 'NET09_ASSIGN_ALLOWED';exception when raise_exception then if sqlerrm<>'T2_INVALID_SUBJECT' then raise;end if;end;
 preview:=t2.private_revoke_preview(adm,g,'SUBTREE');if (preview->>'affected_count')::int<>1 then raise exception 'ADMIN_PREVIEW';end if;
 perform t2.private_permission_command(adm,'revoke',jsonb_build_object('grant_id',g,'mode','SUBTREE','expected_count',1,'reason','synthetic'),'30000000-0000-4000-8000-000000000003');
 if not exists(select from t2.action_grants where id=g and revoked_at is not null) then raise exception 'ADMIN_REVOKE';end if;
end $$;
rollback;
select 'F3C3 T2 fixture preview replay and revocation PASS' as result;
