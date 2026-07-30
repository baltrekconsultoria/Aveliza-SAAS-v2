-- =============================================================================
-- Migration: fleet_master_foundation
--
-- Creates only the Cloud master data for drivers, fleet units and trailers.
-- It deliberately creates no assignments, legacy imports, seeds or links to
-- routes, orders, Auth profiles as driver identities, or maintenance records.
-- =============================================================================

begin;

-- -----------------------------------------------------------------------------
-- 1. Independent, non-cycling sources for immutable business codes.
-- -----------------------------------------------------------------------------
create sequence public.driver_code_seq
  as bigint
  start with 1
  increment by 1
  minvalue 1
  no cycle
  owned by none;

create sequence public.fleet_unit_code_seq
  as bigint
  start with 1
  increment by 1
  minvalue 1
  no cycle
  owned by none;

create sequence public.trailer_code_seq
  as bigint
  start with 1
  increment by 1
  minvalue 1
  no cycle
  owned by none;

alter sequence public.driver_code_seq owner to postgres;
alter sequence public.fleet_unit_code_seq owner to postgres;
alter sequence public.trailer_code_seq owner to postgres;

-- -----------------------------------------------------------------------------
-- 2. Master tables. Business constraints are added after trigger creation.
--    Empty code defaults make code optional to clients while the BEFORE INSERT
--    triggers guarantee a valid value before PostgreSQL checks constraints.
-- -----------------------------------------------------------------------------
create table public.drivers (
  id               uuid        not null default gen_random_uuid(),
  code             text        not null default '',
  carrier_id       uuid,
  full_name        text        not null,
  document_number  text        not null,
  license_number   text        not null,
  license_category text        not null,
  phone            text,
  email            text,
  status           text        not null default 'active',
  observations     text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  created_by       uuid,
  updated_by       uuid
);

create table public.fleet_units (
  id          uuid        not null default gen_random_uuid(),
  code        text        not null default '',
  carrier_id  uuid,
  plate       text        not null,
  description text,
  status      text        not null default 'active',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  updated_by  uuid
);

create table public.trailers (
  id          uuid        not null default gen_random_uuid(),
  code        text        not null default '',
  carrier_id  uuid,
  plate       text,
  asset_type  text        not null,
  description text,
  status      text        not null default 'active',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  created_by  uuid,
  updated_by  uuid
);

alter table public.drivers owner to postgres;
alter table public.fleet_units owner to postgres;
alter table public.trailers owner to postgres;

-- -----------------------------------------------------------------------------
-- 3. Server code generation.
--    Every insert receives a new code; no caller, including postgres, can
--    preserve a supplied code through these triggers.
-- -----------------------------------------------------------------------------
create function public.tg_drivers_assign_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next bigint;
begin
  loop
    begin
      v_next := pg_catalog.nextval('public.driver_code_seq'::regclass);
    exception
      when sequence_generator_limit_exceeded then
        raise exception using
          errcode = '2200H',
          message = 'No hay más códigos de chofer disponibles.',
          detail = 'La secuencia public.driver_code_seq alcanzó su límite.',
          hint = 'Se requiere una migración administrativa para ampliar la estrategia de códigos.';
    end;

    new.code := 'DRV-' || pg_catalog.lpad(v_next::text, 3, '0');

    exit when not exists (
      select 1
      from public.drivers as existing_driver
      where existing_driver.code = new.code
    );
  end loop;

  return new;
end;
$$;

create function public.tg_fleet_units_assign_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next bigint;
begin
  loop
    begin
      v_next := pg_catalog.nextval('public.fleet_unit_code_seq'::regclass);
    exception
      when sequence_generator_limit_exceeded then
        raise exception using
          errcode = '2200H',
          message = 'No hay más códigos de unidad de flota disponibles.',
          detail = 'La secuencia public.fleet_unit_code_seq alcanzó su límite.',
          hint = 'Se requiere una migración administrativa para ampliar la estrategia de códigos.';
    end;

    new.code := 'UNT-' || pg_catalog.lpad(v_next::text, 3, '0');

    exit when not exists (
      select 1
      from public.fleet_units as existing_fleet_unit
      where existing_fleet_unit.code = new.code
    );
  end loop;

  return new;
end;
$$;

