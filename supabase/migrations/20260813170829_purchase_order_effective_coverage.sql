-- =============================================================================
-- Migration: purchase_order_effective_coverage
--
-- STAGE7-8-UI-FIX: Traslado T1 currently computes "pending" as
-- order.total_crates - sum(route.assigned_crates_total), which ignores real
-- pickup results already confirmed by the Driver. A Route that finished
-- loading with fewer crates than assigned (e.g. RT-000010: 50 assigned, 48
-- actually collected) leaves a real shortfall that the T1 screen currently
-- hides, because neither purchase_order_operational_detail/_list nor
-- list_routes_operational expose route_lines.actual_crates at all.
--
-- Widens purchase_order_operational_detail (CREATE OR REPLACE only, not
-- touching the migration that first defined it, and not touching
-- purchase_order_commercial_detail, which stays Buyer-visible and unchanged)
-- to also return, per purchase_order_item and aggregated for the order:
--   - effective_covered_crates: actual_crates once a Route has finished
--     loading (departed_farm_at is not null), assigned_crates otherwise -
--     i.e. the real result where known, the plan where not yet known.
--   - pending_effective_crates: greatest(ordered - effective_covered, 0).
--   - confirmed_assigned_crates / confirmed_actual_crates /
--     collection_variance_crates: only over Routes that finished loading,
--     for showing the real over/under variance already confirmed.
-- Routes with status cancelled/annulled never contribute, matching
-- recompute_purchase_order_operational_status's own semantics.
-- =============================================================================

begin;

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

  v_commercial := public.purchase_order_commercial_detail(v_order_id::text);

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
           pg_catalog.sum(case when r.departed_farm_at is not null then rl.actual_crates else rl.assigned_crates end) as effective_covered,
           pg_catalog.sum(case when r.departed_farm_at is not null then rl.assigned_crates else 0 end) as confirmed_assigned,
           pg_catalog.sum(case when r.departed_farm_at is not null then rl.actual_crates else 0 end) as confirmed_actual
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

  return v_result;
end;
$$;

alter function public.purchase_order_operational_detail(text) owner to postgres;
comment on function public.purchase_order_operational_detail(text) is
  'Operational (Administrator/T1) Purchase Order detail: commercial + logistics fields, plus per-item and order-level effective coverage (real actual_crates once a Route finishes loading, assigned_crates otherwise; cancelled/annulled Routes excluded) so operational screens can show real pending crates instead of a plan-only figure.';
revoke execute on function public.purchase_order_operational_detail(text) from public, anon, authenticated, service_role;
grant execute on function public.purchase_order_operational_detail(text) to authenticated;

commit;
