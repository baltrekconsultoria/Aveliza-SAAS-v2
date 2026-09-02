-- =============================================================================
-- Migration: route_cancel_and_annul
--
-- Checkpoint ROUTE-REASSIGNMENT-CANCEL-ANNUL. Implements the two RPCs whose
-- contract was already documented in docs/ROUTES_CLOUD_CONTRACT.md (sections
-- 7 and the payload/error tables) and whose schema support (cancelled_at/by/
-- reason, annulled_at/by/reason, the terminal_exclusive/cancel_reason/
-- annul_reason checks, and the 'cancel'/'annul' operation values already
-- reserved in route_operation_requests_operation_check) has existed since
-- 20260805201711_routes_cloud_foundation.sql, but were never actually
-- created. No prior migration is modified.
--
-- cancel_route: scheduled -> cancelled only. Represents "the Route never
-- left origin and was pulled from the schedule." Any other non-terminal
-- status (moving/at_farm/loading) fails with route.invalid_transition -
-- reassigning that case to 'annulled' is a business decision this
-- checkpoint does not make silently; annul_route below is the only path
-- once the Route has physically departed.
--
-- annul_route: moving(to_farm) | at_farm | loading -> annulled, only when
-- the Route has not yet departed the farm (departed_farm_at is null) and no
-- route_line carries actual_crates > 0 yet. Represents "the Route left
-- origin but must be closed without completing the traslado/carga."
-- Rejects with route.cannot_annul_after_loading once departed_farm_at is
-- set (moving(to_destination) phase) and with
-- route.cannot_annul_with_actual_load if any real collection was already
-- recorded - this checkpoint does not invent a way to discard that load.
--
-- Both RPCs:
--   - administrator/t1_programmer only (route.forbidden otherwise, checked
--     server-side exactly like update_route - never trust the frontend).
--   - Require expected_route_version; a stale version fails with
--     route.version_conflict, no partial mutation.
--   - Reuse route_operation_requests / route_reserve_operation_request /
--     route_complete_operation_request for idempotent request_id handling -
--     no new idempotency mechanism.
--   - Insert exactly one public.route_events row via the existing
--     insert_route_event() helper (cancelled/annulled event_type,
--     from_status/to_status, actor, reason, actor role in payload).
--   - Notify the assigned Driver (if driver_id/profile_id is set) via the
--     existing route_create_notification() helper with a new notification
--     type each (route_cancelled/route_annulled); a Route with no Chofer
--     gets zero notifications, never a null-recipient row.
--   - Call the existing recompute_purchase_order_operational_status(), which
--     already excludes 'cancelled'/'annulled' Routes from coverage (verified
--     against its current definition - unchanged here).
--   - Never touch route_lines, driver_id, fleet_unit_id or trailer_id -
--     history/snapshots/assignments stay exactly as they were. No hard
--     delete anywhere in this migration.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Part A: widen notifications_type_check (additive only - every value
-- already live in Cloud is preserved verbatim). Verified against the actual
-- deployed constraint (pg_get_constraintdef on notifications_type_check) at
-- audit time, not against migration history alone: the live definition is
-- ('route_updated','route_assigned','route_unassigned','route_completed',
-- 'route_actuals_updated') - the fifth value was added by
-- 20260819110000_driver_route_completion_simplification.sql for the
-- update_completed_route_actuals correction notice and would have been
-- silently dropped by a constraint rebuilt from an earlier checkpoint's
-- list. Same additive DROP+ADD pattern as 20260815100000 and 20260819110000
-- themselves used.
-- -----------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_type_check;
alter table public.notifications add constraint notifications_type_check
  check (type in ('route_updated', 'route_assigned', 'route_unassigned', 'route_completed', 'route_actuals_updated', 'route_cancelled', 'route_annulled'));

-- -----------------------------------------------------------------------------
-- Part B: cancel_route(jsonb). Payload: route_id, expected_route_version,
-- cancel_reason (1-500 chars after btrim).
-- -----------------------------------------------------------------------------

