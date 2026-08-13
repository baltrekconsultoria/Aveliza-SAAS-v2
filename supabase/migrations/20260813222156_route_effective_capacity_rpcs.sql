-- =============================================================================
-- Migration: route_effective_capacity_rpcs
--
-- FLEET-CAPACITY-V2, part B. Adds public.route_effective_capacity() as the
-- single shared helper for vehicle-composition capacity (truck: unit +
-- trailer; tractor: trailer only, the tractor itself never contributes),
-- then reuses it identically in preview_route_allocation/create_route/
-- update_route so the three RPCs can never diverge. list_routes_operational/
-- route_detail/driver_route_detail are widened to expose the new Route
-- snapshots (durable state only - never recomputed from the current
-- catalog, matching their existing "no live recompute" contract).
--
-- HARD BLOCK: a tractor without a trailer has zero capacity of its own and
-- can never carry load (route.tractor_requires_trailer) - enforced in all
-- three mutating/preview paths, and unlike ordinary capacity excess it can
-- never be bypassed with confirm_overallocation.
--
-- Ordinary capacity excess (crates and/or weight) now also gates
-- confirm_overallocation the same way line-level overallocation already
-- did (previously, exceeding the (trailer-only) capacity was a silent
-- warning that never actually required confirmation - this closes that
-- gap for both dimensions).
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Shared effective-capacity helper. Internal only (never granted to
--    authenticated), matching route_capacity_evaluation's own grant
--    pattern - callable only from other SECURITY DEFINER functions owned
--    by postgres.
-- -----------------------------------------------------------------------------
create function public.route_effective_capacity(
  p_vehicle_type text,
  p_unit_capacity_crates integer,
  p_unit_max_payload_kg numeric,
  p_trailer_capacity_crates integer,
  p_trailer_max_payload_kg numeric
)
returns table(effective_capacity_crates integer, effective_max_payload_kg numeric)
language sql
stable
security definer
set search_path = ''
as $$
  select
    case when p_vehicle_type = 'truck' then coalesce(p_unit_capacity_crates, 0) + coalesce(p_trailer_capacity_crates, 0)
         else coalesce(p_trailer_capacity_crates, 0) end,
    case when p_vehicle_type = 'truck' then coalesce(p_unit_max_payload_kg, 0) + coalesce(p_trailer_max_payload_kg, 0)
         else coalesce(p_trailer_max_payload_kg, 0) end
$$;

alter function public.route_effective_capacity(text, integer, numeric, integer, numeric) owner to postgres;
comment on function public.route_effective_capacity(text, integer, numeric, integer, numeric) is
  'Single source of truth for vehicle-composition effective capacity, reused identically by preview_route_allocation, create_route and update_route. truck: unit + trailer (each coalesced to 0 when unregistered/absent). tractor: trailer only, the tractor itself never contributes (own capacity is always NULL on a tractor, never a fabricated 0).';
revoke execute on function public.route_effective_capacity(text, integer, numeric, integer, numeric) from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- 2. preview_route_allocation: widened payload (fleet_unit_id, and an
--    optional per-line planned_average_weight_kg used only to estimate
--    weight before create/update - never persisted by this read-only RPC).
-- -----------------------------------------------------------------------------
create or replace function public.preview_route_allocation(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_purchase_order_id uuid;
  v_route_id uuid;
  v_fleet_unit_id uuid;
  v_trailer_id uuid;
  v_route_purchase_order_id uuid;
  v_route_status text;
  v_vehicle_type text;
  v_unit_capacity_crates integer;
  v_unit_max_payload_kg numeric(10,2);
  v_trailer_capacity integer;
  v_trailer_max_payload_kg numeric(10,2);
  v_effective_capacity_crates integer;
  v_effective_max_payload_kg numeric(10,2);
  v_crates_exceeded boolean := false;
  v_weight_exceeded boolean := false;
  v_planned_load_weight_kg numeric(14,3) := 0;
  v_lines jsonb;
  v_line jsonb;
  v_item_id uuid;
  v_item public.purchase_order_items%rowtype;
  v_assigned_crates integer;
  v_assigned_text text;
  v_line_weight numeric(8,3);
  v_seen_item_ids uuid[] := '{}'::uuid[];
  v_coverage record;
  v_line_results jsonb := '[]'::jsonb;
  v_sorted_lines jsonb;
  v_overallocation_warnings jsonb;
  v_capacity_warnings jsonb := '[]'::jsonb;
  v_warnings jsonb;
  v_capacity jsonb;
  v_weight_capacity jsonb;
  v_proposed_total bigint := 0;
  v_total_after_proposal bigint;
  v_remaining_crates bigint;
  v_excess_crates bigint;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;

  if not public.is_active_user()
     or public.current_user_role() not in (
       'administrator'::public.app_role,
       't1_programmer'::public.app_role
     ) then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;

  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.purchase_order_not_found';
  end if;

  if pg_catalog.jsonb_typeof(p_payload -> 'purchase_order_id') <> 'string'
     or p_payload ->> 'purchase_order_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.purchase_order_not_found';
  end if;

  v_purchase_order_id := (p_payload ->> 'purchase_order_id')::uuid;

  if not exists (
    select 1
      from public.purchase_orders as po
     where po.id = v_purchase_order_id
  ) then
    raise exception using errcode = 'P0001', message = 'route.purchase_order_not_found';
  end if;

  if p_payload ? 'route_id' and p_payload -> 'route_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'route_id') <> 'string'
       or p_payload ->> 'route_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.not_found';
    end if;

    v_route_id := (p_payload ->> 'route_id')::uuid;

    select r.purchase_order_id, r.status
      into v_route_purchase_order_id, v_route_status
      from public.routes as r
     where r.id = v_route_id;

    if not found or v_route_purchase_order_id is distinct from v_purchase_order_id then
      raise exception using errcode = 'P0001', message = 'route.not_found';
    end if;

    if v_route_status <> 'scheduled' then
      raise exception using errcode = 'P0001', message = 'route.invalid_transition';
    end if;
  end if;

  if p_payload ? 'fleet_unit_id' and p_payload -> 'fleet_unit_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'fleet_unit_id') <> 'string'
       or p_payload ->> 'fleet_unit_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.catalog_not_found';
    end if;

    v_fleet_unit_id := (p_payload ->> 'fleet_unit_id')::uuid;

    select u.vehicle_type, u.capacity_crates, u.max_payload_kg
      into v_vehicle_type, v_unit_capacity_crates, v_unit_max_payload_kg
      from public.fleet_units as u
     where u.id = v_fleet_unit_id;

    if not found then
      raise exception using errcode = 'P0001', message = 'route.catalog_not_found';
    end if;
  end if;

  if p_payload ? 'trailer_id' and p_payload -> 'trailer_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'trailer_id') <> 'string'
       or p_payload ->> 'trailer_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.catalog_not_found';
    end if;

    v_trailer_id := (p_payload ->> 'trailer_id')::uuid;

    select t.capacity_crates, t.max_payload_kg
      into v_trailer_capacity, v_trailer_max_payload_kg
      from public.trailers as t
     where t.id = v_trailer_id;

    if not found then
      raise exception using errcode = 'P0001', message = 'route.catalog_not_found';
    end if;
  end if;

  if pg_catalog.jsonb_typeof(p_payload -> 'lines') <> 'array' then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;

  v_lines := p_payload -> 'lines';

  for v_line in
    select element.value
      from pg_catalog.jsonb_array_elements(v_lines) as element(value)
  loop
    if pg_catalog.jsonb_typeof(v_line) <> 'object'
       or pg_catalog.jsonb_typeof(v_line -> 'purchase_order_item_id') <> 'string'
       or v_line ->> 'purchase_order_item_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;

    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;

    if v_item_id = any(v_seen_item_ids) then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;

    v_assigned_text := v_line ->> 'assigned_crates';

    if pg_catalog.jsonb_typeof(v_line -> 'assigned_crates') <> 'number'
       or v_assigned_text !~ '^(0|[1-9][0-9]*)$'
       or pg_catalog.char_length(v_assigned_text) > 10
       or (
         pg_catalog.char_length(v_assigned_text) = 10
         and v_assigned_text > '2147483647'
       ) then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;

    v_assigned_crates := v_assigned_text::integer;

    select * into v_item from public.purchase_order_items as poi
     where poi.id = v_item_id and poi.purchase_order_id = v_purchase_order_id;
    if not found then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;

    v_line_weight := null;
    if v_line ? 'planned_average_weight_kg' and v_line -> 'planned_average_weight_kg' <> 'null'::jsonb then
      if pg_catalog.jsonb_typeof(v_line -> 'planned_average_weight_kg') <> 'number' then
        raise exception using errcode = 'P0001', message = 'route.line_mismatch';
      end if;
      begin
        v_line_weight := (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
      exception when others then
        raise exception using errcode = 'P0001', message = 'route.line_mismatch';
      end;
      if v_line_weight < 0 then
        raise exception using errcode = 'P0001', message = 'route.line_mismatch';
      end if;
    end if;
    -- Missing/omitted weight contributes 0 here: preview may run before the
    -- user has filled in every line's weight. create_route/update_route
    -- require planned_average_weight_kg on every line, so the total is
    -- always accurate by the time a Route actually exists.
    v_planned_load_weight_kg := v_planned_load_weight_kg + v_assigned_crates::numeric * v_item.birds_per_crate * coalesce(v_line_weight, 0);

    select *
      into v_coverage
      from public.route_assigned_coverage(v_item_id, v_route_id);

    v_total_after_proposal := v_coverage.assigned_elsewhere + v_assigned_crates::bigint;
    v_remaining_crates := greatest(
      v_coverage.ordered_crates::bigint - v_total_after_proposal,
      0::bigint
    );
    v_excess_crates := greatest(
      v_total_after_proposal - v_coverage.ordered_crates::bigint,
      0::bigint
    );

    v_line_results := v_line_results || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'purchase_order_item_id', v_item_id,
        'ordered_crates', v_coverage.ordered_crates,
        'assigned_elsewhere', v_coverage.assigned_elsewhere,
        'actual_covered', v_coverage.actual_covered,
        'proposed_assigned_crates', v_assigned_crates,
        'remaining_crates', v_remaining_crates,
        'excess_crates', v_excess_crates,
        'overallocated', v_excess_crates > 0
      )
    );
    v_seen_item_ids := pg_catalog.array_append(v_seen_item_ids, v_item_id);
    v_proposed_total := v_proposed_total + v_assigned_crates::bigint;
  end loop;

  -- HARD BLOCK: never bypassable, checked before any confirmable warning.
  if v_vehicle_type = 'tractor' and v_trailer_id is null and v_proposed_total > 0 then
    raise exception using errcode = 'P0001', message = 'route.tractor_requires_trailer';
  end if;

  select coalesce(
           pg_catalog.jsonb_agg(line.value order by (line.value ->> 'purchase_order_item_id')::uuid),
           '[]'::jsonb
         )
    into v_sorted_lines
    from pg_catalog.jsonb_array_elements(v_line_results) as line(value);

  select coalesce(
           pg_catalog.jsonb_agg(
             pg_catalog.jsonb_build_object(
               'code', 'route.overallocation',
               'purchase_order_item_id', line.value -> 'purchase_order_item_id',
               'ordered_crates', line.value -> 'ordered_crates',
               'assigned_elsewhere', line.value -> 'assigned_elsewhere',
               'proposed_assigned_crates', line.value -> 'proposed_assigned_crates',
               'excess_crates', line.value -> 'excess_crates'
             )
             order by (line.value ->> 'purchase_order_item_id')::uuid
           ),
           '[]'::jsonb
         )
    into v_overallocation_warnings
    from pg_catalog.jsonb_array_elements(v_sorted_lines) as line(value)
   where (line.value ->> 'overallocated')::boolean;

  if v_fleet_unit_id is not null then
    select ec.effective_capacity_crates, ec.effective_max_payload_kg
      into v_effective_capacity_crates, v_effective_max_payload_kg
      from public.route_effective_capacity(v_vehicle_type, v_unit_capacity_crates, v_unit_max_payload_kg, v_trailer_capacity, v_trailer_max_payload_kg) ec;
    v_crates_exceeded := v_proposed_total > v_effective_capacity_crates;
    v_weight_exceeded := v_planned_load_weight_kg > v_effective_max_payload_kg;
  end if;

  if v_crates_exceeded then
    v_capacity_warnings := v_capacity_warnings || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'code', 'route.crate_capacity_exceeded',
        'fleet_unit_id', v_fleet_unit_id, 'trailer_id', v_trailer_id, 'vehicle_type', v_vehicle_type,
        'capacity_crates', v_effective_capacity_crates, 'proposed_total_crates', v_proposed_total,
        'excess_crates', v_proposed_total - v_effective_capacity_crates::bigint
      )
    );
  end if;
  if v_weight_exceeded then
    v_capacity_warnings := v_capacity_warnings || pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'code', 'route.weight_capacity_exceeded',
        'fleet_unit_id', v_fleet_unit_id, 'trailer_id', v_trailer_id, 'vehicle_type', v_vehicle_type,
        'capacity_kg', v_effective_max_payload_kg, 'planned_load_weight_kg', v_planned_load_weight_kg,
        'excess_kg', v_planned_load_weight_kg - v_effective_max_payload_kg
      )
    );
  end if;

  v_warnings := v_overallocation_warnings || v_capacity_warnings;

  v_capacity := pg_catalog.jsonb_build_object(
    'evaluated', v_fleet_unit_id is not null,
    'capacity_crates', v_effective_capacity_crates,
    'proposed_total_crates', v_proposed_total,
    'exceeded', v_crates_exceeded
  );
  v_weight_capacity := pg_catalog.jsonb_build_object(
    'evaluated', v_fleet_unit_id is not null,
    'capacity_kg', v_effective_max_payload_kg,
    'proposed_total_kg', v_planned_load_weight_kg,
    'exceeded', v_weight_exceeded
  );

  return pg_catalog.jsonb_build_object(
    'status', case when pg_catalog.jsonb_array_length(v_overallocation_warnings) > 0 or v_crates_exceeded or v_weight_exceeded
                   then 'requires_confirmation' else 'ok' end,
    'data', pg_catalog.jsonb_build_object(
      'purchase_order_id', v_purchase_order_id,
      'route_id', v_route_id,
      'fleet_unit_id', v_fleet_unit_id,
      'trailer_id', v_trailer_id,
      'vehicle_type', v_vehicle_type,
      'proposed_total_crates', v_proposed_total,
      'planned_load_weight_kg', v_planned_load_weight_kg,
      'capacity', v_capacity,
      'weight_capacity', v_weight_capacity,
      'lines', v_sorted_lines
    ),
    'warnings', v_warnings
  );
