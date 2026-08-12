create function public.list_routes_operational(p_payload jsonb)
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
    -- the regex above has no digit-count cap, so an oversized-but-regex-valid value
    -- would otherwise raise a raw 22003/numeric overflow.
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
    -- same oversized-digit-string guard as limit above.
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
        'trailer_id', a.trailer_id, 'trailer_plate', a.trailer_plate_snapshot, 'trailer_capacity_crates', a.trailer_capacity_crates_snapshot,
        'assigned_crates_total', a.assigned_crates_total,
        'capacity_exceeded', case when a.trailer_capacity_crates_snapshot is null then null
                                   else a.assigned_crates_total > a.trailer_capacity_crates_snapshot end,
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
  'Read-only Route operational summary listing for Administrator/T1; one row per Route, no lines/events, no reservation, no locks.';
revoke execute on function public.list_routes_operational(jsonb) from public, anon, service_role;
grant execute on function public.list_routes_operational(jsonb) to authenticated;
