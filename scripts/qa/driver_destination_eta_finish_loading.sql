-- Local-only dynamic QA for Gate 3B-1. Run as postgres after applying 20261001194956.
-- The active RPC is exercised as an authenticated Driver. Every fixture is rolled back.
begin;

create temporary table qa_3b1_context (
  driver_profile_id uuid not null,
  driver_id uuid not null,
  supplier_id uuid not null,
  farm_id uuid not null,
  product_id uuid not null,
  marker text not null
) on commit drop;

create temporary sequence qa_3b1_departure_order start with 1;

create or replace function pg_temp.qa_assert(p_condition boolean, p_message text)
returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then
    raise exception 'TICKET3B1_QA_ASSERTION_FAILED: %', p_message;
  end if;
end;
$$;

create or replace function pg_temp.qa_fixture(p_t1_eta timestamptz, p_driver_eta timestamptz)
returns uuid language plpgsql as $$
declare
  v_order_id uuid; v_item_id uuid; v_route_id uuid;
  v_supplier public.suppliers%rowtype; v_product public.products%rowtype;
  v_context pg_temp.qa_3b1_context%rowtype;
begin
  select * into v_context from pg_temp.qa_3b1_context;
  select * into v_supplier from public.suppliers where id = v_context.supplier_id;
  select * into v_product from public.products where id = v_context.product_id;
  insert into public.purchase_orders (dispatch_date, supplier_id, supplier_code_snapshot, supplier_name_snapshot, currency_code)
  values (current_date + 45, v_supplier.id, v_supplier.code, v_supplier.name, 'PEN') returning id into v_order_id;
  insert into public.purchase_order_items (purchase_order_id, product_id, product_code_snapshot, product_name_snapshot,
    configured_min_weight_snapshot, configured_max_weight_snapshot, crates, birds_per_crate,
    requested_min_weight, requested_max_weight, price_per_kg, display_order)
  values (v_order_id, v_product.id, v_product.code, v_product.name, v_product.weight_min_kg, v_product.weight_max_kg,
    5, 10, 2, 3, 5, 0) returning id into v_item_id;
  insert into public.routes (purchase_order_id, farm_id, destination_snapshot, origin, driver_id,
    route_date, departure_order, default_price_category, status)
  values (v_order_id, v_context.farm_id, v_context.marker || ' destination', v_context.marker || ' origin',
    v_context.driver_id, current_date + 45, nextval('pg_temp.qa_3b1_departure_order'), 0, 'scheduled') returning id into v_route_id;
  insert into public.route_lines (route_id, purchase_order_item_id, product_id, product_code_snapshot, product_name_snapshot,
    ordered_crates_snapshot, assigned_crates, birds_per_crate_snapshot, minimum_weight_kg_snapshot,
    maximum_weight_kg_snapshot, planned_average_weight_kg, price_per_kg_snapshot, price_category, display_order)
  values (v_route_id, v_item_id, v_product.id, v_product.code, v_product.name, 5, 5, 10,
    v_product.weight_min_kg, v_product.weight_max_kg, 2.5, 5, 0, 0);
  update public.routes set estimated_destination_arrival_t1_at = p_t1_eta,
    estimated_destination_arrival_driver_at = p_driver_eta where id = v_route_id;
  return v_route_id;
end;
$$;

create or replace function pg_temp.qa_payload(p_route_id uuid, p_request_id uuid,
  p_eta_included boolean default false, p_eta jsonb default null, p_location_included boolean default false)
returns jsonb language plpgsql as $$
declare v_payload jsonb;
begin
  select jsonb_build_object('request_id', p_request_id, 'route_id', r.id, 'expected_route_version', r.version,
    'lines', jsonb_agg(jsonb_build_object('purchase_order_item_id', l.purchase_order_item_id,
      'actual_crates', l.assigned_crates, 'actual_average_weight_kg', 2.5) order by l.display_order, l.id))
  into v_payload from public.routes r join public.route_lines l on l.route_id = r.id
  where r.id = p_route_id group by r.id, r.version;
  if p_eta_included then
    v_payload := v_payload || jsonb_build_object('estimated_destination_arrival_driver_at', p_eta);
  end if;
  if p_location_included then
    v_payload := v_payload || jsonb_build_object('location', jsonb_build_object('latitude', -12.0464,
      'longitude', -77.0428, 'accuracy_m', 5, 'captured_at', '2026-11-12T10:40:00Z', 'source', 'device_geolocation'));
  end if;
  return v_payload;
