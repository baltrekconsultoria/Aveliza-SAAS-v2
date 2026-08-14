-- =============================================================================
-- Migration: preview_route_allocation_active_states
--
-- HOTFIX — ACTIVE ROUTE PREVIEW + NOTIFICATIONS REALTIME SUBSCRIPTION.
--
-- preview_route_allocation(jsonb) still rejected any p_payload.route_id whose
-- Route wasn't 'scheduled' with route.invalid_transition, left over from
-- before T1-ACTIVE-ROUTE-EDIT widened update_route to allow editing while
-- scheduled/moving/at_farm/loading. EditRouteModal opens fine for an active
-- Route (RT-000022, status=moving) but its own "Ver vista previa" call was
-- rejected outright, blocking Guardar entirely.
--
-- The only change from 20260813222156_route_effective_capacity_rpcs.sql is
-- the route_id status check: it now mirrors update_route's exact terminal
-- handling (route.already_completed / route.already_cancelled /
-- route.already_annulled instead of a blanket route.invalid_transition),
-- keeping the two RPCs' editable-state rule aligned:
--
--   ACTIVE_EDITABLE_STATUSES = scheduled, moving, at_farm, loading
--   TERMINAL                = completed, cancelled, annulled
--
-- Every other line - payload validation, fleet_unit_id/trailer_id
-- resolution, route_assigned_coverage with route_id exclusion, the
-- tractor-without-trailer hard block, effective capacity, crate/weight
-- warnings, the requires_confirmation envelope - is byte-for-byte identical
-- to the deployed version.
-- =============================================================================

begin;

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

    -- Aligned with update_route: editable while scheduled/moving/at_farm/
    -- loading; only a terminal status blocks preview, via the same reused
    -- domain codes update_route already uses for the same three cases.
    if v_route_status = 'completed' then
      raise exception using errcode = 'P0001', message = 'route.already_completed';
    end if;
    if v_route_status = 'cancelled' then
      raise exception using errcode = 'P0001', message = 'route.already_cancelled';
    end if;
    if v_route_status = 'annulled' then
      raise exception using errcode = 'P0001', message = 'route.already_annulled';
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
  'Read-only allocation preview for create/edit. When route_id is given, previewing is allowed while the Route is scheduled/moving/at_farm/loading (aligned with update_route); a terminal status blocks it via route.already_completed / route.already_cancelled / route.already_annulled.';
grant execute on function public.preview_route_allocation(jsonb) to authenticated;

commit;
