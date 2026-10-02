-- Local-only functional QA for 20260930165816.
-- Run as one file. Everything, including synthetic auth identities, is rolled back.
begin;

create temporary table qa_ticket2_context (
  administrator_id uuid not null,
  buyer_id uuid not null,
  supplier_id uuid not null,
  farm_id uuid not null,
  product_a_id uuid not null,
  product_b_id uuid not null
) on commit drop;

create temporary sequence qa_ticket2_route_day start with 1;

create or replace function pg_temp.qa_assert(p_condition boolean, p_message text)
returns void language plpgsql as $$
begin
  if not coalesce(p_condition, false) then
    raise exception 'TICKET2_QA_ASSERTION_FAILED: %', p_message;
  end if;
end;
$$;

create or replace function pg_temp.qa_order()
returns uuid language plpgsql as $$
declare v_order_id uuid; v_supplier public.suppliers%rowtype;
begin
  select s.* into v_supplier from public.suppliers s
  join pg_temp.qa_ticket2_context q on q.supplier_id = s.id;
  insert into public.purchase_orders (
    dispatch_date, supplier_id, supplier_code_snapshot, supplier_name_snapshot, currency_code
  ) values (current_date + 30, v_supplier.id, v_supplier.code, v_supplier.name, 'PEN')
  returning id into v_order_id;
  return v_order_id;
end;
$$;

create or replace function pg_temp.qa_item(p_order_id uuid, p_product_id uuid, p_display_order integer)
returns uuid language plpgsql as $$
declare v_item_id uuid; v_product public.products%rowtype;
begin
  select * into v_product from public.products where id = p_product_id;
  insert into public.purchase_order_items (
    purchase_order_id, product_id, product_code_snapshot, product_name_snapshot,
    configured_min_weight_snapshot, configured_max_weight_snapshot,
    crates, birds_per_crate, requested_min_weight, requested_max_weight, price_per_kg, display_order
  ) values (
    p_order_id, v_product.id, v_product.code, v_product.name,
    v_product.weight_min_kg, v_product.weight_max_kg,
    10, 10, 2, 3, 5, p_display_order
  ) returning id into v_item_id;
  return v_item_id;
end;
$$;

create or replace function pg_temp.qa_route(p_order_id uuid, p_item_id uuid, p_status text default 'scheduled')
returns uuid language plpgsql as $$
declare v_route_id uuid; v_actor uuid; v_day integer; v_now timestamptz := clock_timestamp();
begin
  select administrator_id into v_actor from pg_temp.qa_ticket2_context;
  v_day := nextval('pg_temp.qa_ticket2_route_day');
  -- Insert scheduled first: it lets the real line trigger produce all frozen snapshots.
  insert into public.routes (
    purchase_order_id, farm_id, destination_snapshot, origin,
    route_date, departure_order, default_price_category, status
  ) values (p_order_id, (select farm_id from pg_temp.qa_ticket2_context), 'QA destination', 'QA origin',
            current_date + v_day, 1, 0, 'scheduled')
  returning id into v_route_id;
  perform pg_temp.qa_route_line(v_route_id, p_item_id, 5, 2.5, 0);

  if p_status <> 'scheduled' then
    update public.routes set
      status = p_status,
      departed_origin_at = case when p_status in ('moving','at_farm','loading','completed','annulled') then v_now else null end,
      started_by = case when p_status in ('moving','at_farm','loading','completed','annulled') then v_actor else null end,
      arrived_farm_at = case when p_status in ('at_farm','loading','completed') then v_now + interval '1 minute' else null end,
      arrived_farm_by = case when p_status in ('at_farm','loading','completed') then v_actor else null end,
      loading_started_at = case when p_status in ('loading','completed') then v_now + interval '2 minute' else null end,
      loading_started_by = case when p_status in ('loading','completed') then v_actor else null end,
      loading_completed_at = case when p_status = 'completed' then v_now + interval '3 minute' else null end,
      departed_farm_at = case when p_status = 'completed' then v_now + interval '4 minute' else null end,
      departed_farm_by = case when p_status = 'completed' then v_actor else null end,
      arrived_destination_at = case when p_status = 'completed' then v_now + interval '5 minute' else null end,
      completed_at = case when p_status = 'completed' then v_now + interval '5 minute' else null end,
      completed_by = case when p_status = 'completed' then v_actor else null end,
      cancelled_at = case when p_status = 'cancelled' then v_now else null end,
      cancelled_by = case when p_status = 'cancelled' then v_actor else null end,
      cancel_reason = case when p_status = 'cancelled' then 'QA cancellation' else null end,
      annulled_at = case when p_status = 'annulled' then v_now + interval '1 minute' else null end,
      annulled_by = case when p_status = 'annulled' then v_actor else null end,
      annul_reason = case when p_status = 'annulled' then 'QA annulment' else null end
    where id = v_route_id;
  end if;
  return v_route_id;
