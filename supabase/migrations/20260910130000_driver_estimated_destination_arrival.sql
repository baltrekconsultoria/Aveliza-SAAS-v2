-- =============================================================================
-- Migration: driver_estimated_destination_arrival
--
-- SAAS-2A. The Driver may declare an estimated destination-arrival instant
-- while registering the load. This is an operational estimate, not an
-- administrator-planned ETA, a legacy distance/minutes value, an actual
-- arrival timestamp, or a lifecycle transition.
--
-- The JSON key remains optional in this first rollout so an installed older
-- Driver PWA (including its already queued operations) keeps working. Once
-- SAAS-2B is deployed, the Driver UI will require it before calling this RPC.
-- Do not compare ETA to server receipt time: an offline PWA replays its
-- unchanged payload later, and the current protocol has no trustworthy
-- Driver-confirmation timestamp.
-- =============================================================================

begin;

alter table public.routes
  add column driver_estimated_destination_arrival_at timestamptz null;

comment on column public.routes.driver_estimated_destination_arrival_at is
  'Estimated destination-arrival instant declared by the Driver when registering/finalizing the farm load. Nullable for historical Routes and the backward-compatible SAAS-2A rollout; it is not an administrator ETA, legacy distance/minutes estimate, departed_farm_at, arrived_destination_at, or completed_at.';

