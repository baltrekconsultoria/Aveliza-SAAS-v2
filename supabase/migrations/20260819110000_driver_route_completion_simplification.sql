-- =============================================================================
-- Migration: driver_route_completion_simplification
--
-- Checkpoint DRIVER ROUTE LIFECYCLE SIMPLIFICATION.
--
-- New Driver flow: PROGRAMADA -> INICIAR RUTA -> EN RUTA A GRANJA ->
-- LLEGUE A GRANJA -> EN GRANJA -> FINALIZAR CARGA -> COMPLETADA. The
-- "INICIAR CARGA" (start_loading) and "FINALIZAR RUTA" (complete_route)
-- steps are removed from the Driver's operational flow: finish_loading_and_
-- depart, called directly from 'at_farm', now records actuals AND
-- completes the Route atomically. start_loading/complete_route are left
-- fully intact (not dropped) so any Route already mid-flight under the old
-- lifecycle before this migration (sitting in 'loading', or in
-- 'moving' with departed_farm_at set) can still be finished through its
-- existing path - this migration only changes what NEW finalize calls do.
--
-- Also adds update_completed_route_actuals: Driver-only correction of
-- actual_crates/actual_average_weight_kg on an already-completed Route's
-- own lines, without ever reopening its lifecycle (status/completed_at
-- never change).
--
-- 1. route_state_shape_is_valid: widen the 'completed' shape to also
--    accept loading_started_at/departed_farm_at/arrived_destination_at all
--    NULL (the new flow never fabricates those timestamps - section 6).
--    The historical full-lifecycle shape remains valid unchanged, so every
--    Route completed before this migration keeps validating exactly as
--    before.
-- 2. tg_route_lines_integrity_audit: the existing 'loading' branch (which
--    already allows actual_crates/actual_average_weight_kg to change while
--    assigned_crates/planned_average_weight_kg/price_category/display_order
--    stay fixed) is widened to also apply to 'at_farm' (finish_loading_and_
--    depart now writes lines while the Route is still 'at_farm', before
--    promoting it to 'completed' in the same statement) and to 'completed'
--    (update_completed_route_actuals writes lines while the Route stays
--    'completed' - every other route_lines column remains immutable there).
-- 3. route_events_type_check / notifications_type_check: additive widening
--    for 'actual_load_values_updated' (route_events) and
--    'route_actuals_updated' (notifications) - the correction trail
--    (section 11/12). No existing value removed.
-- 4. finish_loading_and_depart: CREATE OR REPLACE. Accepts 'at_farm' or
--    'loading' as the starting status (was 'loading' only). Writes the real
--    collection exactly as before, then instead of moving to
--    'moving'(to_destination) it goes straight to 'completed':
--    loading_completed_at = completed_at = now(), completed_by = actor;
--    departed_farm_at/departed_farm_by/arrived_destination_at are left
--    untouched (NULL for a Route that started this call at 'at_farm';
--    whatever they already were - always NULL too - for one that started
--    at 'loading'). Emits a single 'completed' route_event (no redundant
--    loading_finished_and_departed event - section 5) and now performs the
--    T1/Admin completion notification itself (moved from complete_route,
--    which the new flow never calls).
-- 5. update_completed_route_actuals: new RPC, same idempotency/locking
--    conventions as every other Driver transition RPC. Only proceeds past
--    validation when status = 'completed'; only ever touches route_lines.
--    actual_crates/actual_average_weight_kg. Bumps routes.version (so a
--    second concurrent edit gets a normal version_conflict) but never
--    status/completed_at/lifecycle timestamps. Emits
--    'actual_load_values_updated' and notifies T1/Admin only when a value
--    genuinely changed - a no-op resubmission (all values identical) is a
--    silent, cheap no-op with no new event/notification/version bump.
-- 6. purchase_order_operational_detail: the effective-coverage CTE keyed
--    "confirmed" (actual_crates counts, not just assigned_crates) off
--    departed_farm_at IS NOT NULL - a condition the new flow never sets, so
--    a Route completed through it would silently keep contributing its
--    *planned* crates to coverage forever instead of its real ones
--    (section 22/23's explicit requirement). Re-keyed off
--    loading_completed_at IS NOT NULL instead: that column is set by
--    finish_loading_and_depart in BOTH the historical and the new flow, and
--    always fires no later than departed_farm_at ever did, so every
--    historical Route's coverage numbers are unchanged - only new-flow
--    Routes are affected (fixed).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 0. route_operation_requests: additive operation label for the new
-- idempotent RPC (finish_loading_and_depart's own label is already allowed
-- and unchanged).
-- -----------------------------------------------------------------------------
alter table public.route_operation_requests drop constraint route_operation_requests_operation_check;
alter table public.route_operation_requests add constraint route_operation_requests_operation_check
  check (operation in ('create',
'update',
'cancel',
'annul',
'start',
'arrive_at_farm',
'start_loading',
'finish_loading_and_depart',
'complete',
'update_completed_route_actuals'));

-- -----------------------------------------------------------------------------
-- 3a. route_events: additive event type for the post-completion correction
-- trail.
-- -----------------------------------------------------------------------------
alter table public.route_events drop constraint route_events_type_check;
alter table public.route_events add constraint route_events_type_check
  check (event_type in ('created',
'updated',
'started',
'arrived_at_farm',
'loading_started',
'loading_finished_and_departed',
'completed',
'cancelled',
'annulled',
'actual_load_values_updated'));

-- -----------------------------------------------------------------------------
-- 3b. notifications: additive type for the T1 correction notice.
-- -----------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('route_updated', 'route_assigned', 'route_unassigned', 'route_completed', 'route_actuals_updated'));

