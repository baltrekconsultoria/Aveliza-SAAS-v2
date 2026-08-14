-- =============================================================================
-- Migration: active_route_edit_and_notifications
--
-- T1-ACTIVE-ROUTE-EDIT + DRIVER-NOTIFICATIONS.
--
-- Part A - active Route edit lifecycle:
--   - update_route now permits administrator/t1_programmer edits while
--     routes.status is scheduled, moving, at_farm or loading (previously only
--     scheduled). Terminal statuses (completed/cancelled/annulled) remain
--     fully blocked, now via the existing domain codes route.already_completed
--     / route.already_cancelled / route.already_annulled (reused rather than
--     inventing new ones, since they already carry the right semantics).
--   - tg_routes_audit_invariants() widens its immutable_after_scheduled guard
--     from "old.status <> 'scheduled'" to "old.status in ('completed',
--     'cancelled','annulled')" - the only structural change needed to let the
--     operational columns move while a Route is active.
--   - tg_route_lines_integrity_audit() widens its non-terminal branch so
--     planning fields (assigned_crates, planned_average_weight_kg,
--     price_category, display_order) can change at scheduled/moving/at_farm/
--     loading, while actual_crates/actual_average_weight_kg stay immutable at
--     every one of those except 'loading' itself (finish_loading_and_depart's
--     existing write path). Terminal statuses stay fully frozen.
--   - update_route: route_date's "not in the past" rule only applies while
--     status = 'scheduled'; an already-started Route may keep/correct a past
--     route_date as long as it never precedes the Pedido's dispatch_date.
--   - update_route: driver/fleet_unit/trailer active-status eligibility is
--     only re-validated when that particular resource is actually being
--     changed; keeping the Route's current (possibly since-deactivated)
--     resource on an otherwise-unrelated edit (e.g. observations) never fails
--     just because that catalog row was suspended after the Route was created.
--   - update_route: reassigning driver/fleet_unit/trailer while the Route is
--     moving/at_farm/loading is checked against
--     route_active_resource_conflict(), excluding the Route being edited.
--   - update_route: never accepts or writes actual_crates/
--     actual_average_weight_kg (unchanged - it never has); a route_line that
--     already carries real collection (actual_crates > 0 or
--     actual_average_weight_kg is not null) can no longer be physically
--     removed from the payload (route.actual_line_immutable).
--   - update_route's route_event payload now carries changed_fields (diffed
--     against the pre-edit row/lines) and updated_by_role instead of the
--     historical '{}'::jsonb.
--
-- Part B - notifications foundation:
--   - public.notifications: minimal, reusable (not Route-exclusive) table.
--     Client can only ever SELECT its own rows and flip read_at on its own
--     rows (column-level grant); every INSERT is backend-only, performed by
--     the new SECURITY DEFINER helper route_notify_driver(), itself only
--     called from update_route.
--   - Added to the supabase_realtime publication so an online Chofer's
--     bell/badge reacts immediately; the table remains the durable source of
--     truth (Realtime is delivery-only, per section 38 of the checkpoint).
--   - update_route creates a route_updated notification for the currently
--     assigned Driver (if drivers.profile_id is not null) whenever the edit
--     has an operationally-visible effect. A driver reassignment instead
--     sends route_unassigned to the outgoing Driver and route_assigned to the
--     incoming one (never both messages to the same recipient). A change that
--     is purely financial (default_price_category / a line's price_category,
--     with nothing else different) never notifies the Driver - it still
--     lands in route_events for the administrative audit trail, just not in
--     notifications. Financial field names are stripped from the
--     notification's own payload even when bundled with other operational
--     changes, matching the isolation already enforced everywhere else in
--     Mi Carga.
--   - Idempotency is inherited for free: notifications are only ever inserted
--     after route_reserve_operation_request's replay check has already
--     passed, so a retried request_id can never insert a duplicate.
--
-- Deliberate scope decisions (reported explicitly, not silent):
--   - version is still bumped unconditionally on every successful call, even
--     a byte-for-byte no-op resubmission - changing that would touch the
--     existing optimistic-concurrency contract more broadly than this
--     checkpoint's own escape clause ("si complica excesivamente el contrato
--     actual, reportarlo") wants. The one guarantee actually required - never
--     sending a notification when nothing operationally changed - is met via
--     the changed_fields diff regardless.
--   - route_lines.display_order is intentionally excluded from the
--     operational-change/notification signal: the CTE that renumbers
--     surviving lines to avoid display_order collisions runs before the
--     per-line upsert loop, so by the time a line's "current" display_order
--     is read for comparison it may already reflect that intermediate
--     shuffle rather than the true pre-edit value. A reorder with no other
--     data change is low-stakes information for the Driver and this avoids a
--     false-positive notification trigger.
--   - route.actual_line_immutable is enforced inline in update_route (the
--     only place in the whole schema that ever deletes a route_lines row)
--     rather than via a new BEFORE DELETE trigger; no other code path
--     deletes route_lines rows today.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- Part B (schema first): notifications foundation.
-- -----------------------------------------------------------------------------

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  recipient_profile_id uuid not null references public.profiles(id) on delete cascade,
  type text not null,
  title text not null,
  body text not null,
  route_id uuid null references public.routes(id) on delete set null,
  payload jsonb not null default '{}'::jsonb,
  read_at timestamptz null,
  created_at timestamptz not null default now(),
  created_by uuid null references public.profiles(id) on delete set null,
  constraint notifications_type_check check (type in ('route_updated', 'route_assigned', 'route_unassigned')),
  constraint notifications_title_not_blank check (pg_catalog.length(pg_catalog.btrim(title)) > 0),
  constraint notifications_body_not_blank check (pg_catalog.length(pg_catalog.btrim(body)) > 0)
);

