-- Aserciones de seguridad sobre las migraciones reales reconstruidas.
-- Si la vía T2 sigue abierta, debe FALLAR: nunca convertir esto en PASS.
\set ON_ERROR_STOP on
do $$ begin
 if current_database()<>'net09_ro_disposable' or current_setting('net09.local_test',true) is distinct from 'yes' or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY';end if;
end $$;
begin;
insert into auth.users(id) select ('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,7) n;
insert into auth.sessions(id,user_id) select ('90000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid,('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid from generate_series(1,6) n;
update public.profiles set role='buyer',is_active=true where id='00000000-0000-4000-8000-000000000001';
update public.profiles set role='administrator',is_active=true where id='00000000-0000-4000-8000-000000000002';
update public.profiles set role=case id::text when '00000000-0000-4000-8000-000000000003' then 'buyer'::public.app_role when '00000000-0000-4000-8000-000000000004' then 't1_programmer'::public.app_role when '00000000-0000-4000-8000-000000000005' then 'driver'::public.app_role else 'qa_viewer'::public.app_role end,is_active=true where id::text in ('00000000-0000-4000-8000-000000000003','00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000005','00000000-0000-4000-8000-000000000006');
insert into public.fleet_units(id,plate,status,vehicle_type) values('10000000-0000-4000-8000-000000000001','QA-777','active','truck');
insert into t2.loads(id,fleet_unit_id) values('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001');
insert into t2.operational_duties(profile_id,duty_code,assigned_by) values('00000000-0000-4000-8000-000000000001','AUXILIAR','00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000002','AUXILIAR','00000000-0000-4000-8000-000000000002');
insert into t2.action_grants(profile_id,load_id,action_code,grant_mode,granted_by) values('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','load.create_next','MANUAL','00000000-0000-4000-8000-000000000002'),('00000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','load.create_next','MANUAL','00000000-0000-4000-8000-000000000002');
insert into t2.permission_operations(request_key,operation_type,payload_sha256,actor_profile_id,result_json,committed_at) values('30000000-0000-4000-8000-000000000001','load.create_next',encode(extensions.digest(convert_to('load.create_next|{}','UTF8'),'sha256'),'hex'),'00000000-0000-4000-8000-000000000001','{"ok":true}'::jsonb,now());
insert into t2.load_readiness(load_id,physically_empty_certified,balance_zero_verified,customer_certificate_ref,reconciliation_evidence_ref,reviewed_by) values('20000000-0000-4000-8000-000000000001',true,true,'SINTETICO','SINTETICO','00000000-0000-4000-8000-000000000001');
-- Simula conversión con concesiones, deber y recibo ya existentes.
update public.profiles set role='net09_viewer' where id='00000000-0000-4000-8000-000000000001';
insert into persist06_cloud_identity.profiles(id,is_active,role) values('40000000-0000-4000-8000-000000000001',true,'net09_viewer'),('40000000-0000-4000-8000-000000000002',true,'administrator');
insert into persist06_cloud_gate.actor_bindings(auth_actor,principal_id,expires_at) values('00000000-0000-4000-8000-000000000001','40000000-0000-4000-8000-000000000001',now()+interval '1 hour'),('00000000-0000-4000-8000-000000000002','40000000-0000-4000-8000-000000000002',now()+interval '1 hour');
do $$ begin
 if t2.private_permission_allowed('00000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001','load.create_next') then raise exception 'F3C_NET09_T2_PERMISSION_LEAK';end if;
 if not t2.private_permission_allowed('00000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000001','load.create_next') then raise exception 'F3C_ADMIN_REGRESSION';end if;
 begin perform t2.private_permission_command('00000000-0000-4000-8000-000000000001','load.create_next','{}'::jsonb,'30000000-0000-4000-8000-000000000001');raise exception 'F3C_COMMAND_LEAK';exception when raise_exception then if sqlerrm<>'T2_FORBIDDEN' then raise;end if;end;
 begin perform t2.private_permission_command('00000000-0000-4000-8000-000000000002','duty.assign','{"profile_id":"00000000-0000-4000-8000-000000000001","duty_code":"AUXILIAR"}'::jsonb,'30000000-0000-4000-8000-000000000002');raise exception 'F3C_DUTY_ASSIGN_LEAK';exception when raise_exception then if sqlerrm<>'T2_INVALID_SUBJECT' then raise;end if;end;
 begin perform t2.private_permission_command('00000000-0000-4000-8000-000000000002','load.create_next','{"previous_load_id":"20000000-0000-4000-8000-000000000001","driver_profile_id":"00000000-0000-4000-8000-000000000005"}'::jsonb,'30000000-0000-4000-8000-000000000003');raise exception 'F3C_READINESS_LEAK';exception when raise_exception then if sqlerrm<>'T2_READINESS_NOT_VERIFIED' then raise;end if;end;
 update t2.load_readiness set reviewed_by='00000000-0000-4000-8000-000000000002' where load_id='20000000-0000-4000-8000-000000000001';
 begin perform t2.private_permission_command('00000000-0000-4000-8000-000000000002','load.create_next','{"previous_load_id":"20000000-0000-4000-8000-000000000001","driver_profile_id":"00000000-0000-4000-8000-000000000005"}'::jsonb,'30000000-0000-4000-8000-000000000004');raise exception 'F3C_READINESS_LEGACY_REGRESSION';exception when raise_exception then if sqlerrm<>'T2_DRIVER_ASSIGNMENT_REQUIRED' then raise;end if;end;
 perform t2.private_permission_command('00000000-0000-4000-8000-000000000002','duty.revoke',jsonb_build_object('duty_id',(select id from t2.operational_duties where profile_id='00000000-0000-4000-8000-000000000001'),'reason','SINTETICO'),'30000000-0000-4000-8000-000000000005');
 if not exists(select 1 from t2.operational_duties where profile_id='00000000-0000-4000-8000-000000000001' and revoked_at is not null) then raise exception 'F3C_REVOKE_REGRESSION';end if;
end $$;
-- Solo en este ensayo, forzar control ON y exponer el helper para verificar
-- su predicado directamente; ambos cambios se revierten con ROLLBACK.
update persist06_cloud_gate.control set enabled=true,expires_at=now()+interval '1 hour' where singleton;
grant usage on schema persist07_identity_review to authenticated;
grant usage on schema persist07_rpc_review to authenticated;
grant execute on function persist07_identity_review.live_actor(boolean) to authenticated;
grant execute on function persist07_rpc_review.resolve_principal(boolean) to authenticated;
set local session authorization authenticator;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000001","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000001"}',true);
do $$ begin
 if not exists(select 1 from public.profiles where id=auth.uid()) then raise exception 'F3C_OWN_PROFILE_DENIED';end if;
 if persist07_identity_review.live_actor(false) is not null then raise exception 'F3C_P07_ACTOR_LEAK';end if;
 if persist07_rpc_review.resolve_principal(false) is not null then raise exception 'F3C_P07_BINDING_LEAK';end if;
 if jsonb_array_length(public.t1_ro_routes_by_date_v1('2030-01-15',20,0)->'items')<>0 then raise exception 'F3C_UNGRANTED_ROUTES';end if;
 begin perform public.warehouse_t2_qa_list_contexts();raise exception 'F3C_QA_LEAK';exception when insufficient_privilege then null;end;
 begin perform public.set_display_name('SYNTHETIC');raise exception 'F3C_PROFILE_WRITE_LEAK';exception when insufficient_privilege then null;end;
 if to_regprocedure('public.p07_sales_orders_read(text,integer,integer)') is not null then
  begin execute 'select public.p07_sales_orders_read(null,20,0)';raise exception 'F3C_SALES_LEAK';exception when insufficient_privilege then null;end;
 end if;
end $$;
do $$ declare n integer;begin
 for n in 2..7 loop
  perform set_config('request.jwt.claims',json_build_object('sub',('00000000-0000-4000-8000-'||lpad(n::text,12,'0')))::text,true);
  if public.is_active_user() is distinct from (n<>7) then raise exception 'F3C_LEGACY_ROLE_REGRESSION %',n;end if;
 end loop;
end $$;
do $$ declare n integer;actor uuid;got uuid;begin
 for n in 2..6 loop
  actor:=('00000000-0000-4000-8000-'||lpad(n::text,12,'0'))::uuid;
  perform set_config('request.jwt.claims',json_build_object('sub',actor,'role','authenticated','aud','authenticated','is_anonymous',false,'exp',4102444800,'session_id',('90000000-0000-4000-8000-'||lpad(n::text,12,'0')))::text,true);
  got:=persist07_identity_review.live_actor(false);
  if (n=6 and got is not null) or (n<>6 and got is distinct from actor) then raise exception 'F3C_P07_LEGACY_ROLE_REGRESSION %',n;end if;
 end loop;
end $$;
select set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000002","role":"authenticated","aud":"authenticated","is_anonymous":false,"exp":4102444800,"session_id":"90000000-0000-4000-8000-000000000002"}',true);
do $$ begin
 if persist07_identity_review.live_actor(false) is distinct from '00000000-0000-4000-8000-000000000002'::uuid then raise exception 'F3C_P07_ADMIN_REGRESSION';end if;
 if persist07_rpc_review.resolve_principal(false) is distinct from '40000000-0000-4000-8000-000000000002'::uuid then raise exception 'F3C_P07_ADMIN_BINDING_REGRESSION';end if;
end $$;
rollback;
select 'F3C T2 and authenticated negative gates PASS' as result;
