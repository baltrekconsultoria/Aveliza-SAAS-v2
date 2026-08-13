-- =============================================================================
-- Migration: fleet_vehicle_capacity_schema
--
-- FLEET-CAPACITY-V2, part A (schema only; RPCs land in the follow-up
-- migration in this same slice). Introduces the truck/tractor/trailer
-- composition model:
--
--   TRUCK   (fleet_units.vehicle_type = 'truck')   - has its own capacity,
--           can run with or without a trailer.
--   TRACTOR (fleet_units.vehicle_type = 'tractor') - has NO capacity of its
--           own (own capacity is always NULL, effective capacity is always
--           computed as 0 for the tractor itself); requires a trailer to
--           carry any load at all.
--   TRAILER (public.trailers, unchanged as its own entity) - has its own
--           capacity (crates already existed; kg is added here).
--
-- Deliberately does NOT model trailer as a fleet_units.vehicle_type value:
-- public.fleet_units stays motorized-vehicles-only, public.trailers stays
-- the towed-unit entity, matching the schema's existing separation.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. fleet_units.vehicle_type
--    Backfilled to 'truck' for every existing row: before this migration the
--    system had no tractor concept, and every existing fleet_unit was
--    already being treated as a self-capacitated vehicle - exactly what
--    'truck' means here (every Cloud fleet_unit already carries positive
--    capacity_crates/max_payload_kg, confirmed against Cloud data before
--    writing this migration; a local-only test fixture predates capacity
--    being collected at all and stays truck with unregistered capacity,
--    which the relaxed constraints below allow). Reported explicitly as
--    HISTORICAL_CAPACITY_BACKFILL / LEGACY_FLEET_UNIT_TYPE_BACKFILL in the
--    checkpoint report; real tractors among these rows must be reclassified
--    manually from the UI afterwards.
-- -----------------------------------------------------------------------------
alter table public.fleet_units add column vehicle_type text not null default 'truck';
alter table public.fleet_units alter column vehicle_type drop default;

alter table public.fleet_units add constraint fleet_units_vehicle_type_check
  check (vehicle_type in ('truck', 'tractor'));

comment on column public.fleet_units.vehicle_type is
  'truck: has its own capacity_crates/max_payload_kg, may run with or without a trailer. tractor: no capacity of its own (capacity_crates/max_payload_kg must be NULL), requires a trailer to carry any load.';

grant insert (vehicle_type) on table public.fleet_units to authenticated;
grant update (vehicle_type) on table public.fleet_units to authenticated;

-- A tractor must have NO capacity of its own - own capacity is NULL, never a
-- fabricated 0, so "not registered" stays distinguishable from "registered
-- as zero"; the effective-capacity calculation is what turns a tractor's
-- own contribution into 0. A truck's capacity stays optional/nullable, same
-- as it already was (fleet_units_capacity_crates_positive/max_payload_kg_
-- positive already require it to be positive when present) - at least one
-- existing Cloud/local fleet_unit predates capacity being collected at all,
-- so a truck-must-have-positive-capacity constraint would fail on legacy
-- rows and require fabricating a number, which section 6 explicitly forbids.
-- The effective-capacity formula already treats an unregistered truck's own
-- capacity as contributing 0 via coalesce(), exactly like a tractor's own
-- capacity always does - so this is enforced uniformly without a hard block.
alter table public.fleet_units add constraint fleet_units_tractor_has_no_own_capacity_check
  check (vehicle_type <> 'tractor' or (capacity_crates is null and max_payload_kg is null));

