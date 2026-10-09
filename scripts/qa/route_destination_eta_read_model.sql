-- Local-only QA for Gate 3A-1. Run as postgres after applying its migration.
-- All fixtures and direct table mutations are rolled back.
begin;

create temporary table qa_eta_context (
  administrator_id uuid not null,
  driver_profile_id uuid not null,
  driver_id uuid not null,
  route_id uuid not null
) on commit drop;

create or replace function pg_temp.qa_assert(p_condition boolean, p_message text)
returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then
    raise exception 'TICKET3A1_QA_ASSERTION_FAILED: %', p_message;
  end if;
end;
$$;

do $$
declare
  v_admin_id uuid := gen_random_uuid();
  v_driver_profile_id uuid := gen_random_uuid();
  v_supplier_id uuid;
  v_farm_id uuid;
  v_driver_id uuid;
  v_order_id uuid;
  v_route_id uuid;
begin
  -- Compatible domain fixtures. The auth trigger creates profiles.
  insert into auth.users (id, email) values
    (v_admin_id, 'ticket3a1-admin@local.test'),
    (v_driver_profile_id, 'ticket3a1-driver@local.test');
  update public.profiles set role = 'administrator', is_active = true where id = v_admin_id;
  update public.profiles set role = 'driver', is_active = true where id = v_driver_profile_id;

  insert into public.suppliers (name) values ('Ticket 3A-1 QA supplier')
    returning id into v_supplier_id;
  insert into public.farms (supplier_id, name, zone)
    values (v_supplier_id, 'Ticket 3A-1 QA farm', 'QA zone')
    returning id into v_farm_id;
  insert into public.drivers (
    full_name, document_number, license_number, license_category
  ) values (
    'Ticket 3A-1 QA driver', 'QA-ETA-DOC', 'QA-ETA-LICENSE', 'A3C'
  ) returning id into v_driver_id;
  update public.drivers set profile_id = v_driver_profile_id where id = v_driver_id;

  insert into public.purchase_orders (
    dispatch_date, supplier_id, supplier_code_snapshot, supplier_name_snapshot, currency_code
  )
  select current_date + 30, s.id, s.code, s.name, 'PEN'
    from public.suppliers s where s.id = v_supplier_id
  returning id into v_order_id;

  insert into public.routes (
    purchase_order_id, farm_id, destination_snapshot, origin,
    driver_id, route_date, departure_order, default_price_category, status
  ) values (
    v_order_id, v_farm_id, 'Ticket 3A-1 QA destination', 'Ticket 3A-1 QA origin',
    v_driver_id, current_date + 30, 1, 0, 'scheduled'
  ) returning id into v_route_id;

  insert into pg_temp.qa_eta_context values
    (v_admin_id, v_driver_profile_id, v_driver_id, v_route_id);
end;
$$;

do $$
declare
  v_route_id uuid;
  v_admin_id uuid;
  v_driver_profile_id uuid;
  v_t1 timestamptz := '2026-10-02 08:15:30+00';
  v_driver timestamptz := '2026-10-03 09:45:00+00';
  v_detail jsonb;
  v_driver_detail jsonb;
  v_err text;