end;
$$;

alter function public.preview_route_allocation(jsonb) owner to postgres;
comment on function public.preview_route_allocation(jsonb) is
  'Read-only Route allocation and vehicle-composition capacity preview (crates and kg, independently evaluated); it neither reserves request_id nor writes operational state. fleet_unit_id and per-line planned_average_weight_kg are both optional, matching trailer_id''s existing optional pattern.';
revoke execute on function public.preview_route_allocation(jsonb) from public, anon, service_role;
grant execute on function public.preview_route_allocation(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 3. create_route: same vehicle-composition capacity logic, persisted as
--    Route snapshots on insert.
-- -----------------------------------------------------------------------------
create or replace function public.create_route(p_payload jsonb)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_request_id uuid;
  v_purchase_order_id uuid;
  v_expected_commercial_version integer;
  v_origin text;
  v_route_date date;
  v_departure_order integer;
  v_estimated_to_farm_minutes integer;
  v_estimated_to_destination_minutes integer;
  v_distance_km numeric(10,2);
  v_default_price_category smallint;
  v_driver_id uuid;
  v_fleet_unit_id uuid;
  v_trailer_id uuid;
  v_observations text;
  v_confirm_overallocation boolean;
  v_lines jsonb;
  v_line jsonb;
  v_item_id uuid;
  v_assigned_crates integer;
  v_weight numeric(8,3);
  v_line_category smallint;
  v_effective_category smallint;
  v_line_observations text;
  v_display_order integer;
  v_seen_items uuid[] := '{}'::uuid[];
  v_seen_orders integer[] := '{}'::integer[];
  v_canonical_lines jsonb := '[]'::jsonb;
  v_canonical jsonb;
  v_payload_hash text;
  v_reservation text;
  v_replay jsonb;
  v_constraint_name text;
  v_order public.purchase_orders%rowtype;
  v_driver public.drivers%rowtype;
  v_unit public.fleet_units%rowtype;
  v_trailer public.trailers%rowtype;
  v_item public.purchase_order_items%rowtype;
  v_coverage record;
  v_line_results jsonb := '[]'::jsonb;
  v_sorted_lines jsonb;
  v_overallocation_warnings jsonb;
  v_capacity_warnings jsonb := '[]'::jsonb;
  v_capacity jsonb;
  v_weight_capacity jsonb;
  v_warnings jsonb;
  v_proposed_total bigint := 0;
  v_total_after bigint;
  v_remaining bigint;
  v_excess bigint;
  v_planned_load_weight_kg numeric(14,3) := 0;
  v_effective_capacity_crates integer;
  v_effective_max_payload_kg numeric(10,2);
  v_crates_exceeded boolean := false;
  v_weight_exceeded boolean := false;
  v_route public.routes%rowtype;
  v_result jsonb;
  v_today date := public.route_lima_date();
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
  if not p_payload ? 'purchase_order_id'
     or pg_catalog.jsonb_typeof(p_payload -> 'purchase_order_id') <> 'string'
     or p_payload ->> 'purchase_order_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'expected_commercial_version'
     or pg_catalog.jsonb_typeof(p_payload -> 'expected_commercial_version') <> 'number'
     or p_payload ->> 'expected_commercial_version' !~ '^[1-9][0-9]*$'
     or pg_catalog.char_length(p_payload ->> 'expected_commercial_version') > 10 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'origin' or pg_catalog.jsonb_typeof(p_payload -> 'origin') <> 'string' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'route_date'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_date') <> 'string'
     or p_payload ->> 'route_date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'departure_order'
     or pg_catalog.jsonb_typeof(p_payload -> 'departure_order') <> 'number'
     or p_payload ->> 'departure_order' !~ '^[1-9][0-9]*$'
     or pg_catalog.char_length(p_payload ->> 'departure_order') > 10 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'default_price_category'
     or pg_catalog.jsonb_typeof(p_payload -> 'default_price_category') <> 'number'
     or p_payload ->> 'default_price_category' !~ '^[1-4]$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if pg_catalog.jsonb_typeof(p_payload -> 'confirm_overallocation') = 'null' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if p_payload ? 'confirm_overallocation'
     and pg_catalog.jsonb_typeof(p_payload -> 'confirm_overallocation') <> 'boolean' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'lines' or pg_catalog.jsonb_typeof(p_payload -> 'lines') <> 'array' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if pg_catalog.jsonb_array_length(p_payload -> 'lines') = 0 then
    raise exception using errcode = 'P0001', message = 'route.line_mismatch';
  end if;

  begin v_request_id := (p_payload ->> 'request_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_purchase_order_id := (p_payload ->> 'purchase_order_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_expected_commercial_version := (p_payload ->> 'expected_commercial_version')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  v_origin := public.route_normalize_optional_text(p_payload ->> 'origin');
  if v_origin is null or pg_catalog.char_length(v_origin) > 240 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  begin v_route_date := (p_payload ->> 'route_date')::date; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_departure_order := (p_payload ->> 'departure_order')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  v_default_price_category := (p_payload ->> 'default_price_category')::smallint;
  v_confirm_overallocation := coalesce((p_payload ->> 'confirm_overallocation')::boolean, false);
  if p_payload ? 'observations' and p_payload -> 'observations' <> 'null'::jsonb and pg_catalog.jsonb_typeof(p_payload -> 'observations') <> 'string' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  v_observations := public.route_normalize_optional_text(p_payload ->> 'observations');
  if v_observations is not null and pg_catalog.char_length(v_observations) > 2000 then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  v_lines := p_payload -> 'lines';

  if not p_payload ? 'estimated_to_farm_minutes' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'estimated_to_farm_minutes' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'estimated_to_farm_minutes') <> 'number' or p_payload ->> 'estimated_to_farm_minutes' !~ '^[0-9]+$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_estimated_to_farm_minutes := (p_payload ->> 'estimated_to_farm_minutes')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if not p_payload ? 'estimated_to_destination_minutes' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'estimated_to_destination_minutes' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'estimated_to_destination_minutes') <> 'number' or p_payload ->> 'estimated_to_destination_minutes' !~ '^[0-9]+$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_estimated_to_destination_minutes := (p_payload ->> 'estimated_to_destination_minutes')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if not p_payload ? 'distance_km' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'distance_km' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'distance_km') <> 'number' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_distance_km := (p_payload ->> 'distance_km')::numeric(10,2); exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
    if v_distance_km < 0 then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  end if;
  if p_payload ? 'driver_id' and p_payload -> 'driver_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'driver_id') <> 'string' or p_payload ->> 'driver_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    v_driver_id := (p_payload ->> 'driver_id')::uuid;
  end if;
  if p_payload ? 'fleet_unit_id' and p_payload -> 'fleet_unit_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'fleet_unit_id') <> 'string' or p_payload ->> 'fleet_unit_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    v_fleet_unit_id := (p_payload ->> 'fleet_unit_id')::uuid;
  end if;
  if p_payload ? 'trailer_id' and p_payload -> 'trailer_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'trailer_id') <> 'string' or p_payload ->> 'trailer_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    v_trailer_id := (p_payload ->> 'trailer_id')::uuid;
  end if;

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_lines) x(value) loop
    if pg_catalog.jsonb_typeof(v_line) <> 'object'
       or pg_catalog.jsonb_typeof(v_line -> 'purchase_order_item_id') <> 'string'
       or v_line ->> 'purchase_order_item_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
       or pg_catalog.jsonb_typeof(v_line -> 'assigned_crates') <> 'number'
       or v_line ->> 'assigned_crates' !~ '^(0|[1-9][0-9]*)$'
       or pg_catalog.jsonb_typeof(v_line -> 'planned_average_weight_kg') <> 'number'
       or pg_catalog.jsonb_typeof(v_line -> 'display_order') <> 'number'
       or v_line ->> 'display_order' !~ '^[1-9][0-9]*$' then
      raise exception using errcode='P0001', message='route.line_mismatch';
    end if;
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    v_assigned_crates := (v_line ->> 'assigned_crates')::integer;
    v_weight := (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
    v_display_order := (v_line ->> 'display_order')::integer;
    if v_item_id = any(v_seen_items) or v_display_order = any(v_seen_orders) or v_weight <= 0 then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
    if v_line ? 'price_category' and v_line -> 'price_category' <> 'null'::jsonb then
      if pg_catalog.jsonb_typeof(v_line -> 'price_category') <> 'number' or v_line ->> 'price_category' !~ '^[1-4]$' then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
      v_line_category := (v_line ->> 'price_category')::smallint;
    else v_line_category := null; end if;
    v_effective_category := coalesce(v_line_category, v_default_price_category);
    v_line_observations := public.route_normalize_optional_text(v_line ->> 'observations');
    if v_line_observations is not null and pg_catalog.char_length(v_line_observations) > 2000 then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
    v_canonical_lines := v_canonical_lines || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'purchase_order_item_id', v_item_id, 'assigned_crates', v_assigned_crates,
      'planned_average_weight_kg', v_weight, 'price_category', v_effective_category,
      'observations', v_line_observations, 'display_order', v_display_order));
    v_seen_items := pg_catalog.array_append(v_seen_items, v_item_id);
    v_seen_orders := pg_catalog.array_append(v_seen_orders, v_display_order);
  end loop;
  select pg_catalog.jsonb_agg(x.value order by (x.value ->> 'purchase_order_item_id')::uuid) into v_canonical_lines from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value);
  v_canonical := pg_catalog.jsonb_build_object(
    'purchase_order_id',v_purchase_order_id,'expected_commercial_version',v_expected_commercial_version,
    'origin',v_origin,'route_date',v_route_date,'departure_order',v_departure_order,
    'estimated_to_farm_minutes',v_estimated_to_farm_minutes,'estimated_to_destination_minutes',v_estimated_to_destination_minutes,
    'distance_km',v_distance_km,'default_price_category',v_default_price_category,'driver_id',v_driver_id,
    'fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,'observations',v_observations,
    'confirm_overallocation',v_confirm_overallocation,'lines',v_canonical_lines);
  v_payload_hash := public.route_hash_canonical_payload(v_canonical);
  select * into v_order from public.purchase_orders where id=v_purchase_order_id for no key update;
  if not found then raise exception using errcode='P0001', message='route.purchase_order_not_found'; end if;

  begin
    select reservation_state, result_payload into v_reservation, v_replay
    from public.route_reserve_operation_request(v_request_id,v_actor,'create',v_purchase_order_id,null,v_payload_hash);
  exception when foreign_key_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'route_operation_requests_purchase_order_id_fkey' then
      raise exception using errcode='P0001', message='route.purchase_order_not_found';
    end if;
    raise;
  end;
  if v_reservation='replay' then return v_replay; end if;
  if v_reservation='pending' then raise exception using errcode='P0001', message='route.internal_request_reservation'; end if;
  if v_order.commercial_version <> v_expected_commercial_version then raise exception using errcode='P0001', message='route.purchase_order_changed'; end if;
  if v_order.operational_status not in ('unrouted','scheduled','partial') then raise exception using errcode='P0001', message='route.purchase_order_not_eligible'; end if;
  if v_order.dispatch_date < v_today then raise exception using errcode='P0001', message='route.purchase_order_in_past'; end if;
  if v_route_date < v_today then raise exception using errcode='P0001', message='route.route_date_in_past'; end if;
  if v_route_date < v_order.dispatch_date then raise exception using errcode='P0001', message='route.route_date_before_dispatch_date'; end if;
  if v_order.farm_id is null or v_order.carrier_id is null or v_order.destination is null then raise exception using errcode='P0001', message='route.logistics_incomplete'; end if;
  if v_driver_id is not null then select * into v_driver from public.drivers where id=v_driver_id for key share; if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if; if v_driver.status <> 'active' then raise exception using errcode='P0001', message='route.catalog_inactive'; end if; end if;
  if v_fleet_unit_id is not null then select * into v_unit from public.fleet_units where id=v_fleet_unit_id for key share; if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if; if v_unit.status <> 'active' then raise exception using errcode='P0001', message='route.catalog_inactive'; end if; end if;
  if v_trailer_id is not null then select * into v_trailer from public.trailers where id=v_trailer_id for key share; if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if; if v_trailer.status <> 'active' then raise exception using errcode='P0001', message='route.catalog_inactive'; end if; end if;

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    select * into v_item from public.purchase_order_items where id=v_item_id and purchase_order_id=v_purchase_order_id for update;
    if not found then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
    v_assigned_crates := (v_line ->> 'assigned_crates')::integer;
    v_weight := (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
    if v_weight < v_item.requested_min_weight or v_weight > v_item.requested_max_weight then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
    v_planned_load_weight_kg := v_planned_load_weight_kg + v_assigned_crates::numeric * v_item.birds_per_crate * v_weight;
    select * into v_coverage from public.route_assigned_coverage(v_item_id,null);
    v_total_after := v_coverage.assigned_elsewhere + v_assigned_crates::bigint;
    v_remaining := greatest(v_coverage.ordered_crates::bigint-v_total_after,0::bigint);
    v_excess := greatest(v_total_after-v_coverage.ordered_crates::bigint,0::bigint);
    v_line_results := v_line_results || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'purchase_order_item_id',v_item_id,'ordered_crates',v_coverage.ordered_crates,
      'assigned_elsewhere',v_coverage.assigned_elsewhere,'actual_covered',v_coverage.actual_covered,
      'proposed_assigned_crates',v_assigned_crates,'remaining_crates',v_remaining,
      'excess_crates',v_excess,'overallocated',v_excess>0));
    v_proposed_total := v_proposed_total + v_assigned_crates::bigint;
  end loop;

  -- HARD BLOCK: never bypassable, checked before any confirmable warning.
  if v_fleet_unit_id is not null and v_unit.vehicle_type = 'tractor' and v_trailer_id is null and v_proposed_total > 0 then
    raise exception using errcode = 'P0001', message = 'route.tractor_requires_trailer';
  end if;

  select coalesce(pg_catalog.jsonb_agg(x.value order by (x.value ->> 'purchase_order_item_id')::uuid),'[]'::jsonb) into v_sorted_lines from pg_catalog.jsonb_array_elements(v_line_results) x(value);
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('code','route.overallocation','purchase_order_item_id',x.value->'purchase_order_item_id','ordered_crates',x.value->'ordered_crates','assigned_elsewhere',x.value->'assigned_elsewhere','proposed_assigned_crates',x.value->'proposed_assigned_crates','excess_crates',x.value->'excess_crates') order by (x.value->>'purchase_order_item_id')::uuid),'[]'::jsonb) into v_overallocation_warnings from pg_catalog.jsonb_array_elements(v_sorted_lines) x(value) where (x.value->>'overallocated')::boolean;

  if v_fleet_unit_id is not null then
    select ec.effective_capacity_crates, ec.effective_max_payload_kg
      into v_effective_capacity_crates, v_effective_max_payload_kg
      from public.route_effective_capacity(v_unit.vehicle_type, v_unit.capacity_crates, v_unit.max_payload_kg,
             case when v_trailer_id is null then null else v_trailer.capacity_crates end,
             case when v_trailer_id is null then null else v_trailer.max_payload_kg end) ec;
    v_crates_exceeded := v_proposed_total > v_effective_capacity_crates;
    v_weight_exceeded := v_planned_load_weight_kg > v_effective_max_payload_kg;
  end if;

  if v_crates_exceeded then
    v_capacity_warnings := v_capacity_warnings || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'code','route.crate_capacity_exceeded','fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,
      'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
      'capacity_crates',v_effective_capacity_crates,'proposed_total_crates',v_proposed_total,
      'excess_crates',v_proposed_total-v_effective_capacity_crates::bigint));
  end if;
  if v_weight_exceeded then
    v_capacity_warnings := v_capacity_warnings || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'code','route.weight_capacity_exceeded','fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,
      'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
      'capacity_kg',v_effective_max_payload_kg,'planned_load_weight_kg',v_planned_load_weight_kg,
      'excess_kg',v_planned_load_weight_kg-v_effective_max_payload_kg));
  end if;
  v_warnings := v_overallocation_warnings || v_capacity_warnings;

  v_capacity := pg_catalog.jsonb_build_object('evaluated',v_fleet_unit_id is not null,'capacity_crates',v_effective_capacity_crates,'proposed_total_crates',v_proposed_total,'exceeded',v_crates_exceeded);
  v_weight_capacity := pg_catalog.jsonb_build_object('evaluated',v_fleet_unit_id is not null,'capacity_kg',v_effective_max_payload_kg,'proposed_total_kg',v_planned_load_weight_kg,'exceeded',v_weight_exceeded);

  if (pg_catalog.jsonb_array_length(v_overallocation_warnings)>0 or v_crates_exceeded or v_weight_exceeded) and not v_confirm_overallocation then
    perform public.route_release_operation_request(v_request_id,v_actor,'create',v_payload_hash);
    return pg_catalog.jsonb_build_object('status','requires_confirmation','data',pg_catalog.jsonb_build_object('route',null,'allocation',pg_catalog.jsonb_build_object('purchase_order_id',v_purchase_order_id,'route_id',null,'fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,'proposed_total_crates',v_proposed_total,'planned_load_weight_kg',v_planned_load_weight_kg,'capacity',v_capacity,'weight_capacity',v_weight_capacity,'lines',v_sorted_lines)),'warnings',v_warnings);
  end if;
  if exists(select 1 from public.routes where route_date=v_route_date and departure_order=v_departure_order) then raise exception using errcode='P0001', message='route.departure_order_conflict'; end if;
  insert into public.routes(purchase_order_id,origin,driver_id,fleet_unit_id,trailer_id,route_date,departure_order,estimated_to_farm_minutes,estimated_to_destination_minutes,distance_km,status,default_price_category,observations,
    fleet_unit_type_snapshot,fleet_unit_capacity_crates_snapshot,fleet_unit_max_payload_kg_snapshot,
    trailer_max_payload_kg_snapshot,effective_capacity_crates_snapshot,effective_max_payload_kg_snapshot,planned_load_weight_kg_snapshot)
  values(v_purchase_order_id,v_origin,v_driver_id,v_fleet_unit_id,v_trailer_id,v_route_date,v_departure_order,v_estimated_to_farm_minutes,v_estimated_to_destination_minutes,v_distance_km,'scheduled',v_default_price_category,v_observations,
    case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
    case when v_fleet_unit_id is null then null else v_unit.capacity_crates end,
    case when v_fleet_unit_id is null then null else v_unit.max_payload_kg end,
    case when v_trailer_id is null then null else v_trailer.max_payload_kg end,
    v_effective_capacity_crates, v_effective_max_payload_kg, v_planned_load_weight_kg)
  returning * into v_route;
  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    insert into public.route_lines(route_id,purchase_order_item_id,assigned_crates,planned_average_weight_kg,price_category,observations,display_order)
    values(v_route.id,(v_line->>'purchase_order_item_id')::uuid,(v_line->>'assigned_crates')::integer,(v_line->>'planned_average_weight_kg')::numeric(8,3),(v_line->>'price_category')::smallint,v_line->>'observations',(v_line->>'display_order')::integer);
  end loop;
  perform public.insert_route_event(v_route.id,'created',null,'scheduled',v_actor,clock_timestamp(),v_route.version,'{}'::jsonb);
  perform public.recompute_purchase_order_operational_status(v_purchase_order_id);
  v_result := pg_catalog.jsonb_build_object('status','ok','data',pg_catalog.jsonb_build_object('route',pg_catalog.jsonb_build_object('id',v_route.id,'code',v_route.code,'status',v_route.status),'allocation',pg_catalog.jsonb_build_object('purchase_order_id',v_purchase_order_id,'route_id',v_route.id,'fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,'proposed_total_crates',v_proposed_total,'planned_load_weight_kg',v_planned_load_weight_kg,'capacity',v_capacity,'weight_capacity',v_weight_capacity,'lines',v_sorted_lines)),'warnings',v_warnings);
  return public.route_complete_operation_request(v_request_id,v_actor,'create',v_payload_hash,v_result,v_route.id);
end;
$$;

alter function public.create_route(jsonb) owner to postgres;
revoke execute on function public.create_route(jsonb) from public, anon, service_role;
grant execute on function public.create_route(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 4. update_route: same vehicle-composition capacity logic, snapshots
--    recomputed unconditionally (matching how trailer_capacity_crates_
--    snapshot already refreshes unconditionally, even when the id is
--    unchanged, since a master-data edit - e.g. unit capacity changed -
--    would otherwise be missed on a Route that keeps the same fleet_unit_id).
-- -----------------------------------------------------------------------------
create or replace function public.update_route(p_payload jsonb)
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
  v_route_date date;
  v_departure_order integer;
  v_estimated_to_farm_minutes integer;
  v_estimated_to_destination_minutes integer;
  v_distance_km numeric(10,2);
  v_default_price_category smallint;
  v_driver_id uuid;
  v_fleet_unit_id uuid;
  v_trailer_id uuid;
  v_observations text;
  v_confirm_overallocation boolean;
  v_lines jsonb;
  v_line jsonb;
  v_item_id uuid;
  v_assigned_crates integer;
  v_weight numeric(8,3);
  v_line_category smallint;
  v_effective_category smallint;
  v_line_observations text;
  v_display_order integer;
  v_seen_items uuid[] := '{}'::uuid[];
  v_seen_orders integer[] := '{}'::integer[];
  v_canonical_lines jsonb := '[]'::jsonb;
  v_canonical jsonb;
  v_payload_hash text;
  v_reservation text;
  v_replay jsonb;
  v_constraint_name text;
  v_route_purchase_order_id uuid;
  v_order public.purchase_orders%rowtype;
  v_driver public.drivers%rowtype;
  v_unit public.fleet_units%rowtype;
  v_trailer public.trailers%rowtype;
  v_item public.purchase_order_items%rowtype;
  v_existing_route_line public.route_lines%rowtype;
  v_coverage record;
  v_line_results jsonb := '[]'::jsonb;
  v_sorted_lines jsonb;
  v_overallocation_warnings jsonb;
  v_capacity_warnings jsonb := '[]'::jsonb;
  v_capacity jsonb;
  v_weight_capacity jsonb;
  v_warnings jsonb;
  v_proposed_total bigint := 0;
  v_total_after bigint;
  v_remaining bigint;
  v_excess bigint;
  v_planned_load_weight_kg numeric(14,3) := 0;
  v_effective_capacity_crates integer;
  v_effective_max_payload_kg numeric(10,2);
  v_crates_exceeded boolean := false;
  v_weight_exceeded boolean := false;
  v_route public.routes%rowtype;
  v_result jsonb;
  v_today date := public.route_lima_date();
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

  if p_payload ? 'purchase_order_id' or p_payload ? 'expected_commercial_version' or p_payload ? 'origin'
     or p_payload ? 'code' or p_payload ? 'status'
     or p_payload ? 'supplier_id' or p_payload ? 'supplier_code_snapshot' or p_payload ? 'supplier_name_snapshot'
     or p_payload ? 'farm_id' or p_payload ? 'farm_code_snapshot' or p_payload ? 'farm_name_snapshot' or p_payload ? 'farm_zone_snapshot'
     or p_payload ? 'carrier_id' or p_payload ? 'carrier_code_snapshot' or p_payload ? 'carrier_name_snapshot'
     or p_payload ? 'destination' or p_payload ? 'destination_snapshot'
     or p_payload ? 'purchase_order_code_snapshot' or p_payload ? 'source_commercial_version' then
    raise exception using errcode = 'P0001', message = 'route.immutable_source_logistics';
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
  if not p_payload ? 'route_date'
     or pg_catalog.jsonb_typeof(p_payload -> 'route_date') <> 'string'
     or p_payload ->> 'route_date' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'departure_order'
     or pg_catalog.jsonb_typeof(p_payload -> 'departure_order') <> 'number'
     or p_payload ->> 'departure_order' !~ '^[1-9][0-9]*$'
     or pg_catalog.char_length(p_payload ->> 'departure_order') > 10 then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if not p_payload ? 'default_price_category'
     or pg_catalog.jsonb_typeof(p_payload -> 'default_price_category') <> 'number'
     or p_payload ->> 'default_price_category' !~ '^[1-4]$' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  begin v_request_id := (p_payload ->> 'request_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_route_id := (p_payload ->> 'route_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_expected_route_version := (p_payload ->> 'expected_route_version')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_route_date := (p_payload ->> 'route_date')::date; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  begin v_departure_order := (p_payload ->> 'departure_order')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  v_default_price_category := (p_payload ->> 'default_price_category')::smallint;

  if not p_payload ? 'estimated_to_farm_minutes' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'estimated_to_farm_minutes' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'estimated_to_farm_minutes') <> 'number' or p_payload ->> 'estimated_to_farm_minutes' !~ '^[0-9]+$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_estimated_to_farm_minutes := (p_payload ->> 'estimated_to_farm_minutes')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if not p_payload ? 'estimated_to_destination_minutes' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'estimated_to_destination_minutes' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'estimated_to_destination_minutes') <> 'number' or p_payload ->> 'estimated_to_destination_minutes' !~ '^[0-9]+$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_estimated_to_destination_minutes := (p_payload ->> 'estimated_to_destination_minutes')::integer; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if not p_payload ? 'distance_km' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'distance_km' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'distance_km') <> 'number' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_distance_km := (p_payload ->> 'distance_km')::numeric(10,2); exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
    if v_distance_km < 0 then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  end if;

  if not p_payload ? 'driver_id' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'driver_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'driver_id') <> 'string' or p_payload ->> 'driver_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_driver_id := (p_payload ->> 'driver_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if not p_payload ? 'fleet_unit_id' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'fleet_unit_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'fleet_unit_id') <> 'string' or p_payload ->> 'fleet_unit_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_fleet_unit_id := (p_payload ->> 'fleet_unit_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;
  if not p_payload ? 'trailer_id' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'trailer_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'trailer_id') <> 'string' or p_payload ->> 'trailer_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
    begin v_trailer_id := (p_payload ->> 'trailer_id')::uuid; exception when others then raise exception using errcode='P0001', message='route.invalid_payload'; end;
  end if;

  if not p_payload ? 'observations' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  if p_payload -> 'observations' <> 'null'::jsonb and pg_catalog.jsonb_typeof(p_payload -> 'observations') <> 'string' then raise exception using errcode='P0001', message='route.invalid_payload'; end if;
  v_observations := public.route_normalize_optional_text(p_payload ->> 'observations');
  if v_observations is not null and pg_catalog.char_length(v_observations) > 2000 then raise exception using errcode='P0001', message='route.invalid_payload'; end if;

  if pg_catalog.jsonb_typeof(p_payload -> 'confirm_overallocation') = 'null' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  if p_payload ? 'confirm_overallocation'
     and pg_catalog.jsonb_typeof(p_payload -> 'confirm_overallocation') <> 'boolean' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_confirm_overallocation := coalesce((p_payload ->> 'confirm_overallocation')::boolean, false);

  if not p_payload ? 'lines' or pg_catalog.jsonb_typeof(p_payload -> 'lines') <> 'array' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;
  v_lines := p_payload -> 'lines';

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_lines) x(value) loop
    if pg_catalog.jsonb_typeof(v_line) <> 'object'
       or pg_catalog.jsonb_typeof(v_line -> 'purchase_order_item_id') <> 'string'
       or v_line ->> 'purchase_order_item_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
       or pg_catalog.jsonb_typeof(v_line -> 'assigned_crates') <> 'number'
       or v_line ->> 'assigned_crates' !~ '^(0|[1-9][0-9]*)$'
       or pg_catalog.jsonb_typeof(v_line -> 'planned_average_weight_kg') <> 'number'
       or pg_catalog.jsonb_typeof(v_line -> 'display_order') <> 'number'
       or v_line ->> 'display_order' !~ '^[1-9][0-9]*$' then
      raise exception using errcode='P0001', message='route.line_mismatch';
    end if;
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    begin
      v_assigned_crates := (v_line ->> 'assigned_crates')::integer;
      v_weight := (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
      v_display_order := (v_line ->> 'display_order')::integer;
    exception when others then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end;
    if v_item_id = any(v_seen_items) or v_display_order = any(v_seen_orders) or v_weight <= 0 then
      raise exception using errcode='P0001', message='route.line_mismatch';
    end if;
    if v_line ? 'price_category' and v_line -> 'price_category' <> 'null'::jsonb then
      if pg_catalog.jsonb_typeof(v_line -> 'price_category') <> 'number' or v_line ->> 'price_category' !~ '^[1-4]$' then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
      v_line_category := (v_line ->> 'price_category')::smallint;
    else
      v_line_category := null;
    end if;
    v_effective_category := coalesce(v_line_category, v_default_price_category);
    v_line_observations := public.route_normalize_optional_text(v_line ->> 'observations');
    if v_line_observations is not null and pg_catalog.char_length(v_line_observations) > 2000 then
      raise exception using errcode='P0001', message='route.line_mismatch';
    end if;
    v_canonical_lines := v_canonical_lines || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'purchase_order_item_id', v_item_id, 'assigned_crates', v_assigned_crates,
      'planned_average_weight_kg', v_weight, 'price_category', v_effective_category,
      'observations', v_line_observations, 'display_order', v_display_order));
    v_seen_items := pg_catalog.array_append(v_seen_items, v_item_id);
    v_seen_orders := pg_catalog.array_append(v_seen_orders, v_display_order);
  end loop;
  select coalesce(pg_catalog.jsonb_agg(x.value order by (x.value ->> 'purchase_order_item_id')::uuid), '[]'::jsonb) into v_canonical_lines
    from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value);

  v_canonical := pg_catalog.jsonb_build_object(
    'route_id', v_route_id, 'expected_route_version', v_expected_route_version,
    'route_date', v_route_date, 'departure_order', v_departure_order,
    'estimated_to_farm_minutes', v_estimated_to_farm_minutes, 'estimated_to_destination_minutes', v_estimated_to_destination_minutes,
    'distance_km', v_distance_km, 'default_price_category', v_default_price_category,
    'driver_id', v_driver_id, 'fleet_unit_id', v_fleet_unit_id, 'trailer_id', v_trailer_id,
    'observations', v_observations, 'confirm_overallocation', v_confirm_overallocation, 'lines', v_canonical_lines);
  v_payload_hash := public.route_hash_canonical_payload(v_canonical);

  select r.purchase_order_id into v_route_purchase_order_id from public.routes r where r.id = v_route_id;
  if not found then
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
    from public.route_reserve_operation_request(v_request_id, v_actor, 'update', v_route_purchase_order_id, v_route_id, v_payload_hash);
  exception when foreign_key_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'route_operation_requests_route_id_fkey' then
      raise exception using errcode='P0001', message='route.not_found';
    end if;
    raise;
  end;
  if v_reservation = 'replay' then return v_replay; end if;
  if v_reservation = 'pending' then raise exception using errcode='P0001', message='route.internal_request_reservation'; end if;

  if v_route.status <> 'scheduled' then
    raise exception using errcode = 'P0001', message = 'route.invalid_transition';
  end if;
  if v_route.version <> v_expected_route_version then
    raise exception using errcode = 'P0001', message = 'route.version_conflict';
  end if;

  if v_route_date < v_order.dispatch_date then
    raise exception using errcode = 'P0001', message = 'route.route_date_before_dispatch_date';
  end if;
  if v_route_date < v_today then
    raise exception using errcode = 'P0001', message = 'route.route_date_in_past';
  end if;

  if v_driver_id is not null then
    select * into v_driver from public.drivers where id = v_driver_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_driver.status <> 'active' then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
  end if;
  if v_fleet_unit_id is not null then
    select * into v_unit from public.fleet_units where id = v_fleet_unit_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_unit.status <> 'active' then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
  end if;
  if v_trailer_id is not null then
    select * into v_trailer from public.trailers where id = v_trailer_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_trailer.status <> 'active' then raise exception using errcode='P0001', message='route.catalog_inactive'; end if;
  end if;

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    select * into v_item from public.purchase_order_items where id = v_item_id and purchase_order_id = v_route.purchase_order_id for update;
    if not found then raise exception using errcode='P0001', message='route.line_mismatch'; end if;
    v_planned_load_weight_kg := v_planned_load_weight_kg + (v_line ->> 'assigned_crates')::numeric * v_item.birds_per_crate * (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
  end loop;

  perform 1 from public.route_lines where route_id = v_route_id order by id for update;

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    v_assigned_crates := (v_line ->> 'assigned_crates')::integer;
    select * into v_coverage from public.route_assigned_coverage(v_item_id, v_route_id);
    v_total_after := v_coverage.assigned_elsewhere + v_assigned_crates::bigint;
    v_remaining := greatest(v_coverage.ordered_crates::bigint - v_total_after, 0::bigint);
    v_excess := greatest(v_total_after - v_coverage.ordered_crates::bigint, 0::bigint);
    v_line_results := v_line_results || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'purchase_order_item_id', v_item_id, 'ordered_crates', v_coverage.ordered_crates,
      'assigned_elsewhere', v_coverage.assigned_elsewhere, 'actual_covered', v_coverage.actual_covered,
      'proposed_assigned_crates', v_assigned_crates, 'remaining_crates', v_remaining,
      'excess_crates', v_excess, 'overallocated', v_excess > 0));
    v_proposed_total := v_proposed_total + v_assigned_crates::bigint;
  end loop;

  -- HARD BLOCK: never bypassable, checked before any confirmable warning.
  if v_fleet_unit_id is not null and v_unit.vehicle_type = 'tractor' and v_trailer_id is null and v_proposed_total > 0 then
    raise exception using errcode = 'P0001', message = 'route.tractor_requires_trailer';
  end if;

  select coalesce(pg_catalog.jsonb_agg(x.value order by (x.value ->> 'purchase_order_item_id')::uuid), '[]'::jsonb) into v_sorted_lines
    from pg_catalog.jsonb_array_elements(v_line_results) x(value);
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('code','route.overallocation','purchase_order_item_id',x.value->'purchase_order_item_id','ordered_crates',x.value->'ordered_crates','assigned_elsewhere',x.value->'assigned_elsewhere','proposed_assigned_crates',x.value->'proposed_assigned_crates','excess_crates',x.value->'excess_crates') order by (x.value->>'purchase_order_item_id')::uuid), '[]'::jsonb) into v_overallocation_warnings
    from pg_catalog.jsonb_array_elements(v_sorted_lines) x(value) where (x.value->>'overallocated')::boolean;

  if v_fleet_unit_id is not null then
    select ec.effective_capacity_crates, ec.effective_max_payload_kg
      into v_effective_capacity_crates, v_effective_max_payload_kg
      from public.route_effective_capacity(v_unit.vehicle_type, v_unit.capacity_crates, v_unit.max_payload_kg,
             case when v_trailer_id is null then null else v_trailer.capacity_crates end,
             case when v_trailer_id is null then null else v_trailer.max_payload_kg end) ec;
    v_crates_exceeded := v_proposed_total > v_effective_capacity_crates;
    v_weight_exceeded := v_planned_load_weight_kg > v_effective_max_payload_kg;
  end if;

  if v_crates_exceeded then
    v_capacity_warnings := v_capacity_warnings || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'code','route.crate_capacity_exceeded','fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,
      'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
      'capacity_crates',v_effective_capacity_crates,'proposed_total_crates',v_proposed_total,
      'excess_crates',v_proposed_total-v_effective_capacity_crates::bigint));
  end if;
  if v_weight_exceeded then
    v_capacity_warnings := v_capacity_warnings || pg_catalog.jsonb_build_array(pg_catalog.jsonb_build_object(
      'code','route.weight_capacity_exceeded','fleet_unit_id',v_fleet_unit_id,'trailer_id',v_trailer_id,
      'vehicle_type',case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
      'capacity_kg',v_effective_max_payload_kg,'planned_load_weight_kg',v_planned_load_weight_kg,
      'excess_kg',v_planned_load_weight_kg-v_effective_max_payload_kg));
  end if;
  v_warnings := v_overallocation_warnings || v_capacity_warnings;

  v_capacity := pg_catalog.jsonb_build_object('evaluated',v_fleet_unit_id is not null,'capacity_crates',v_effective_capacity_crates,'proposed_total_crates',v_proposed_total,'exceeded',v_crates_exceeded);
  v_weight_capacity := pg_catalog.jsonb_build_object('evaluated',v_fleet_unit_id is not null,'capacity_kg',v_effective_max_payload_kg,'proposed_total_kg',v_planned_load_weight_kg,'exceeded',v_weight_exceeded);

  if (pg_catalog.jsonb_array_length(v_overallocation_warnings) > 0 or v_crates_exceeded or v_weight_exceeded) and not v_confirm_overallocation then
    perform public.route_release_operation_request(v_request_id, v_actor, 'update', v_payload_hash);
    return pg_catalog.jsonb_build_object(
      'status', 'requires_confirmation',
      'data', pg_catalog.jsonb_build_object(
        'route', null,
        'allocation', pg_catalog.jsonb_build_object(
          'purchase_order_id', v_route.purchase_order_id, 'route_id', v_route_id, 'fleet_unit_id', v_fleet_unit_id, 'trailer_id', v_trailer_id,
          'vehicle_type', case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
          'proposed_total_crates', v_proposed_total, 'planned_load_weight_kg', v_planned_load_weight_kg,
          'capacity', v_capacity, 'weight_capacity', v_weight_capacity, 'lines', v_sorted_lines)),
      'warnings', v_warnings);
  end if;

  if exists (
    select 1 from public.routes
     where route_date = v_route_date and departure_order = v_departure_order and id <> v_route_id
  ) then
    raise exception using errcode='P0001', message='route.departure_order_conflict';
  end if;

  delete from public.route_lines where route_id = v_route_id and not (purchase_order_item_id = any(v_seen_items));

  with forbidden as (
    select display_order::bigint as v from public.route_lines where route_id = v_route_id
    union
    select (x.value ->> 'display_order')::bigint from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value)
  ), retained as (
    select id, pg_catalog.row_number() over (order by id) as rn from public.route_lines where route_id = v_route_id
  ), free_slots as (
    select gs as slot, pg_catalog.row_number() over (order by gs) as rn
      from pg_catalog.generate_series(
             0,
             ((select count(*) from forbidden) + (select count(*) from retained) - 1)::integer
           ) as gs
     where gs not in (select v from forbidden)
  )
  update public.route_lines rl
     set display_order = f.slot
    from retained r
    join free_slots f on f.rn = r.rn
   where rl.id = r.id;

  for v_line in select x.value from pg_catalog.jsonb_array_elements(v_canonical_lines) x(value) order by (x.value ->> 'purchase_order_item_id')::uuid loop
    v_item_id := (v_line ->> 'purchase_order_item_id')::uuid;
    v_assigned_crates := (v_line ->> 'assigned_crates')::integer;
    v_weight := (v_line ->> 'planned_average_weight_kg')::numeric(8,3);
    v_effective_category := (v_line ->> 'price_category')::smallint;
    v_line_observations := v_line ->> 'observations';
    v_display_order := (v_line ->> 'display_order')::integer;

    select * into v_existing_route_line from public.route_lines where route_id = v_route_id and purchase_order_item_id = v_item_id;
    if found then
      if v_weight < v_existing_route_line.minimum_weight_kg_snapshot or v_weight > v_existing_route_line.maximum_weight_kg_snapshot then
        raise exception using errcode='P0001', message='route.line_mismatch';
      end if;
      update public.route_lines
         set assigned_crates = v_assigned_crates,
             planned_average_weight_kg = v_weight,
             price_category = v_effective_category,
             observations = v_line_observations,
             display_order = v_display_order
       where id = v_existing_route_line.id;
    else
      select * into v_item from public.purchase_order_items where id = v_item_id;
      if v_weight < v_item.requested_min_weight or v_weight > v_item.requested_max_weight then
        raise exception using errcode='P0001', message='route.line_mismatch';
      end if;
      insert into public.route_lines(route_id, purchase_order_item_id, assigned_crates, planned_average_weight_kg, price_category, observations, display_order)
      values (v_route_id, v_item_id, v_assigned_crates, v_weight, v_effective_category, v_line_observations, v_display_order);
    end if;
  end loop;

  begin
    update public.routes
       set route_date = v_route_date,
           departure_order = v_departure_order,
           estimated_to_farm_minutes = v_estimated_to_farm_minutes,
           estimated_to_destination_minutes = v_estimated_to_destination_minutes,
           distance_km = v_distance_km,
           default_price_category = v_default_price_category,
           driver_id = v_driver_id,
           driver_code_snapshot = case when v_driver_id is null then null else v_driver.code end,
           driver_name_snapshot = case when v_driver_id is null then null else v_driver.full_name end,
           fleet_unit_id = v_fleet_unit_id,
           fleet_unit_code_snapshot = case when v_fleet_unit_id is null then null else v_unit.code end,
           fleet_unit_plate_snapshot = case when v_fleet_unit_id is null then null else v_unit.plate end,
           fleet_unit_type_snapshot = case when v_fleet_unit_id is null then null else v_unit.vehicle_type end,
           fleet_unit_capacity_crates_snapshot = case when v_fleet_unit_id is null then null else v_unit.capacity_crates end,
           fleet_unit_max_payload_kg_snapshot = case when v_fleet_unit_id is null then null else v_unit.max_payload_kg end,
           trailer_id = v_trailer_id,
           trailer_code_snapshot = case when v_trailer_id is null then null else v_trailer.code end,
           trailer_plate_snapshot = case when v_trailer_id is null then null else v_trailer.plate end,
           trailer_capacity_crates_snapshot = case when v_trailer_id is null then null else v_trailer.capacity_crates end,
           trailer_max_payload_kg_snapshot = case when v_trailer_id is null then null else v_trailer.max_payload_kg end,
           effective_capacity_crates_snapshot = v_effective_capacity_crates,
           effective_max_payload_kg_snapshot = v_effective_max_payload_kg,
           planned_load_weight_kg_snapshot = v_planned_load_weight_kg,
           observations = v_observations,
           version = v_route.version + 1
     where id = v_route_id
    returning * into v_route;
  exception when unique_violation then
    get stacked diagnostics v_constraint_name = constraint_name;
    if v_constraint_name = 'routes_date_departure_unique' then
      raise exception using errcode='P0001', message='route.departure_order_conflict';
    end if;
    raise;
  end;

  perform public.insert_route_event(v_route.id, 'updated', null, null, v_actor, clock_timestamp(), v_route.version, '{}'::jsonb);
  perform public.recompute_purchase_order_operational_status(v_route.purchase_order_id);

  v_result := pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'route', pg_catalog.jsonb_build_object('id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version)),
    'warnings', v_warnings);
  return public.route_complete_operation_request(v_request_id, v_actor, 'update', v_payload_hash, v_result, v_route.id);
