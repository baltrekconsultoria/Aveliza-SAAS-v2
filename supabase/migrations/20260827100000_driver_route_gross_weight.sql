-- =============================================================================
-- Migration: driver_route_gross_weight
--
-- Replaces per-line "Peso promedio real (kg)" (route_lines.
-- actual_average_weight_kg) as the value the Driver registers when
-- confirming a load, with a single "Peso Bruto (kg)" per Route/load -
-- routes.gross_weight_kg. Rationale: Peso Bruto is the total weight of the
-- loaded truck per the guía, a property of the load/operation, never of an
-- individual product line.
--
-- route_lines.actual_average_weight_kg is NOT dropped and NOT backfilled:
-- it stays exactly as-is, nullable, legacy - every historical Route that
-- already has real values there keeps them forever, and
-- tg_route_lines_integrity_audit / finish_loading_and_depart /
-- update_completed_route_actuals keep accepting it verbatim per line
-- (never populated by the new Driver UI going forward, which always sends
-- null there instead) - see each function's own comment below for why this
-- is safe for already-queued offline PWA actions.
--
-- 1. public.routes.gross_weight_kg: new nullable numeric(10,3) column,
--    CHECK (gross_weight_kg is null or gross_weight_kg > 0). Nullable for
--    every historical Route (predates this field) and for a Route not yet
--    loaded; never a fabricated default.
-- 2. finish_loading_and_depart(jsonb): accepts an additional optional
--    `gross_weight_kg` payload key (top-level, not per line). When the key
--    is present and not JSON null, it must be a number > 0 (route.
--    invalid_payload otherwise) and is stored into routes.gross_weight_kg;
--    when the key is absent, gross_weight_kg is left at its current value
--    (always NULL pre-completion, so this only matters for compatibility -
--    an offline PWA action queued before this migration existed and
--    replayed after deploy still succeeds, simply recording no Peso Bruto,
--    exactly like it would have before this feature existed). Every other
--    line is unchanged from 20260819130000_driver_direct_load_registration
--    .sql (the currently-active definition).
-- 3. update_completed_route_actuals(jsonb): same optional `gross_weight_kg`
--    contract, same presence-based semantics - but here "absent" means
--    "leave the Route's current gross_weight_kg untouched" (a real prior
--    value is preserved, not wiped, by an old-shaped replayed payload or by
--    a correction that only touches lines). Every other line is unchanged
--    from 20260819110000_driver_route_completion_simplification.sql (the
--    currently-active, and to date only, definition of this function).
-- 4. driver_route_detail(jsonb): now also returns gross_weight_kg so the
--    Driver's UI can display/prefill an already-registered value (e.g. when
--    opening "Editar datos reales" on a completed Route). Every other line
--    unchanged from 20260824200000_remove_legacy_route_eta_distance.sql.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. public.routes.gross_weight_kg
-- -----------------------------------------------------------------------------
alter table public.routes
  add column gross_weight_kg numeric(10,3) null;

alter table public.routes
  add constraint routes_gross_weight_kg_check
    check (gross_weight_kg is null or gross_weight_kg > 0);

comment on column public.routes.gross_weight_kg is
  'Peso bruto: total weight of the loaded truck per the guía, registered once per Route by finish_loading_and_depart/update_completed_route_actuals. NULL until the Driver registers a load, and for every historical Route that predates this field. Never per product line - see route_lines.actual_average_weight_kg (legacy, unrelated) for the retired per-line field this replaces in the Driver UI.';

-- -----------------------------------------------------------------------------
-- 2. finish_loading_and_depart(jsonb): + optional top-level gross_weight_kg.
-- -----------------------------------------------------------------------------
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
         version = v_route.version + 1
   where id = v_route_id
  returning * into v_route;

  perform public.insert_route_event(v_route.id, 'completed', v_from_status, 'completed', v_actor, v_now, v_route.version,
    pg_catalog.jsonb_build_object('actual_crates_total', v_actual_crates_total));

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
$$;

comment on function public.finish_loading_and_depart(jsonb) is
  'Driver-only: scheduled|moving|at_farm|loading -> completed, atomically. Requires exactly one actual_crates (and optional legacy actual_average_weight_kg, no longer sent by the current Driver UI) entry per existing route_line, keyed by purchase_order_item_id. Accepts an optional top-level gross_weight_kg (Peso Bruto, > 0 when provided) - the Route-level total loaded weight per the guía; absent means leave the current value (always NULL pre-completion) unchanged, for compatibility with an offline action queued before this field existed. No other financial fields accepted or returned. Only the timestamps the Driver actually produced are ever set - intermediate lifecycle timestamps are left NULL when skipped, never fabricated. Notifies routes.created_by (if active and t1_programmer/administrator) via route_completed; never notifies the completing Driver.';

