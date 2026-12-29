\set ON_ERROR_STOP on
-- Grants and policies below are transactional fixture only, never installation policy.
begin;
insert into auth.sessions(id,user_id,not_after) values ('70000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001',null);
do $$ begin
 if has_function_privilege('authenticated','f56_planning.authorized_save_batch(uuid,date,jsonb)','EXECUTE')
 or has_function_privilege('service_role','f56_planning.authorized_read_receipt(uuid,date)','EXECUTE') then
  raise exception 'closed boundary exposed';
 end if;
end $$;
insert into f56_planning.reference_scopes(actor_id,operational_date,operation,kind,reference,expires_at)
select '00000000-0000-0000-0000-000000000001','2026-12-11',o.operation,k.kind,k.reference,clock_timestamp()+interval '1 hour'
from (values
 ('day','2026-12-11'),('program','20000000-0000-0000-0000-000000000001'),
 ('demand','30000000-0000-0000-0000-000000000002'),('route','00000000-0000-0000-0000-000000000002'),
 ('route_line','00000000-0000-0000-0000-000000000003'),('purchase','00000000-0000-0000-0000-000000000004'),
 ('purchase_item','00000000-0000-0000-0000-000000000005'),('destination','00000000-0000-0000-0000-000000000006'),
 ('resource',jsonb_build_array('fleet','truck-1')::text)
) k(kind,reference) cross join (values ('READ'),('WRITE')) o(operation);
grant usage on schema f56_planning,auth to authenticated;
grant all on all tables in schema f56_planning to authenticated;
grant execute on all functions in schema f56_planning to authenticated;
grant select,update on auth.sessions,public.profiles to authenticated;
grant select,update on public.routes,public.route_lines,public.purchase_order_items to authenticated;
do $$ declare n record; begin
 for n in select tablename from pg_tables where schemaname='f56_planning' loop
  execute format('create policy f56_fixture_all on f56_planning.%I for all to authenticated using (true) with check (true)',n.tablename);
 end loop;
end $$;
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated","is_anonymous":false,"sub":"00000000-0000-0000-0000-000000000001","session_id":"70000000-0000-0000-0000-000000000001","exp":4102444800}',true);
do $$ declare r jsonb; begin
 r:=f56_planning.authorized_save_batch('a0000000-0000-0000-0000-000000000001','2026-12-11',public.test_items(6));
 if r#>>'{items,0,revision}'<>'7' or (r->>'replayed')::boolean then raise exception 'save failed'; end if;
 set constraints all immediate;
 r:=f56_planning.authorized_save_batch('a0000000-0000-0000-0000-000000000001','2026-12-11',public.test_items(6));
 if not (r->>'replayed')::boolean then raise exception 'replay failed'; end if;
 r:=f56_planning.authorized_read_program('2026-12-11','20000000-0000-0000-0000-000000000001');
 if r->>'revision'<>'7' then raise exception 'program recovery failed'; end if;
 r:=f56_planning.authorized_read_receipt('a0000000-0000-0000-0000-000000000001','2026-12-11');
 if r#>>'{items,0,revision}'<>'7' then raise exception 'receipt failed'; end if;
 begin
  perform f56_planning.authorized_save_batch('a0000000-0000-0000-0000-000000000002','2026-12-11',jsonb_set(public.test_items(7),'{0,distributions,0,assignments,0,quantity}','9'));
  set constraints all immediate;
  raise exception 'weighed edit accepted';
 exception when object_not_in_prerequisite_state then null; end;
end $$;
reset role;
reset session authorization;
update f56_planning.reference_scopes set revoked_at=clock_timestamp() where kind='route';
set session authorization authenticator;
set role authenticated;
do $$ begin
 begin
  perform f56_planning.authorized_save_batch('a0000000-0000-0000-0000-000000000001','2026-12-11',public.test_items(6));
  raise exception 'revoked replay accepted'; exception when insufficient_privilege then null; end;
 begin
  perform f56_planning.authorized_read_program('2026-12-11','20000000-0000-0000-0000-000000000001');
  raise exception 'revoked program accepted'; exception when insufficient_privilege then null; end;
 begin
  perform f56_planning.authorized_read_receipt('a0000000-0000-0000-0000-000000000001','2026-12-11');
  raise exception 'revoked receipt accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
reset session authorization;
rollback;
select 'F56A6_COMPOSITION_PASS';