end;
$$;

create or replace function pg_temp.qa_route_line(
  p_route_id uuid, p_item_id uuid, p_assigned integer, p_weight numeric, p_display integer
) returns uuid language plpgsql as $$
declare v_line_id uuid;
begin
  insert into public.route_lines (
    route_id, purchase_order_item_id, product_id, product_code_snapshot, product_name_snapshot,
    ordered_crates_snapshot, assigned_crates, birds_per_crate_snapshot,
    minimum_weight_kg_snapshot, maximum_weight_kg_snapshot, planned_average_weight_kg,
    price_per_kg_snapshot, price_category, display_order
  ) values (p_route_id, p_item_id, gen_random_uuid(), 'placeholder', 'placeholder', 0,
            p_assigned, 1, 0, 0, p_weight, 0, 0, p_display)
  returning id into v_line_id;
  return v_line_id;
end;
$$;

create or replace function pg_temp.qa_payload(p_order_id uuid, p_expected_version integer)
returns jsonb language sql as $$
  select jsonb_build_object(
    'purchase_order_id', p_order_id,
    'expected_commercial_version', p_expected_version,
    'dispatch_date', o.dispatch_date::text,
    'supplier_id', o.supplier_id,
    'items', coalesce(jsonb_agg(jsonb_build_object(
      'id', i.id, 'product_id', i.product_id, 'crates', i.crates,
      'birds_per_crate', i.birds_per_crate, 'requested_min_weight', i.requested_min_weight,
      'requested_max_weight', i.requested_max_weight, 'price_per_kg', i.price_per_kg,
      'display_order', i.display_order
    ) order by i.display_order) filter (where i.id is not null), '[]'::jsonb)
  )
  from public.purchase_orders o
  left join public.purchase_order_items i on i.purchase_order_id = o.id
  where o.id = p_order_id
  group by o.id;
$$;

do $$
declare
  admin_id uuid := gen_random_uuid(); buyer_id uuid := gen_random_uuid();
  supplier_id uuid; farm_id uuid; product_a uuid; product_b uuid;
  o uuid; a uuid; b uuid; r uuid; r2 uuid; v integer; p jsonb; expected numeric;
  status_name text; err text;