-- -----------------------------------------------------------------------------
-- 1. route_state_shape_is_valid: widen the 'completed' branch only. Every
-- other branch/line is byte-for-byte identical to
-- 20260805201711_routes_cloud_foundation.sql.
-- -----------------------------------------------------------------------------
create or replace function public.route_state_shape_is_valid(p_route public.routes)
returns boolean language plpgsql stable security invoker set search_path='' as $$
begin
  if (p_route.departed_origin_at is null) <> (p_route.started_by is null)
    or (p_route.arrived_farm_at is null) <> (p_route.arrived_farm_by is null)
    or (p_route.loading_started_at is null) <> (p_route.loading_started_by is null)
    or (p_route.departed_farm_at is null) <> (p_route.departed_farm_by is null)
    or (p_route.completed_at is null) <> (p_route.completed_by is null)
    or (p_route.cancelled_at is null) <> (p_route.cancelled_by is null)
    or (p_route.annulled_at is null) <> (p_route.annulled_by is null) then return false;
end if;
  if (p_route.arrived_farm_at is not null and p_route.departed_origin_at > p_route.arrived_farm_at)
    or (p_route.loading_started_at is not null and p_route.arrived_farm_at > p_route.loading_started_at)
    or (p_route.loading_completed_at is not null and p_route.loading_started_at > p_route.loading_completed_at)
    or (p_route.departed_farm_at is not null and p_route.loading_completed_at > p_route.departed_farm_at)
    or (p_route.arrived_destination_at is not null and p_route.departed_farm_at > p_route.arrived_destination_at)
    or (p_route.completed_at is not null and p_route.arrived_destination_at <> p_route.completed_at) then return false;
