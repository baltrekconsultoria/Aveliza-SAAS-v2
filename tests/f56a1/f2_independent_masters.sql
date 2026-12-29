-- Existing disposable T2 fixture; no real records.
\set ON_ERROR_STOP on
grant select,update on public.sites to authenticated; -- matches the site-candidate read grant
create function public.is_admin() returns boolean language sql stable as $$select auth.uid()='70000000-0000-4000-8000-000000000001'::uuid$$;
\ir ../../supabase/candidates/20261219100000_f2_evaluation_confirmed_capture.sql
\ir ../../supabase/candidates/20261221100000_f2_site_capture_lock.sql
\ir ../../supabase/candidates/20261221110000_f2_independent_masters.sql
insert into public.f2_vehicles(id,plate,capacity_crates,status) values
 ('90000000-0000-4000-8000-000000000001','T2-A',100,'active'),
 ('90000000-0000-4000-8000-000000000002','T2-B',null,'active');
insert into public.f2_drivers(id,full_name,document_number,status) values('91000000-0000-4000-8000-000000000001','Chofer QA','QA-1','active');
insert into public.f2_vehicle_sites values
 ('90000000-0000-4000-8000-000000000001','5a000000-0000-4000-8000-000000000001',true),
 ('90000000-0000-4000-8000-000000000002','5a000000-0000-4000-8000-000000000002',true);
insert into public.f2_driver_sites values('91000000-0000-4000-8000-000000000001','5a000000-0000-4000-8000-000000000001',true);
create function public.pes_master_options(who int) returns text language plpgsql as $$
begin perform public.t_claims(who);return public.f2_eval_vehicles('2026-12-01')::text;end$$;
grant execute on function public.pes_master_options(int) to authenticated;
set session authorization authenticator;set role authenticated;
begin;select public.t_claims(1);
insert into public.f2_vehicles(plate,capacity_crates) values('T2-C',55);
insert into public.f2_drivers(full_name,document_number,license_number) values('Otro QA','D-1','L-1');
insert into public.f2_vehicle_sites(vehicle_id,site_id,available) select id,'5a000000-0000-4000-8000-000000000001',true from public.f2_vehicles where plate='T2-C';
update public.f2_vehicles set capacity_crates=60 where plate='T2-C';
do $$begin if (select capacity_crates from public.f2_vehicles where plate='T2-C')<>60 then raise exception 'ADMIN_MUTATION_FAILED';end if;end$$;
insert into public.f2_driver_vehicle_assignments(driver_id,vehicle_id,site_id) values
 ('91000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000001','5a000000-0000-4000-8000-000000000001');
update public.f2_driver_vehicle_assignments set ended_at=now() where driver_id='91000000-0000-4000-8000-000000000001';
do $$begin
 begin update public.f2_driver_vehicle_assignments set ended_at=now()+interval '1 minute' where driver_id='91000000-0000-4000-8000-000000000001';raise exception 'HISTORY_NOT_LOCKED';exception when check_violation then null;end;
 begin insert into public.f2_driver_vehicle_assignments(driver_id,vehicle_id,site_id) values('91000000-0000-4000-8000-000000000001','90000000-0000-4000-8000-000000000002','5a000000-0000-4000-8000-000000000002');raise exception 'SITE_NOT_CHECKED';exception when check_violation then null;end;
end$$;
commit;
begin;select public.t_claims(2);
do $$begin
 if (select count(*) from public.f2_drivers)<>0 then raise exception 'DRIVER_RLS_FAILED';end if;
 begin insert into public.f2_drivers(full_name) values('no autorizado');raise exception 'RLS_WRITE_FAILED';exception when insufficient_privilege then null;end;
 if public.pes_master_options(2) not like '%t2:90000000-0000-4000-8000-000000000001%' or public.pes_master_options(2) like '%T2-B%' then raise exception 'SITE_OPTIONS_FAILED';end if;
end$$;
commit;
reset role;reset session authorization;
do $$begin
 if public.f2_eval_vehicle_active('f1000000-0000-4000-8000-000000000001') then raise exception 'T1_NEW_ASSIGNMENT_ALLOWED';end if;
 if (select count(*) from public.f2_driver_vehicle_assignments where ended_at is not null)<>1 then raise exception 'HISTORY_FAILED';end if;
 raise notice 'F2_MASTERS_PASS: RLS, availability, history, site options, T1 excluded for new selection';
end$$;

-- T1 vehicle references already saved in a session remain valid if unchanged.
truncate f2_eval_private.session_current,f2_eval_private.session_history,f2_eval_private.receipts;
update f2_eval_private.actor_scope set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.day_members set revoked_at=null,expires_at=now()+interval '1 hour';
update f2_eval_private.order_limits set expires_at=now()+interval '1 hour';
alter table f2_eval_private.session_current disable trigger user;
insert into f2_eval_private.session_current(actor,day,revision,payload) values('70000000-0000-4000-8000-000000000002','2026-12-01',1,
 public.doc(array[public.plan('legacy','j','T1',2,1,1)],array['T1'],'["T1"]')||
 jsonb_build_object('trailerVehicles',jsonb_build_object('T1','f1000000-0000-4000-8000-000000000001')));
alter table f2_eval_private.session_current enable trigger user;
set session authorization authenticator;set role authenticated;
do $$declare result text;begin
 result:=public.t_save(2,public.doc(array[public.plan('legacy','j','T1',2,1,1)],array['T1'],'["T1"]')||
 jsonb_build_object('trailerVehicles',jsonb_build_object('T1','f1000000-0000-4000-8000-000000000001')));
 if result<>'OK' then raise exception 'LEGACY_RESTORE_FAILED %',result;end if;
 raise notice 'F2_MASTER_T1_LEGACY_UNCHANGED_PASS';
end$$;
reset role;reset session authorization;
