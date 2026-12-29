\set ON_ERROR_STOP on
-- EXCLUSIVELY local QA. Never run on hosted database.
do $$ begin
 if current_database()<>'f56a7qa' or current_setting('port')<>'58492' or inet_server_addr() <> '127.0.0.1'::inet then raise exception 'isolated QA database required'; end if;
end $$;
create table public.f56a7_qa_marker(id boolean primary key default true check(id));
insert into public.f56a7_qa_marker default values;
insert into f56_planning.destination_policy(destination_id) values('00000000-0000-0000-0000-000000000006');
insert into f56_planning.demands(id,source_system,source_order_id,source_line_id,component,unit) values('30000000-0000-0000-0000-000000000009','SYNTHETIC_QA','pedido-ficticio','linea-venta-ficticia','QUANTITY','JABAS');
insert into f56_planning.reference_scopes(actor_id,operational_date,operation,kind,reference,expires_at)
select '00000000-0000-0000-0000-000000000001','2026-01-01',o.operation,k.kind,k.reference,clock_timestamp()+interval '1 day'
from (values
 ('day','2026-01-01'),('program','20000000-0000-0000-0000-000000000009'),
 ('demand','30000000-0000-0000-0000-000000000009'),('route','00000000-0000-0000-0000-000000000002'),
 ('route_line','00000000-0000-0000-0000-000000000003'),('purchase','00000000-0000-0000-0000-000000000004'),
 ('purchase_item','00000000-0000-0000-0000-000000000005'),('destination','00000000-0000-0000-0000-000000000006'),
 ('resource',jsonb_build_array('SYNTHETIC_QA','QA-A')::text),('resource',jsonb_build_array('SYNTHETIC_QA','QA-B')::text)
) k(kind,reference) cross join (values ('READ'),('WRITE')) o(operation);
-- Deliberately broad grants and policies ONLY for disposable QA. Not deployment policy.
grant usage on schema f56_planning,auth to authenticated;
grant all on all tables in schema f56_planning to authenticated;
grant execute on all functions in schema f56_planning to authenticated;
grant select,update on auth.sessions,public.profiles,public.routes,public.route_lines,public.purchase_order_items to authenticated;
do $$ declare n record; begin
 for n in select tablename from pg_tables where schemaname='f56_planning' loop
  execute format('create policy f56a7_fixture_all on f56_planning.%I for all to authenticated using (true) with check (true)',n.tablename);
 end loop;
end $$;
insert into f56_planning.days(id,operational_date) values ('10000000-0000-0000-0000-000000000009','2026-01-01');
insert into f56_planning.programs(id,day_id) values ('20000000-0000-0000-0000-000000000009','10000000-0000-0000-0000-000000000009');
insert into f56_planning.revisions(program_id,revision,actor_id) values ('20000000-0000-0000-0000-000000000009',1,'00000000-0000-0000-0000-000000000001');
