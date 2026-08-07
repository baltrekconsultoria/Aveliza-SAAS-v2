-- 7B.1: physical Routes foundation only. Public route RPCs belong to 7B.2.

create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

do $$
declare v_schema text;
v_digest_count integer;
begin
  select n.nspname into v_schema from pg_catalog.pg_extension e
  join pg_catalog.pg_namespace n on n.oid = e.extnamespace where e.extname = 'pgcrypto';
  if v_schema is distinct from 'extensions' then
    raise exception 'routes foundation requires pgcrypto in extensions, found in %',
coalesce(v_schema,
'<missing>');
  end if;
  select count(*) into v_digest_count from pg_catalog.pg_proc p
  join pg_catalog.pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'extensions' and p.proname = 'digest'
    and p.proargtypes = '17 25'::pg_catalog.oidvector;
  if v_digest_count <> 1 then
    raise exception 'routes foundation requires exactly one extensions.digest(bytea, text), found %',
v_digest_count;
  end if;
end;
$$;

alter table public.trailers add column capacity_crates integer;
alter table public.trailers add constraint trailers_capacity_crates_positive
  check (capacity_crates is null or capacity_crates > 0);
comment on column public.trailers.capacity_crates is 'Maximum capacity in crates. NULL means not registered; public excess evaluation is non-blocking and belongs to 7B.2.';
grant insert (capacity_crates) on public.trailers to authenticated;
grant update (capacity_crates) on public.trailers to authenticated;

create sequence public.route_code_seq as bigint start with 1 increment by 1 minvalue 1 no cycle owned by none;
alter sequence public.route_code_seq owner to postgres;
comment on sequence public.route_code_seq is 'Monotonic source for immutable RT-* codes; gaps are expected and numbers are never reused.';

