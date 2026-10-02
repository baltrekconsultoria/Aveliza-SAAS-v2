-- Local-only QA for Gate 3A-3. Run as postgres only after applying its migration.
begin;

create or replace function pg_temp.qa_assert(p_condition boolean, p_message text)
returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then
    raise exception 'TICKET3A3_QA_ASSERTION_FAILED: %', p_message;
  end if;
end;
$$;

create temporary table qa_route_eta_update_context (
  administrator_id uuid not null,
  create_payload jsonb not null
) on commit drop;

do $$
declare
  v_admin_id uuid := gen_random_uuid();
  v_supplier_id uuid;
  v_farm_id uuid;
  v_destination_id uuid;
  v_origin_id uuid;
  v_product_id uuid;
  v_order_id uuid;
  v_item_id uuid;
begin
  insert into auth.users (id, email) values (v_admin_id, 'ticket3a3-admin@local.test');
  update public.profiles set role = 'administrator', is_active = true where id = v_admin_id;
  insert into public.suppliers (name) values ('Ticket 3A-3 QA supplier') returning id into v_supplier_id;
  insert into public.farms (supplier_id, name, zone) values (v_supplier_id, 'Ticket 3A-3 QA farm', 'QA') returning id into v_farm_id;
  insert into public.destinations (code, name) values ('DEST-3003', 'Ticket 3A-3 destination') returning id into v_destination_id;
  insert into public.origins (code, name) values ('ORG-3003', 'Ticket 3A-3 origin') returning id into v_origin_id;
  insert into public.products (code, name, description, weight_min_kg, weight_max_kg)
    values ('T3A3-PROD', 'Ticket 3A-3 product', 'QA product', 1, 3) returning id into v_product_id;
  insert into public.purchase_orders (dispatch_date, supplier_id, supplier_code_snapshot, supplier_name_snapshot, currency_code)
    select current_date + 30, id, code, name, 'PEN' from public.suppliers where id = v_supplier_id returning id into v_order_id;
  insert into public.purchase_order_items (
    purchase_order_id, product_id, product_code_snapshot, product_name_snapshot,
    configured_min_weight_snapshot, configured_max_weight_snapshot, crates, birds_per_crate,
    requested_min_weight, requested_max_weight, price_per_kg, display_order
  ) values (v_order_id, v_product_id, 'T3A3-PROD', 'Ticket 3A-3 product', 1, 3, 20, 1, 2, 2, 1, 1)
  returning id into v_item_id;
  insert into pg_temp.qa_route_eta_update_context
  values (v_admin_id, jsonb_build_object(
    'purchase_order_id', v_order_id, 'expected_commercial_version', 1, 'origin_id', v_origin_id,
    'route_date', current_date + 30, 'departure_order', null, 'default_price_category', 0,
    'confirm_overallocation', true, 'farm_id', v_farm_id, 'destination_id', v_destination_id,
    'lines', jsonb_build_array(jsonb_build_object(
      'purchase_order_item_id', v_item_id, 'assigned_crates', 1,
      'planned_average_weight_kg', 2, 'display_order', 1
    ))
  ));
end;
$$;

create or replace function pg_temp.qa_update_payload(p_route_id uuid, p_expected_version integer)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'request_id', gen_random_uuid(),
    'route_id', r.id,
    'expected_route_version', p_expected_version,
    'route_date', r.route_date,
    'departure_order', r.departure_order,
    'default_price_category', r.default_price_category,
    'driver_id', r.driver_id,
    'fleet_unit_id', r.fleet_unit_id,
    'trailer_id', r.trailer_id,
    'farm_id', r.farm_id,
    'carrier_id', r.carrier_id,
    'destination_id', r.destination_id,
    'origin_id', r.origin_id,
    'observations', r.observations,
    'confirm_overallocation', true
  )
  from public.routes r
  where r.id = p_route_id
$$;

do $$
declare
  v_admin_id uuid;
  v_create jsonb;
  v_payload jsonb;
  v_result jsonb;
  v_detail jsonb;
  v_route_id uuid;
  v_null_route_id uuid;
  v_version integer;
  v_event_count integer;
  v_error text;
  v_t1_a timestamptz := '2026-11-10 08:15:30+00';
  v_t1_b timestamptz := '2026-11-11 09:30:00+00';
  v_t1_c timestamptz := '2026-11-12 10:45:00+00';
  v_eta_before_u11 timestamptz;
  v_driver_eta_before_u11 timestamptz;
  v_request_id uuid := '00000000-0000-0000-0000-000000003a33';