begin
  -- Real local auth identities. The auth trigger creates profiles, then roles are provisioned.
  insert into auth.users (id, email) values
    (admin_id, 'ticket2-admin@local.test'), (buyer_id, 'ticket2-buyer@local.test');
  update public.profiles set role = 'administrator', is_active = true where id = admin_id;
  update public.profiles set role = 'buyer', is_active = true where id = buyer_id;

  insert into public.suppliers (name) values ('Ticket 2 QA supplier') returning id into supplier_id;
  insert into public.farms (supplier_id, name, zone) values (supplier_id, 'Ticket 2 QA farm', 'QA zone') returning id into farm_id;
  insert into public.products (code, name, description, weight_min_kg, weight_max_kg) values
    ('TICKET2-QA-A', 'Ticket 2 QA product A', 'Local Ticket 2 QA fixture A', 1, 5) returning id into product_a;
  insert into public.products (code, name, description, weight_min_kg, weight_max_kg) values
    ('TICKET2-QA-B', 'Ticket 2 QA product B', 'Local Ticket 2 QA fixture B', 1, 5) returning id into product_b;
  insert into pg_temp.qa_ticket2_context values (admin_id, buyer_id, supplier_id, farm_id, product_a, product_b);

  -- S1: scheduled, one removal and one remaining line: line removed, route retained/evented/reweighted.
  o := pg_temp.qa_order(); a := pg_temp.qa_item(o, product_a, 0); b := pg_temp.qa_item(o, product_b, 1);
  r := pg_temp.qa_route(o, a); perform pg_temp.qa_route_line(r, b, 4, 3, 1);
  select version into v from public.routes where id = r; p := pg_temp.qa_payload(o, 1); p := p || jsonb_build_object('items', (p->'items') - 0);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'role', 'authenticated')::text, true); execute 'set local role authenticated';
  perform public.update_purchase_order_commercial(p); execute 'set local role postgres';
  perform pg_temp.qa_assert(not exists(select 1 from public.purchase_order_items where id=a), 'S1 item remains');
  perform pg_temp.qa_assert(not exists(select 1 from public.route_lines where route_id=r and purchase_order_item_id=a), 'S1 route line remains');
  perform pg_temp.qa_assert((select status='scheduled' and version=v+1 and planned_load_weight_kg_snapshot=120 from public.routes where id=r), 'S1 route state/version/weight');
  perform pg_temp.qa_assert((select count(*)=1 from public.route_events where route_id=r and payload->>'change_reason'='purchase_order_item_removed'), 'S1 event count');
  perform pg_temp.qa_assert((select commercial_version=2 from public.purchase_orders where id=o), 'S1 commercial version');

  -- S2: removing the sole route line leaves the scheduled route with an exact zero weight snapshot.
  o := pg_temp.qa_order(); a := pg_temp.qa_item(o, product_a, 0); b := pg_temp.qa_item(o, product_b, 1); r := pg_temp.qa_route(o, a); select version into v from public.routes where id=r;
  p := pg_temp.qa_payload(o, 1); p := p || jsonb_build_object('items', (p->'items') - 0);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'role', 'authenticated')::text, true); execute 'set local role authenticated'; perform public.update_purchase_order_commercial(p); execute 'set local role postgres';
  perform pg_temp.qa_assert((select status='scheduled' and version=v+1 and planned_load_weight_kg_snapshot=0 from public.routes where id=r), 'S2 route retained/zero/version');
  perform pg_temp.qa_assert((select count(*)=1 from public.route_events where route_id=r and payload->>'change_reason'='purchase_order_item_removed'), 'S2 event count');
  perform pg_temp.qa_assert(exists(select 1 from public.purchase_order_items where id=b) and not exists(select 1 from public.route_lines where route_id=r and purchase_order_item_id=b), 'S2 remaining item stays outside route');

  -- S3: one item in two eligible routes is reconciled once in each route before the item deletion.
  o := pg_temp.qa_order(); a := pg_temp.qa_item(o, product_a, 0); b := pg_temp.qa_item(o, product_b, 1); r := pg_temp.qa_route(o, a); r2 := pg_temp.qa_route(o, a);
  select version into v from public.routes where id=r; p := pg_temp.qa_payload(o, 1); p := p || jsonb_build_object('items', (p->'items') - 0);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'role', 'authenticated')::text, true); execute 'set local role authenticated'; perform public.update_purchase_order_commercial(p); execute 'set local role postgres';
  perform pg_temp.qa_assert(not exists(select 1 from public.purchase_order_items where id=a), 'S3 item remains');
  perform pg_temp.qa_assert(not exists(select 1 from public.route_lines where purchase_order_item_id=a), 'S3 route lines remain');
  perform pg_temp.qa_assert((select version=v+1 from public.routes where id=r) and (select version=v+1 from public.routes where id=r2), 'S3 versions');
  perform pg_temp.qa_assert((select count(*)=2 from public.route_events e where e.route_id in(r,r2) and e.payload->>'change_reason'='purchase_order_item_removed'), 'S3 events');
  perform pg_temp.qa_assert(exists(select 1 from public.purchase_order_items where id=b) and not exists(select 1 from public.route_lines where purchase_order_item_id=b), 'S3 remaining item stays outside routes');

  -- S4/S5: an expected domain error rolls back the complete public RPC call.
  o := pg_temp.qa_order(); a := pg_temp.qa_item(o, product_a, 0); b := pg_temp.qa_item(o, product_b, 1); r := pg_temp.qa_route(o, a); r2 := pg_temp.qa_route(o, a);
  update public.route_lines set actual_crates=1 where route_id=r2; select version into v from public.routes where id=r;
  p := pg_temp.qa_payload(o, 1); p := p || jsonb_build_object('items', (p->'items') - 0);
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'role', 'authenticated')::text, true); execute 'set local role authenticated'; perform public.update_purchase_order_commercial(p);
    raise exception 'S4 expected domain error';
  exception when others then
    err := sqlerrm; execute 'set local role postgres'; perform pg_temp.qa_assert(err='purchase_order.item_removal_route_immutable', 'S4 error: '||err);
  end;
  perform pg_temp.qa_assert(exists(select 1 from public.purchase_order_items where id=a) and exists(select 1 from public.purchase_order_items where id=b) and (select count(*)=2 from public.route_lines where purchase_order_item_id=a) and (select version=v from public.routes where id=r) and (select version=v from public.routes where id=r2) and not exists(select 1 from public.route_events where route_id in(r,r2) and payload->>'change_reason'='purchase_order_item_removed'), 'S4 total rollback');

  o := pg_temp.qa_order(); a := pg_temp.qa_item(o, product_a, 0); b := pg_temp.qa_item(o, product_b, 1); r := pg_temp.qa_route(o, a); update public.route_lines set actual_average_weight_kg=2.5 where route_id=r;
  p := pg_temp.qa_payload(o, 1); p := p || jsonb_build_object('items', (p->'items') - 0);
  begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', admin_id, 'role', 'authenticated')::text, true); execute 'set local role authenticated'; perform public.update_purchase_order_commercial(p); raise exception 'S5 expected domain error';
  exception when others then err:=sqlerrm; execute 'set local role postgres'; perform pg_temp.qa_assert(err='purchase_order.item_removal_route_immutable', 'S5 error: '||err); end;
  perform pg_temp.qa_assert(exists(select 1 from public.purchase_order_items where id=a) and exists(select 1 from public.purchase_order_items where id=b) and exists(select 1 from public.route_lines where route_id=r and purchase_order_item_id=a), 'S5 rollback');

  -- S6 terminal routes block even without actual collection; S7 active routes without actual collection allow it.
  foreach status_name in array array['completed','cancelled','annulled'] loop
    o:=pg_temp.qa_order(); a:=pg_temp.qa_item(o,product_a,0); b:=pg_temp.qa_item(o,product_b,1); r:=pg_temp.qa_route(o,a,status_name); p:=pg_temp.qa_payload(o,1); p:=p||jsonb_build_object('items',(p->'items')-0);
    begin perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true); execute 'set local role authenticated'; perform public.update_purchase_order_commercial(p); raise exception 'S6 expected domain error';
    exception when others then err:=sqlerrm; execute 'set local role postgres'; perform pg_temp.qa_assert(err='purchase_order.item_removal_route_immutable','S6 '||status_name||': '||err); end;
    perform pg_temp.qa_assert(exists(select 1 from public.purchase_order_items where id=a) and exists(select 1 from public.purchase_order_items where id=b),'S6 item rollback '||status_name);
  end loop;
  foreach status_name in array array['moving','at_farm','loading'] loop
    o:=pg_temp.qa_order(); a:=pg_temp.qa_item(o,product_a,0); b:=pg_temp.qa_item(o,product_b,1); r:=pg_temp.qa_route(o,a,status_name); select version into v from public.routes where id=r; p:=pg_temp.qa_payload(o,1); p:=p||jsonb_build_object('items',(p->'items')-0);
    perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true); execute 'set local role authenticated'; perform public.update_purchase_order_commercial(p); execute 'set local role postgres';
    perform pg_temp.qa_assert(not exists(select 1 from public.purchase_order_items where id=a) and exists(select 1 from public.purchase_order_items where id=b) and not exists(select 1 from public.route_lines where route_id=r and purchase_order_item_id=b) and (select version=v+1 from public.routes where id=r),'S7 '||status_name);
  end loop;

  -- S8 Buyer route lock and S9 optimistic-concurrency conflict both leave the graph unchanged.
  o:=pg_temp.qa_order(); a:=pg_temp.qa_item(o,product_a,0); b:=pg_temp.qa_item(o,product_b,1); r:=pg_temp.qa_route(o,a); p:=pg_temp.qa_payload(o,1); p:=p||jsonb_build_object('items',(p->'items')-0);
  begin perform set_config('request.jwt.claims',jsonb_build_object('sub',buyer_id,'role','authenticated')::text,true); execute 'set local role authenticated'; perform public.update_purchase_order_commercial(p); raise exception 'S8 expected domain error';
  exception when others then err:=sqlerrm; execute 'set local role postgres'; perform pg_temp.qa_assert(err='purchase_order.locked_by_route_programming','S8 error: '||err); end;
  perform pg_temp.qa_assert(exists(select 1 from public.purchase_order_items where id=a) and exists(select 1 from public.purchase_order_items where id=b) and exists(select 1 from public.route_lines where route_id=r),'S8 rollback');
  p:=pg_temp.qa_payload(o,99); p:=p||jsonb_build_object('items',(p->'items')-0);
  begin perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true); execute 'set local role authenticated'; perform public.update_purchase_order_commercial(p); raise exception 'S9 expected domain error';
  exception when others then err:=sqlerrm; execute 'set local role postgres'; perform pg_temp.qa_assert(err='purchase_order.commercial_version_conflict','S9 error: '||err); end;
  perform pg_temp.qa_assert(exists(select 1 from public.purchase_order_items where id=a) and exists(select 1 from public.purchase_order_items where id=b) and exists(select 1 from public.route_lines where route_id=r),'S9 rollback');

  -- S10 exact remaining-line formula: 4 crates * 10 birds/crate * 3 kg = 120 kg.
  o:=pg_temp.qa_order(); a:=pg_temp.qa_item(o,product_a,0); b:=pg_temp.qa_item(o,product_b,1); r:=pg_temp.qa_route(o,a); perform pg_temp.qa_route_line(r,b,4,3,1);
  p:=pg_temp.qa_payload(o,1); p:=p||jsonb_build_object('items',(p->'items')-0);
  perform set_config('request.jwt.claims',jsonb_build_object('sub',admin_id,'role','authenticated')::text,true); execute 'set local role authenticated'; perform public.update_purchase_order_commercial(p); execute 'set local role postgres';
  select sum(assigned_crates*birds_per_crate_snapshot*planned_average_weight_kg) into expected from public.route_lines where route_id=r;
  perform pg_temp.qa_assert((select planned_load_weight_kg_snapshot=expected from public.routes where id=r) and expected=120,'S10 exact planned weight');
end;
$$;

select 'TICKET2_QA_PASS' as result;
rollback;