create table public.routes (
  id uuid primary key default gen_random_uuid(),
code text not null default '',
  purchase_order_id uuid not null references public.purchase_orders(id) on delete restrict,
  purchase_order_code_snapshot text not null,
source_commercial_version integer not null,
  supplier_id uuid not null references public.suppliers(id) on delete restrict,
  supplier_code_snapshot text not null,
supplier_name_snapshot text not null,
  farm_id uuid not null references public.farms(id) on delete restrict,
  farm_code_snapshot text not null,
farm_name_snapshot text not null,
farm_zone_snapshot text not null,
  carrier_id uuid not null references public.carriers(id) on delete restrict,
  carrier_code_snapshot text not null,
carrier_name_snapshot text not null,
  destination_snapshot text not null,
origin text not null,
  driver_id uuid references public.drivers(id) on delete restrict,
  driver_code_snapshot text,
driver_name_snapshot text,
  fleet_unit_id uuid references public.fleet_units(id) on delete restrict,
  fleet_unit_code_snapshot text,
fleet_unit_plate_snapshot text,
  trailer_id uuid references public.trailers(id) on delete restrict,
  trailer_code_snapshot text,
trailer_plate_snapshot text,
trailer_capacity_crates_snapshot integer,
  route_date date not null,
departure_order integer not null,
  estimated_to_farm_minutes integer,
estimated_to_destination_minutes integer,
  distance_km numeric(10,
2),
status text not null default 'scheduled',
  default_price_category smallint not null,
version integer not null default 1,
observations text,
  departed_origin_at timestamptz,
started_by uuid references public.profiles(id) on delete restrict,
  arrived_farm_at timestamptz,
arrived_farm_by uuid references public.profiles(id) on delete restrict,
  loading_started_at timestamptz,
loading_started_by uuid references public.profiles(id) on delete restrict,
  loading_completed_at timestamptz,
departed_farm_at timestamptz,
departed_farm_by uuid references public.profiles(id) on delete restrict,
  arrived_destination_at timestamptz,
completed_at timestamptz,
completed_by uuid references public.profiles(id) on delete restrict,
  cancelled_at timestamptz,
cancelled_by uuid references public.profiles(id) on delete restrict,
cancel_reason text,
  annulled_at timestamptz,
annulled_by uuid references public.profiles(id) on delete restrict,
annul_reason text,
  created_at timestamptz not null default now(),
created_by uuid references public.profiles(id) on delete set null,
  updated_at timestamptz not null default now(),
updated_by uuid references public.profiles(id) on delete set null,
  constraint routes_code_key unique (code),
  constraint routes_code_format check (code ~ '^RT-[0-9]{6,}$' and code !~ '^RT-0+$'),
  constraint routes_snapshots_length check (length(purchase_order_code_snapshot) between 1 and 64 and source_commercial_version >= 1 and length(supplier_code_snapshot) between 1 and 64 and length(supplier_name_snapshot) between 1 and 160 and length(farm_code_snapshot) between 1 and 64 and length(farm_name_snapshot) between 1 and 160 and length(farm_zone_snapshot) between 1 and 120 and length(carrier_code_snapshot) between 1 and 64 and length(carrier_name_snapshot) between 1 and 160 and length(btrim(destination_snapshot)) between 1 and 240 and destination_snapshot=btrim(destination_snapshot) and length(btrim(origin)) between 1 and 240 and origin=btrim(origin)),
  constraint routes_driver_snapshot_check check ((driver_id is null and driver_code_snapshot is null and driver_name_snapshot is null) or (driver_id is not null and length(driver_code_snapshot) between 1 and 64 and length(driver_name_snapshot) between 1 and 160)),
  constraint routes_fleet_snapshot_check check ((fleet_unit_id is null and fleet_unit_code_snapshot is null and fleet_unit_plate_snapshot is null) or (fleet_unit_id is not null and length(fleet_unit_code_snapshot) between 1 and 64 and length(fleet_unit_plate_snapshot) between 1 and 40)),
  constraint routes_trailer_snapshot_check check ((trailer_id is null and trailer_code_snapshot is null and trailer_plate_snapshot is null and trailer_capacity_crates_snapshot is null) or (trailer_id is not null and length(trailer_code_snapshot) between 1 and 64 and (trailer_plate_snapshot is null or length(trailer_plate_snapshot) between 1 and 40) and (trailer_capacity_crates_snapshot is null or trailer_capacity_crates_snapshot > 0))),
  constraint routes_schedule_check check (departure_order >= 1 and (estimated_to_farm_minutes is null or estimated_to_farm_minutes >= 0)),
  constraint routes_schedule_destination_check check (estimated_to_destination_minutes is null or estimated_to_destination_minutes >= 0),
  constraint routes_distance_check check (distance_km is null or distance_km >= 0),
  constraint routes_status_check check (status in ('scheduled',
'moving',
'at_farm',
'loading',
'completed',
'cancelled',
'annulled')),
  constraint routes_version_check check (version > 0),
constraint routes_price_category_check check (default_price_category between 1 and 4),
  constraint routes_observations_check check (observations is null or (observations=btrim(observations) and length(observations) <= 2000)),
  constraint routes_cancel_reason_check check ((status='cancelled' and cancelled_at is not null and cancelled_by is not null and cancel_reason=btrim(cancel_reason) and length(cancel_reason) between 1 and 500) or (status<>'cancelled' and cancelled_at is null and cancelled_by is null and cancel_reason is null)),
  constraint routes_annul_reason_check check ((status='annulled' and annulled_at is not null and annulled_by is not null and annul_reason=btrim(annul_reason) and length(annul_reason) between 1 and 500) or (status<>'annulled' and annulled_at is null and annulled_by is null and annul_reason is null)),
  constraint routes_terminal_exclusive_check check (not (status='cancelled' and annulled_at is not null) and not (status='annulled' and cancelled_at is not null)),
  constraint routes_completed_timestamps_check check ((status='completed' and arrived_destination_at is not null and completed_at=arrived_destination_at and completed_by is not null) or (status<>'completed' and completed_at is null and completed_by is null and arrived_destination_at is null)),
  constraint routes_actor_pairs_check check ((departed_origin_at is null) = (started_by is null) and (arrived_farm_at is null) = (arrived_farm_by is null) and (loading_started_at is null) = (loading_started_by is null) and (departed_farm_at is null) = (departed_farm_by is null)),
  constraint routes_chronology_check check ((arrived_farm_at is null or departed_origin_at is null or departed_origin_at <= arrived_farm_at) and (loading_started_at is null or arrived_farm_at is null or arrived_farm_at <= loading_started_at) and (loading_completed_at is null or loading_started_at is null or loading_started_at <= loading_completed_at) and (departed_farm_at is null or loading_completed_at is null or loading_completed_at <= departed_farm_at) and (arrived_destination_at is null or departed_farm_at is null or departed_farm_at <= arrived_destination_at)),
  constraint routes_date_departure_unique unique (route_date,
departure_order)
);
alter table public.routes owner to postgres;
comment on table public.routes is '7B.1 physical Route aggregate. Mutating public RPCs belong exclusively to 7B.2.';
comment on column public.routes.departure_order is 'Global ordinal departure order within a Lima civil date; terminal routes do not release it.';
comment on column public.routes.default_price_category is 'Route default price category; each route line stores its effective category.';
comment on column public.routes.status is 'annulled means departed but no actual load, distinct from cancelled.';

create index routes_purchase_order_id_idx on public.routes(purchase_order_id);
create index routes_supplier_id_idx on public.routes(supplier_id);
create index routes_farm_id_idx on public.routes(farm_id);
create index routes_carrier_id_idx on public.routes(carrier_id);
create index routes_driver_id_idx on public.routes(driver_id);
create index routes_fleet_unit_id_idx on public.routes(fleet_unit_id);
create index routes_trailer_id_idx on public.routes(trailer_id);
create index routes_status_date_order_idx on public.routes(status,
route_date,
departure_order);
create index routes_route_date_idx on public.routes(route_date);
create index routes_created_at_idx on public.routes(created_at);
create index routes_started_by_idx on public.routes(started_by);
create index routes_arrived_farm_by_idx on public.routes(arrived_farm_by);
create index routes_loading_started_by_idx on public.routes(loading_started_by);
create index routes_departed_farm_by_idx on public.routes(departed_farm_by);
create index routes_completed_by_idx on public.routes(completed_by);
create index routes_cancelled_by_idx on public.routes(cancelled_by);
create index routes_annulled_by_idx on public.routes(annulled_by);
create unique index routes_driver_active_excl on public.routes(driver_id) where driver_id is not null and status in ('moving',
'at_farm',
'loading');
create unique index routes_fleet_unit_active_excl on public.routes(fleet_unit_id) where fleet_unit_id is not null and status in ('moving',
'at_farm',
'loading');
create unique index routes_trailer_active_excl on public.routes(trailer_id) where trailer_id is not null and status in ('moving',
'at_farm',
'loading');