end if;
  if p_route.status='scheduled' then return p_route.departed_origin_at is null and p_route.arrived_farm_at is null and p_route.loading_started_at is null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='moving' and p_route.departed_farm_at is null then return p_route.departed_origin_at is not null and p_route.arrived_farm_at is null and p_route.loading_started_at is null and p_route.loading_completed_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='at_farm' then return p_route.departed_origin_at is not null and p_route.arrived_farm_at is not null and p_route.loading_started_at is null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='loading' then return p_route.departed_origin_at is not null and p_route.arrived_farm_at is not null and p_route.loading_started_at is not null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='moving' then return p_route.departed_origin_at is not null and p_route.arrived_farm_at is not null and p_route.loading_started_at is not null and p_route.loading_completed_at is not null and p_route.departed_farm_at is not null and p_route.arrived_destination_at is null and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='completed' then
    return (
      -- Historical full-lifecycle shape (started/arrived/loaded/departed/arrived-at-destination, in order).
      p_route.departed_origin_at is not null and p_route.arrived_farm_at is not null
      and p_route.loading_started_at is not null and p_route.loading_completed_at is not null
      and p_route.departed_farm_at is not null and p_route.arrived_destination_at is not null
      and p_route.completed_at = p_route.arrived_destination_at
      and p_route.cancelled_at is null and p_route.annulled_at is null
    ) or (
      -- New simplified shape: at_farm/loading -> completed in one step, no
      -- departed_farm_at/arrived_destination_at ever fabricated.
      -- loading_started_at is left unconstrained either way so a Route that
      -- was already sitting in 'loading' (loading_started_at set) before
      -- this migration can still be completed this way too.
      p_route.departed_origin_at is not null and p_route.arrived_farm_at is not null
      and p_route.loading_completed_at is not null
      and p_route.departed_farm_at is null and p_route.arrived_destination_at is null
      and p_route.completed_at is not null
      and p_route.cancelled_at is null and p_route.annulled_at is null
    );
end if;
  if p_route.status='cancelled' then return p_route.departed_origin_at is null and p_route.arrived_farm_at is null and p_route.loading_started_at is null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is not null and p_route.annulled_at is null;
end if;
  if p_route.status='annulled' then return p_route.departed_origin_at is not null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.completed_at is null and p_route.cancelled_at is null and p_route.annulled_at is not null and (p_route.loading_started_at is null or p_route.arrived_farm_at is not null);
end if;
  return false;
end $$;

-- -----------------------------------------------------------------------------
-- 2. tg_route_lines_integrity_audit: widen the 'loading' branch to also
-- cover 'at_farm' and 'completed' - same rule in all three: assigned_crates/
-- planned_average_weight_kg/price_category/display_order stay fixed,
-- actual_crates/actual_average_weight_kg may change. Every other line is
-- byte-for-byte identical to 20260813154955_driver_route_lifecycle.sql.
-- -----------------------------------------------------------------------------
create or replace function public.tg_route_lines_integrity_audit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_route public.routes%rowtype;
  v_item public.purchase_order_items%rowtype;
  v_product public.products%rowtype;
begin
  select * into v_route from public.routes where id = new.route_id for key share;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;
  select * into v_item from public.purchase_order_items where id = new.purchase_order_item_id for key share;
  if not found or v_item.purchase_order_id <> v_route.purchase_order_id then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;
  select * into v_product from public.products where id = v_item.product_id for key share;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;

  if tg_op = 'INSERT' then
    new.product_id := v_item.product_id;
    new.product_code_snapshot := v_item.product_code_snapshot;
    new.product_name_snapshot := v_item.product_name_snapshot;
    new.ordered_crates_snapshot := v_item.crates;
    new.birds_per_crate_snapshot := v_item.birds_per_crate;
    new.minimum_weight_kg_snapshot := v_item.requested_min_weight;
    new.maximum_weight_kg_snapshot := v_item.requested_max_weight;
    new.price_per_kg_snapshot := v_item.price_per_kg;
    new.actual_crates := 0;
    new.actual_average_weight_kg := null;
    new.created_at := now();
  else
    new.id := old.id;
    new.route_id := old.route_id;
    new.purchase_order_item_id := old.purchase_order_item_id;
    new.product_id := old.product_id;
    new.product_code_snapshot := old.product_code_snapshot;
    new.product_name_snapshot := old.product_name_snapshot;
    new.ordered_crates_snapshot := old.ordered_crates_snapshot;
    new.birds_per_crate_snapshot := old.birds_per_crate_snapshot;
    new.minimum_weight_kg_snapshot := old.minimum_weight_kg_snapshot;
    new.maximum_weight_kg_snapshot := old.maximum_weight_kg_snapshot;
    new.price_per_kg_snapshot := old.price_per_kg_snapshot;
    new.created_at := old.created_at;
    if v_route.status = 'scheduled' then
      if new.actual_crates <> 0 or new.actual_average_weight_kg is not null then
        raise exception using errcode = 'P0001', message = 'route.line_immutable';
      end if;
    elsif v_route.status in ('at_farm', 'loading', 'completed') then
      -- actual_crates/actual_average_weight_kg are deliberately excluded from
      -- this comparison so finish_loading_and_depart can record the real
      -- collection while the Route is still 'at_farm'/'loading' (before it
      -- transitions to 'completed' in the same statement), and so
      -- update_completed_route_actuals can correct them afterwards while the
      -- Route stays 'completed'. All other columns stay immutable in all
      -- three statuses.
      if (new.assigned_crates, new.planned_average_weight_kg, new.price_category, new.display_order)
         is distinct from
         (old.assigned_crates, old.planned_average_weight_kg, old.price_category, old.display_order) then
        raise exception using errcode = 'P0001', message = 'route.line_immutable';
      end if;
    else
      raise exception using errcode = 'P0001', message = 'route.line_immutable';
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. finish_loading_and_depart: at_farm|loading -> completed, atomically.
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
    'route_id', v_route_id, 'expected_route_version', v_expected_route_version, 'lines', v_canonical_lines);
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
  if v_route.status not in ('at_farm', 'loading') then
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
  'Driver-only: at_farm|loading -> completed, atomically. Requires exactly one actual_crates (and optional actual_average_weight_kg) entry per existing route_line, keyed by purchase_order_item_id. No financial fields accepted or returned. departed_farm_at/arrived_destination_at are never fabricated. Notifies routes.created_by (if active and t1_programmer/administrator) via route_completed; never notifies the completing Driver.';