-- -----------------------------------------------------------------------------
-- 2. trailers.max_payload_kg
--    Additive and nullable, mirroring exactly how trailers.capacity_crates
--    and fleet_units.max_payload_kg were both introduced: "NULL means not
--    registered yet", never a fabricated value. No existing trailer has this
--    value yet (the column didn't exist before), so it cannot be made
--    mandatory without inventing numbers; the UI encourages filling it in
--    going forward.
-- -----------------------------------------------------------------------------
alter table public.trailers add column max_payload_kg numeric(10, 2);
alter table public.trailers add constraint trailers_max_payload_kg_positive
  check (max_payload_kg is null or max_payload_kg > 0);
comment on column public.trailers.max_payload_kg is
  'Maximum payload of the trailer itself in kilograms. NULL means not registered yet.';

grant insert (max_payload_kg) on table public.trailers to authenticated;
grant update (max_payload_kg) on table public.trailers to authenticated;

-- -----------------------------------------------------------------------------
-- 3. routes: new capacity-composition snapshots.
--    trailer_capacity_crates_snapshot already existed and is reused as-is
--    (not duplicated). Added nullable first; backfilled from current catalog
--    values for existing Routes (step 4); constraints tightened last (step
--    5), once every existing row already satisfies them.
-- -----------------------------------------------------------------------------
alter table public.routes add column fleet_unit_type_snapshot text;
alter table public.routes add column fleet_unit_capacity_crates_snapshot integer;
alter table public.routes add column fleet_unit_max_payload_kg_snapshot numeric(10, 2);
alter table public.routes add column trailer_max_payload_kg_snapshot numeric(10, 2);
alter table public.routes add column effective_capacity_crates_snapshot integer;
alter table public.routes add column effective_max_payload_kg_snapshot numeric(10, 2);
alter table public.routes add column planned_load_weight_kg_snapshot numeric(14, 3);

comment on column public.routes.fleet_unit_type_snapshot is
  'Snapshot of fleet_units.vehicle_type (truck/tractor) at create/update time. NULL iff fleet_unit_id is NULL.';
comment on column public.routes.fleet_unit_capacity_crates_snapshot is
  'Snapshot of the fleet unit''s own capacity_crates. NULL when fleet_unit_id is NULL or the unit is a tractor (own capacity is always NULL for a tractor).';
comment on column public.routes.fleet_unit_max_payload_kg_snapshot is
  'Snapshot of the fleet unit''s own max_payload_kg. Same NULL semantics as fleet_unit_capacity_crates_snapshot.';
comment on column public.routes.trailer_max_payload_kg_snapshot is
  'Snapshot of trailers.max_payload_kg at create/update time. NULL when trailer_id is NULL or not yet registered on the trailer.';
comment on column public.routes.effective_capacity_crates_snapshot is
  'truck: unit.capacity_crates + coalesce(trailer.capacity_crates,0). tractor: coalesce(trailer.capacity_crates,0). NULL iff fleet_unit_id is NULL (composition unknown).';
comment on column public.routes.effective_max_payload_kg_snapshot is
  'Same composition rule as effective_capacity_crates_snapshot, in kilograms.';
comment on column public.routes.planned_load_weight_kg_snapshot is
  'SUM(route_lines.assigned_crates * birds_per_crate_snapshot * planned_average_weight_kg) across the Route''s lines at create/update time.';

-- -----------------------------------------------------------------------------
-- 4. HISTORICAL_CAPACITY_BACKFILL: existing Routes only.
--    These are NOT true historical snapshots - they are reconstructed from
--    CURRENT fleet_units/trailers catalog values (the only ones available;
--    no historical capacity was ever captured before this migration). If a
--    unit's capacity was edited after a historical Route was created, this
--    backfilled value will not match what was actually in effect then.
--    planned_load_weight_kg_snapshot is the one exception that IS a true,
--    exact historical reconstruction: route_lines already immutably stores
--    birds_per_crate_snapshot and the planned_average_weight_kg chosen at
--    the time, so the weight sum below is exact, not approximated.
--    New Routes created after this migration always get real, first-hand
--    snapshots from create_route/update_route (see the follow-up migration).
-- -----------------------------------------------------------------------------
-- Correlated subqueries (not a FROM-join to trailers) because the join
-- condition would otherwise need to reference the UPDATE target's own
-- alias, which PostgreSQL does not allow inside a FROM-clause JOIN.
update public.routes r
   set fleet_unit_type_snapshot = u.vehicle_type,
       fleet_unit_capacity_crates_snapshot = u.capacity_crates,
       fleet_unit_max_payload_kg_snapshot = u.max_payload_kg,
       effective_capacity_crates_snapshot =
         case when u.vehicle_type = 'truck' then coalesce(u.capacity_crates, 0) + coalesce((select t.capacity_crates from public.trailers t where t.id = r.trailer_id), 0)
              else coalesce((select t.capacity_crates from public.trailers t where t.id = r.trailer_id), 0) end,
       effective_max_payload_kg_snapshot =
         case when u.vehicle_type = 'truck' then coalesce(u.max_payload_kg, 0) + coalesce((select t.max_payload_kg from public.trailers t where t.id = r.trailer_id), 0)
              else coalesce((select t.max_payload_kg from public.trailers t where t.id = r.trailer_id), 0) end
  from public.fleet_units u
 where u.id = r.fleet_unit_id
   and r.fleet_unit_id is not null;

update public.routes r
   set trailer_max_payload_kg_snapshot = t.max_payload_kg
  from public.trailers t
 where t.id = r.trailer_id
   and r.trailer_id is not null;

update public.routes r
   set planned_load_weight_kg_snapshot = coalesce(w.total_weight_kg, 0)
  from (
    select rl.route_id, sum(rl.assigned_crates * rl.birds_per_crate_snapshot * coalesce(rl.planned_average_weight_kg, 0)) as total_weight_kg
      from public.route_lines rl
     group by rl.route_id
  ) w
 where w.route_id = r.id;

update public.routes
   set planned_load_weight_kg_snapshot = 0
 where planned_load_weight_kg_snapshot is null;

-- -----------------------------------------------------------------------------
-- 5. Constraints, added only after every existing row already satisfies them.
--    routes_fleet_snapshot_check and routes_trailer_snapshot_check are
--    dropped and recreated (widened) here rather than edited in place -
--    this migration is additive and does not touch the file that first
--    defined them.
-- -----------------------------------------------------------------------------
-- A truck's own snapshot capacity stays independently nullable (positive
-- when present), mirroring fleet_units_tractor_has_no_own_capacity_check's
-- reasoning: at least one existing fleet_unit predates capacity collection,
-- so its Route snapshots must be representable as "not registered", not
-- forced to a fabricated positive number. A tractor's own snapshot capacity
-- must always be both-null (never a fabricated 0).
alter table public.routes drop constraint routes_fleet_snapshot_check;
alter table public.routes add constraint routes_fleet_snapshot_check check (
  (fleet_unit_id is null and fleet_unit_code_snapshot is null and fleet_unit_plate_snapshot is null
     and fleet_unit_type_snapshot is null and fleet_unit_capacity_crates_snapshot is null and fleet_unit_max_payload_kg_snapshot is null)
  or
  (fleet_unit_id is not null and length(fleet_unit_code_snapshot) between 1 and 64 and length(fleet_unit_plate_snapshot) between 1 and 40
     and fleet_unit_type_snapshot in ('truck', 'tractor')
     and (fleet_unit_type_snapshot = 'truck' or (fleet_unit_capacity_crates_snapshot is null and fleet_unit_max_payload_kg_snapshot is null))
     and (fleet_unit_capacity_crates_snapshot is null or fleet_unit_capacity_crates_snapshot > 0)
     and (fleet_unit_max_payload_kg_snapshot is null or fleet_unit_max_payload_kg_snapshot > 0))
);

alter table public.routes drop constraint routes_trailer_snapshot_check;
alter table public.routes add constraint routes_trailer_snapshot_check check (
  (trailer_id is null and trailer_code_snapshot is null and trailer_plate_snapshot is null
     and trailer_capacity_crates_snapshot is null and trailer_max_payload_kg_snapshot is null)
  or
  (trailer_id is not null and length(trailer_code_snapshot) between 1 and 64
     and (trailer_plate_snapshot is null or length(trailer_plate_snapshot) between 1 and 40)
     and (trailer_capacity_crates_snapshot is null or trailer_capacity_crates_snapshot > 0)
     and (trailer_max_payload_kg_snapshot is null or trailer_max_payload_kg_snapshot > 0))
);

alter table public.routes add constraint routes_effective_capacity_snapshot_check check (
  (fleet_unit_id is null and effective_capacity_crates_snapshot is null and effective_max_payload_kg_snapshot is null)
  or
  (fleet_unit_id is not null and effective_capacity_crates_snapshot >= 0 and effective_max_payload_kg_snapshot >= 0)
);

alter table public.routes add constraint routes_planned_load_weight_snapshot_check
  check (planned_load_weight_kg_snapshot is null or planned_load_weight_kg_snapshot >= 0);

commit;
