\set ON_ERROR_STOP on
insert into auth.users values ('00000000-0000-0000-0000-000000000001');
insert into public.routes values ('00000000-0000-0000-0000-000000000002');
insert into public.route_lines values ('00000000-0000-0000-0000-000000000003');
insert into public.purchase_orders values ('00000000-0000-0000-0000-000000000004');
insert into public.purchase_order_items values ('00000000-0000-0000-0000-000000000005');
insert into public.destinations values ('00000000-0000-0000-0000-000000000006');
begin;
insert into f56_planning.days(id,operational_date) values ('10000000-0000-0000-0000-000000000001','2026-12-11');
insert into f56_planning.programs(id,day_id) values ('20000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001');
insert into f56_planning.revisions(program_id,revision,actor_id) values ('20000000-0000-0000-0000-000000000001',1,'00000000-0000-0000-0000-000000000001');
insert into f56_planning.demands(id,source_system,source_order_id,source_line_id,component,unit) values
 ('30000000-0000-0000-0000-000000000001','sales','order','line','QUANTITY','birds'),
 ('30000000-0000-0000-0000-000000000002','sales','order','line','MALE','birds'),
 ('30000000-0000-0000-0000-000000000003','sales','order','line','FEMALE','birds');
insert into f56_planning.distributions values ('40000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1,'30000000-0000-0000-0000-000000000002',10,'00000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000003','00000000-0000-0000-0000-000000000004','00000000-0000-0000-0000-000000000005','00000000-0000-0000-0000-000000000006',1);
insert into f56_planning.assignments values ('50000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1,'40000000-0000-0000-0000-000000000001','fleet','truck-1',10,1);
insert into f56_planning.receipts(actor_id,request_id,day_id,request_payload,response_payload) values ('00000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','{"batch":1}','{"ok":true}');
insert into f56_planning.receipt_revisions values ('00000000-0000-0000-0000-000000000001','60000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',1);
commit;
do $$ begin
  if (select count(*) from f56_planning.demands) <> 3 then raise exception 'components missing'; end if;
  begin
    insert into f56_planning.demands values (gen_random_uuid(),'sales','order','line','MALE','birds');
    raise exception 'duplicate accepted';
  exception when unique_violation then null; end;
  begin
    insert into f56_planning.receipts select * from f56_planning.receipts;
    raise exception 'duplicate request accepted';
  exception when unique_violation then null; end;
  begin
    insert into f56_planning.assignments values (gen_random_uuid(),'20000000-0000-0000-0000-000000000001',2,'40000000-0000-0000-0000-000000000001','fleet','truck',1,1);
    raise exception 'cross revision assignment accepted';
  exception when foreign_key_violation then null; end;
  if exists (select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='f56_planning' and c.relkind='r' and not c.relrowsecurity) then raise exception 'RLS missing'; end if;
  if has_schema_privilege('authenticated','f56_planning','USAGE') or has_table_privilege('authenticated','f56_planning.assignments','SELECT') or has_table_privilege('service_role','f56_planning.receipts','INSERT') then raise exception 'client grant'; end if;
end $$;
begin;
insert into f56_planning.revisions values ('20000000-0000-0000-0000-000000000001',2,'00000000-0000-0000-0000-000000000001',now());
rollback;
do $$ begin if exists (select 1 from f56_planning.revisions where revision=2) then raise exception 'rollback failed'; end if; end $$;
select 'F56A1_MODEL_PASS';