end;
$$;

create or replace function pg_temp.qa_call(p_payload jsonb)
returns jsonb language plpgsql as $$
declare v_driver_profile_id uuid; v_result jsonb;
begin
  select driver_profile_id into v_driver_profile_id from pg_temp.qa_3b1_context;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_driver_profile_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
  begin
    select public.finish_loading_and_depart(p_payload) into v_result;
  exception when others then
    execute 'set local role postgres';
    raise;
  end;
  execute 'set local role postgres';
  return v_result;
end;
$$;

create or replace function pg_temp.qa_expect_error(p_case text, p_payload jsonb, p_expected_message text)
returns void language plpgsql as $$
declare v_raised boolean := false; v_state text; v_message text;
begin
  begin
    perform pg_temp.qa_call(p_payload);
  exception when others then
    v_raised := true; v_state := sqlstate; v_message := sqlerrm;
  end;
  perform pg_temp.qa_assert(v_raised, p_case || ' expected error ' || p_expected_message || ', but RPC succeeded');
  perform pg_temp.qa_assert(v_state = 'P0001' and v_message = p_expected_message,
    p_case || ' expected P0001/' || p_expected_message || ', got ' || coalesce(v_state, 'NULL') || '/' || coalesce(v_message, 'NULL'));
end;
$$;

do $$
declare
  v_driver_profile_id uuid := '3b100001-0000-4000-8000-000000000001';
  v_supplier_id uuid; v_farm_id uuid; v_driver_id uuid; v_product_id uuid;
begin
  insert into auth.users (id, email) values (v_driver_profile_id, 'ticket3b1-driver@local.test');
  update public.profiles set role = 'driver', is_active = true where id = v_driver_profile_id;
  insert into public.suppliers (name) values ('Ticket 3B-1 QA supplier') returning id into v_supplier_id;
  insert into public.farms (supplier_id, name, zone) values (v_supplier_id, 'Ticket 3B-1 QA farm', 'QA zone') returning id into v_farm_id;
  insert into public.drivers (full_name, document_number, license_number, license_category)
    values ('Ticket 3B-1 QA driver', 'T3B1-QA-DOC', 'T3B1-QA-LICENSE', 'A3C') returning id into v_driver_id;
  update public.drivers set profile_id = v_driver_profile_id where id = v_driver_id;
  insert into public.products (code, name, description, weight_min_kg, weight_max_kg)
    values ('T3B1-QA-P', 'Ticket 3B-1 QA product', 'Local dynamic fixture', 1, 5) returning id into v_product_id;
  insert into pg_temp.qa_3b1_context values (v_driver_profile_id, v_driver_id, v_supplier_id, v_farm_id, v_product_id, 'TICKET3B1-QA');
end;
$$;

do $$
declare
  v_def text := pg_get_functiondef('public.finish_loading_and_depart(jsonb)'::regprocedure);
  v_route uuid; v_t1 timestamptz := '2026-11-12T14:00:00Z';
  v_driver_old timestamptz := '2026-11-12T15:00:00Z'; v_driver_new timestamptz := '2026-11-12T10:45:00-05:00';
  v_before integer; v_after integer; v_replay integer; v_request uuid; v_payload jsonb;
  v_result1 jsonb; v_result2 jsonb; v_events integer; v_event_payload jsonb;
