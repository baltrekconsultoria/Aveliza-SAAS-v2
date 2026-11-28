-- Aserciones de seguridad sobre las migraciones reales reconstruidas.
-- Si la vía T2 sigue abierta, debe FALLAR: nunca convertir esto en PASS.
\set ON_ERROR_STOP on
do $$ begin
 if current_database()<>'net09_ro_disposable' or current_setting('net09.local_test',true) is distinct from 'yes' or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY';end if;
end $$;
begin;
insert into auth.users(id) values('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
update public.profiles set role='net09_viewer',is_active=true where id='00000000-0000-4000-8000-000000000001';
update public.profiles set role='administrator',is_active=true where id='00000000-0000-4000-8000-000000000002';
insert into public.fleet_units(id,plate,status) values('10000000-0000-4000-8000-000000000001','QA-777','active');
insert into t2.loads(id,fleet_unit_id) values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
insert into t2.operational_duties(profile_id,duty_code,assigned_by) values('00000000-0000-4000-8000-000000000001','AUXILIAR','00000000-0000-4000-8000-000000000002');
insert into t2.action_grants(profile_id,load_id,action_code,grant_mode,granted_by) values('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','load.create_next','MANUAL','00000000-0000-4000-8000-000000000002');
do $$ begin
 if t2.private_permission_allowed('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','load.create_next') then raise exception 'F3C_NET09_T2_PERMISSION_LEAK';end if;
end $$;
rollback;
select 'F3C T2 negative gate PASS' as result;
