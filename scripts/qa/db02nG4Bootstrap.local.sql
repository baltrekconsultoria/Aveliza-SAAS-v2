-- DB02N G4: bootstrap disposable PostgreSQL 17 CI service only.
-- Mimics only columns consumed by the ACTUAL DB02M/DB02N migrations.
-- NEVER execute on tvwjtuotawpamkgtiote or on any customer database.
DO $roles$
BEGIN
  IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS(SELECT FROM pg_roles WHERE rolname='service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
END $roles$;
CREATE SCHEMA extensions;
CREATE EXTENSION pgcrypto WITH SCHEMA extensions;

CREATE TABLE public.profiles (
  id uuid PRIMARY KEY,
  is_active boolean NOT NULL DEFAULT true,
  role text NOT NULL
);
CREATE TABLE public.fleet_units (
  id uuid PRIMARY KEY,
  status text NOT NULL
);
CREATE TABLE public.drivers (
  id uuid PRIMARY KEY,
  profile_id uuid NOT NULL REFERENCES public.profiles(id),
  status text NOT NULL
);
CREATE TABLE public.driver_fleet_assignments (
  id uuid PRIMARY KEY,
  driver_id uuid NOT NULL REFERENCES public.drivers(id),
  fleet_unit_id uuid NOT NULL REFERENCES public.fleet_units(id),
  start_date date NOT NULL,
  end_date date
);
