-- =============================================================================
-- Migration: catalog_products_foundation
--
-- Establishes the product master without importing browser-local legacy data.
-- The UUID is the durable relational key; code preserves the legacy business
-- identifier (for example PROD-001 or LEGACY-001) during the later data move.
-- This migration deliberately creates no DELETE policy: products are retained
-- and deactivated once references from orders/routes exist.
-- =============================================================================

begin;

create table public.products (
  id            uuid         primary key default gen_random_uuid(),
  code          text         not null,
  name          text         not null,
  description   text         not null,
  weight_min_kg numeric(7,3) not null,
  weight_max_kg numeric(7,3) not null,
  is_active     boolean      not null default true,
  created_at    timestamptz  not null default now(),
  updated_at    timestamptz  not null default now(),
  created_by    uuid         references auth.users (id) on delete set null,
  updated_by    uuid         references auth.users (id) on delete set null,

  constraint products_code_not_blank
    check (length(btrim(code)) between 1 and 64 and code = btrim(code)),
  constraint products_name_not_blank
    check (length(btrim(name)) between 1 and 160 and name = btrim(name)),
  constraint products_description_not_blank
    check (length(btrim(description)) between 1 and 1000 and description = btrim(description)),
  constraint products_weight_min_positive
    check (weight_min_kg > 0),
  constraint products_weight_max_positive
    check (weight_max_kg > 0),
  constraint products_weight_range_valid
    check (weight_min_kg <= weight_max_kg)
);

comment on table public.products is
  'Canonical product master. id is the stable relational UUID; code preserves the local legacy business identifier until dependent orders and routes are migrated.';
comment on column public.products.code is
  'Business/legacy identifier (for example PROD-001). Case-insensitively unique; it is not the relational primary key.';
comment on column public.products.weight_min_kg is
  'Inclusive lower selectable product weight in kilograms. numeric(7,3) supports gram precision without floating-point values.';
comment on column public.products.weight_max_kg is
  'Inclusive upper selectable product weight in kilograms. numeric(7,3) supports gram precision without floating-point values.';
comment on column public.products.is_active is
  'Operational soft-deactivation flag. Inactive products remain available to historical references but must not be offered for new orders.';

-- Codes are globally unique, even when inactive. The legacy UI permits two
-- inactive records with the same name, but never two active ones, so name
-- uniqueness is intentionally partial and matches that existing contract.
-- The trim checks above make these expression indexes deterministic and reject
-- whitespace variants instead of silently normalising client input.
create unique index products_code_normalized_key
  on public.products (lower(btrim(code)));
create unique index products_active_name_normalized_key
  on public.products (lower(btrim(name)))
  where is_active;
create index products_active_idx
  on public.products (is_active)
  where is_active;

-- tg_set_updated_at() only updates the timestamp. This product-specific trigger
-- also protects audit fields from client-supplied values. auth.uid() is NULL
-- for a postgres-run migration/seed, which intentionally records a NULL actor.
create function public.tg_products_set_audit_fields()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    new.created_by := v_actor;
    new.updated_by := v_actor;
  else
    new.id := old.id;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := v_actor;
  end if;

  return new;
end;
$$;

create trigger products_set_audit_fields
  before insert or update on public.products
  for each row
  execute function public.tg_products_set_audit_fields();

alter table public.products enable row level security;

-- Active operational users may read the catalogue, including inactive rows
-- needed to render historical orders and driver loads. Write authority mirrors
-- productPermissions.ts: administrators only.
create policy products_select_active_users
  on public.products
  for select
  to authenticated
  using ((select public.is_active_user()));

create policy products_insert_administrators
  on public.products
  for insert
  to authenticated
  with check ((select public.is_admin()));

create policy products_update_administrators
  on public.products
  for update
  to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

-- No DELETE policy: direct hard deletion is fail-closed by RLS.

-- Explicitly strip default privileges. Column-level writes are deliberate:
-- they prevent a client from supplying the UUID or server-owned audit fields.
-- Supabase JS remains compatible when a future repository sends only these
-- mutable fields; SELECT remains table-level, so normal reads can use `*`.
-- anon and service_role get no direct product-table grant. service_role can
-- bypass RLS but still needs table privileges, so a future trusted server use
-- must be introduced explicitly with its own reviewed migration.
revoke all on table public.products from public, anon, authenticated, service_role;
grant select on table public.products to authenticated;
grant insert (code, name, description, weight_min_kg, weight_max_kg, is_active)
  on table public.products to authenticated;
grant update (code, name, description, weight_min_kg, weight_max_kg, is_active)
  on table public.products to authenticated;

-- PostgreSQL grants EXECUTE to PUBLIC by default. The trigger fires without a
-- caller grant, so no role receives direct access to this function.
revoke execute on function public.tg_products_set_audit_fields()
  from public, anon, authenticated, service_role;

commit;