end;
$$;

alter function public.update_route(jsonb) owner to postgres;
revoke execute on function public.update_route(jsonb) from public, anon, service_role;
grant execute on function public.update_route(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 5. list_routes_operational: durable state only, read straight from Route
--    snapshots - never recomputed from the current fleet_units/trailers
--    catalog, matching this RPC's existing "no live recompute" contract.
--    capacity_exceeded is kept (now covering both dimensions, so existing
--    consumers keep working) and capacity_crates_exceeded/capacity_weight_
--    exceeded are added so the UI can explain which dimension exceeded.
-- -----------------------------------------------------------------------------
create or replace function public.list_routes_operational(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_route_date_from date;
  v_route_date_to date;
  v_statuses text[];
  v_status_elem jsonb;
  v_status_text text;
  v_purchase_order_id uuid;
  v_limit integer;
  v_offset integer;
  v_items jsonb;
  v_returned integer;
  v_has_more boolean;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
    raise exception using errcode = 'P0001', message = 'route.forbidden';
  end if;
  if p_payload is null or pg_catalog.jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  if p_payload ? 'route_date_from' and p_payload -> 'route_date_from' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'route_date_from') <> 'string'
       or p_payload ->> 'route_date_from' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    begin
      v_route_date_from := (p_payload ->> 'route_date_from')::date;
    exception when others then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end;
  end if;

  if p_payload ? 'route_date_to' and p_payload -> 'route_date_to' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'route_date_to') <> 'string'
       or p_payload ->> 'route_date_to' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    begin
      v_route_date_to := (p_payload ->> 'route_date_to')::date;
    exception when others then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end;
  end if;

  if v_route_date_from is not null and v_route_date_to is not null and v_route_date_from > v_route_date_to then
    raise exception using errcode = 'P0001', message = 'route.invalid_payload';
  end if;

  if p_payload ? 'statuses' and p_payload -> 'statuses' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'statuses') <> 'array'
       or pg_catalog.jsonb_array_length(p_payload -> 'statuses') = 0 then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    for v_status_elem in select x.value from pg_catalog.jsonb_array_elements(p_payload -> 'statuses') x(value) loop
      if pg_catalog.jsonb_typeof(v_status_elem) <> 'string' then
        raise exception using errcode = 'P0001', message = 'route.invalid_payload';
      end if;
      v_status_text := v_status_elem #>> '{}';
      if v_status_text not in ('scheduled', 'moving', 'at_farm', 'loading', 'completed', 'cancelled', 'annulled') then
        raise exception using errcode = 'P0001', message = 'route.invalid_payload';
      end if;
      v_statuses := pg_catalog.array_append(v_statuses, v_status_text);
    end loop;
  end if;

  if p_payload ? 'purchase_order_id' and p_payload -> 'purchase_order_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'purchase_order_id') <> 'string'
       or p_payload ->> 'purchase_order_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    v_purchase_order_id := (p_payload ->> 'purchase_order_id')::uuid;
  end if;

  if p_payload ? 'limit' and p_payload -> 'limit' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'limit') <> 'number'
       or p_payload ->> 'limit' !~ '^[0-9]+$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    begin
      v_limit := (p_payload ->> 'limit')::integer;
    exception when others then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end;
    if v_limit < 1 or v_limit > 200 then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
  else
    v_limit := 50;
  end if;

  if p_payload ? 'offset' and p_payload -> 'offset' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'offset') <> 'number'
       or p_payload ->> 'offset' !~ '^[0-9]+$' then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end if;
    begin
      v_offset := (p_payload ->> 'offset')::integer;
    exception when others then
      raise exception using errcode = 'P0001', message = 'route.invalid_payload';
    end;
  else
    v_offset := 0;
  end if;

  -- filtered: fetch at most limit+1 rows for the requested page, respecting the locked sort order.
  -- ranked: re-numbers those (<= limit+1) rows 1..N relative to just this page, so "page_rn > limit"
  -- identifies the one extra lookahead row without a second COUNT(*) query.
  -- aggregated: one scalar-subquery sum per route (never a join that multiplies rows).
  with filtered as (
    select r.*
      from public.routes r
     where (v_route_date_from is null or r.route_date >= v_route_date_from)
       and (v_route_date_to is null or r.route_date <= v_route_date_to)
       and (v_statuses is null or r.status = any(v_statuses))
       and (v_purchase_order_id is null or r.purchase_order_id = v_purchase_order_id)
     order by r.route_date desc, r.departure_order asc, r.created_at desc, r.id desc
     limit v_limit + 1
    offset v_offset
  ), ranked as (
    select f.*,
           pg_catalog.row_number() over (
             order by f.route_date desc, f.departure_order asc, f.created_at desc, f.id desc
           ) as page_rn
      from filtered f
  ), aggregated as (
    select r.*,
           coalesce((select pg_catalog.sum(rl.assigned_crates) from public.route_lines rl where rl.route_id = r.id), 0) as assigned_crates_total
      from ranked r
  )
  select
    coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'id', a.id, 'code', a.code, 'status', a.status, 'version', a.version,
        'route_date', a.route_date, 'departure_order', a.departure_order,
        'origin', a.origin, 'destination', a.destination_snapshot,
        'purchase_order_id', a.purchase_order_id, 'purchase_order_code', a.purchase_order_code_snapshot,
        'supplier_id', a.supplier_id, 'supplier_code', a.supplier_code_snapshot, 'supplier_name', a.supplier_name_snapshot,
        'farm_id', a.farm_id, 'farm_code', a.farm_code_snapshot, 'farm_name', a.farm_name_snapshot, 'farm_zone', a.farm_zone_snapshot,
        'carrier_id', a.carrier_id, 'carrier_code', a.carrier_code_snapshot, 'carrier_name', a.carrier_name_snapshot,
        'driver_id', a.driver_id, 'driver_code', a.driver_code_snapshot, 'driver_name', a.driver_name_snapshot,
        'fleet_unit_id', a.fleet_unit_id, 'fleet_unit_plate', a.fleet_unit_plate_snapshot,
        'fleet_unit_type', a.fleet_unit_type_snapshot,
        'fleet_unit_capacity_crates', a.fleet_unit_capacity_crates_snapshot,
        'fleet_unit_max_payload_kg', a.fleet_unit_max_payload_kg_snapshot,
        'trailer_id', a.trailer_id, 'trailer_plate', a.trailer_plate_snapshot, 'trailer_capacity_crates', a.trailer_capacity_crates_snapshot,
        'trailer_max_payload_kg', a.trailer_max_payload_kg_snapshot,
        'effective_capacity_crates', a.effective_capacity_crates_snapshot,
        'effective_max_payload_kg', a.effective_max_payload_kg_snapshot,
        'planned_load_weight_kg', a.planned_load_weight_kg_snapshot,
        'assigned_crates_total', a.assigned_crates_total,
        'capacity_crates_exceeded', case when a.effective_capacity_crates_snapshot is null then null
                                          else a.assigned_crates_total > a.effective_capacity_crates_snapshot end,
        'capacity_weight_exceeded', case when a.effective_max_payload_kg_snapshot is null then null
                                          else a.planned_load_weight_kg_snapshot > a.effective_max_payload_kg_snapshot end,
        'capacity_exceeded', case when a.effective_capacity_crates_snapshot is null and a.effective_max_payload_kg_snapshot is null then null
                                   else coalesce(a.assigned_crates_total > a.effective_capacity_crates_snapshot, false)
                                        or coalesce(a.planned_load_weight_kg_snapshot > a.effective_max_payload_kg_snapshot, false) end,
        'created_at', a.created_at, 'updated_at', a.updated_at
      ) order by a.page_rn) filter (where a.page_rn <= v_limit), '[]'::jsonb),
    pg_catalog.count(*) filter (where a.page_rn <= v_limit),
    coalesce(pg_catalog.bool_or(a.page_rn > v_limit), false)
    into v_items, v_returned, v_has_more
    from aggregated a;

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'items', v_items,
      'pagination', pg_catalog.jsonb_build_object(
        'limit', v_limit, 'offset', v_offset, 'returned', v_returned, 'has_more', v_has_more)),
    'warnings', '[]'::jsonb);