create function public.tg_trailers_assign_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next bigint;
begin
  loop
    begin
      v_next := pg_catalog.nextval('public.trailer_code_seq'::regclass);
    exception
      when sequence_generator_limit_exceeded then
        raise exception using
          errcode = '2200H',
          message = 'No hay más códigos de carreta disponibles.',
          detail = 'La secuencia public.trailer_code_seq alcanzó su límite.',
          hint = 'Se requiere una migración administrativa para ampliar la estrategia de códigos.';
    end;

    new.code := 'TRL-' || pg_catalog.lpad(v_next::text, 3, '0');

    exit when not exists (
      select 1
      from public.trailers as existing_trailer
      where existing_trailer.code = new.code
    );
  end loop;

  return new;
end;
$$;

alter function public.tg_drivers_assign_code() owner to postgres;
alter function public.tg_fleet_units_assign_code() owner to postgres;
alter function public.tg_trailers_assign_code() owner to postgres;

-- -----------------------------------------------------------------------------
-- 4. Conservative normalization, audit ownership and immutable technical data.
-- -----------------------------------------------------------------------------
create function public.tg_drivers_normalize_audit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  new.full_name := pg_catalog.btrim(new.full_name);
  new.document_number := pg_catalog.upper(pg_catalog.btrim(new.document_number));
  new.license_number := pg_catalog.upper(pg_catalog.btrim(new.license_number));
  new.license_category := pg_catalog.btrim(new.license_category);
  new.phone := nullif(pg_catalog.btrim(new.phone), '');
  new.email := nullif(pg_catalog.btrim(new.email), '');
  new.observations := nullif(pg_catalog.btrim(new.observations), '');

  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.created_by := v_actor;
    new.updated_by := v_actor;
  else
    new.id := old.id;
    new.code := old.code;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := v_actor;
  end if;

  return new;
end;
$$;

create function public.tg_fleet_units_normalize_audit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  new.plate := pg_catalog.upper(pg_catalog.btrim(new.plate));
  new.description := nullif(pg_catalog.btrim(new.description), '');

  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.created_by := v_actor;
    new.updated_by := v_actor;
  else
    new.id := old.id;
    new.code := old.code;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := v_actor;
  end if;

  return new;
end;
$$;

create function public.tg_trailers_normalize_audit()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  new.plate := nullif(
    pg_catalog.upper(pg_catalog.btrim(new.plate)),
    ''
  );
  new.description := nullif(pg_catalog.btrim(new.description), '');

  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.created_by := v_actor;
    new.updated_by := v_actor;
  else
    new.id := old.id;
    new.code := old.code;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := v_actor;
  end if;

  return new;
end;
$$;

alter function public.tg_drivers_normalize_audit() owner to postgres;
alter function public.tg_fleet_units_normalize_audit() owner to postgres;
alter function public.tg_trailers_normalize_audit() owner to postgres;

-- -----------------------------------------------------------------------------
-- 5. Triggers.
--    PostgreSQL runs same-event BEFORE triggers alphabetically. assign_code
--    precedes normalize_audit, and all trigger work completes before checks.
-- -----------------------------------------------------------------------------
create trigger drivers_assign_code
  before insert on public.drivers
  for each row
  execute function public.tg_drivers_assign_code();

create trigger drivers_normalize_audit
  before insert or update on public.drivers
  for each row
  execute function public.tg_drivers_normalize_audit();

create trigger fleet_units_assign_code
  before insert on public.fleet_units
  for each row
  execute function public.tg_fleet_units_assign_code();

create trigger fleet_units_normalize_audit
  before insert or update on public.fleet_units
  for each row
  execute function public.tg_fleet_units_normalize_audit();

create trigger trailers_assign_code
  before insert on public.trailers
  for each row
  execute function public.tg_trailers_assign_code();

create trigger trailers_normalize_audit
  before insert or update on public.trailers
  for each row
  execute function public.tg_trailers_normalize_audit();

