-- Adds the fleet unit's own operational capacity (truck/vehicle), distinct
-- from public.trailers.capacity_crates which already exists for the towed
-- trailer/container. Both are additive, nullable columns; existing rows are
-- left untouched.

alter table public.fleet_units add column capacity_crates integer;
alter table public.fleet_units add constraint fleet_units_capacity_crates_positive
  check (capacity_crates is null or capacity_crates > 0);
comment on column public.fleet_units.capacity_crates is
  'Maximum crate capacity of the fleet unit (truck) itself, distinct from public.trailers.capacity_crates. NULL means not registered yet.';

alter table public.fleet_units add column max_payload_kg numeric(10, 2);
alter table public.fleet_units add constraint fleet_units_max_payload_kg_positive
  check (max_payload_kg is null or max_payload_kg > 0);
comment on column public.fleet_units.max_payload_kg is
  'Maximum operational payload of the fleet unit (truck) in kilograms. NULL means not registered yet.';

grant insert (capacity_crates, max_payload_kg) on table public.fleet_units to authenticated;
grant update (capacity_crates, max_payload_kg) on table public.fleet_units to authenticated;