end;
$$;

alter function public.list_routes_operational(jsonb) owner to postgres;
comment on function public.list_routes_operational(jsonb) is
  'Read-only Route operational summary listing for Administrator/T1; one row per Route, no lines/events, no reservation, no locks. Capacity fields are Route snapshots, never a live recompute against the current fleet_units/trailers catalog.';
revoke execute on function public.list_routes_operational(jsonb) from public, anon, service_role;
grant execute on function public.list_routes_operational(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 6. route_detail: same durable-snapshot capacity fields, added as an extra
--    chunk (this function is already split with || to stay under
--    PostgreSQL's 100-argument-per-call limit for jsonb_build_object).
-- -----------------------------------------------------------------------------
create or replace function public.route_detail(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_route_id uuid;
  v_route public.routes%rowtype;
  v_assigned_crates_total bigint;
  v_lines jsonb;
  v_events jsonb;
  v_route_json jsonb;
begin
  if auth.uid() is null then
    raise exception using errcode = 'P0001', message = 'route.unauthenticated';
  end if;
  if not public.is_active_user()
     or public.current_user_role() not in ('administrator'::public.app_role, 't1_programmer'::public.app_role) then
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

  select * into v_route from public.routes where id = v_route_id;
  if not found then
    raise exception using errcode = 'P0001', message = 'route.not_found';
  end if;

  select coalesce(pg_catalog.sum(rl.assigned_crates), 0) into v_assigned_crates_total
    from public.route_lines rl where rl.route_id = v_route_id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', l.id, 'purchase_order_item_id', l.purchase_order_item_id,
      'product_id', l.product_id, 'product_code', l.product_code_snapshot, 'product_name', l.product_name_snapshot,
      'ordered_crates', l.ordered_crates_snapshot, 'assigned_crates', l.assigned_crates, 'actual_crates', l.actual_crates,
      'birds_per_crate', l.birds_per_crate_snapshot,
      'minimum_weight_kg', l.minimum_weight_kg_snapshot, 'maximum_weight_kg', l.maximum_weight_kg_snapshot,
      'planned_average_weight_kg', l.planned_average_weight_kg, 'actual_average_weight_kg', l.actual_average_weight_kg,
      'price_per_kg', l.price_per_kg_snapshot, 'price_category', l.price_category,
      'observations', l.observations, 'display_order', l.display_order,
      'created_at', l.created_at, 'updated_at', l.updated_at
    ) order by l.display_order asc, l.id asc), '[]'::jsonb) into v_lines
    from public.route_lines l where l.route_id = v_route_id;

  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', e.id, 'event_type', e.event_type, 'from_status', e.from_status, 'to_status', e.to_status,
      'actor_profile_id', e.actor_profile_id, 'occurred_at', e.occurred_at, 'route_version', e.route_version,
      'payload', e.payload, 'created_at', e.created_at
    ) order by e.occurred_at desc, e.id desc), '[]'::jsonb) into v_events
    from public.route_events e where e.route_id = v_route_id;

  v_route_json :=
    pg_catalog.jsonb_build_object(
      'id', v_route.id, 'code', v_route.code, 'status', v_route.status, 'version', v_route.version,
      'purchase_order_id', v_route.purchase_order_id, 'purchase_order_code', v_route.purchase_order_code_snapshot,
      'source_commercial_version', v_route.source_commercial_version,
      'route_date', v_route.route_date, 'departure_order', v_route.departure_order,
      'origin', v_route.origin, 'destination', v_route.destination_snapshot,
      'supplier_id', v_route.supplier_id, 'supplier_code', v_route.supplier_code_snapshot, 'supplier_name', v_route.supplier_name_snapshot,
      'farm_id', v_route.farm_id
    )
    || pg_catalog.jsonb_build_object(
      'farm_code', v_route.farm_code_snapshot, 'farm_name', v_route.farm_name_snapshot, 'farm_zone', v_route.farm_zone_snapshot,
      'carrier_id', v_route.carrier_id, 'carrier_code', v_route.carrier_code_snapshot, 'carrier_name', v_route.carrier_name_snapshot,
      'default_price_category', v_route.default_price_category,
      'estimated_to_farm_minutes', v_route.estimated_to_farm_minutes, 'estimated_to_destination_minutes', v_route.estimated_to_destination_minutes,
      'distance_km', v_route.distance_km,
      'driver_id', v_route.driver_id, 'driver_code', v_route.driver_code_snapshot, 'driver_name', v_route.driver_name_snapshot,
      'fleet_unit_id', v_route.fleet_unit_id, 'fleet_unit_code', v_route.fleet_unit_code_snapshot
    )
    || pg_catalog.jsonb_build_object(
      'fleet_unit_plate', v_route.fleet_unit_plate_snapshot,
      'trailer_id', v_route.trailer_id, 'trailer_code', v_route.trailer_code_snapshot, 'trailer_plate', v_route.trailer_plate_snapshot, 'trailer_capacity_crates', v_route.trailer_capacity_crates_snapshot,
      'assigned_crates_total', v_assigned_crates_total,
      'observations', v_route.observations,
      'departed_origin_at', v_route.departed_origin_at, 'started_by', v_route.started_by,
      'arrived_farm_at', v_route.arrived_farm_at, 'arrived_farm_by', v_route.arrived_farm_by,
      'loading_started_at', v_route.loading_started_at, 'loading_started_by', v_route.loading_started_by,
      'loading_completed_at', v_route.loading_completed_at
    )
    || pg_catalog.jsonb_build_object(
      'departed_farm_at', v_route.departed_farm_at, 'departed_farm_by', v_route.departed_farm_by,
      'arrived_destination_at', v_route.arrived_destination_at,
      'completed_at', v_route.completed_at, 'completed_by', v_route.completed_by,
      'cancelled_at', v_route.cancelled_at, 'cancelled_by', v_route.cancelled_by, 'cancel_reason', v_route.cancel_reason,
      'annulled_at', v_route.annulled_at, 'annulled_by', v_route.annulled_by, 'annul_reason', v_route.annul_reason,
      'created_at', v_route.created_at, 'updated_at', v_route.updated_at
    )
    || pg_catalog.jsonb_build_object(
      'fleet_unit_type', v_route.fleet_unit_type_snapshot,
      'fleet_unit_capacity_crates', v_route.fleet_unit_capacity_crates_snapshot,
      'fleet_unit_max_payload_kg', v_route.fleet_unit_max_payload_kg_snapshot,
      'trailer_max_payload_kg', v_route.trailer_max_payload_kg_snapshot,
      'effective_capacity_crates', v_route.effective_capacity_crates_snapshot,
      'effective_max_payload_kg', v_route.effective_max_payload_kg_snapshot,
      'planned_load_weight_kg', v_route.planned_load_weight_kg_snapshot,
      'capacity_crates_exceeded', case when v_route.effective_capacity_crates_snapshot is null then null
                                        else v_assigned_crates_total > v_route.effective_capacity_crates_snapshot end,
      'capacity_weight_exceeded', case when v_route.effective_max_payload_kg_snapshot is null then null
                                        else v_route.planned_load_weight_kg_snapshot > v_route.effective_max_payload_kg_snapshot end,
      'capacity_exceeded', case when v_route.effective_capacity_crates_snapshot is null and v_route.effective_max_payload_kg_snapshot is null then null
                                 else coalesce(v_assigned_crates_total > v_route.effective_capacity_crates_snapshot, false)
                                      or coalesce(v_route.planned_load_weight_kg_snapshot > v_route.effective_max_payload_kg_snapshot, false) end
    )
    || pg_catalog.jsonb_build_object(
      'lines', v_lines,
      'events', v_events
    );

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object(
      'route', v_route_json
    ),
    'warnings', '[]'::jsonb);