create table public.route_lines (
 id uuid primary key default gen_random_uuid(),
route_id uuid not null references public.routes(id) on delete cascade,
purchase_order_item_id uuid not null references public.purchase_order_items(id) on delete restrict,
product_id uuid not null references public.products(id) on delete restrict,
product_code_snapshot text not null,
product_name_snapshot text not null,
ordered_crates_snapshot integer not null,
assigned_crates integer not null,
actual_crates integer not null default 0,
birds_per_crate_snapshot numeric(8,
3) not null,
minimum_weight_kg_snapshot numeric(8,
3) not null,
maximum_weight_kg_snapshot numeric(8,
3) not null,
planned_average_weight_kg numeric(8,
3),
actual_average_weight_kg numeric(8,
3),
price_per_kg_snapshot numeric(14,
4) not null,
price_category smallint not null,
observations text,
display_order integer not null,
created_at timestamptz not null default now(),
updated_at timestamptz not null default now(),
 constraint route_lines_item_unique unique(route_id,
purchase_order_item_id),
constraint route_lines_display_unique unique(route_id,
display_order),
constraint route_lines_snapshots_check check(length(product_code_snapshot) between 1 and 64 and length(product_name_snapshot) between 1 and 160),
constraint route_lines_quantities_check check(ordered_crates_snapshot>=0 and assigned_crates>=0 and actual_crates>=0),
constraint route_lines_weights_check check(birds_per_crate_snapshot>0 and minimum_weight_kg_snapshot>=0 and maximum_weight_kg_snapshot>=minimum_weight_kg_snapshot and (planned_average_weight_kg is null or planned_average_weight_kg>=minimum_weight_kg_snapshot and planned_average_weight_kg<=maximum_weight_kg_snapshot) and (actual_average_weight_kg is null or actual_average_weight_kg>=0)),
constraint route_lines_price_check check(price_per_kg_snapshot>=0 and price_category between 1 and 4),
constraint route_lines_display_check check(display_order>=0),
constraint route_lines_observations_check check(observations is null or (observations=btrim(observations) and length(observations)<=2000))
);
alter table public.route_lines owner to postgres;
comment on table public.route_lines is 'Immutable source snapshots and route allocation/loading lines.';
comment on column public.route_lines.price_category is 'Effective price category for this line; 1 through 4.';
create index route_lines_route_id_idx on public.route_lines(route_id);
create index route_lines_purchase_order_item_id_idx on public.route_lines(purchase_order_item_id);
create index route_lines_product_id_idx on public.route_lines(product_id);

create table public.route_operation_requests (
 request_id uuid primary key,
actor_profile_id uuid not null references public.profiles(id) on delete restrict,
operation text not null,
purchase_order_id uuid references public.purchase_orders(id) on delete restrict,
route_id uuid references public.routes(id) on delete restrict,
payload_hash text not null,
status text not null default 'pending',
result_payload jsonb,
created_at timestamptz not null default current_timestamp,
updated_at timestamptz not null default current_timestamp,
completed_at timestamptz,
expires_at timestamptz not null default(current_timestamp+interval '30 days'),
 constraint route_operation_requests_operation_check check(operation in ('create',
'update',
'cancel',
'annul',
'start',
'arrive_at_farm',
'start_loading',
'finish_loading_and_depart',
'complete')),
constraint route_operation_requests_hash_check check(payload_hash~'^[0-9a-f]{64}$'),
constraint route_operation_requests_status_check check(status in ('pending',
'completed')),
constraint route_operation_requests_completion_check check((status='pending' and result_payload is null and completed_at is null) or (status='completed' and result_payload is not null and completed_at is not null)),
constraint route_operation_requests_expiry_check check(expires_at>created_at)
);
alter table public.route_operation_requests owner to postgres;
comment on table public.route_operation_requests is '7B.1 physical idempotency contract only; reservation, hashing and retries are 7B.2.';
create index route_operation_requests_actor_idx on public.route_operation_requests(actor_profile_id);
create index route_operation_requests_operation_actor_idx on public.route_operation_requests(operation,
actor_profile_id);
create index route_operation_requests_order_idx on public.route_operation_requests(purchase_order_id) where purchase_order_id is not null;
create index route_operation_requests_route_idx on public.route_operation_requests(route_id) where route_id is not null;
create index route_operation_requests_expires_idx on public.route_operation_requests(expires_at);