create or replace function public.finish_loading_and_depart(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_driver_id uuid;
  v_request_id uuid;
  v_route_id uuid;
  v_expected_route_version integer;
  v_lines jsonb;
  v_line jsonb;
  v_item_id uuid;
  v_actual_crates integer;
  v_actual_weight numeric(8,3);
  v_gross_weight_kg numeric(10,3);
  v_gross_weight_provided boolean := false;
  v_driver_estimated_destination_arrival_at timestamptz;
  v_driver_estimated_destination_arrival_provided boolean := false;
  v_seen_items uuid[] := '{}'::uuid[];
  v_canonical_lines jsonb := '[]'::jsonb;
  v_canonical jsonb;
  v_payload_hash text;
  v_route_driver_id uuid;
  v_route_purchase_order_id uuid;
  v_order public.purchase_orders%rowtype;
  v_route public.routes%rowtype;
  v_from_status text;
  v_existing_route_line public.route_lines%rowtype;
  v_line_count integer;
  v_reservation text;
  v_replay jsonb;
  v_constraint_name text;
  v_now timestamptz;
  v_actual_crates_total bigint := 0;
  v_result jsonb;
  v_creator public.profiles%rowtype;
begin
  if v_actor is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user() or public.current_user_role() <> 'driver'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  select d.id into v_driver_id from public.drivers d where d.profile_id = v_actor;
  if v_driver_id is null then
    raise exception using errcode = 'P0001', message = 'driver.profile_not_linked';
  end if;

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'request_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'request_id') <> 'string'
     or p_payload ->> 'request_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_id') <> 'string'
     or p_payload ->> 'route_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'expected_route_version'
     or pg_catalog.jsonb_typeof(p_payload -> 'expected_route_version') <> 'number'
     or p_payload ->> 'expected_route_version' !~ '^[1-9][0-9]*$'
     or pg_catalog.char_length(p_payload ->> 'expected_route_version') > 10 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'lines'
     or pg_catalog.jsonb_typeof(p_payload -> 'lines') <> 'array'
     or pg_catalog.jsonb_array_length(p_payload -> 'lines') = 0 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  begin v_request_id := (p_payload ->> 'request_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_route_id := (p_payload ->> 'route_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_expected_route_version := (p_payload ->> 'expected_route_version')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;

  if p_payload ? 'gross_weight_kg' and p_payload -> 'gross_weight_kg' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'gross_weight_kg') <> 'number' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    begin
      v_gross_weight_kg := (p_payload ->> 'gross_weight_kg')::numeric(10,3);
    exception when others then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end;
    if v_gross_weight_kg <= 0 then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_gross_weight_provided := true;
  elsif p_payload ? 'gross_weight_kg' then
    v_gross_weight_provided := true;
  end if;

  -- Optional only for SAAS-2A rollout compatibility. When supplied, require
  -- RFC 3339 with UTC Z or a numeric offset; no named/client timezone is
  -- prescribed. Parsing then canonicalizes the actual timestamptz instant.
  if p_payload ? 'driver_estimated_destination_arrival_at' then
    if pg_catalog.jsonb_typeof(p_payload -> 'driver_estimated_destination_arrival_at') <> 'string'
       or p_payload ->> 'driver_estimated_destination_arrival_at' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}(:[0-9]{2}(\.[0-9]{1,6})?)?(Z|[+-][0-9]{2}:[0-9]{2})$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    begin
      v_driver_estimated_destination_arrival_at := (p_payload ->> 'driver_estimated_destination_arrival_at')::timestamptz;
    exception when others then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end;
    v_driver_estimated_destination_arrival_provided := true;
  end if;

  v_lines := p_payload -> 'lines';
  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_lines) x(value) loop
    if pg_catalog.jsonb_typeof(v_line) <> 'object'
       or pg_catalog.jsonb_typeof(v_line -> 'purchase_order_item_id') <> 'string'
       or v_line ->> 'purchase_order_item_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
       or pg_catalog.jsonb_typeof(v_line -> 'actual_crates') <> 'number'
       or v_line ->> 'actual_crates' !~ '^(0|[1-9][0-9]*)$' then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    begin
      v_actual_crates := (v_line ->> 'actual_crates')::integer;
    exception when others then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end;
    if v_item_id = any(v_seen_items) then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;
    v_actual_weight := null;
    if v_line ? 'actual_average_weight_kg' and v_line -> 'actual_average_weight_kg' <> 'null'::jsonb then
      if pg_catalog.jsonb_typeof(v_line -> 'actual_average_weight_kg') <> 'number' then
        raise exception using errcode = 'P0001', message = 'route.line_mismatch';
      end if;
      begin
        v_actual_weight := (v_line ->> 'actual_average_weight_kg')::numeric(8,3);
      exception when others then
        raise exception using errcode = 'P0001', message = 'route.line_mismatch';
      end;
      if v_actual_weight < 0 then
        raise exception using errcode = 'P0001', message = 'route.line_mismatch';
      end if;
    end if;
    v_canonical_lines := v_canonical_lines || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'purchase_order_item_id', v_item_id, 'actual_crates', v_actual_crates, 'actual_average_weight_kg', v_actual_weight));
    v_seen_items := pg_catalog.array_append(v_seen_items, v_item_id);
  end loop;
  select coalesce(pg_catalog.jsonb_agg(x.value order by (x.value ->> 'purchase_order_item_id')::uuid), '[]'::jsonb) into v_canonical_lines
    from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value);

  -- Preserve the exact legacy canonical shape when the new key is absent;
  -- that also preserves replays of request_ids completed before SAAS-2A.
  v_canonical := pg_catalog.jsonb_build_object(
    'route_id', v_route_id, 'expected_route_version', v_expected_route_version,
    'gross_weight_kg', case when v_gross_weight_provided then v_gross_weight_kg else null end,
    'lines', v_canonical_lines)
    || case when v_driver_estimated_destination_arrival_provided then
      pg_catalog.jsonb_build_object('driver_estimated_destination_arrival_at', v_driver_estimated_destination_arrival_at)
    else '{}'::jsonb end;
  v_payload_hash := public.route_hash_canonical_payload(v_canonical);

  select r.driver_id, r.purchase_order_id into v_route_driver_id, v_route_purchase_order_id
    from public.routes r where r.id = v_route_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;
  if v_route_driver_id is distinct from v_driver_id then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  select * into v_order from public.purchase_orders where id = v_route_purchase_order_id for no key update;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;
  select * into v_route from public.routes where id = v_route_id for no key update;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  begin
    select reservation_state, result_payload into v_reservation, v_replay
    from public.route_reserve_operation_request(v_request_id, v_actor, 'finish_loading_and_depart', v_route_purchase_order_id, v_route_id, v_payload_hash);
  exception when foreign_key_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'route_operation_requests_route_id_fkey' then
      raise exception using errcode='P0001', message='route.not_found';
    end if;
    raise;
  end;
  if v_reservation = 'replay' then return v_replay; end if;
  if v_reservation = 'pending' then raise exception using errcode='P0001', message='route.internal_request_reservation'; end if;

  if v_route.status = 'annulled' then
    raise exception using errcode = 'P0001', message = 'route.already_annulled';
  end if;
  if v_route.status not in ('scheduled', 'moving', 'at_farm', 'loading') then
    raise exception using errcode = 'P0001', message = 'route.invalid_transition';
  end if;
  if v_route.version <> v_expected_route_version then
    raise exception using errcode = 'P0001', message = 'route.version_conflict';
  end if;

  select count(*) into v_line_count from public.route_lines where route_id = v_route_id;
  if pg_catalog.array_length(v_seen_items, 1) is distinct from v_line_count then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;

  v_from_status := v_route.status;

  perform 1 from public.route_lines where route_id = v_route_id order by id for update;

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    v_actual_crates := (v_line ->> 'actual_crates')::integer;
    v_actual_weight := case when v_line -> 'actual_average_weight_kg' = 'null'::jsonb then null else (v_line ->> 'actual_average_weight_kg')::numeric(8,3) end;

    select * into v_existing_route_line from public.route_lines where route_id = v_route_id and purchase_order_item_id = v_item_id;
    if not found then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;

    update public.route_lines
       set actual_crates = v_actual_crates,
           actual_average_weight_kg = v_actual_weight
     where id = v_existing_route_line.id;

    v_actual_crates_total := v_actual_crates_total + v_actual_crates::bigint;
  end loop;

  -- This is the server persistence/event instant, not necessarily the Driver
  -- confirmation instant when an offline payload is replayed. The current
  -- protocol has no trustworthy client confirmation time for a comparison.
  v_now := clock_timestamp();

  update public.routes
     set status = 'completed',
         loading_completed_at = v_now,
         completed_at = v_now,
         completed_by = v_actor,
         gross_weight_kg = case when v_gross_weight_provided then v_gross_weight_kg else gross_weight_kg end,
         driver_estimated_destination_arrival_at = case when v_driver_estimated_destination_arrival_provided then v_driver_estimated_destination_arrival_at else driver_estimated_destination_arrival_at end,
         version = v_route.version + 1
   where id = v_route_id
  returning * into v_route;

  perform public.insert_route_event(v_route.id, 'completed', v_from_status, 'completed', v_actor, v_now, v_route.version,
    pg_catalog.jsonb_build_object(
      'actual_crates_total', v_actual_crates_total,
      'driver_estimated_destination_arrival_at', v_route.driver_estimated_destination_arrival_at));

  if v_route.created_by is not null then
    select * into v_creator from public.profiles where id = v_route.created_by;
    if found and v_creator.is_active and v_creator.role in ('t1_programmer'::public.app_role, 'administrator'::public.app_role) then
      perform public.route_create_notification(
        v_creator.id, 'route_completed',
        'Ruta ' || v_route.code || ' completada',
        'El Chofer finalizó la Ruta ' || v_route.code || '. Revisa el resultado del traslado.',
        v_route.id,
        pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code, 'completed_by', v_actor),
        v_actor);
    end if;
  end if;

  perform public.recompute_purchase_order_operational_status(v_route.purchase_order_id);

  v_result := pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'route', pg_catalog.jsonb_build_object(
        'id', v_route.id,
        'code', v_route.code,
        'status', v_route.status,
        'version', v_route.version,
        'driver_estimated_destination_arrival_at', v_route.driver_estimated_destination_arrival_at)),
    'warnings', '[]'::jsonb);
  return public.route_complete_operation_request(v_request_id, v_actor, 'finish_loading_and_depart', v_payload_hash, v_result, v_route.id);
end;
$$;

comment on function public.finish_loading_and_depart(jsonb) is
  'Driver-only: scheduled|moving|at_farm|loading -> completed, atomically. Requires exactly one actual_crates (and optional legacy actual_average_weight_kg) entry per existing route_line, keyed by purchase_order_item_id. Accepts optional gross_weight_kg (> 0 when provided) and, during SAAS-2A rollout compatibility, an optional driver_estimated_destination_arrival_at RFC 3339 timestamp with UTC Z or numeric offset. ETA is persisted as timestamptz, included in the canonical idempotency payload and completed event, and returned in the route summary. It is intentionally not compared to server receipt time because offline replay has no trustworthy confirmation-time signal in the current protocol; SAAS-2B UI validates ETA against the Driver confirmation time. If absent, the legacy canonical payload is preserved so older callers and already-completed request_id replays continue to work. This ETA is not a lifecycle timestamp and no intermediate lifecycle timestamp is fabricated.';

commit;
