\set ON_ERROR_STOP on
do $$ begin
  begin
    perform f56_planning.save_batch('00000000-0000-0000-0000-000000000001',gen_random_uuid(),'2026-12-11',public.test_items(4));
    raise exception 'unconfigured destination accepted';
  exception when insufficient_privilege then null; end;
  if has_function_privilege('authenticated','f56_planning.require_live_identity()','EXECUTE')
     or has_function_privilege('authenticated','f56_planning.save_batch(uuid,uuid,date,jsonb)','EXECUTE')
     or has_table_privilege('authenticated','f56_planning.destination_policy','UPDATE') then
    raise exception 'application privilege leaked';
  end if;
end $$;
insert into f56_planning.destination_policy(destination_id) values('00000000-0000-0000-0000-000000000006');
do $$ begin
  begin
    perform f56_planning.save_batch('00000000-0000-0000-0000-000000000001',gen_random_uuid(),'2026-12-11',
      jsonb_set(public.test_items(4),'{0,distributions,0,destination_id}','"00000000-0000-0000-0000-000000000002"'));
    raise exception 'wrong destination accepted';
  exception when insufficient_privilege then null; end;
end $$;
-- Test-only grants to exercise the private invoker. These grants are rolled back.
begin;
grant usage on schema f56_planning,auth to authenticated;
grant execute on function f56_planning.require_live_identity() to authenticated;
grant select,update on auth.sessions,public.profiles to authenticated;
set session authorization authenticator;
set role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated","is_anonymous":false,"sub":"00000000-0000-0000-0000-000000000001","session_id":"70000000-0000-0000-0000-000000000001","exp":4102444800}',true);
do $$ begin
  if f56_planning.require_live_identity() <> '00000000-0000-0000-0000-000000000001'::uuid then raise exception 'identity mismatch'; end if;
  perform set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated","is_anonymous":true,"sub":"00000000-0000-0000-0000-000000000001","session_id":"70000000-0000-0000-0000-000000000001","exp":4102444800}',true);
  begin
    perform f56_planning.require_live_identity(); raise exception 'anonymous accepted';
  exception when insufficient_privilege then null; end;
  perform set_config('request.jwt.claims','{"role":"authenticated","aud":"authenticated","is_anonymous":false,"sub":"00000000-0000-0000-0000-000000000001","session_id":"70000000-0000-0000-0000-000000000001","exp":1}',true);
  begin
    perform f56_planning.require_live_identity(); raise exception 'expired token accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
reset session authorization;
rollback;
select 'F56A3_GUARDS_PASS';