comment on table public.notifications is
  'Minimal, reusable in-app notification inbox. Currently populated only by Route update flows (route_updated/route_assigned/route_unassigned), but the shape is not Route-exclusive so future features can reuse it. All INSERTs are backend-only via route_notify_driver(); recipients may only read their own rows and flip read_at on them.';

create index notifications_recipient_created_idx on public.notifications (recipient_profile_id, created_at desc);
create index notifications_recipient_unread_idx on public.notifications (recipient_profile_id) where read_at is null;

alter table public.notifications enable row level security;

create policy notifications_select_own on public.notifications
  for select to authenticated
  using (recipient_profile_id = (select auth.uid()));

create policy notifications_mark_read_own on public.notifications
  for update to authenticated
  using (recipient_profile_id = (select auth.uid()))
  with check (recipient_profile_id = (select auth.uid()));

revoke all on table public.notifications from public, anon, service_role;
revoke all on table public.notifications from authenticated;
grant select on table public.notifications to authenticated;
-- Column-level grant: the client can only ever flip read_at on its own rows
-- (enforced above by RLS); title/body/type/recipient_profile_id/route_id/
-- payload/created_by/created_at are never client-writable, matching section
-- 21's "no permitir editar ... desde frontend" requirement without needing a
-- dedicated mark-read RPC.
grant update (read_at) on table public.notifications to authenticated;

alter publication supabase_realtime add table public.notifications;

