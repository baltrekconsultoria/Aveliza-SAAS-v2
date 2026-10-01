-- Local-only QA for Gate 3A-2. Run as postgres after applying its migration.
begin;

create or replace function pg_temp.qa_assert(p_condition boolean, p_message text)
returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then
    raise exception 'TICKET3A2_QA_ASSERTION_FAILED: %', p_message;
  end if;
end;
$$;

-- Fixtures are intentionally created inside this transaction. The helper must
-- return a complete valid create_route payload using isolated catalog, order,
-- and item rows; all database changes are rolled back below.
create temporary table qa_route_eta_context (
  administrator_id uuid not null,
  payload jsonb not null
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
  insert into auth.users (id, email) values (v_admin_id, 'ticket3a2-admin@local.test');
  update public.profiles set role = 'administrator', is_active = true where id = v_admin_id;
  insert into public.suppliers (name) values ('Ticket 3A-2 QA supplier') returning id into v_supplier_id;
  insert into public.farms (supplier_id, name, zone) values (v_supplier_id, 'Ticket 3A-2 QA farm', 'QA') returning id into v_farm_id;
  insert into public.destinations (code, name) values ('DEST-3002', 'Ticket 3A-2 destination') returning id into v_destination_id;
  insert into public.origins (code, name) values ('ORG-3002', 'Ticket 3A-2 origin') returning id into v_origin_id;
  insert into public.products (code, name, description, weight_min_kg, weight_max_kg)
    values ('T3A2-PROD', 'Ticket 3A-2 product', 'QA product', 1, 3) returning id into v_product_id;
  insert into public.purchase_orders (dispatch_date, supplier_id, supplier_code_snapshot, supplier_name_snapshot, currency_code)
    select current_date + 30, id, code, name, 'PEN' from public.suppliers where id = v_supplier_id returning id into v_order_id;
  insert into public.purchase_order_items (
    purchase_order_id, product_id, product_code_snapshot, product_name_snapshot,
    configured_min_weight_snapshot, configured_max_weight_snapshot, crates, birds_per_crate,
    requested_min_weight, requested_max_weight, price_per_kg, display_order
  ) values (v_order_id, v_product_id, 'T3A2-PROD', 'Ticket 3A-2 product', 1, 3, 10, 1, 2, 2, 1, 1)
  returning id into v_item_id;
  insert into pg_temp.qa_route_eta_context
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

do $$
declare
  v_admin_id uuid;
  v_base jsonb;
  v_result jsonb;
  v_route_id uuid;
  v_replay_route_id uuid;
  v_t1 timestamptz := '2026-11-10 08:15:30+00';
  v_next_day timestamptz := '2026-11-11 08:15:30+00';
  v_detail jsonb;
  v_error text;
begin
  select administrator_id, payload into v_admin_id, v_base from pg_temp.qa_route_eta_context;
  perform set_config('request.jwt.claims', jsonb_build_object('sub', v_admin_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';

  -- C1 omitted; C2 JSON null; C3 same-day; C4 next-day.
  select public.create_route(v_base || jsonb_build_object('request_id', gen_random_uuid())) into v_result;
  v_route_id := (v_result #>> '{data,route,id}')::uuid;
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at is null and estimated_destination_arrival_driver_at is null and coalesce(estimated_destination_arrival_driver_at, estimated_destination_arrival_t1_at) is null from public.routes where id=v_route_id), 'C1 omitted ETA');
  select public.create_route(v_base || jsonb_build_object('request_id', gen_random_uuid(), 'estimated_destination_arrival_t1_at', null)) into v_result;
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at is null from public.routes where id=(v_result #>> '{data,route,id}')::uuid), 'C2 JSON null ETA');
  select public.create_route(v_base || jsonb_build_object('request_id', gen_random_uuid(), 'estimated_destination_arrival_t1_at', v_t1)) into v_result;
  v_route_id := (v_result #>> '{data,route,id}')::uuid;
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at=v_t1 and estimated_destination_arrival_driver_at is null and coalesce(estimated_destination_arrival_driver_at,estimated_destination_arrival_t1_at)=v_t1 from public.routes where id=v_route_id), 'C3 same-day ETA');
  select public.create_route(v_base || jsonb_build_object('request_id', gen_random_uuid(), 'estimated_destination_arrival_t1_at', v_next_day)) into v_result;
  perform pg_temp.qa_assert((select estimated_destination_arrival_t1_at=v_next_day from public.routes where id=(v_result #>> '{data,route,id}')::uuid), 'C4 next-day ETA');

  -- C5 read model; C6 replay; C7 ETA-only idempotency conflict; C8 invalid types; C9 driver stays null.
  select public.route_detail(jsonb_build_object('route_id', v_route_id)) into v_detail;
  perform pg_temp.qa_assert((v_detail #>> '{data,route,estimated_destination_arrival_t1_at}')::timestamptz=v_t1 and v_detail #> '{data,route,estimated_destination_arrival_driver_at}'='null'::jsonb and (v_detail #>> '{data,route,estimated_destination_arrival_effective_at}')::timestamptz=v_t1, 'C5 route_detail');
  select public.create_route(v_base || jsonb_build_object('request_id', '00000000-0000-0000-0000-000000003a26', 'estimated_destination_arrival_t1_at', v_t1)) into v_result;
  v_route_id := (v_result #>> '{data,route,id}')::uuid;
  select public.create_route(v_base || jsonb_build_object('request_id', '00000000-0000-0000-0000-000000003a26', 'estimated_destination_arrival_t1_at', v_t1)) into v_result;
  v_replay_route_id := (v_result #>> '{data,route,id}')::uuid;
  perform pg_temp.qa_assert(v_replay_route_id=v_route_id and (select count(*)=1 from public.routes where id=v_route_id), 'C6 idempotent replay');
  begin perform public.create_route(v_base || jsonb_build_object('request_id', '00000000-0000-0000-0000-000000003a26', 'estimated_destination_arrival_t1_at', v_next_day)); raise exception 'expected idempotency conflict'; exception when others then v_error:=sqlerrm; end;
  perform pg_temp.qa_assert(v_error like 'route.%' and v_error <> 'expected idempotency conflict', 'C7 ETA idempotency conflict');
  foreach v_error in array array['1','{}','[]'] loop
    begin perform public.create_route(v_base || jsonb_build_object('request_id', gen_random_uuid(), 'estimated_destination_arrival_t1_at', v_error::jsonb)); raise exception 'expected invalid payload'; exception when others then perform pg_temp.qa_assert(sqlerrm='route.invalid_payload', 'C8 invalid ETA type'); end;
  end loop;
  begin
    perform public.create_route(v_base || jsonb_build_object(
      'request_id', gen_random_uuid(),
      'estimated_destination_arrival_t1_at', '2026-10-01T18:30:00'
    ));
    raise exception 'expected invalid payload';
  exception when others then
    perform pg_temp.qa_assert(sqlerrm='route.invalid_payload', 'C8b ETA string without offset');
  end;
  begin
    perform public.create_route(v_base || jsonb_build_object(
      'request_id', gen_random_uuid(),
      'estimated_destination_arrival_t1_at', 'not-a-timestamp-05:00'
    ));
    raise exception 'expected invalid payload';
  exception when others then
    perform pg_temp.qa_assert(sqlerrm='route.invalid_payload', 'C8c invalid ETA timestamp cast');
  end;
  perform pg_temp.qa_assert((select estimated_destination_arrival_driver_at is null from public.routes where id=v_route_id), 'C9 driver ETA remains NULL');
  execute 'set local role postgres';
end;
$$;

select 'TICKET3A2_QA_PASS' as result;
rollback;
