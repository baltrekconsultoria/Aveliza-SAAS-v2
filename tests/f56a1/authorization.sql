\set ON_ERROR_STOP on
-- Fixture only: temporary privileges exercise the otherwise closed invoker.
begin;
insert into f56_planning.reference_scopes(actor_id,operational_date,operation,kind,reference,expires_at)
select '00000000-0000-0000-0000-000000000001','2026-12-11',o.operation,k.kind,k.reference,clock_timestamp()+interval '1 hour'
from (values
 ('day','2026-12-11'),('program','20000000-0000-0000-0000-000000000001'),
 ('demand','30000000-0000-0000-0000-000000000002'),('route','00000000-0000-0000-0000-000000000002'),
 ('route_line','00000000-0000-0000-0000-000000000003'),('purchase','00000000-0000-0000-0000-000000000004'),
 ('purchase_item','00000000-0000-0000-0000-000000000005'),('destination','00000000-0000-0000-0000-000000000006'),
 ('resource',jsonb_build_array('fleet','truck-1')::text)
) k(kind,reference) cross join (values ('READ'),('WRITE')) o(operation);
do $$ begin
 if has_function_privilege('authenticated','f56_planning.check_receipt_scope(date,uuid)','EXECUTE')
 or has_function_privilege('service_role','f56_planning.check_batch_references(date,jsonb,text)','EXECUTE')
 or has_function_privilege('authenticated','f56_planning.check_batch_scope(date,jsonb)','EXECUTE')
 or has_table_privilege('authenticated','f56_planning.reference_scopes','SELECT') then raise exception 'scope boundary exposed'; end if;
end $$;
grant usage on schema f56_planning,auth to authenticated;
grant execute on function f56_planning.require_live_identity(),f56_planning.require_reference(uuid,date,text,text,text),f56_planning.check_batch_scope(date,jsonb),f56_planning.check_batch_references(date,jsonb,text),f56_planning.check_receipt_scope(date,uuid) to authenticated;
grant select,update on auth.sessions,public.profiles to authenticated;
grant select,update on f56_planning.reference_scopes to authenticated;
grant select on f56_planning.days,f56_planning.programs,f56_planning.revisions,f56_planning.distributions,f56_planning.assignments,f56_planning.receipts to authenticated;
create policy fixture_scopes on f56_planning.reference_scopes for select to authenticated using(true);
create policy fixture_scopes_update on f56_planning.reference_scopes for update to authenticated using(true) with check(true);
create policy fixture_receipts on f56_planning.receipts for select to authenticated using(true);
create policy fixture_days on f56_planning.days for select to authenticated using(true);
create policy fixture_programs on f56_planning.programs for select to authenticated using(true);
create policy fixture_revisions on f56_planning.revisions for select to authenticated using(true);
create policy fixture_distributions on f56_planning.distributions for select to authenticated using(true);
create policy fixture_assignments on f56_planning.assignments for select to authenticated using(true);
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated","is_anonymous":false,"sub":"00000000-0000-0000-0000-000000000001","session_id":"70000000-0000-0000-0000-000000000001","exp":4102444800}',true);
do $$ begin
 if f56_planning.check_batch_scope('2026-12-11',public.test_items(4))<>'00000000-0000-0000-0000-000000000001'::uuid then raise exception 'wrong actor'; end if;
 if f56_planning.check_receipt_scope('2026-12-11','60000000-0000-0000-0000-000000000002')<>'00000000-0000-0000-0000-000000000001'::uuid then raise exception 'receipt actor'; end if;
 begin
  perform f56_planning.check_batch_scope('2026-12-11',jsonb_set(public.test_items(4),'{0,distributions,0,route_id}','"00000000-0000-0000-0000-000000000007"'));
  raise exception 'ungranted new route accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
reset session authorization;
update f56_planning.reference_scopes set revoked_at=clock_timestamp() where (operation='WRITE' and kind='resource') or (operation='READ' and kind='route');
set session authorization authenticator;
set role authenticated;
do $$ begin
 begin
  perform f56_planning.check_receipt_scope('2026-12-11','60000000-0000-0000-0000-000000000002');
  raise exception 'receipt scope revocation ignored'; exception when insufficient_privilege then null; end;
 begin
  perform f56_planning.check_batch_scope('2026-12-11',jsonb_set(public.test_items(4),'{0,distributions}','[]'));
  raise exception 'removed previous resource outside scope'; exception when insufficient_privilege then null; end;
 perform set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated","is_anonymous":false,"sub":"00000000-0000-0000-0000-000000000009","session_id":"70000000-0000-0000-0000-000000000001","exp":4102444800}',true);
 begin
  perform f56_planning.check_batch_scope('2026-12-11',public.test_items(4));
  raise exception 'mismatched actor accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
reset session authorization;
rollback;
select 'F56A4_SCOPES_PASS';