begin
  perform pg_temp.qa_assert(position('if v_has_estimated_destination_arrival_driver_at then' in lower(v_def)) > 0
    and position('estimated_destination_arrival_driver_at'', v_estimated_destination_arrival_driver_at' in lower(v_def)) > 0,
    'B1/B7 canonical must conditionally include the driver ETA key');

  -- B1/B14: omitted remains historical and completes directly from scheduled.
  v_route := pg_temp.qa_fixture(v_t1, v_driver_old); select version into v_before from public.routes where id = v_route;
  perform pg_temp.qa_call(pg_temp.qa_payload(v_route, gen_random_uuid()));
  perform pg_temp.qa_assert((select status = 'completed' and version = v_before + 1 and estimated_destination_arrival_t1_at = v_t1
    and estimated_destination_arrival_driver_at = v_driver_old from public.routes where id = v_route), 'B1/B14 omitted ETA must preserve ETAs and complete once');

  -- B2: null clears only driver ETA and effective falls back to T1.
  v_route := pg_temp.qa_fixture(v_t1, v_driver_old); select version into v_before from public.routes where id = v_route;
  perform pg_temp.qa_call(pg_temp.qa_payload(v_route, gen_random_uuid(), true, 'null'::jsonb));
  perform pg_temp.qa_assert((select status = 'completed' and version = v_before + 1 and estimated_destination_arrival_t1_at = v_t1
    and estimated_destination_arrival_driver_at is null and coalesce(estimated_destination_arrival_driver_at, estimated_destination_arrival_t1_at) = v_t1
    from public.routes where id = v_route), 'B2 explicit null must clear driver ETA only');

  -- B3/B12: offset parsing, driver precedence, and T1 immutability.
  v_route := pg_temp.qa_fixture(v_t1, null);
  perform pg_temp.qa_call(pg_temp.qa_payload(v_route, gen_random_uuid(), true, to_jsonb('2026-11-12T10:45:00-05:00'::text)));
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at = v_t1 and estimated_destination_arrival_driver_at = v_driver_new
    and coalesce(estimated_destination_arrival_driver_at, estimated_destination_arrival_t1_at) = v_driver_new from public.routes where id = v_route),
    'B3/B12 driver ETA must win without overwriting T1');

  -- B4: driver ETA is effective with no T1 ETA.
  v_route := pg_temp.qa_fixture(null, null);
  perform pg_temp.qa_call(pg_temp.qa_payload(v_route, gen_random_uuid(), true, to_jsonb('2026-11-13T09:00:00Z'::text)));
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at is null
    and estimated_destination_arrival_driver_at = '2026-11-13T09:00:00Z'::timestamptz
    and coalesce(estimated_destination_arrival_driver_at, estimated_destination_arrival_t1_at) = '2026-11-13T09:00:00Z'::timestamptz
    from public.routes where id = v_route), 'B4 driver ETA must be effective without T1');

  -- B5/B15: exact replay has equal JSON result, one completed event, and no second version.
  v_route := pg_temp.qa_fixture(v_t1, null); select version into v_before from public.routes where id = v_route;
  v_request := gen_random_uuid(); v_payload := pg_temp.qa_payload(v_route, v_request, true, to_jsonb('2026-11-14T09:00:00Z'::text));
  v_result1 := pg_temp.qa_call(v_payload); select version into v_after from public.routes where id = v_route;
  select count(*) into v_events from public.route_events where route_id = v_route and event_type = 'completed';
  v_result2 := pg_temp.qa_call(v_payload); select version into v_replay from public.routes where id = v_route;
  perform pg_temp.qa_assert(v_result2 = v_result1 and v_after = v_before + 1 and v_replay = v_after and v_events = 1
    and (select count(*) = 1 from public.route_events where route_id = v_route and event_type = 'completed'),
    'B5/B15 exact replay must add neither version nor completed event');

  -- B6: same request but different ETA is rejected by the existing request-reuse contract.
  v_route := pg_temp.qa_fixture(v_t1, null); select version into v_before from public.routes where id = v_route; v_request := gen_random_uuid();
  perform pg_temp.qa_call(pg_temp.qa_payload(v_route, v_request, true, to_jsonb('2026-11-15T09:00:00Z'::text)));
  perform pg_temp.qa_expect_error('B6', pg_temp.qa_payload(v_route, v_request, true, to_jsonb('2026-11-15T10:00:00Z'::text)), 'route.request_id_reused');
  perform pg_temp.qa_assert((select version = v_before + 1 from public.routes where id = v_route)
    and (select count(*) = 1 from public.route_events where route_id = v_route and event_type = 'completed'), 'B6 conflict must not add version or event');

  -- B7: omitted and explicit null produce different canonical requests.
  v_route := pg_temp.qa_fixture(v_t1, v_driver_old); select version into v_before from public.routes where id = v_route; v_request := gen_random_uuid();
  perform pg_temp.qa_call(pg_temp.qa_payload(v_route, v_request));
  perform pg_temp.qa_expect_error('B7', pg_temp.qa_payload(v_route, v_request, true, 'null'::jsonb), 'route.request_id_reused');
  perform pg_temp.qa_assert((select version = v_before + 1 from public.routes where id = v_route)
    and (select count(*) = 1 from public.route_events where route_id = v_route and event_type = 'completed'), 'B7 null versus omitted must not replay or mutate');

  -- B8-B11: malformed values fail before mutation.
  v_route := pg_temp.qa_fixture(v_t1, v_driver_old); select version into v_before from public.routes where id = v_route;
  perform pg_temp.qa_expect_error('B8', pg_temp.qa_payload(v_route, gen_random_uuid(), true, to_jsonb(123)), 'route.invalid_payload');
  perform pg_temp.qa_assert((select status = 'scheduled' and version = v_before from public.routes where id = v_route), 'B8 must not mutate route');
  foreach v_payload in array array[pg_temp.qa_payload(v_route, gen_random_uuid(), true, '{}'::jsonb),
    pg_temp.qa_payload(v_route, gen_random_uuid(), true, '[]'::jsonb), pg_temp.qa_payload(v_route, gen_random_uuid(), true, 'true'::jsonb)] loop
    perform pg_temp.qa_expect_error('B9', v_payload, 'route.invalid_payload');
  end loop;
  perform pg_temp.qa_assert((select status = 'scheduled' and version = v_before from public.routes where id = v_route), 'B9 must not mutate route');
  perform pg_temp.qa_expect_error('B10', pg_temp.qa_payload(v_route, gen_random_uuid(), true, to_jsonb('2026-11-12T10:45'::text)), 'route.invalid_payload');
  perform pg_temp.qa_assert((select status = 'scheduled' and version = v_before from public.routes where id = v_route), 'B10 must not mutate route');
  perform pg_temp.qa_expect_error('B11', pg_temp.qa_payload(v_route, gen_random_uuid(), true, to_jsonb('2026-99-99T10:45:00Z'::text)), 'route.invalid_payload');
  perform pg_temp.qa_assert((select status = 'scheduled' and version = v_before from public.routes where id = v_route), 'B11 must not mutate route');

  -- B13: completed event has exact actual-crates, location, T1, driver, and effective ETA metadata.
  v_route := pg_temp.qa_fixture(v_t1, null);
  perform pg_temp.qa_call(pg_temp.qa_payload(v_route, gen_random_uuid(), true, to_jsonb('2026-11-16T09:30:00Z'::text), true));
  select payload into v_event_payload from public.route_events where route_id = v_route and event_type = 'completed';
  perform pg_temp.qa_assert((select count(*) = 1 from public.route_events where route_id = v_route and event_type = 'completed')
    and v_event_payload ->> 'actual_crates_total' = '5'
    and v_event_payload -> 'location' = jsonb_build_object('latitude', -12.0464, 'longitude', -77.0428, 'accuracy_m', 5, 'captured_at', '2026-11-12T10:40:00Z', 'source', 'device_geolocation')
    and (v_event_payload ->> 'estimated_destination_arrival_t1_at')::timestamptz = v_t1
    and (v_event_payload ->> 'estimated_destination_arrival_driver_at')::timestamptz = '2026-11-16T09:30:00Z'::timestamptz
    and (v_event_payload ->> 'estimated_destination_arrival_effective_at')::timestamptz = '2026-11-16T09:30:00Z'::timestamptz,
    'B13 completed event ETA/location metadata must be exact');
end;
$$;

select 'TICKET3B1_QA_PASS' as result;
rollback;