create table public.route_events (
 id uuid primary key default gen_random_uuid(),
route_id uuid not null references public.routes(id) on delete restrict,
event_type text not null,
from_status text,
to_status text,
actor_profile_id uuid not null references public.profiles(id) on delete restrict,
occurred_at timestamptz not null,
route_version integer not null,
payload jsonb not null default '{}'::jsonb,
created_at timestamptz not null default now(),
 constraint route_events_type_check check(event_type in ('created',
'updated',
'started',
'arrived_at_farm',
'loading_started',
'loading_finished_and_departed',
'completed',
'cancelled',
'annulled')),
constraint route_events_status_check check((from_status is null or from_status in ('scheduled',
'moving',
'at_farm',
'loading',
'completed',
'cancelled',
'annulled')) and (to_status is null or to_status in ('scheduled',
'moving',
'at_farm',
'loading',
'completed',
'cancelled',
'annulled')) and not(event_type='created' and from_status is not null)),
constraint route_events_version_check check(route_version>0)
);
alter table public.route_events owner to postgres;
comment on table public.route_events is 'Append-only route history. 7B.1 creates its internal writer but creates no automatic events.';
create index route_events_route_id_idx on public.route_events(route_id);
create index route_events_route_occurred_idx on public.route_events(route_id,
occurred_at);
create index route_events_type_idx on public.route_events(event_type);
create index route_events_actor_idx on public.route_events(actor_profile_id);
create index route_events_occurred_idx on public.route_events(occurred_at);

