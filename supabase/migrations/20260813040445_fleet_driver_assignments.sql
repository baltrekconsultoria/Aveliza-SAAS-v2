-- =============================================================================
-- Migration: fleet_driver_assignments
--
-- Adds the missing operational roster entity for Gestión de Flota: which
-- Driver is currently paired with which Fleet Unit (and optionally Trailer),
-- under which Carrier. This is distinct from routes.driver_id/fleet_unit_id/
-- trailer_id, which are per-trip resource snapshots on a single Route, not a
-- standing roster assignment. No assignments, seeds or legacy imports are
-- created here.
-- =============================================================================

begin;

create table public.driver_fleet_assignments (
  id             uuid        not null default gen_random_uuid(),
  driver_id      uuid        not null,
  carrier_id     uuid        not null,
  fleet_unit_id  uuid        not null,
  trailer_id     uuid,
  start_date     date        not null default current_date,
  end_date       date,
  observations   text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  created_by     uuid,
  updated_by     uuid
);

alter table public.driver_fleet_assignments owner to postgres;

alter table public.driver_fleet_assignments
  add constraint driver_fleet_assignments_pkey primary key (id),
  add constraint driver_fleet_assignments_driver_id_fkey
    foreign key (driver_id)
    references public.drivers (id)
    on update restrict
    on delete restrict,
  add constraint driver_fleet_assignments_carrier_id_fkey
    foreign key (carrier_id)
    references public.carriers (id)
    on update restrict
    on delete restrict,
  add constraint driver_fleet_assignments_fleet_unit_id_fkey
    foreign key (fleet_unit_id)
    references public.fleet_units (id)
    on update restrict
    on delete restrict,
  add constraint driver_fleet_assignments_trailer_id_fkey
    foreign key (trailer_id)
    references public.trailers (id)
    on update restrict
    on delete restrict,
  add constraint driver_fleet_assignments_created_by_fkey
    foreign key (created_by)
    references public.profiles (id)
    on update restrict
    on delete set null,
  add constraint driver_fleet_assignments_updated_by_fkey
    foreign key (updated_by)
    references public.profiles (id)
    on update restrict
    on delete set null,
  add constraint driver_fleet_assignments_dates_check
    check (end_date is null or end_date >= start_date),
  add constraint driver_fleet_assignments_observations_length
    check (observations is null or pg_catalog.length(observations) <= 2000);

create index driver_fleet_assignments_driver_id_idx
  on public.driver_fleet_assignments (driver_id);
create index driver_fleet_assignments_carrier_id_idx
  on public.driver_fleet_assignments (carrier_id);
create index driver_fleet_assignments_fleet_unit_id_idx
  on public.driver_fleet_assignments (fleet_unit_id);
create index driver_fleet_assignments_trailer_id_idx
  on public.driver_fleet_assignments (trailer_id);

-- An "active" assignment is one with no end_date yet (indefinite/ongoing).
-- Only one such open assignment may exist at a time per Driver, per Fleet
-- Unit and per Trailer; finalizing an assignment (setting end_date) frees
-- that Driver/Unit/Trailer for a new one. This is the same partial-unique-
-- index pattern already used for routes' active-resource exclusivity.
create unique index driver_fleet_assignments_driver_active_excl
  on public.driver_fleet_assignments (driver_id)
  where end_date is null;
create unique index driver_fleet_assignments_fleet_unit_active_excl
  on public.driver_fleet_assignments (fleet_unit_id)
  where end_date is null;
create unique index driver_fleet_assignments_trailer_active_excl
  on public.driver_fleet_assignments (trailer_id)
  where end_date is null;

comment on table public.driver_fleet_assignments is
  'Operational roster: which Driver is currently paired with which Fleet Unit and optional Trailer, under which Carrier. Historical rows are preserved by setting end_date, never deleted.';
comment on column public.driver_fleet_assignments.end_date is
  'NULL means the assignment is open-ended/active. Setting it (Finalizar asignación) ends the pairing while preserving history.';

create function public.tg_driver_fleet_assignments_normalize_audit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  new.observations := nullif(pg_catalog.btrim(new.observations), '');

  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.created_by := v_actor;
    new.updated_by := v_actor;
  else
    new.id := old.id;
    new.driver_id := old.driver_id;
    new.carrier_id := old.carrier_id;
    new.fleet_unit_id := old.fleet_unit_id;
    new.start_date := old.start_date;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := v_actor;
  end if;

  return new;
end;
$$;

alter function public.tg_driver_fleet_assignments_normalize_audit() owner to postgres;

revoke execute on function public.tg_driver_fleet_assignments_normalize_audit()
  from public, anon, authenticated;

create trigger driver_fleet_assignments_normalize_audit
  before insert or update on public.driver_fleet_assignments
  for each row
  execute function public.tg_driver_fleet_assignments_normalize_audit();

-- -----------------------------------------------------------------------------
-- Row Level Security. Same fleet-managers-only policy already used by
-- drivers/fleet_units/trailers. No DELETE policy: history is preserved.
-- -----------------------------------------------------------------------------
alter table public.driver_fleet_assignments enable row level security;

create policy driver_fleet_assignments_select_fleet_managers
  on public.driver_fleet_assignments
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      't1_programmer'::public.app_role
    )
  );

create policy driver_fleet_assignments_insert_fleet_managers
  on public.driver_fleet_assignments
  for insert
  to authenticated
  with check (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      't1_programmer'::public.app_role
    )
  );

create policy driver_fleet_assignments_update_fleet_managers
  on public.driver_fleet_assignments
  for update
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      't1_programmer'::public.app_role
    )
  )
  with check (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      't1_programmer'::public.app_role
    )
  );

revoke all on table public.driver_fleet_assignments
  from public, anon, authenticated, service_role;

grant select on table public.driver_fleet_assignments to authenticated;
grant insert (
  driver_id,
  carrier_id,
  fleet_unit_id,
  trailer_id,
  start_date,
  end_date,
  observations
) on table public.driver_fleet_assignments to authenticated;
grant update (
  trailer_id,
  end_date,
  observations
) on table public.driver_fleet_assignments to authenticated;

commit;