-- -----------------------------------------------------------------------------
-- 3. update_completed_route_actuals(jsonb): + optional top-level
--    gross_weight_kg, "absent means unchanged" semantics.
-- -----------------------------------------------------------------------------
create or replace function public.update_completed_route_actuals(p_payload jsonb)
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
  v_seen_items uuid[] := '{}'::uuid[];
  v_canonical_lines jsonb := '[]'::jsonb;
  v_canonical jsonb;
  v_payload_hash text;
  v_route_driver_id uuid;
  v_route_purchase_order_id uuid;
  v_order public.purchase_orders%rowtype;
  v_route public.routes%rowtype;
  v_existing_route_line public.route_lines%rowtype;
  v_line_count integer;
  v_reservation text;
  v_replay jsonb;
  v_constraint_name text;
  v_now timestamptz;
  v_actual_crates_total bigint := 0;
  v_any_change boolean := false;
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

  -- gross_weight_kg: optional. Absent means "leave the Route's current
  -- value untouched" - correctly preserves a real prior value both for a
  -- correction that only targets lines and for an offline action queued
  -- before this field existed. When present and not JSON null, must be a
  -- positive number.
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
    -- Explicit JSON null: an intentional "clear it" - allowed since the
    -- column is nullable, distinct from the key being entirely absent.
    v_gross_weight_provided := true;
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
    from public.route_reserve_operation_request(v_request_id, v_actor, 'update_completed_route_actuals', v_route_purchase_order_id, v_route_id, v_payload_hash);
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
  if v_route.status <> 'completed' then
    raise exception using errcode = 'P0001', message = 'route.invalid_transition';
  end if;
  if v_route.version <> v_expected_route_version then
    raise exception using errcode = 'P0001', message = 'route.version_conflict';
  end if;

  select count(*) into v_line_count from public.route_lines where route_id = v_route_id;
  if pg_catalog.array_length(v_seen_items, 1) is distinct from v_line_count then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;

  perform 1 from public.route_lines where route_id = v_route_id order by id for update;

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    v_actual_crates := (v_line ->> 'actual_crates')::integer;
    v_actual_weight := case when v_line -> 'actual_average_weight_kg' = 'null'::jsonb then null else (v_line ->> 'actual_average_weight_kg')::numeric(8,3) end;

    select * into v_existing_route_line from public.route_lines where route_id = v_route_id and purchase_order_item_id = v_item_id;
    if not found then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;

    if v_existing_route_line.actual_crates is distinct from v_actual_crates
       or v_existing_route_line.actual_average_weight_kg is distinct from v_actual_weight then
      v_any_change := true;
    end if;

    update public.route_lines
       set actual_crates = v_actual_crates,
           actual_average_weight_kg = v_actual_weight
     where id = v_existing_route_line.id;

    v_actual_crates_total := v_actual_crates_total + v_actual_crates::bigint;
  end loop;

  if v_gross_weight_provided and v_route.gross_weight_kg is distinct from v_gross_weight_kg then
    v_any_change := true;
  end if;

  v_now := clock_timestamp();

  if v_any_change then
    update public.routes
       set gross_weight_kg = case when v_gross_weight_provided then v_gross_weight_kg else gross_weight_kg end,
           version = v_route.version + 1
     where id = v_route_id
    returning * into v_route;

    perform public.insert_route_event(v_route.id, 'actual_load_values_updated', 'completed', 'completed', v_actor, v_now, v_route.version,
      pg_catalog.jsonb_build_object('actual_crates_total', v_actual_crates_total));

    if v_route.created_by is not null then
      select * into v_creator from public.profiles where id = v_route.created_by;
      if found and v_creator.is_active and v_creator.role in ('t1_programmer'::public.app_role, 'administrator'::public.app_role) then
        perform public.route_create_notification(
          v_creator.id, 'route_actuals_updated',
          'Datos reales actualizados · Ruta ' || v_route.code,
          'El Chofer actualizó los datos reales de la Ruta ' || v_route.code || '.',
          v_route.id,
          pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code, 'updated_by', v_actor),
          v_actor);
      end if;
    end if;

    perform public.recompute_purchase_order_operational_status(v_route.purchase_order_id);
  end if;

  v_result := pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'route', pg_catalog.jsonb_build_object('id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version)),
    'warnings', '[]'::jsonb);
  return public.route_complete_operation_request(v_request_id, v_actor, 'update_completed_route_actuals', v_payload_hash, v_result, v_route.id);
end;
$$;