-- -----------------------------------------------------------------------------
-- 6. Named constraints and required foreign-key indexes.
-- -----------------------------------------------------------------------------
alter table public.drivers
  add constraint drivers_pkey primary key (id),
  add constraint drivers_code_key unique (code),
  add constraint drivers_document_number_key unique (document_number),
  add constraint drivers_license_number_key unique (license_number),
  add constraint drivers_carrier_id_fkey
    foreign key (carrier_id)
    references public.carriers (id)
    on update restrict
    on delete restrict,
  add constraint drivers_created_by_fkey
    foreign key (created_by)
    references public.profiles (id)
    on update restrict
    on delete set null,
  add constraint drivers_updated_by_fkey
    foreign key (updated_by)
    references public.profiles (id)
    on update restrict
    on delete set null,
  add constraint drivers_code_format
    check (
      code ~ '^DRV-[0-9]{3,}$'
      and code !~ '^DRV-0+$'
    ),
  add constraint drivers_full_name_length
    check (pg_catalog.length(full_name) between 1 and 160),
  add constraint drivers_document_number_length
    check (pg_catalog.length(document_number) between 1 and 64),
  add constraint drivers_license_number_length
    check (pg_catalog.length(license_number) between 1 and 64),
  add constraint drivers_license_category_length
    check (pg_catalog.length(license_category) between 1 and 80),
  add constraint drivers_phone_length
    check (phone is null or pg_catalog.length(phone) between 1 and 40),
  add constraint drivers_email_length
    check (email is null or pg_catalog.length(email) between 1 and 254),
  add constraint drivers_observations_length
    check (observations is null or pg_catalog.length(observations) <= 2000),
  add constraint drivers_status_check
    check (status in ('active', 'inactive', 'suspended'));

alter table public.fleet_units
  add constraint fleet_units_pkey primary key (id),
  add constraint fleet_units_code_key unique (code),
  add constraint fleet_units_plate_key unique (plate),
  add constraint fleet_units_carrier_id_fkey
    foreign key (carrier_id)
    references public.carriers (id)
    on update restrict
    on delete restrict,
  add constraint fleet_units_created_by_fkey
    foreign key (created_by)
    references public.profiles (id)
    on update restrict
    on delete set null,
  add constraint fleet_units_updated_by_fkey
    foreign key (updated_by)
    references public.profiles (id)
    on update restrict
    on delete set null,
  add constraint fleet_units_code_format
    check (
      code ~ '^UNT-[0-9]{3,}$'
      and code !~ '^UNT-0+$'
    ),
  add constraint fleet_units_plate_length
    check (pg_catalog.length(plate) between 1 and 40),
  add constraint fleet_units_description_length
    check (description is null or pg_catalog.length(description) <= 240),
  add constraint fleet_units_status_check
    check (status in ('active', 'inactive', 'maintenance'));

alter table public.trailers
  add constraint trailers_pkey primary key (id),
  add constraint trailers_code_key unique (code),
  add constraint trailers_plate_key unique (plate),
  add constraint trailers_carrier_id_fkey
    foreign key (carrier_id)
    references public.carriers (id)
    on update restrict
    on delete restrict,
  add constraint trailers_created_by_fkey
    foreign key (created_by)
    references public.profiles (id)
    on update restrict
    on delete set null,
  add constraint trailers_updated_by_fkey
    foreign key (updated_by)
    references public.profiles (id)
    on update restrict
    on delete set null,
  add constraint trailers_code_format
    check (
      code ~ '^TRL-[0-9]{3,}$'
      and code !~ '^TRL-0+$'
    ),
  add constraint trailers_plate_length
    check (plate is null or pg_catalog.length(plate) between 1 and 40),
  add constraint trailers_asset_type_check
    check (asset_type in ('trailer', 'container', 'other')),
  add constraint trailers_description_length
    check (description is null or pg_catalog.length(description) <= 240),
  add constraint trailers_status_check
    check (status in ('active', 'inactive', 'maintenance'));

create index drivers_carrier_id_idx on public.drivers (carrier_id);
create index fleet_units_carrier_id_idx on public.fleet_units (carrier_id);
create index trailers_carrier_id_idx on public.trailers (carrier_id);

comment on table public.drivers is
  'Cloud driver master. It has no Auth identity or vehicle assignment in this foundation.';
comment on table public.fleet_units is
  'Cloud master for trucks, tractors and other powered fleet units.';
comment on table public.trailers is
  'Cloud master for trailers, containers and other towed assets.';
comment on column public.drivers.code is
  'Immutable PostgreSQL-generated DRV-* business identifier.';
comment on column public.fleet_units.code is
  'Immutable PostgreSQL-generated UNT-* business identifier.';