begin
  select route_id, administrator_id, driver_profile_id
    into v_route_id, v_admin_id, v_driver_profile_id
    from pg_temp.qa_eta_context;

  -- 1: both columns exist, are timestamptz and nullable.
  perform pg_temp.qa_assert(
    (select count(*) = 2
       from information_schema.columns
      where table_schema = 'public' and table_name = 'routes'
        and column_name in (
          'estimated_destination_arrival_t1_at',
          'estimated_destination_arrival_driver_at'
        )
        and data_type = 'timestamp with time zone'
        and is_nullable = 'YES'),
    'new ETA columns must be nullable timestamptz'
  );

  -- 2 and 5: defaults and the effective ETA are NULL.
  perform pg_temp.qa_assert(
    (select estimated_destination_arrival_t1_at is null
        and estimated_destination_arrival_driver_at is null
     from public.routes where id = v_route_id),
    'both ETA columns default to NULL'
  );

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_admin_id, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';
  select public.route_detail(jsonb_build_object('route_id', v_route_id)) into v_detail;
  execute 'set local role postgres';
  perform pg_temp.qa_assert(
    v_detail #> '{data,route,estimated_destination_arrival_t1_at}' = 'null'::jsonb
    and v_detail #> '{data,route,estimated_destination_arrival_driver_at}' = 'null'::jsonb
    and v_detail #> '{data,route,estimated_destination_arrival_effective_at}' = 'null'::jsonb,
    'route_detail exposes all three NULL ETA properties'
  );

  perform set_config(
    'request.jwt.claims',
    jsonb_build_object('sub', v_driver_profile_id, 'role', 'authenticated')::text,
    true
  );
  execute 'set local role authenticated';
  select public.driver_route_detail(jsonb_build_object('route_id', v_route_id)) into v_driver_detail;
  execute 'set local role postgres';
  perform pg_temp.qa_assert(
    v_driver_detail #> '{data,route,estimated_destination_arrival_t1_at}' = 'null'::jsonb
    and v_driver_detail #> '{data,route,estimated_destination_arrival_driver_at}' = 'null'::jsonb
    and v_driver_detail #> '{data,route,estimated_destination_arrival_effective_at}' = 'null'::jsonb,
    'driver_route_detail exposes all three NULL ETA properties'
  );

  -- 10 and 6: a direct postgres fixture update of T1 is accepted while scheduled.
  update public.routes set estimated_destination_arrival_t1_at = v_t1 where id = v_route_id;
  perform pg_temp.qa_assert(
    (select estimated_destination_arrival_t1_at = v_t1
        and estimated_destination_arrival_driver_at is null
     from public.routes where id = v_route_id),
    'scheduled T1 ETA update is accepted'
  );
  perform pg_temp.qa_assert(
    (select coalesce(
        estimated_destination_arrival_driver_at,
        estimated_destination_arrival_t1_at
      ) = estimated_destination_arrival_t1_at
     from public.routes where id = v_route_id),
    'effective ETA is T1 ETA when driver ETA is NULL'
  );

  -- 7 and 9: driver ETA takes precedence and preserves a next-day timestamp exactly.
  update public.routes set estimated_destination_arrival_driver_at = v_driver where id = v_route_id;
  perform pg_temp.qa_assert(
    (select coalesce(
        estimated_destination_arrival_driver_at,
        estimated_destination_arrival_t1_at
      ) = v_driver
     from public.routes where id = v_route_id),
    'effective ETA prefers driver ETA and preserves next-day timestamp'
  );

  -- 8: null T1 with driver ETA still resolves to the driver ETA.
  update public.routes set estimated_destination_arrival_t1_at = null where id = v_route_id;
  perform pg_temp.qa_assert(
    (select coalesce(
        estimated_destination_arrival_driver_at,
        estimated_destination_arrival_t1_at
      ) = v_driver
     from public.routes where id = v_route_id),
    'effective ETA is driver ETA when T1 ETA is NULL'
  );

  -- Read models expose the final three-property contract and exact effective ETA.
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select public.route_detail(jsonb_build_object('route_id', v_route_id)) into v_detail;
  execute 'set local role postgres';
  perform pg_temp.qa_assert(
    (v_detail #>> '{data,route,estimated_destination_arrival_effective_at}')::timestamptz = v_driver,
    'route_detail effective ETA is driver ETA'
  );
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_driver_profile_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  select public.driver_route_detail(jsonb_build_object('route_id', v_route_id)) into v_driver_detail;
  execute 'set local role postgres';
  perform pg_temp.qa_assert(
    (v_driver_detail #>> '{data,route,estimated_destination_arrival_effective_at}')::timestamptz = v_driver,
    'driver_route_detail effective ETA is driver ETA'
  );

  -- Move fixture out of scheduled without changing the production state machine.
  update public.routes set
    status = 'moving',
    departed_origin_at = clock_timestamp(),
    started_by = v_admin_id
  where id = v_route_id;

  -- 11: T1 ETA is frozen after scheduled.
  begin
    update public.routes
       set estimated_destination_arrival_t1_at = v_t1 + interval '1 hour'
     where id = v_route_id;
    raise exception 'expected route.immutable_after_scheduled';
  exception when others then
    v_err := sqlerrm;
    perform pg_temp.qa_assert(v_err = 'route.immutable_after_scheduled', 'post-scheduled T1 ETA error: ' || v_err);
  end;

  -- 12: driver ETA intentionally remains writable after scheduled.
  update public.routes
     set estimated_destination_arrival_driver_at = v_driver + interval '1 hour'
   where id = v_route_id;
  perform pg_temp.qa_assert(
    (select estimated_destination_arrival_driver_at = v_driver + interval '1 hour'
       from public.routes where id = v_route_id),
    'post-scheduled driver ETA remains writable'
  );
end;
$$;

select 'TICKET3A1_QA_PASS' as result;
rollback;