-- -----------------------------------------------------------------------------
-- 5. update_completed_route_actuals: Driver-only post-completion correction
-- of actual_crates/actual_average_weight_kg. Never reopens the lifecycle.
-- -----------------------------------------------------------------------------
create function public.update_completed_route_actuals(p_payload jsonb)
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
    'route_id', v_route_id, 'expected_route_version', v_expected_route_version, 'lines', v_canonical_lines);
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

  v_now := clock_timestamp();

  if v_any_change then
    update public.routes
       set version = v_route.version + 1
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

alter function public.update_completed_route_actuals(jsonb) owner to postgres;
comment on function public.update_completed_route_actuals(jsonb) is
  'Driver-only: corrects actual_crates/actual_average_weight_kg on an already-completed Route''s own lines, keyed by purchase_order_item_id. Route status/completed_at/lifecycle timestamps never change; routes.version bumps only when a value actually changed. No financial fields accepted or returned. Emits actual_load_values_updated and notifies the Route''s T1/Admin creator only when a real value changed - a resubmission with identical values is a silent no-op.';
revoke execute on function public.update_completed_route_actuals(jsonb) from public, anon, service_role;
grant execute on function public.update_completed_route_actuals(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. purchase_order_operational_detail: re-key the effective-coverage CTE off
-- loading_completed_at instead of departed_farm_at (section 22/23). Every
-- other line is byte-for-byte identical to
-- 20260817120000_purchase_order_route_lock_and_t1_financial_isolation.sql.
-- -----------------------------------------------------------------------------
create or replace function public.purchase_order_operational_detail(p_purchase_order_id text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
  v_commercial jsonb;
  v_order_id uuid;
  v_coverage jsonb;
  v_items_redacted jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'purchase_order.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'purchase_order.forbidden';
  end if;
  if p_purchase_order_id is null or pg_catalog.btrim(p_purchase_order_id) = ''
     or pg_catalog.btrim(p_purchase_order_id) !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_id';
  end if;
  begin
    v_order_id := pg_catalog.btrim(p_purchase_order_id)::uuid;
  exception when invalid_text_representation then
    raise exception using errcode = 'P0001', message = 'purchase_order.invalid_id';
  end;

  v_commercial := public.purchase_order_commercial_detail_core(v_order_id);
  if v_commercial is null then
    raise exception using errcode = 'P0001', message = 'purchase_order.no_result';
  end if;

  select v_commercial || pg_catalog.jsonb_build_object(
      'farm_id', farm_id, 'farm_code', farm_code_snapshot, 'farm_name', farm_name_snapshot, 'farm_zone', farm_zone_snapshot,
      'carrier_id', carrier_id, 'carrier_code', carrier_code_snapshot, 'carrier_name', carrier_name_snapshot,
      'destination', destination, 'synced_commercial_version', synced_commercial_version,
      'synchronized_at', synchronized_at, 'synchronized_by', synchronized_by, 'cancelled_by', cancelled_by
    ) into v_result
    from public.purchase_orders where id = v_order_id;

  if v_result is null then
    raise exception using errcode = 'P0001', message = 'purchase_order.no_result';
  end if;

  with coverage as (
    select rl.purchase_order_item_id,
           pg_catalog.sum(case when r.loading_completed_at is not null then rl.actual_crates else rl.assigned_crates end) as effective_covered,
           pg_catalog.sum(case when r.loading_completed_at is not null then rl.assigned_crates else 0 end) as confirmed_assigned,
           pg_catalog.sum(case when r.loading_completed_at is not null then rl.actual_crates else 0 end) as confirmed_actual
      from public.route_lines rl
      join public.routes r on r.id = rl.route_id
     where r.purchase_order_id = v_order_id
       and r.status not in ('cancelled', 'annulled')
     group by rl.purchase_order_item_id
  ),
  per_item as (
    select poi.id as purchase_order_item_id, poi.crates as ordered_crates,
           coalesce(c.effective_covered, 0) as effective_covered_crates,
           greatest(poi.crates - coalesce(c.effective_covered, 0), 0) as pending_effective_crates,
           coalesce(c.confirmed_assigned, 0) as confirmed_assigned_crates,
           coalesce(c.confirmed_actual, 0) as confirmed_actual_crates,
           coalesce(c.confirmed_actual, 0) - coalesce(c.confirmed_assigned, 0) as collection_variance_crates
      from public.purchase_order_items poi
      left join coverage c on c.purchase_order_item_id = poi.id
     where poi.purchase_order_id = v_order_id
  )
  select pg_catalog.jsonb_build_object(
      'item_coverage', coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'purchase_order_item_id', purchase_order_item_id, 'ordered_crates', ordered_crates,
          'effective_covered_crates', effective_covered_crates, 'pending_effective_crates', pending_effective_crates,
          'confirmed_assigned_crates', confirmed_assigned_crates, 'confirmed_actual_crates', confirmed_actual_crates,
          'collection_variance_crates', collection_variance_crates
        ) order by purchase_order_item_id), '[]'::jsonb),
      'effective_covered_crates_total', coalesce(pg_catalog.sum(effective_covered_crates), 0),
      'pending_effective_crates_total', coalesce(pg_catalog.sum(pending_effective_crates), 0),
      'confirmed_assigned_crates_total', coalesce(pg_catalog.sum(confirmed_assigned_crates), 0),
      'confirmed_actual_crates_total', coalesce(pg_catalog.sum(confirmed_actual_crates), 0),
      'collection_variance_crates_total', coalesce(pg_catalog.sum(collection_variance_crates), 0)
    ) into v_coverage
    from per_item;

  v_result := v_result || v_coverage;

  if public.current_user_role() = 't1_programmer'::public.app_role then
    select coalesce(pg_catalog.jsonb_agg(
        (item.value || pg_catalog.jsonb_build_object('price_per_kg', null, 'reference_amount', null))
        order by (item.value ->> 'display_order')::integer
      ), '[]'::jsonb)
      into v_items_redacted
      from pg_catalog.jsonb_array_elements(v_result -> 'items') as item(value);
    v_result := v_result || pg_catalog.jsonb_build_object('items', v_items_redacted, 'reference_total', null);
  end if;

  return v_result;
end;
$$;

comment on function public.purchase_order_operational_detail(text) is
  'Operational (Administrator/T1) Purchase Order detail: commercial + logistics fields, has_routes, effective coverage (keyed off loading_completed_at, not departed_farm_at, so the simplified Driver completion flow still reports real actual_crates once loaded), and for t1_programmer only, price_per_kg/reference_amount/reference_total forced to null.';

commit;