end;
$$;

alter function public.route_detail(jsonb) owner to postgres;
comment on function public.route_detail(jsonb) is
  'Read-only single-Route detail for Administrator/T1: full header, all route_lines, all route_events; no writes, no locks. Capacity fields are Route snapshots, never a live recompute against the current fleet_units/trailers catalog.';
revoke execute on function public.route_detail(jsonb) from public, anon, service_role;
grant execute on function public.route_detail(jsonb) to authenticated;

-- -----------------------------------------------------------------------------
-- 7. driver_route_detail: adds effective_capacity_crates/kg and
--    planned_load_weight_kg only - useful operational context, still no
--    financial fields (price_per_kg/price_category/reference amounts stay
--    excluded), no unit/trailer own-capacity breakdown (that is
--    administrative context, not needed by the Driver).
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
      'observations', v_route.observations,
      'estimated_to_farm_minutes', v_route.estimated_to_farm_minutes,
      'estimated_to_destination_minutes', v_route.estimated_to_destination_minutes,
      'distance_km', v_route.distance_km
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
    || pg_catalog.jsonb_build_object('lines', v_lines);

  return pg_catalog.jsonb_build_object(
    'status', 'ok',
    'data', pg_catalog.jsonb_build_object('route', v_route_json),
    'warnings', '[]'::jsonb);
end;
$$;

alter function public.driver_route_detail(jsonb) owner to postgres;
comment on function public.driver_route_detail(jsonb) is
  'Read-only single-Route detail for the calling Driver only; validates route.driver_id matches the resolved driver. No financial fields, no events. Includes version (expected_route_version for the lifecycle transition RPCs), each line''s purchase_order_item_id, and effective_capacity_crates/effective_max_payload_kg/planned_load_weight_kg as safe operational context (Route snapshots, no unit/trailer own-capacity breakdown).';
revoke execute on function public.driver_route_detail(jsonb) from public, anon, service_role;
grant execute on function public.driver_route_detail(jsonb) to authenticated;

commit;