comment on column public.trailers.code is
  'Immutable PostgreSQL-generated TRL-* business identifier.';
comment on column public.trailers.plate is
  'Optional normalized plate. NULL identifies a plate-less asset through its TRL-* code.';

comment on sequence public.driver_code_seq is
  'Monotonic source for DRV-* codes. Gaps are expected and values are never reused.';
comment on sequence public.fleet_unit_code_seq is
  'Monotonic source for UNT-* codes. Gaps are expected and values are never reused.';
comment on sequence public.trailer_code_seq is
  'Monotonic source for TRL-* codes. Gaps are expected and values are never reused.';

-- -----------------------------------------------------------------------------
-- 7. Row Level Security. Only active administrators and T1 programmers can
--    read or write these masters. No DELETE policy exists.
-- -----------------------------------------------------------------------------
alter table public.drivers enable row level security;
alter table public.fleet_units enable row level security;
alter table public.trailers enable row level security;

create policy drivers_select_fleet_managers
  on public.drivers
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      't1_programmer'::public.app_role
    )
  );

create policy drivers_insert_fleet_managers
  on public.drivers
  for insert
  to authenticated
  with check (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      't1_programmer'::public.app_role
    )
  );

create policy drivers_update_fleet_managers
  on public.drivers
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

create policy fleet_units_select_fleet_managers
  on public.fleet_units
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      't1_programmer'::public.app_role
    )
  );

create policy fleet_units_insert_fleet_managers
  on public.fleet_units
  for insert
  to authenticated
  with check (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      't1_programmer'::public.app_role
    )
  );

create policy fleet_units_update_fleet_managers
  on public.fleet_units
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

create policy trailers_select_fleet_managers
  on public.trailers
  for select
  to authenticated
  using (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      't1_programmer'::public.app_role
    )
  );

create policy trailers_insert_fleet_managers
  on public.trailers
  for insert
  to authenticated
  with check (
    (select public.is_active_user())
    and (select public.current_user_role()) in (
      'administrator'::public.app_role,
      't1_programmer'::public.app_role
    )
  );

create policy trailers_update_fleet_managers
  on public.trailers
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

-- -----------------------------------------------------------------------------
-- 8. Least-privilege grants.
-- -----------------------------------------------------------------------------
revoke all on table public.drivers
  from public, anon, authenticated, service_role;
revoke all on table public.fleet_units
  from public, anon, authenticated, service_role;
revoke all on table public.trailers
  from public, anon, authenticated, service_role;

grant select on table public.drivers to authenticated;
grant insert (
  carrier_id,
  full_name,
  document_number,
  license_number,
  license_category,
  phone,
  email,
  status,
  observations
) on table public.drivers to authenticated;
grant update (
  carrier_id,
  full_name,
  document_number,
  license_number,
  license_category,
  phone,
  email,
  status,
  observations
) on table public.drivers to authenticated;

grant select on table public.fleet_units to authenticated;
grant insert (carrier_id, plate, description, status)
  on table public.fleet_units to authenticated;
grant update (carrier_id, plate, description, status)
  on table public.fleet_units to authenticated;

grant select on table public.trailers to authenticated;
grant insert (carrier_id, plate, asset_type, description, status)
  on table public.trailers to authenticated;
grant update (carrier_id, plate, asset_type, description, status)
  on table public.trailers to authenticated;

revoke all on sequence public.driver_code_seq
  from public, anon, authenticated, service_role;
revoke all on sequence public.fleet_unit_code_seq
  from public, anon, authenticated, service_role;
revoke all on sequence public.trailer_code_seq
  from public, anon, authenticated, service_role;

revoke execute on function public.tg_drivers_assign_code()
  from public, anon, authenticated, service_role;
revoke execute on function public.tg_fleet_units_assign_code()
  from public, anon, authenticated, service_role;
revoke execute on function public.tg_trailers_assign_code()
  from public, anon, authenticated, service_role;
revoke execute on function public.tg_drivers_normalize_audit()
  from public, anon, authenticated, service_role;
revoke execute on function public.tg_fleet_units_normalize_audit()
  from public, anon, authenticated, service_role;
revoke execute on function public.tg_trailers_normalize_audit()
  from public, anon, authenticated, service_role;

commit;