create function public.cancel_route(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_request_id uuid;
  v_route_id uuid;
  v_expected_route_version integer;
  v_cancel_reason text;
  v_canonical jsonb;
  v_payload_hash text;
  v_reservation text;
  v_replay jsonb;
  v_constraint_name text;
  v_route public.routes%rowtype;
  v_old_status text;
  v_driver public.drivers%rowtype;
  v_result jsonb;
  v_actor_role text;
begin
  if v_actor is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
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
  if not p_payload ? 'cancel_reason'
     or pg_catalog.jsonb_typeof(p_payload -> 'cancel_reason') <> 'string' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  begin v_request_id := (p_payload ->> 'request_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_route_id := (p_payload ->> 'route_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_expected_route_version := (p_payload ->> 'expected_route_version')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;

  v_cancel_reason := public.route_normalize_optional_text(p_payload ->> 'cancel_reason');
  if v_cancel_reason is null or pg_catalog.char_length(v_cancel_reason) > 500 then
    raise exception using errcode = 'P0001', message = 'route.cancel_reason_required';
  end if;

  v_canonical := pg_catalog.jsonb_build_object(
    'route_id', v_route_id, 'expected_route_version', v_expected_route_version,
    'cancel_reason', v_cancel_reason);
  v_payload_hash := public.route_hash_canonical_payload(v_canonical);

  select * into v_route from public.routes where id = v_route_id for no key update;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;
  v_old_status := v_route.status;

  begin
    select reservation_state, result_payload into v_reservation, v_replay
    from public.route_reserve_operation_request(v_request_id, v_actor, 'cancel', v_route.purchase_order_id, v_route_id, v_payload_hash);
  exception when foreign_key_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'route_operation_requests_route_id_fkey' then
      raise exception using errcode='P0001', message='route.not_found';
    end if;
    raise;
  end;
  if v_reservation = 'replay' then return v_replay; end if;
  if v_reservation = 'pending' then raise exception using errcode='P0001', message='route.internal_request_reservation'; end if;

  if v_route.status = 'completed' then
    raise exception using errcode = 'P0001', message = 'route.already_completed';
  end if;
  if v_route.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'route.already_cancelled';
  end if;
  if v_route.status = 'annulled' then
    raise exception using errcode = 'P0001', message = 'route.already_annulled';
  end if;
  if v_route.version <> v_expected_route_version then
    raise exception using errcode = 'P0001', message = 'route.version_conflict';
  end if;
  if v_route.status <> 'scheduled' then
    raise exception using errcode = 'P0001', message = 'route.invalid_transition';
  end if;

  update public.routes
     set status = 'cancelled',
         cancelled_at = clock_timestamp(),
         cancelled_by = v_actor,
         cancel_reason = v_cancel_reason,
         version = v_route.version + 1
   where id = v_route_id
  returning * into v_route;

  v_actor_role := (public.current_user_role())::text;
  perform public.insert_route_event(v_route.id, 'cancelled', v_old_status, 'cancelled', v_actor, clock_timestamp(), v_route.version,
    pg_catalog.jsonb_build_object('reason', v_cancel_reason, 'actor_role', v_actor_role));

  if v_route.driver_id is not null then
    select * into v_driver from public.drivers where id = v_route.driver_id;
    if found and v_driver.profile_id is not null then
      perform public.route_create_notification(
        v_driver.profile_id, 'route_cancelled',
        'Ruta ' || v_route.code || ' cancelada',
        'Tu Ruta ' || v_route.code || ' fue cancelada por Programación.',
        v_route.id, pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code), v_actor);
    end if;
  end if;

  perform public.recompute_purchase_order_operational_status(v_route.purchase_order_id);

  v_result := pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'route', pg_catalog.jsonb_build_object('id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version)));
  return public.route_complete_operation_request(v_request_id, v_actor, 'cancel', v_payload_hash, v_result, v_route.id);
end;
$$;

alter function public.cancel_route(jsonb) owner to postgres;
comment on function public.cancel_route(jsonb) is
  'Administrator/t1_programmer only: scheduled -> cancelled. Preserves the route/route_lines/route_events/driver_id/snapshots; never a hard delete. Notifies the assigned Driver (route_cancelled) if one is set. route.invalid_transition from any other non-terminal status (use annul_route once the Route has departed).';
grant execute on function public.cancel_route(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- Part C: annul_route(jsonb). Payload: route_id, expected_route_version,
-- annul_reason (1-500 chars after btrim).
-- -----------------------------------------------------------------------------

create function public.annul_route(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_request_id uuid;
  v_route_id uuid;
  v_expected_route_version integer;
  v_annul_reason text;
  v_canonical jsonb;
  v_payload_hash text;
  v_reservation text;
  v_replay jsonb;
  v_constraint_name text;
  v_route public.routes%rowtype;
  v_old_status text;
  v_driver public.drivers%rowtype;
  v_result jsonb;
  v_actor_role text;
begin
  if v_actor is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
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
  if not p_payload ? 'annul_reason'
     or pg_catalog.jsonb_typeof(p_payload -> 'annul_reason') <> 'string' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  begin v_request_id := (p_payload ->> 'request_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_route_id := (p_payload ->> 'route_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_expected_route_version := (p_payload ->> 'expected_route_version')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;

  v_annul_reason := public.route_normalize_optional_text(p_payload ->> 'annul_reason');
  if v_annul_reason is null or pg_catalog.char_length(v_annul_reason) > 500 then
    raise exception using errcode = 'P0001', message = 'route.annul_reason_required';
  end if;

  v_canonical := pg_catalog.jsonb_build_object(
    'route_id', v_route_id, 'expected_route_version', v_expected_route_version,
    'annul_reason', v_annul_reason);
  v_payload_hash := public.route_hash_canonical_payload(v_canonical);

  select * into v_route from public.routes where id = v_route_id for no key update;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;
  v_old_status := v_route.status;

  begin
    select reservation_state, result_payload into v_reservation, v_replay
    from public.route_reserve_operation_request(v_request_id, v_actor, 'annul', v_route.purchase_order_id, v_route_id, v_payload_hash);
  exception when foreign_key_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'route_operation_requests_route_id_fkey' then
      raise exception using errcode='P0001', message='route.not_found';
    end if;
    raise;
  end;
  if v_reservation = 'replay' then return v_replay; end if;
  if v_reservation = 'pending' then raise exception using errcode='P0001', message='route.internal_request_reservation'; end if;

  if v_route.status = 'completed' then
    raise exception using errcode = 'P0001', message = 'route.already_completed';
  end if;
  if v_route.status = 'cancelled' then
    raise exception using errcode = 'P0001', message = 'route.already_cancelled';
  end if;
  if v_route.status = 'annulled' then
    raise exception using errcode = 'P0001', message = 'route.already_annulled';
  end if;
  if v_route.version <> v_expected_route_version then
    raise exception using errcode = 'P0001', message = 'route.version_conflict';
  end if;
  if v_route.status = 'scheduled' then
    raise exception using errcode = 'P0001', message = 'route.invalid_transition';
  end if;
  -- status is now guaranteed to be one of moving/at_farm/loading.
  if v_route.departed_farm_at is not null then
    raise exception using errcode = 'P0001', message = 'route.cannot_annul_after_loading';
  end if;
  if exists (select 1 from public.route_lines where route_id = v_route_id and actual_crates > 0) then
    raise exception using errcode = 'P0001', message = 'route.cannot_annul_with_actual_load';
  end if;

  update public.routes
     set status = 'annulled',
         annulled_at = clock_timestamp(),
         annulled_by = v_actor,
         annul_reason = v_annul_reason,
         version = v_route.version + 1
   where id = v_route_id
  returning * into v_route;

  v_actor_role := (public.current_user_role())::text;
  perform public.insert_route_event(v_route.id, 'annulled', v_old_status, 'annulled', v_actor, clock_timestamp(), v_route.version,
    pg_catalog.jsonb_build_object('reason', v_annul_reason, 'actor_role', v_actor_role));

  if v_route.driver_id is not null then
    select * into v_driver from public.drivers where id = v_route.driver_id;
    if found and v_driver.profile_id is not null then
      perform public.route_create_notification(
        v_driver.profile_id, 'route_annulled',
        'Ruta ' || v_route.code || ' anulada',
        'Tu Ruta ' || v_route.code || ' fue anulada por Programación.',
        v_route.id, pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code), v_actor);
    end if;
  end if;

  perform public.recompute_purchase_order_operational_status(v_route.purchase_order_id);

  v_result := pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'route', pg_catalog.jsonb_build_object('id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version)));
  return public.route_complete_operation_request(v_request_id, v_actor, 'annul', v_payload_hash, v_result, v_route.id);
end;
$$;

alter function public.annul_route(jsonb) owner to postgres;
comment on function public.annul_route(jsonb) is
  'Administrator/t1_programmer only: moving(to_farm)|at_farm|loading -> annulled, only while departed_farm_at is null and no route_line has actual_crates > 0. Preserves the route/route_lines/route_events/driver_id/snapshots; never a hard delete and never discards real load - rejects with route.cannot_annul_with_actual_load instead. Notifies the assigned Driver (route_annulled) if one is set.';
grant execute on function public.annul_route(jsonb) to authenticated;

commit;
