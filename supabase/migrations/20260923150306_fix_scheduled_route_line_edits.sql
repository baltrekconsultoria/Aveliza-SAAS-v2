-- Restore scheduled-route planning edits without changing the Driver's direct
-- actual-load registration contract introduced by 20260819130000.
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
      -- Administrators and T1 programmers may still correct planning through
      -- update_route, while Drivers may register actuals directly through
      -- finish_loading_and_depart. Those RPCs expose disjoint field sets.
      null;
    elsif v_route.status in ('moving', 'at_farm', 'loading', 'completed') then
      -- actual_crates/actual_average_weight_kg remain writable by the
      -- existing Driver flows; planning is immutable after scheduled.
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
