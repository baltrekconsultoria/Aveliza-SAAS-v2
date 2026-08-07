create function public.preview_route_allocation(p_payload jsonb)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_purchase_order_id uuid;
  v_route_id uuid;
  v_trailer_id uuid;
  v_route_purchase_order_id uuid;
  v_route_status text;
  v_trailer_capacity integer;
  v_lines jsonb;
  v_line jsonb;
  v_item_id uuid;
  v_assigned_crates integer;
  v_assigned_text text;
  v_seen_item_ids uuid[] := '{}'::uuid[];
  v_coverage record;
  v_line_results jsonb := '[]'::jsonb;
  v_sorted_lines jsonb;
  v_overallocation_warnings jsonb;
  v_capacity_warning jsonb := '[]'::jsonb;
  v_warnings jsonb;
  v_capacity jsonb;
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

  if p_payload ? 'trailer_id' and p_payload -> 'trailer_id' <> 'null'::jsonb then
    if pg_catalog.jsonb_typeof(p_payload -> 'trailer_id') <> 'string'
       or p_payload ->> 'trailer_id' !~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$' then
      raise exception using errcode = 'P0001', message = 'route.catalog_not_found';
    end if;

    v_trailer_id := (p_payload ->> 'trailer_id')::uuid;

    select t.capacity_crates
      into v_trailer_capacity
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

    if not exists (
      select 1
        from public.purchase_order_items as poi
       where poi.id = v_item_id
         and poi.purchase_order_id = v_purchase_order_id
    ) then
      raise exception using errcode = 'P0001', message = 'route.line_mismatch';
    end if;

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

  v_capacity := public.route_capacity_evaluation(v_trailer_capacity, v_proposed_total);

  if (v_capacity ->> 'exceeded')::boolean then
    v_capacity_warning := pg_catalog.jsonb_build_array(
      pg_catalog.jsonb_build_object(
        'code', 'route.trailer_capacity_exceeded',
        'trailer_id', v_trailer_id,
        'capacity_crates', v_capacity -> 'capacity_crates',
        'proposed_total_crates', v_capacity -> 'proposed_total_crates',
        'excess_crates', v_proposed_total - v_trailer_capacity::bigint
      )
    );
  end if;

  v_warnings := v_overallocation_warnings || v_capacity_warning;

  return pg_catalog.jsonb_build_object(
    'status', case when pg_catalog.jsonb_array_length(v_overallocation_warnings) > 0 then 'requires_confirmation' else 'ok' end,
    'data', pg_catalog.jsonb_build_object(
      'purchase_order_id', v_purchase_order_id,
      'route_id', v_route_id,
      'trailer_id', v_trailer_id,
      'proposed_total_crates', v_proposed_total,
      'capacity', v_capacity,
      'lines', v_sorted_lines
    ),
    'warnings', v_warnings
  );
end;
$$;

alter function public.preview_route_allocation(jsonb) owner to postgres;

comment on function public.preview_route_allocation(jsonb) is
  'Read-only Route allocation and trailer-capacity preview; it neither reserves request_id nor writes operational state.';

revoke execute on function public.preview_route_allocation(jsonb)
  from public, anon, service_role;
grant execute on function public.preview_route_allocation(jsonb) to authenticated;