begin
  select administrator_id, create_payload into v_admin_id, v_create from pg_temp.qa_route_eta_update_context;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- U1: omitted ETA preserves the stored value while another field changes.
  select public.create_route(v_create || jsonb_build_object('request_id', gen_random_uuid(), 'estimated_destination_arrival_t1_at', v_t1_a)) into v_result;
  v_route_id := (v_result #>> '{data,route,id}')::uuid;
  select version into v_version from public.routes where id = v_route_id;
  v_payload := pg_temp.qa_update_payload(v_route_id, v_version) || jsonb_build_object('observations', 'U1 preserved ETA');
  perform pg_temp.qa_assert(not (v_payload ? 'estimated_destination_arrival_t1_at'), 'U1 payload omits ETA');
  perform public.update_route(v_payload);
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at is not distinct from v_t1_a from public.routes where id = v_route_id), 'U1 omitted ETA preserved');

  -- U2: establish ETA from NULL; driver ETA remains NULL and effective equals T1.
  select public.create_route(v_create || jsonb_build_object('request_id', gen_random_uuid(), 'estimated_destination_arrival_t1_at', null)) into v_result;
  v_null_route_id := (v_result #>> '{data,route,id}')::uuid;
  select version into v_version from public.routes where id = v_null_route_id;
  perform public.update_route(pg_temp.qa_update_payload(v_null_route_id, v_version) || jsonb_build_object('estimated_destination_arrival_t1_at', v_t1_a));
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at is not distinct from v_t1_a and estimated_destination_arrival_driver_at is null and coalesce(estimated_destination_arrival_driver_at, estimated_destination_arrival_t1_at) is not distinct from v_t1_a from public.routes where id = v_null_route_id), 'U2 establish ETA/effective/driver');

  -- U3: modify ETA; one route version and one ETA changed_fields entry.
  select version into v_version from public.routes where id = v_null_route_id;
  perform public.update_route(pg_temp.qa_update_payload(v_null_route_id, v_version) || jsonb_build_object('estimated_destination_arrival_t1_at', v_t1_b));
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at is not distinct from v_t1_b and version = v_version + 1 from public.routes where id = v_null_route_id), 'U3 ETA/version');
  perform pg_temp.qa_assert((select payload->'changed_fields' ? 'estimated_destination_arrival_t1_at' from public.route_events where route_id = v_null_route_id order by route_version desc, occurred_at desc limit 1), 'U3 changed_fields ETA');

  -- U4: explicit JSON null clears ETA and therefore effective ETA when driver ETA is NULL.
  select version into v_version from public.routes where id = v_null_route_id;
  perform public.update_route(pg_temp.qa_update_payload(v_null_route_id, v_version) || jsonb_build_object('estimated_destination_arrival_t1_at', null));
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at is null and estimated_destination_arrival_driver_at is null and coalesce(estimated_destination_arrival_driver_at, estimated_destination_arrival_t1_at) is null from public.routes where id = v_null_route_id), 'U4 explicit null clears ETA');
  perform pg_temp.qa_assert((select payload->'changed_fields' ? 'estimated_destination_arrival_t1_at' from public.route_events where route_id = v_null_route_id order by route_version desc, occurred_at desc limit 1), 'U4 changed_fields ETA');

  -- U5: equivalent offsets are the same timestamptz, not an ETA changed field.
  select version into v_version from public.routes where id = v_null_route_id;
  perform public.update_route(pg_temp.qa_update_payload(v_null_route_id, v_version) || jsonb_build_object('estimated_destination_arrival_t1_at', v_t1_a));
  select version into v_version from public.routes where id = v_null_route_id;
  perform public.update_route(pg_temp.qa_update_payload(v_null_route_id, v_version) || jsonb_build_object('estimated_destination_arrival_t1_at', '2026-11-10T03:15:30-05:00'));
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at is not distinct from v_t1_a and version = v_version + 1 from public.routes where id = v_null_route_id), 'U5 baseline no-op version behavior');
  perform pg_temp.qa_assert(not (select payload->'changed_fields' ? 'estimated_destination_arrival_t1_at' from public.route_events where route_id = v_null_route_id order by route_version desc, occurred_at desc limit 1), 'U5 ETA absent from changed_fields');

  -- U6: route_detail exposes T1 and the effective ETA semantically.
  select public.route_detail(jsonb_build_object('route_id', v_null_route_id)) into v_detail;
  perform pg_temp.qa_assert((v_detail #>> '{data,route,estimated_destination_arrival_t1_at}')::timestamptz is not distinct from v_t1_a and (v_detail #>> '{data,route,estimated_destination_arrival_effective_at}')::timestamptz is not distinct from v_t1_a, 'U6 route_detail ETA/effective');

  -- U7/U8: exact replay is inert; the same request ID with only ETA changed is rejected.
  select version into v_version from public.routes where id = v_null_route_id;
  v_payload := pg_temp.qa_update_payload(v_null_route_id, v_version) || jsonb_build_object('request_id', v_request_id, 'estimated_destination_arrival_t1_at', v_t1_b);
  select count(*) into v_event_count from public.route_events where route_id = v_null_route_id;
  select public.update_route(v_payload) into v_result;
  select public.update_route(v_payload) into v_result;
  perform pg_temp.qa_assert((select version = v_version + 1 from public.routes where id = v_null_route_id) and (select count(*) = v_event_count + 1 from public.route_events where route_id = v_null_route_id), 'U7 replay creates neither second mutation nor event');
  begin
    perform public.update_route(v_payload || jsonb_build_object('estimated_destination_arrival_t1_at', v_t1_a));
    raise exception 'expected route.request_id_reused';
  exception when others then
    v_error := sqlerrm;
  end;
  perform pg_temp.qa_assert(v_error = 'route.request_id_reused', 'U8 ETA idempotency conflict');

  -- U9: omitted and explicit null have distinct canonical contracts.
  select version into v_version from public.routes where id = v_null_route_id;
  v_payload := pg_temp.qa_update_payload(v_null_route_id, v_version) || jsonb_build_object('request_id', '00000000-0000-0000-0000-000000003a39');
  perform pg_temp.qa_assert(not (v_payload ? 'estimated_destination_arrival_t1_at'), 'U9 omitted form');
  perform public.update_route(v_payload);
  begin
    perform public.update_route((pg_temp.qa_update_payload(v_null_route_id, v_version + 1) || jsonb_build_object('request_id', '00000000-0000-0000-0000-000000003a39', 'estimated_destination_arrival_t1_at', null)));
    raise exception 'expected route.request_id_reused';
  exception when others then
    v_error := sqlerrm;
  end;
  perform pg_temp.qa_assert(v_error = 'route.request_id_reused', 'U9 omitted versus null conflict');

  -- U10: existing stale-version error remains exact.
  begin
    perform public.update_route(pg_temp.qa_update_payload(v_null_route_id, 1) || jsonb_build_object('estimated_destination_arrival_t1_at', v_t1_a));
    raise exception 'expected route.version_conflict';
  exception when others then
    v_error := sqlerrm;
  end;
  perform pg_temp.qa_assert(v_error = 'route.version_conflict', 'U10 stale version');

  -- U11: use the existing isolated-fixture transition shape, then test the RPC path.
  execute 'set local role postgres';
  update public.routes set status = 'moving', departed_origin_at = clock_timestamp(), started_by = v_admin_id where id = v_null_route_id;
  execute 'set local role authenticated';
  select estimated_destination_arrival_t1_at, estimated_destination_arrival_driver_at, version
    into v_eta_before_u11, v_driver_eta_before_u11, v_version
  from public.routes
  where id = v_null_route_id;
  begin
    perform public.update_route(pg_temp.qa_update_payload(v_null_route_id, v_version) || jsonb_build_object('estimated_destination_arrival_t1_at', v_t1_c));
    raise exception 'expected route.immutable_after_scheduled';
  exception when others then
    v_error := sqlerrm;
  end;
  perform pg_temp.qa_assert(
    v_error = 'route.immutable_after_scheduled'
    and (select estimated_destination_arrival_t1_at is not distinct from v_eta_before_u11
             and status = 'moving'
             and version = v_version
             and estimated_destination_arrival_driver_at is not distinct from v_driver_eta_before_u11
         from public.routes
         where id = v_null_route_id),
    'U11 post-scheduled block/preservation'
  );

  -- U12: all invalid ETA payload forms use route.invalid_payload.
  execute 'set local role postgres';
  foreach v_error in array array['1', 'true', '{}', '[]', '"2026-11-10T08:15:30"', '"not-a-timestamp-05:00"'] loop
    execute 'set local role authenticated';
    begin
      perform public.update_route(pg_temp.qa_update_payload(v_route_id, (select version from public.routes where id = v_route_id)) || jsonb_build_object('estimated_destination_arrival_t1_at', v_error::jsonb));
      raise exception 'expected route.invalid_payload';
    exception when others then
      perform pg_temp.qa_assert(sqlerrm = 'route.invalid_payload', 'U12 invalid ETA: ' || v_error);
    end;
    execute 'set local role postgres';
  end loop;

  -- U13: no update_route ETA T1 operation writes the driver ETA column.
  perform pg_temp.qa_assert(
    (
      select estimated_destination_arrival_driver_at is null
      from public.routes
      where id = v_route_id
    ),
    'U13 driver ETA untouched on route'
  );
  perform pg_temp.qa_assert(
    (
      select estimated_destination_arrival_driver_at is null
      from public.routes
      where id = v_null_route_id
    ),
    'U13 driver ETA untouched on null-route'
  );
  execute 'set local role postgres';
end;
$$;

select 'TICKET3A3_QA_PASS' as result;
rollback;
