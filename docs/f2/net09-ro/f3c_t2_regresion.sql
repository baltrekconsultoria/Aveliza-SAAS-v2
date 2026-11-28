-- Aserciones negativas y positivas con DB02M/DB02N reales en una base desechable.
\set ON_ERROR_STOP on
do $$ begin if current_database()<>'net09_f3c_disposable' or current_setting('net09.local_test',true) is distinct from 'yes' or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY';end if;end $$;
begin;
insert into public.profiles(id,is_active,role) values ('00000000-0000-4000-8000-000000000001',true,'net09_viewer'),('00000000-0000-4000-8000-000000000002',true,'administrator');
insert into public.fleet_units(id,status) values('10000000-0000-4000-8000-000000000001','active');
insert into t2.loads(id,fleet_unit_id) values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
insert into t2.operational_duties(profile_id,duty_code,assigned_by) values ('00000000-0000-4000-8000-000000000001','AUXILIAR','00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000002','AUXILIAR','00000000-0000-4000-8000-000000000002');
insert into t2.action_grants(profile_id,load_id,action_code,grant_mode,granted_by) values ('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','load.create_next','MANUAL','00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','load.create_next','MANUAL','00000000-0000-4000-8000-000000000002');
do $$ begin
 if t2.private_subject_eligible('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','load.create_next') or t2.private_permission_allowed('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','load.create_next') then raise exception 'F3C_NET09_STILL_ALLOWED';end if;
 if not t2.private_permission_allowed('00000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','load.create_next') then raise exception 'F3C_ADMIN_REGRESSION';end if;
 begin perform t2.private_permission_command('00000000-0000-4000-8000-000000000001','load.create_next','{}'::jsonb,'30000000-0000-4000-8000-000000000001');raise exception 'F3C_NET09_COMMAND_ALLOWED';exception when raise_exception then if sqlerrm<>'T2_FORBIDDEN' then raise;end if;end;
end $$;
rollback;
select 'F3C T2 role exclusion and legacy administrator PASS' as result;
