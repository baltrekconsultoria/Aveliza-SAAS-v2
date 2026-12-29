-- Adapta solamente la preparación del G4 versionado al esquema completo.
-- El resto de su SQL y todas sus aserciones se copian sin cambios en CI.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb');
update public.profiles set role='administrator',is_active=true where id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
update public.profiles set role='driver',is_active=true where id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
insert into public.carriers(id,name) values('99999999-9999-4999-8999-999999999999','Transportista sintético');
insert into public.fleet_units(id,carrier_id,plate,status,vehicle_type) values('cccccccc-cccc-4ccc-8ccc-cccccccccccc','99999999-9999-4999-8999-999999999999','QA-G4','active','truck');
insert into public.drivers(id,profile_id,carrier_id,full_name,document_number,license_number,license_category,status) values('dddddddd-dddd-4ddd-8ddd-dddddddddddd','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','99999999-9999-4999-8999-999999999999','Conductor sintético','DOC-QA-G4','LIC-QA-G4','QA','active');
insert into public.driver_fleet_assignments(id,driver_id,carrier_id,fleet_unit_id,start_date,end_date) values('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','dddddddd-dddd-4ddd-8ddd-dddddddddddd','99999999-9999-4999-8999-999999999999','cccccccc-cccc-4ccc-8ccc-cccccccccccc',current_date-1,null);