create function public.route_notify_driver(
  p_recipient_profile_id uuid,
  p_type text,
  p_title text,
  p_body text,
  p_route_id uuid,
  p_payload jsonb,
  p_created_by uuid
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_recipient_profile_id is null then
    return;
  end if;
  insert into public.notifications (recipient_profile_id, type, title, body, route_id, payload, created_by)
  values (p_recipient_profile_id, p_type, p_title, p_body, p_route_id, coalesce(p_payload, '{}'::jsonb), p_created_by);
end;
$$;

alter function public.route_notify_driver(uuid, text, text, text, uuid, jsonb, uuid) owner to postgres;
comment on function public.route_notify_driver(uuid, text, text, text, uuid, jsonb, uuid) is
  'Internal-only helper: inserts one notification row, or does nothing when p_recipient_profile_id is null (a Chofer with no drivers.profile_id is simply never notified). Not granted to authenticated - only called from SECURITY DEFINER Route RPCs, same pattern as route_effective_capacity.';
revoke execute on function public.route_notify_driver(uuid, text, text, text, uuid, jsonb, uuid) from public, anon, authenticated, service_role;

-- -----------------------------------------------------------------------------
-- Part A: tg_routes_audit_invariants - widen the immutability guard from
-- "scheduled-only" to "not yet terminal". Every other line is byte-for-byte
-- identical to the version deployed by 20260805201711_routes_cloud_foundation.sql.
-- -----------------------------------------------------------------------------

create or replace function public.tg_routes_audit_invariants()
returns trigger language plpgsql security invoker set search_path = '' as $$
declare v_order public.purchase_orders%rowtype;
v_driver public.drivers%rowtype;
  v_unit public.fleet_units%rowtype;
v_trailer public.trailers%rowtype;
begin
  if tg_op = 'INSERT' then
    select * into v_order from public.purchase_orders where id = new.purchase_order_id;
    if not found or v_order.farm_id is null or v_order.carrier_id is null or v_order.destination is null then
      raise exception using errcode='P0001',
message='route.logistics_incomplete';
    end if;
    new.purchase_order_code_snapshot := v_order.code;
    new.source_commercial_version := v_order.commercial_version;
    new.supplier_id := v_order.supplier_id;
    new.supplier_code_snapshot := v_order.supplier_code_snapshot;
    new.supplier_name_snapshot := v_order.supplier_name_snapshot;
    new.farm_id := v_order.farm_id;
new.farm_code_snapshot := v_order.farm_code_snapshot;
    new.farm_name_snapshot := v_order.farm_name_snapshot;
new.farm_zone_snapshot := v_order.farm_zone_snapshot;
    new.carrier_id := v_order.carrier_id;
new.carrier_code_snapshot := v_order.carrier_code_snapshot;
    new.carrier_name_snapshot := v_order.carrier_name_snapshot;
new.destination_snapshot := v_order.destination;
    new.created_at := now();
new.updated_at := now();
new.created_by := auth.uid();
new.updated_by := auth.uid();
  else
    new.id:=old.id;
new.code:=old.code;
new.purchase_order_id:=old.purchase_order_id;
    new.purchase_order_code_snapshot:=old.purchase_order_code_snapshot;
new.source_commercial_version:=old.source_commercial_version;
    new.supplier_id:=old.supplier_id;
new.supplier_code_snapshot:=old.supplier_code_snapshot;
new.supplier_name_snapshot:=old.supplier_name_snapshot;
    new.farm_id:=old.farm_id;
new.farm_code_snapshot:=old.farm_code_snapshot;
new.farm_name_snapshot:=old.farm_name_snapshot;
new.farm_zone_snapshot:=old.farm_zone_snapshot;
    new.carrier_id:=old.carrier_id;
new.carrier_code_snapshot:=old.carrier_code_snapshot;
new.carrier_name_snapshot:=old.carrier_name_snapshot;
    new.destination_snapshot:=old.destination_snapshot;
new.origin:=old.origin;
new.created_at:=old.created_at;
new.created_by:=old.created_by;
    new.updated_at:=now();
new.updated_by:=auth.uid();
    -- Widened from "old.status <> 'scheduled'": a Route may now be edited by
    -- administrator/t1_programmer while it is active (scheduled, moving,
    -- at_farm, loading); only a terminal status (completed/cancelled/
    -- annulled) freezes these operational columns.
    if old.status in ('completed','cancelled','annulled') and (new.driver_id,
new.fleet_unit_id,
new.trailer_id,
new.route_date,
new.departure_order,
new.estimated_to_farm_minutes,
new.estimated_to_destination_minutes,
new.distance_km,
new.default_price_category,
new.observations) is distinct from (old.driver_id,
old.fleet_unit_id,
old.trailer_id,
old.route_date,
old.departure_order,
old.estimated_to_farm_minutes,
old.estimated_to_destination_minutes,
old.distance_km,
old.default_price_category,
old.observations) then raise exception using errcode='P0001',
message='route.immutable_after_scheduled';
end if;
  end if;
  if tg_op='INSERT' or new.driver_id is distinct from old.driver_id then
    if new.driver_id is null then new.driver_code_snapshot:=null;
new.driver_name_snapshot:=null;
    else select * into v_driver from public.drivers where id=new.driver_id;
if not found then raise exception using errcode='P0001',
message='route.catalog_not_found';
end if;
new.driver_code_snapshot:=v_driver.code;
new.driver_name_snapshot:=v_driver.full_name;
end if;
  end if;
  if tg_op='INSERT' or new.fleet_unit_id is distinct from old.fleet_unit_id then
    if new.fleet_unit_id is null then new.fleet_unit_code_snapshot:=null;
new.fleet_unit_plate_snapshot:=null;
    else select * into v_unit from public.fleet_units where id=new.fleet_unit_id;
if not found then raise exception using errcode='P0001',
message='route.catalog_not_found';
end if;
new.fleet_unit_code_snapshot:=v_unit.code;
new.fleet_unit_plate_snapshot:=v_unit.plate;
end if;
  end if;
  if tg_op='INSERT' or new.trailer_id is distinct from old.trailer_id then
    if new.trailer_id is null then new.trailer_code_snapshot:=null;
new.trailer_plate_snapshot:=null;
new.trailer_capacity_crates_snapshot:=null;
    else select * into v_trailer from public.trailers where id=new.trailer_id;
if not found then raise exception using errcode='P0001',
message='route.catalog_not_found';
end if;
new.trailer_code_snapshot:=v_trailer.code;
new.trailer_plate_snapshot:=v_trailer.plate;
new.trailer_capacity_crates_snapshot:=v_trailer.capacity_crates;
end if;
  end if;
  if not public.route_state_shape_is_valid(new) then
    raise exception using errcode='P0001',
message='route.invalid_state_shape';
  end if;
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Part A: tg_route_lines_integrity_audit - unify the scheduled/loading
-- branches into one non-terminal branch (scheduled, moving, at_farm,
-- loading): planning fields may always change there; actual_crates/
-- actual_average_weight_kg may only change while status = 'loading' (the
-- Driver's own finish_loading_and_depart write). Terminal statuses stay
-- fully frozen exactly as before.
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
    if v_route.status in ('scheduled', 'moving', 'at_farm', 'loading') then
      -- Planning fields (assigned_crates, planned_average_weight_kg,
      -- price_category, display_order) may change at any non-terminal
      -- status - update_route is the only caller with write access to
      -- route_lines outside the Driver's own finish_loading_and_depart, and
      -- it never sends actual_* itself. actual_crates/actual_average_weight_kg
      -- may only change while the Route is still 'loading'.
      if v_route.status <> 'loading'
         and (new.actual_crates, new.actual_average_weight_kg)
             is distinct from (old.actual_crates, old.actual_average_weight_kg) then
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
-- Part A: update_route - full rewrite. Payload validation, canonical hashing,
-- idempotent reservation, purchase_order_items locking, coverage/capacity
-- computation and the requires_confirmation envelope are all unchanged from
-- 20260813222156_route_effective_capacity_rpcs.sql; the deltas are: terminal
-- status handling, route_date rule, catalog eligibility only-when-changed,
-- active-Route resource conflict check, actual_line_immutable delete guard,
-- changed_fields diffing, driver-reassignment/notification handling, and the
-- final routes UPDATE which now runs at every non-terminal status.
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
  v_conflict text;
  v_changed_fields text[] := '{}'::text[];
  v_notify_changed_fields text[];
  v_lines_operational_changed boolean := false;
  v_lines_price_changed boolean := false;
  v_operational_changed boolean := false;
  v_lines_removed_count integer;
  v_old_driver_id uuid;
  v_old_driver public.drivers%rowtype;
  v_updated_by_role text;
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

  -- Editable while active (scheduled/moving/at_farm/loading); a terminal
  -- status blocks the edit outright, reusing the existing domain codes.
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
    if v_route_date < v_order.dispatch_date then
      raise exception using errcode = 'P0001', message = 'route.route_date_before_dispatch_date';
    end if;
    if v_route_date < v_today then
      raise exception using errcode = 'P0001', message = 'route.route_date_in_past';
    end if;
  else
    -- Already-started Route (moving/at_farm/loading): a route_date that has
    -- already passed is legitimate (the Route began on/after it); only
    -- predating the Pedido's own dispatch_date is still rejected.
    if v_route_date < v_order.dispatch_date then
      raise exception using errcode = 'P0001', message = 'route.route_date_before_dispatch_date';
    end if;
  end if;

  -- Eligibility (active-status) is only re-checked when a resource actually
  -- changes; keeping the Route's current driver/unit/trailer never fails
  -- just because that catalog row was suspended after the Route was created.
  if v_driver_id is not null then
    select * into v_driver from public.drivers where id = v_driver_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_driver_id is distinct from v_route.driver_id and v_driver.status <> 'active' then
      raise exception using errcode='P0001', message='route.catalog_inactive';
    end if;
  end if;
  if v_fleet_unit_id is not null then
    select * into v_unit from public.fleet_units where id = v_fleet_unit_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_fleet_unit_id is distinct from v_route.fleet_unit_id and v_unit.status <> 'active' then
      raise exception using errcode='P0001', message='route.catalog_inactive';
    end if;
  end if;
  if v_trailer_id is not null then
    select * into v_trailer from public.trailers where id = v_trailer_id for key share;
    if not found then raise exception using errcode='P0001', message='route.catalog_not_found'; end if;
    if v_trailer_id is distinct from v_route.trailer_id and v_trailer.status <> 'active' then
      raise exception using errcode='P0001', message='route.catalog_inactive';
    end if;
  end if;

  -- Active-Route resource conflict: never assign a driver/unit/trailer that
  -- another moving/at_farm/loading Route already holds. The Route being
  -- edited excludes itself, so keeping its own current resources never
  -- self-conflicts.
  if v_route.status in ('moving', 'at_farm', 'loading') then
    v_conflict := public.route_active_resource_conflict(v_driver_id, v_fleet_unit_id, v_trailer_id, v_route_id);
    if v_conflict is not null then
      raise exception using errcode = 'P0001', message = v_conflict;
    end if;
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

  -- A route_line that already carries real collection can no longer be
  -- physically removed from the payload - that would destroy operational
  -- history. update_route is the only place in the schema that ever deletes
  -- a route_lines row, so the guard lives here rather than in a trigger.
  select count(*) into v_lines_removed_count
    from public.route_lines
   where route_id = v_route_id and not (purchase_order_item_id = any(v_seen_items));
  if v_lines_removed_count > 0 then
    if exists (
      select 1 from public.route_lines
       where route_id = v_route_id
         and not (purchase_order_item_id = any(v_seen_items))
         and (actual_crates > 0 or actual_average_weight_kg is not null)
    ) then
      raise exception using errcode = 'P0001', message = 'route.actual_line_immutable';
    end if;
    v_lines_operational_changed := true;
    v_operational_changed := true;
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
      -- display_order is deliberately excluded from this comparison: the
      -- shuffle above may have already changed it as a side effect, so it is
      -- not a reliable signal of a genuine pre-edit-vs-post-edit difference.
      if (v_assigned_crates, v_weight) is distinct from
         (v_existing_route_line.assigned_crates, v_existing_route_line.planned_average_weight_kg) then
        v_lines_operational_changed := true;
        v_operational_changed := true;
      end if;
      if v_effective_category is distinct from v_existing_route_line.price_category then
        v_lines_price_changed := true;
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
      v_lines_operational_changed := true;
      v_operational_changed := true;
    end if;
  end loop;

  if v_route_date is distinct from v_route.route_date then
    v_changed_fields := array_append(v_changed_fields, 'route_date'); v_operational_changed := true;
  end if;
  if v_departure_order is distinct from v_route.departure_order then
    v_changed_fields := array_append(v_changed_fields, 'departure_order'); v_operational_changed := true;
  end if;
  if v_estimated_to_farm_minutes is distinct from v_route.estimated_to_farm_minutes then
    v_changed_fields := array_append(v_changed_fields, 'estimated_to_farm_minutes'); v_operational_changed := true;
  end if;
  if v_estimated_to_destination_minutes is distinct from v_route.estimated_to_destination_minutes then
    v_changed_fields := array_append(v_changed_fields, 'estimated_to_destination_minutes'); v_operational_changed := true;
  end if;
  if v_distance_km is distinct from v_route.distance_km then
    v_changed_fields := array_append(v_changed_fields, 'distance_km'); v_operational_changed := true;
  end if;
  if v_default_price_category is distinct from v_route.default_price_category then
    -- Financial-only field: intentionally does not set v_operational_changed.
    v_changed_fields := array_append(v_changed_fields, 'default_price_category');
  end if;
  v_old_driver_id := v_route.driver_id;
  if v_driver_id is distinct from v_route.driver_id then
    v_changed_fields := array_append(v_changed_fields, 'driver'); v_operational_changed := true;
  end if;
  if v_fleet_unit_id is distinct from v_route.fleet_unit_id then
    v_changed_fields := array_append(v_changed_fields, 'fleet_unit'); v_operational_changed := true;
  end if;
  if v_trailer_id is distinct from v_route.trailer_id then
    v_changed_fields := array_append(v_changed_fields, 'trailer'); v_operational_changed := true;
  end if;
  if v_observations is distinct from v_route.observations then
    v_changed_fields := array_append(v_changed_fields, 'observations'); v_operational_changed := true;
  end if;
  if v_lines_operational_changed then
    v_changed_fields := array_append(v_changed_fields, 'assigned_crates');
  end if;
  if v_lines_price_changed then
    v_changed_fields := array_append(v_changed_fields, 'price_category');
  end if;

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

  v_updated_by_role := (public.current_user_role())::text;
  perform public.insert_route_event(v_route.id, 'updated', null, null, v_actor, clock_timestamp(), v_route.version,
    pg_catalog.jsonb_build_object('changed_fields', to_jsonb(v_changed_fields), 'updated_by_role', v_updated_by_role));

  -- Driver-facing notifications: never include financial field names, even
  -- bundled with other operational changes (section 25's isolation rule).
  v_notify_changed_fields := pg_catalog.array_remove(
    pg_catalog.array_remove(v_changed_fields, 'default_price_category'), 'price_category');
  if v_driver_id is distinct from v_old_driver_id then
    if v_old_driver_id is not null then
      select * into v_old_driver from public.drivers where id = v_old_driver_id;
      if found and v_old_driver.profile_id is not null then
        perform public.route_notify_driver(
          v_old_driver.profile_id, 'route_unassigned',
          'Ruta ' || v_route.code || ' reasignada',
          'La Ruta ' || v_route.code || ' fue reasignada y ya no está a tu cargo.',
          v_route.id, pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code), v_actor);
      end if;
    end if;
    if v_driver_id is not null and v_driver.profile_id is not null then
      perform public.route_notify_driver(
        v_driver.profile_id, 'route_assigned',
        'Se te asignó la Ruta ' || v_route.code,
        'Se te asignó la Ruta ' || v_route.code || '. Revisa la información antes de continuar.',
        v_route.id, pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code), v_actor);
    end if;
  elsif v_operational_changed and v_driver_id is not null and v_driver.profile_id is not null then
    perform public.route_notify_driver(
      v_driver.profile_id, 'route_updated',
      'Ruta ' || v_route.code || ' actualizada',
      'Programación T1 realizó cambios en tu Ruta. Revisa la información antes de continuar.',
      v_route.id,
      pg_catalog.jsonb_build_object('route_id', v_route.id, 'route_code', v_route.code, 'changed_fields', to_jsonb(v_notify_changed_fields)),
      v_actor);
  end if;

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
comment on function public.update_route(jsonb) is
  'Edits an operational Route (administrator/t1_programmer) while its status is scheduled, moving, at_farm or loading; terminal statuses (completed/cancelled/annulled) are rejected via the existing route.already_* codes. Lifecycle timestamps and Driver-recorded actual_crates/actual_average_weight_kg are never touched. Notifies the assigned Driver (drivers.profile_id) of operationally-visible changes, or the outgoing/incoming Driver on reassignment; purely financial edits never notify.';
grant execute on function public.update_route(jsonb) to authenticated;

commit;
