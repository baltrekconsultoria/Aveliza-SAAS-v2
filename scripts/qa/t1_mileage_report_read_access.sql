-- Local-only RBAC smoke QA. Run after applying migrations against a disposable
-- local database. Every fixture is rolled back.
begin;

create or replace function pg_temp.qa_assert(p_condition boolean, p_message text)
returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then
    raise exception 'T1_MILEAGE_REPORT_QA_ASSERTION_FAILED: %', p_message;
  end if;
end;
$$;

do $$
declare
  v_admin uuid := gen_random_uuid();
  v_t1 uuid := gen_random_uuid();
  v_buyer uuid := gen_random_uuid();
  v_driver uuid := gen_random_uuid();
  v_inactive uuid := gen_random_uuid();
  v_payload jsonb := jsonb_build_object('year', 2026, 'month', 10);
  v_result jsonb;
begin
  insert into auth.users (id, email) values
    (v_admin, 't1-mileage-admin@local.test'),
    (v_t1, 't1-mileage-programmer@local.test'),
    (v_buyer, 't1-mileage-buyer@local.test'),
    (v_driver, 't1-mileage-driver@local.test'),
    (v_inactive, 't1-mileage-inactive@local.test');
  update public.profiles set role = 'administrator', is_active = true where id = v_admin;
  update public.profiles set role = 't1_programmer', is_active = true where id = v_t1;
  update public.profiles set role = 'buyer', is_active = true where id = v_buyer;
  update public.profiles set role = 'driver', is_active = true where id = v_driver;
  update public.profiles set role = 't1_programmer', is_active = false where id = v_inactive;

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select public.admin_monthly_mileage_fuel_report(v_payload) into v_result;
  execute 'set local role postgres';
  perform pg_temp.qa_assert(v_result ->> 'status' = 'ok', 'active administrator report allowed');

  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_t1, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select public.admin_monthly_mileage_fuel_report(v_payload) into v_result;
  execute 'set local role postgres';
  perform pg_temp.qa_assert(v_result ->> 'status' = 'ok', 'active t1_programmer report allowed');
  perform pg_temp.qa_assert(public.file_asset_entity_authorized(v_t1, 'mileage_fuel_log', gen_random_uuid(), 'upload') = 'forbidden', 'T1 upload denied');
  perform pg_temp.qa_assert(public.file_asset_entity_authorized(v_t1, 'mileage_fuel_log', gen_random_uuid(), 'finalize') = 'forbidden', 'T1 finalize denied');
  perform pg_temp.qa_assert(public.file_asset_entity_authorized(v_t1, 'farm', gen_random_uuid(), 'view') = 'forbidden', 'farm T1 behavior unchanged');

  foreach v_result in array array[
    jsonb_build_object('id', v_buyer), jsonb_build_object('id', v_driver), jsonb_build_object('id', v_inactive)
  ] loop
    begin
      perform set_config('request.jwt.claims', jsonb_build_object('sub', v_result ->> 'id', 'role', 'authenticated')::text, true);
      execute 'set local role authenticated';
      perform public.admin_monthly_mileage_fuel_report(v_payload);
      raise exception 'expected route.forbidden';
    exception when sqlstate 'P0001' then
      execute 'set local role postgres';
      perform pg_temp.qa_assert(sqlerrm = 'route.forbidden', 'buyer/driver/inactive report denied');
    end;
  end loop;

  perform set_config('request.jwt.claims', '{}'::text, true);
  execute 'set local role authenticated';
  begin
    perform public.admin_monthly_mileage_fuel_report(v_payload);
    raise exception 'expected route.unauthenticated';
  exception when sqlstate 'P0001' then
    execute 'set local role postgres';
    perform pg_temp.qa_assert(sqlerrm = 'route.unauthenticated', 'anonymous report denied');
  end;
end;
$$;

select 'T1_MILEAGE_REPORT_RBAC_SMOKE_QA_PASS' as result;
rollback;