comment on function public.update_completed_route_actuals(jsonb) is
  'Driver-only correction of actual_crates (and legacy per-line actual_average_weight_kg, no longer sent by the current Driver UI) plus gross_weight_kg (Peso Bruto) on a Route that is already completed. Never reopens the lifecycle - status, completed_at and every other lifecycle timestamp stay exactly as they are. gross_weight_kg is optional in the payload: absent means the Route''s current value is left untouched (never wiped by a lines-only correction or by an offline action queued before this field existed); present and not JSON null must be a positive number. A no-op call (nothing actually changed) still succeeds but does not bump version, write a route_event, or notify.';

-- -----------------------------------------------------------------------------
-- 4. driver_route_detail(jsonb): + gross_weight_kg in the response.
-- -----------------------------------------------------------------------------
create or replace function public.driver_route_detail(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_driver_id uuid;
  v_route_id uuid;
  v_route public.routes%rowtype;
  v_assigned_crates_total bigint;
  v_lines jsonb;
  v_route_json jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() <> 'driver'::public.app_role then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_id') <> 'string'
     or p_payload ->> 'route_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_route_id := (p_payload ->> 'route_id')::uuid;

  select d.id into v_driver_id from public.drivers d where d.profile_id = auth.uid();
  if v_driver_id is null then
    raise exception using errcode = 'P0001', message = 'driver.profile_not_linked';
  end if;

  select * into v_route from public.routes where id = v_route_id;
  if not found or v_route.driver_id is distinct from v_driver_id then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  select coalesce(pg_catalog.sum(rl.assigned_crates), 0) into v_assigned_crates_total
    from public.route_lines rl where rl.route_id = v_route_id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', l.id, 'purchase_order_item_id', l.purchase_order_item_id,
      'product_code', l.product_code_snapshot, 'product_name', l.product_name_snapshot,
      'assigned_crates', l.assigned_crates, 'actual_crates', l.actual_crates,
      'birds_per_crate', l.birds_per_crate_snapshot,
      'planned_average_weight_kg', l.planned_average_weight_kg, 'actual_average_weight_kg', l.actual_average_weight_kg,
      'observations', l.observations, 'display_order', l.display_order
    ) order by l.display_order asc, l.id asc), '[]'::jsonb) into v_lines
    from public.route_lines l where l.route_id = v_route_id;

  v_route_json :=
    pg_catalog.jsonb_build_object(
      'id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version,
      'route_date', v_route.route_date, 'departure_order', v_route.departure_order,
      'origin', v_route.origin, 'destination', v_route.destination_snapshot,
      'supplier_name', v_route.supplier_name_snapshot,
      'farm_id', v_route.farm_id,
      'farm_name', v_route.farm_name_snapshot, 'farm_zone', v_route.farm_zone_snapshot,
      'driver_name', v_route.driver_name_snapshot
    )
    || pg_catalog.jsonb_build_object(
      'fleet_unit_code', v_route.fleet_unit_code_snapshot, 'fleet_unit_plate', v_route.fleet_unit_plate_snapshot,
      'trailer_code', v_route.trailer_code_snapshot, 'trailer_plate', v_route.trailer_plate_snapshot,
      'assigned_crates_total', v_assigned_crates_total,
      'effective_capacity_crates', v_route.effective_capacity_crates_snapshot,
      'effective_max_payload_kg', v_route.effective_max_payload_kg_snapshot,
      'planned_load_weight_kg', v_route.planned_load_weight_kg_snapshot,
      'gross_weight_kg', v_route.gross_weight_kg,
      'observations', v_route.observations
    )
    || pg_catalog.jsonb_build_object(
      'departed_origin_at', v_route.departed_origin_at,
      'arrived_farm_at', v_route.arrived_farm_at,
      'loading_started_at', v_route.loading_started_at,
      'loading_completed_at', v_route.loading_completed_at,
      'departed_farm_at', v_route.departed_farm_at,
      'arrived_destination_at', v_route.arrived_destination_at,
      'completed_at', v_route.completed_at,
      'cancelled_at', v_route.cancelled_at, 'cancel_reason', v_route.cancel_reason,
      'annulled_at', v_route.annulled_at, 'annul_reason', v_route.annul_reason
    )
    || pg_catalog.jsonb_build_object(
      'lines', v_lines,
      'farm_reference', public.farm_reference_summary(v_route.farm_id, true)
    );

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object('route', v_route_json),
    'warnings', '[]'::jsonb);
end;
$$;

comment on function public.driver_route_detail(jsonb) is
  'Driver-only read of a single Route they are assigned to: header, all route_lines, and the farm''s Driver-facing reference (notes + media). gross_weight_kg (Peso Bruto, nullable) is the Route-level registered load weight - NULL until finish_loading_and_depart records it, or for a historical Route that predates this field. estimated_to_farm_minutes/estimated_to_destination_minutes/distance_km are retired manual fields, no longer returned.';

commit;
