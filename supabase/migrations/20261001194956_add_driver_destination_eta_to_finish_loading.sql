CREATE OR REPLACE FUNCTION public.finish_loading_and_depart(p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
  v_has_estimated_destination_arrival_driver_at boolean := false;
  v_estimated_destination_arrival_driver_at timestamptz;
  v_location_provided boolean := false;
  v_latitude numeric;
  v_longitude numeric;
  v_accuracy_m numeric;
  v_captured_at_text text;
  v_captured_at timestamptz;
  v_location_canonical jsonb;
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

  -- gross_weight_kg: optional (absence keeps the current, always-NULL-
  -- pre-completion value - preserves compatibility with a PWA action
  -- queued before this field existed). When present and not JSON null, it
  -- must be a positive number - never zero, negative or NaN.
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
    -- Explicit JSON null: an intentional "no value" - allowed since the
    -- column is nullable, distinct from the key being entirely absent.
    v_gross_weight_provided := true;
  end if;

  v_has_estimated_destination_arrival_driver_at := p_payload ? 'estimated_destination_arrival_driver_at';
  if v_has_estimated_destination_arrival_driver_at
     and p_payload -> 'estimated_destination_arrival_driver_at' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'estimated_destination_arrival_driver_at') <> 'string'
       or p_payload ->> 'estimated_destination_arrival_driver_at' !~ '(Z|[+-][0-9]{2}:[0-9]{2})$' then
      raise exception using errcode='P0001', message='route.invalid_payload';
    end if;
    begin
      v_estimated_destination_arrival_driver_at := (p_payload ->> 'estimated_destination_arrival_driver_at')::timestamptz;
    exception when others then
      raise exception using errcode='P0001', message='route.invalid_payload';
    end;
  end if;

  -- location is intentionally optional during this transition so legacy
  -- offline operations retain their historical canonical payload and hash.
  if p_payload ? 'location' then
    if pg_catalog.jsonb_typeof(p_payload -> 'location') is distinct from 'object'
       or pg_catalog.jsonb_typeof(p_payload -> 'location' -> 'latitude') is distinct from 'number'
       or pg_catalog.jsonb_typeof(p_payload -> 'location' -> 'longitude') is distinct from 'number'
       or pg_catalog.jsonb_typeof(p_payload -> 'location' -> 'accuracy_m') is distinct from 'number'
       or pg_catalog.jsonb_typeof(p_payload -> 'location' -> 'captured_at') is distinct from 'string'
       or pg_catalog.jsonb_typeof(p_payload -> 'location' -> 'source') is distinct from 'string'
       or (p_payload -> 'location' ->> 'source') is distinct from 'device_geolocation' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_captured_at_text := p_payload -> 'location' ->> 'captured_at';
    if v_captured_at_text !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}([.][0-9]{1,6})?(Z|[+-][0-9]{2}:[0-9]{2})$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    begin
      v_latitude := (p_payload -> 'location' ->> 'latitude')::numeric;
      v_longitude := (p_payload -> 'location' ->> 'longitude')::numeric;
      v_accuracy_m := (p_payload -> 'location' ->> 'accuracy_m')::numeric;
      v_captured_at := v_captured_at_text::timestamptz;
    exception when others then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end;
    if v_latitude::text in ('NaN', 'Infinity', '-Infinity')
       or v_longitude::text in ('NaN', 'Infinity', '-Infinity')
       or v_accuracy_m::text in ('NaN', 'Infinity', '-Infinity')
       or v_latitude < -90
       or v_latitude > 90
       or v_longitude < -180
       or v_longitude > 180
       or v_accuracy_m < 0 then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_location_canonical := pg_catalog.jsonb_build_object(
      'latitude', v_latitude,
      'longitude', v_longitude,
      'accuracy_m', v_accuracy_m,
      'captured_at', v_captured_at_text,
      'source', 'device_geolocation');
    v_location_provided := true;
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

  v_canonical := pg_catalog.jsonb_build_object(
    'route_id', v_route_id, 'expected_route_version', v_expected_route_version,
    'gross_weight_kg', case when v_gross_weight_provided then v_gross_weight_kg else null end,
    'lines', v_canonical_lines);
  if v_location_provided then
    v_canonical := v_canonical || pg_catalog.jsonb_build_object('location', v_location_canonical);
  end if;
  if v_has_estimated_destination_arrival_driver_at then
    v_canonical := v_canonical || pg_catalog.jsonb_build_object(
      'estimated_destination_arrival_driver_at', v_estimated_destination_arrival_driver_at);
  end if;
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

  v_now := clock_timestamp();
  update public.routes
     set status = 'completed',
         loading_completed_at = v_now,
         completed_at = v_now,
         completed_by = v_actor,
         gross_weight_kg = case when v_gross_weight_provided then v_gross_weight_kg else gross_weight_kg end,
         estimated_destination_arrival_driver_at = case when v_has_estimated_destination_arrival_driver_at then v_estimated_destination_arrival_driver_at else estimated_destination_arrival_driver_at end,
         version = v_route.version + 1
   where id = v_route_id
  returning * into v_route;

  perform public.insert_route_event(v_route.id, 'completed', v_from_status, 'completed', v_actor, v_now, v_route.version,
    pg_catalog.jsonb_build_object('actual_crates_total', v_actual_crates_total)
    || case when v_location_provided then pg_catalog.jsonb_build_object('location', v_location_canonical) else '{}'::jsonb end
    || pg_catalog.jsonb_build_object(
      'estimated_destination_arrival_t1_at', v_route.estimated_destination_arrival_t1_at,
      'estimated_destination_arrival_driver_at', v_route.estimated_destination_arrival_driver_at,
      'estimated_destination_arrival_effective_at', coalesce(
        v_route.estimated_destination_arrival_driver_at,
        v_route.estimated_destination_arrival_t1_at
      )
    ));

  -- Same rule complete_route used to apply: notify routes.created_by only if
  -- that profile still exists, is active, and is t1_programmer/administrator.
  -- The completing Driver is never notified of their own completion.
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
      'route', pg_catalog.jsonb_build_object('id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version)),
    'warnings', '[]'::jsonb);
  return public.route_complete_operation_request(v_request_id, v_actor, 'finish_loading_and_depart', v_payload_hash, v_result, v_route.id);
end;
$function$