create function public.route_lima_date() returns date language sql stable security invoker set search_path='' as $$ select (current_timestamp at time zone 'America/Lima')::date $$;
create function public.tg_routes_assign_code() returns trigger language plpgsql security definer set search_path='' as $$ declare v_next bigint;
begin loop v_next:=pg_catalog.nextval('public.route_code_seq'::regclass);
new.code:='RT-'||pg_catalog.lpad(v_next::text,
6,
'0');
exit when not exists(select 1 from public.routes r where r.code=new.code);
end loop;
return new;
end $$;
create function public.tg_routes_audit_invariants()
returns trigger language plpgsql security invoker set search_path='' as $$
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
    if old.status <> 'scheduled' and (new.driver_id,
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

create function public.route_state_shape_is_valid(p_route public.routes)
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
  if p_route.status='completed' then return p_route.departed_origin_at is not null and p_route.arrived_farm_at is not null and p_route.loading_started_at is not null and p_route.loading_completed_at is not null and p_route.departed_farm_at is not null and p_route.arrived_destination_at is not null and p_route.completed_at=p_route.arrived_destination_at and p_route.cancelled_at is null and p_route.annulled_at is null;
end if;
  if p_route.status='cancelled' then return p_route.departed_origin_at is null and p_route.arrived_farm_at is null and p_route.loading_started_at is null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.cancelled_at is not null and p_route.annulled_at is null;
end if;
  if p_route.status='annulled' then return p_route.departed_origin_at is not null and p_route.loading_completed_at is null and p_route.departed_farm_at is null and p_route.arrived_destination_at is null and p_route.completed_at is null and p_route.cancelled_at is null and p_route.annulled_at is not null and (p_route.loading_started_at is null or p_route.arrived_farm_at is not null);
end if;
  return false;
end $$;

create function public.tg_route_lines_integrity_audit()
returns trigger language plpgsql security invoker set search_path='' as $$
declare v_route public.routes%rowtype;
v_item public.purchase_order_items%rowtype;
v_product public.products%rowtype;
begin
  select * into v_route from public.routes where id=new.route_id for key share;
  if not found then raise exception using errcode='P0001',
message='route.line_mismatch';
end if;
  select * into v_item from public.purchase_order_items where id=new.purchase_order_item_id for key share;
  if not found or v_item.purchase_order_id<>v_route.purchase_order_id then raise exception using errcode='P0001',
message='route.line_mismatch';
end if;
  select * into v_product from public.products where id=v_item.product_id for key share;
  if not found then raise exception using errcode='P0001',
message='route.line_mismatch';
end if;
  if tg_op='INSERT' then
    new.product_id:=v_item.product_id;
new.product_code_snapshot:=v_item.product_code_snapshot;
new.product_name_snapshot:=v_item.product_name_snapshot;
    new.ordered_crates_snapshot:=v_item.crates;
new.birds_per_crate_snapshot:=v_item.birds_per_crate;
    new.minimum_weight_kg_snapshot:=v_item.requested_min_weight;
new.maximum_weight_kg_snapshot:=v_item.requested_max_weight;
    new.price_per_kg_snapshot:=v_item.price_per_kg;
new.actual_crates:=0;
new.actual_average_weight_kg:=null;
new.created_at:=now();
  else
    new.id:=old.id;
new.route_id:=old.route_id;
new.purchase_order_item_id:=old.purchase_order_item_id;
new.product_id:=old.product_id;
    new.product_code_snapshot:=old.product_code_snapshot;
new.product_name_snapshot:=old.product_name_snapshot;
new.ordered_crates_snapshot:=old.ordered_crates_snapshot;
    new.birds_per_crate_snapshot:=old.birds_per_crate_snapshot;
new.minimum_weight_kg_snapshot:=old.minimum_weight_kg_snapshot;
new.maximum_weight_kg_snapshot:=old.maximum_weight_kg_snapshot;
new.price_per_kg_snapshot:=old.price_per_kg_snapshot;
new.created_at:=old.created_at;
    if v_route.status='scheduled' then
      if new.actual_crates<>0 or new.actual_average_weight_kg is not null then raise exception using errcode='P0001',
message='route.line_immutable';
end if;
    elsif v_route.status='loading' then
      if (new.assigned_crates,
new.planned_average_weight_kg,
new.price_category,
new.display_order) is distinct from (old.assigned_crates,
old.planned_average_weight_kg,
old.price_category,
old.display_order) then raise exception using errcode='P0001',
message='route.line_immutable';
end if;
    else
      raise exception using errcode='P0001',
message='route.line_immutable';
    end if;
  end if;
  new.updated_at:=now();
return new;
end $$;
create function public.route_assigned_coverage(p_purchase_order_item_id uuid,
p_exclude_route_id uuid default null) returns table(ordered_crates integer,
assigned_elsewhere bigint,
actual_covered bigint) language sql stable security definer set search_path='' as $$ select i.crates,
coalesce(sum(l.assigned_crates) filter(where r.status not in('cancelled',
'annulled') and r.id is distinct from p_exclude_route_id),
0),
coalesce(sum(l.actual_crates) filter(where r.status not in('cancelled',
'annulled')),
0) from public.purchase_order_items i left join public.route_lines l on l.purchase_order_item_id=i.id left join public.routes r on r.id=l.route_id where i.id=p_purchase_order_item_id group by i.crates $$;
create function public.route_resource_conflict_code(p_constraint_name text) returns text language sql stable security invoker set search_path='' as $$ select case p_constraint_name when 'routes_driver_active_excl' then 'route.driver_in_active_route' when 'routes_fleet_unit_active_excl' then 'route.fleet_unit_in_active_route' when 'routes_trailer_active_excl' then 'route.trailer_in_active_route' else 'route.resource_in_active_route' end $$;
create function public.route_capacity_evaluation(p_trailer_capacity integer,
p_proposed_total bigint) returns jsonb language sql stable security definer set search_path='' as $$ select jsonb_build_object('evaluated',
p_trailer_capacity is not null,
'capacity_crates',
p_trailer_capacity,
'proposed_total_crates',
p_proposed_total,
'exceeded',
p_trailer_capacity is not null and p_proposed_total>p_trailer_capacity) $$;
create function public.route_active_resource_conflict(p_driver_id uuid,
p_fleet_unit_id uuid,
p_trailer_id uuid,
p_exclude_route_id uuid default null) returns text language plpgsql stable security definer set search_path='' as $$ begin if p_driver_id is not null and exists(select 1 from public.routes r where r.driver_id=p_driver_id and r.status in('moving',
'at_farm',
'loading') and r.id is distinct from p_exclude_route_id) then return 'route.driver_in_active_route';
end if;
if p_fleet_unit_id is not null and exists(select 1 from public.routes r where r.fleet_unit_id=p_fleet_unit_id and r.status in('moving',
'at_farm',
'loading') and r.id is distinct from p_exclude_route_id) then return 'route.fleet_unit_in_active_route';
end if;
if p_trailer_id is not null and exists(select 1 from public.routes r where r.trailer_id=p_trailer_id and r.status in('moving',
'at_farm',
'loading') and r.id is distinct from p_exclude_route_id) then return 'route.trailer_in_active_route';
end if;
return null;
end $$;
create function public.recompute_purchase_order_operational_status(p_purchase_order_id uuid) returns void language plpgsql security definer set search_path='' as $$ declare v_status text;
v_all_completed boolean;
v_all_scheduled boolean;
v_covered boolean;
begin select operational_status into v_status from public.purchase_orders where id=p_purchase_order_id for update;
if v_status='cancelled' then return;
end if;
if not exists(select 1 from public.routes where purchase_order_id=p_purchase_order_id and status not in('cancelled',
'annulled')) then update public.purchase_orders set operational_status='unrouted' where id=p_purchase_order_id;
return;
end if;
select bool_and(status='scheduled'),
bool_and(status='completed') into v_all_scheduled,
v_all_completed from public.routes where purchase_order_id=p_purchase_order_id and status not in('cancelled',
'annulled');
if v_all_scheduled then update public.purchase_orders set operational_status='scheduled' where id=p_purchase_order_id;
return;
end if;
select not exists(select 1 from public.purchase_order_items i where i.purchase_order_id=p_purchase_order_id and coalesce((select sum(l.actual_crates) from public.route_lines l join public.routes r on r.id=l.route_id where l.purchase_order_item_id=i.id and r.status not in('cancelled',
'annulled')),
0)<i.crates) into v_covered;
update public.purchase_orders set operational_status=case when v_all_completed and v_covered then 'completed' else 'partial' end where id=p_purchase_order_id;
end $$;
create function public.insert_route_event(p_route_id uuid,
p_event_type text,
p_from_status text,
p_to_status text,
p_actor_profile_id uuid,
p_occurred_at timestamptz,
p_route_version integer,
p_payload jsonb default '{}'::jsonb) returns uuid language plpgsql security definer set search_path='' as $$ declare v_id uuid;
begin insert into public.route_events(route_id,
event_type,
from_status,
to_status,
actor_profile_id,
occurred_at,
route_version,
payload) values(p_route_id,
p_event_type,
p_from_status,
p_to_status,
p_actor_profile_id,
p_occurred_at,
p_route_version,
coalesce(p_payload,
'{}'::jsonb)) returning id into v_id;
return v_id;
end $$;

create trigger routes_assign_code before insert on public.routes for each row execute function public.tg_routes_assign_code();
create trigger routes_audit_invariants before insert or update on public.routes for each row execute function public.tg_routes_audit_invariants();
create trigger route_lines_integrity_audit before insert or update on public.route_lines for each row execute function public.tg_route_lines_integrity_audit();

-- Commercial guard is intentionally a surgical replacement of the existing function.
create or replace function public.update_purchase_order_commercial_internal(p_purchase_order_id uuid,
p_expected_commercial_version integer,
p_dispatch_date date,
p_supplier_id uuid,
p_items jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_order public.purchase_orders%rowtype;
v_supplier public.suppliers%rowtype;
v_product public.products%rowtype;
v_item jsonb;
v_item_id uuid;
v_product_id uuid;
v_existing public.purchase_order_items%rowtype;
v_seen_ids uuid[] := '{}'::uuid[];
v_seen_products uuid[] := '{}'::uuid[];
v_seen_display integer[] := '{}'::integer[];
begin
  if auth.uid() is null then raise exception using errcode='P0001',
message='purchase_order.unauthenticated';
end if;
  if not public.is_active_user() or public.current_user_role() not in ('administrator'::public.app_role,
'buyer'::public.app_role) then raise exception using errcode='P0001',
message='purchase_order.forbidden';
end if;
  if p_purchase_order_id is null or p_expected_commercial_version is null or p_expected_commercial_version < 1 then raise exception using errcode='P0001',
message='purchase_order.invalid_id';
end if;
  if p_dispatch_date is null then raise exception using errcode='P0001',
message='purchase_order.invalid_dispatch_date';
end if;
  select * into v_order from public.purchase_orders where id=p_purchase_order_id for update;
if not found then raise exception using errcode='P0001',
message='purchase_order.no_result';
end if;
  if v_order.commercial_version <> p_expected_commercial_version then raise exception using errcode='P0001',
message='purchase_order.commercial_version_conflict';
end if;
  if v_order.operational_status='completed' then raise exception using errcode='P0001',
message='purchase_order.already_completed';
end if;
if v_order.operational_status='cancelled' then raise exception using errcode='P0001',
message='purchase_order.already_cancelled';
end if;
if v_order.operational_status not in ('unrouted',
'scheduled',
'partial') then raise exception using errcode='P0001',
message='purchase_order.invalid_operational_status';
end if;
  set constraints public.purchase_order_items_order_product_key,
public.purchase_order_items_order_display_key deferred;
  if p_supplier_id = v_order.supplier_id then select * into v_supplier from public.suppliers where id=p_supplier_id;
else select * into v_supplier from public.suppliers where id=p_supplier_id and is_active;
end if;
if not found then raise exception using errcode='P0001',
message='purchase_order.invalid_supplier';
end if;
  perform * from public.validate_purchase_order_items(p_items);
  for v_item in select item from public.validate_purchase_order_items(p_items) loop
    v_product_id := (v_item->>'product_id')::uuid;
v_item_id := case when v_item ? 'id' then (v_item->>'id')::uuid else null end;
    if v_product_id=any(v_seen_products) then raise exception using errcode='P0001',
message='purchase_order.duplicate_product';
end if;
if (v_item->>'display_order')::integer=any(v_seen_display) then raise exception using errcode='P0001',
message='purchase_order.invalid_items';
end if;
    if v_item_id is not null then select * into v_existing from public.purchase_order_items where id=v_item_id and purchase_order_id=v_order.id;
if not found then raise exception using errcode='P0001',
message='purchase_order.invalid_id';
end if;
if v_item_id=any(v_seen_ids) then raise exception using errcode='P0001',
message='purchase_order.invalid_items';
end if;
else v_existing := null;
end if;
    if v_existing.id is not null and v_existing.product_id is distinct from v_product_id and exists (select 1 from public.route_lines as route_line where route_line.purchase_order_item_id=v_existing.id) then raise exception using errcode='P0001',
message='route.item_product_immutable';
end if;
    if v_existing.id is not null and v_existing.product_id=v_product_id then v_product.id:=v_existing.product_id;
v_product.weight_min_kg:=v_existing.configured_min_weight_snapshot;
v_product.weight_max_kg:=v_existing.configured_max_weight_snapshot;
else select * into v_product from public.products where id=v_product_id;
if not found then raise exception using errcode='P0001',
message='purchase_order.invalid_product';
end if;
if not v_product.is_active then raise exception using errcode='P0001',
message='purchase_order.inactive_product';
end if;
if v_product.weight_min_kg is null or v_product.weight_max_kg is null then raise exception using errcode='P0001',
message='purchase_order.missing_product_weight_range';
end if;
end if;
    if (v_item->>'requested_min_weight')::numeric <= 0 or (v_item->>'requested_max_weight')::numeric < (v_item->>'requested_min_weight')::numeric or (v_item->>'requested_min_weight')::numeric < v_product.weight_min_kg or (v_item->>'requested_max_weight')::numeric > v_product.weight_max_kg then raise exception using errcode='P0001',
message='purchase_order.requested_weight_out_of_range';
end if;
    if (v_item->>'price_per_kg')::numeric <= 0 then raise exception using errcode='P0001',
message='purchase_order.invalid_price_per_kg';
end if;
    if pg_catalog.round((v_item->>'crates')::numeric * (v_item->>'birds_per_crate')::numeric * (v_item->>'requested_min_weight')::numeric * (v_item->>'price_per_kg')::numeric,
2) >= 10000000000000000::numeric then raise exception using errcode='P0001',
message='purchase_order.invalid_price_per_kg';
end if;
    v_seen_products:=array_append(v_seen_products,
v_product_id);
v_seen_display:=array_append(v_seen_display,
(v_item->>'display_order')::integer);
if v_item_id is not null then v_seen_ids:=array_append(v_seen_ids,
v_item_id);
end if;
  end loop;
  if p_dispatch_date=v_order.dispatch_date and p_supplier_id=v_order.supplier_id
    and (select pg_catalog.count(*) from public.purchase_order_items where purchase_order_id=v_order.id)=pg_catalog.jsonb_array_length(p_items)
    and not exists (
      select 1
      from public.validate_purchase_order_items(p_items) as candidate
      left join public.purchase_order_items as existing_item
        on existing_item.id=case when candidate.item ? 'id' then (candidate.item->>'id')::uuid else null end
       and existing_item.purchase_order_id=v_order.id
      where not (candidate.item ? 'id')
        or existing_item.id is null
        or existing_item.product_id is distinct from (candidate.item->>'product_id')::uuid
        or existing_item.crates is distinct from (candidate.item->>'crates')::integer
        or existing_item.birds_per_crate is distinct from (candidate.item->>'birds_per_crate')::smallint
        or existing_item.requested_min_weight is distinct from (candidate.item->>'requested_min_weight')::numeric
        or existing_item.requested_max_weight is distinct from (candidate.item->>'requested_max_weight')::numeric
        or existing_item.price_per_kg is distinct from (candidate.item->>'price_per_kg')::numeric
        or existing_item.display_order is distinct from (candidate.item->>'display_order')::integer
    ) then
    return public.purchase_order_commercial_detail(v_order.id::text);
  end if;
  update public.purchase_orders set dispatch_date=p_dispatch_date,
supplier_id=v_supplier.id,
supplier_code_snapshot=case when v_supplier.id=v_order.supplier_id then v_order.supplier_code_snapshot else v_supplier.code end,
supplier_name_snapshot=case when v_supplier.id=v_order.supplier_id then v_order.supplier_name_snapshot else v_supplier.name end,
farm_id=case when v_supplier.id<>v_order.supplier_id and farm_id is not null and not exists(select 1 from public.farms where id=farm_id and supplier_id=v_supplier.id) then null else farm_id end,
farm_code_snapshot=case when v_supplier.id<>v_order.supplier_id and farm_id is not null and not exists(select 1 from public.farms where id=farm_id and supplier_id=v_supplier.id) then null else farm_code_snapshot end,
farm_name_snapshot=case when v_supplier.id<>v_order.supplier_id and farm_id is not null and not exists(select 1 from public.farms where id=farm_id and supplier_id=v_supplier.id) then null else farm_name_snapshot end,
farm_zone_snapshot=case when v_supplier.id<>v_order.supplier_id and farm_id is not null and not exists(select 1 from public.farms where id=farm_id and supplier_id=v_supplier.id) then null else farm_zone_snapshot end,
commercial_version=commercial_version+1 where id=v_order.id;
  if exists (select 1 from public.purchase_order_items as existing_item where existing_item.purchase_order_id=v_order.id and not (existing_item.id=any(v_seen_ids)) and exists (select 1 from public.route_lines as route_line where route_line.purchase_order_item_id=existing_item.id)) then raise exception using errcode='P0001',
message='route.line_referenced_delete_forbidden';
end if;
    delete from public.purchase_order_items where purchase_order_id=v_order.id and not (id=any(v_seen_ids));
  for v_item in select item from public.validate_purchase_order_items(p_items) loop
    v_item_id:=case when v_item ? 'id' then (v_item->>'id')::uuid else null end;
v_product_id:=(v_item->>'product_id')::uuid;
    if v_item_id is null then select * into v_product from public.products where id=v_product_id and is_active;
if not found then raise exception using errcode='P0001',
message='purchase_order.inactive_product';
end if;
insert into public.purchase_order_items(purchase_order_id,
product_id,
product_code_snapshot,
product_name_snapshot,
configured_min_weight_snapshot,
configured_max_weight_snapshot,
crates,
birds_per_crate,
requested_min_weight,
requested_max_weight,
price_per_kg,
display_order) values(v_order.id,
v_product.id,
v_product.code,
v_product.name,
v_product.weight_min_kg,
v_product.weight_max_kg,
(v_item->>'crates')::integer,
(v_item->>'birds_per_crate')::smallint,
(v_item->>'requested_min_weight')::numeric,
(v_item->>'requested_max_weight')::numeric,
(v_item->>'price_per_kg')::numeric,
(v_item->>'display_order')::integer);
else select * into v_existing from public.purchase_order_items where id=v_item_id;
if v_existing.product_id=v_product_id then update public.purchase_order_items set crates=(v_item->>'crates')::integer,
birds_per_crate=(v_item->>'birds_per_crate')::smallint,
requested_min_weight=(v_item->>'requested_min_weight')::numeric,
requested_max_weight=(v_item->>'requested_max_weight')::numeric,
price_per_kg=(v_item->>'price_per_kg')::numeric,
display_order=(v_item->>'display_order')::integer where id=v_item_id;
else select * into v_product from public.products where id=v_product_id and is_active;
if not found then raise exception using errcode='P0001',
message='purchase_order.inactive_product';
end if;
update public.purchase_order_items set product_id=v_product.id,
product_code_snapshot=v_product.code,
product_name_snapshot=v_product.name,
configured_min_weight_snapshot=v_product.weight_min_kg,
configured_max_weight_snapshot=v_product.weight_max_kg,
crates=(v_item->>'crates')::integer,
birds_per_crate=(v_item->>'birds_per_crate')::smallint,
requested_min_weight=(v_item->>'requested_min_weight')::numeric,
requested_max_weight=(v_item->>'requested_max_weight')::numeric,
price_per_kg=(v_item->>'price_per_kg')::numeric,
display_order=(v_item->>'display_order')::integer where id=v_item_id;
end if;
end if;
  end loop;
  return public.purchase_order_commercial_detail(v_order.id::text);
end;
$$;

alter table public.routes enable row level security;
alter table public.route_lines enable row level security;
alter table public.route_operation_requests enable row level security;
alter table public.route_events enable row level security;
create policy routes_select_operational_roles on public.routes for select to authenticated using((select public.is_active_user()) and (select public.current_user_role()) in('administrator'::public.app_role,
't1_programmer'::public.app_role));
create policy route_lines_select_operational_roles on public.route_lines for select to authenticated using((select public.is_active_user()) and (select public.current_user_role()) in('administrator'::public.app_role,
't1_programmer'::public.app_role));
create policy route_events_select_operational_roles on public.route_events for select to authenticated using((select public.is_active_user()) and (select public.current_user_role()) in('administrator'::public.app_role,
't1_programmer'::public.app_role));
revoke all on table public.routes,
public.route_lines,
public.route_operation_requests,
public.route_events from public,
anon,
authenticated,
service_role;
grant select on public.routes,
public.route_lines,
public.route_events to authenticated;
revoke all on sequence public.route_code_seq from public,
anon,
authenticated,
service_role;
revoke execute on function public.route_lima_date(),
public.tg_routes_assign_code(),
public.tg_routes_audit_invariants(),
public.route_state_shape_is_valid(public.routes),
public.tg_route_lines_integrity_audit(),
public.route_assigned_coverage(uuid,
uuid),
public.route_resource_conflict_code(text),
public.route_capacity_evaluation(integer,
bigint),
public.route_active_resource_conflict(uuid,
uuid,
uuid,
uuid),
public.recompute_purchase_order_operational_status(uuid),
public.insert_route_event(uuid,
text,
text,
text,
uuid,
timestamptz,
integer,
jsonb),
public.update_purchase_order_commercial_internal(uuid,
integer,
date,
uuid,
jsonb) from public,
anon,
authenticated,
service_role;
alter function public.route_lima_date() owner to postgres;
alter function public.tg_routes_assign_code() owner to postgres;
alter function public.tg_routes_audit_invariants() owner to postgres;
alter function public.route_state_shape_is_valid(public.routes) owner to postgres;
alter function public.tg_route_lines_integrity_audit() owner to postgres;
alter function public.route_assigned_coverage(uuid,
uuid) owner to postgres;
alter function public.route_resource_conflict_code(text) owner to postgres;
alter function public.route_capacity_evaluation(integer,
bigint) owner to postgres;
alter function public.route_active_resource_conflict(uuid,
uuid,
uuid,
uuid) owner to postgres;
alter function public.recompute_purchase_order_operational_status(uuid) owner to postgres;
alter function public.insert_route_event(uuid,
text,
text,
text,
uuid,
timestamptz,
integer,
jsonb) owner to postgres;
alter function public.update_purchase_order_commercial_internal(uuid,
integer,
date,
uuid,
jsonb) owner to postgres;
