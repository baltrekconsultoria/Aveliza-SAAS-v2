-- =============================================================================
-- Migration: products_server_code_generation
--
-- Product codes are business identifiers, not client input. The empty default
-- makes `code` optional in generated Insert types after this migration; the
-- BEFORE INSERT trigger always replaces it for non-postgres callers.
-- =============================================================================

begin;

create sequence public.product_code_seq
  as bigint
  start with 1
  increment by 1
  minvalue 1
  no cycle;

alter sequence public.product_code_seq owner to postgres;

alter table public.products
  alter column code set default '';

create function public.tg_products_assign_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next bigint;
  v_existing_sequence_value bigint;
  v_explicit_sequence_value bigint;
begin
  -- Migrations and controlled imports run in a postgres session and may retain
  -- an explicit business code (including approved LEGACY-* values).
  if session_user = 'postgres' and pg_catalog.length(pg_catalog.btrim(coalesce(new.code, ''))) > 0 then
    if new.code ~ '^PROD-([0-9]+)$' then
      v_explicit_sequence_value :=
        pg_catalog.substring(
          new.code,
          '^PROD-([0-9]+)$'
        )::bigint;
      select last_value into v_existing_sequence_value from public.product_code_seq;

      if v_explicit_sequence_value >= v_existing_sequence_value then
        perform pg_catalog.setval(
          'public.product_code_seq'::regclass,
          v_explicit_sequence_value,
          true
        );
      end if;
    end if;

    return new;
  end if;

  -- The sequence is concurrency-safe and gaps are intentional. The loop also
  -- skips any pre-existing PROD-* values preserved by an administrative import.
  loop
    begin
      v_next := pg_catalog.nextval('public.product_code_seq'::regclass);
    exception
      when sequence_generator_limit_exceeded then
        raise exception using
          errcode = '2200H',
          message = 'No hay más códigos de producto disponibles.',
          detail = 'La secuencia public.product_code_seq alcanzó su límite.',
          hint = 'Se requiere una migración administrativa para ampliar la estrategia de códigos.';
    end;

    new.code := 'PROD-' || pg_catalog.lpad(v_next::text, 3, '0');

    exit when not exists (
      select 1
      from public.products as existing_product
      where pg_catalog.lower(pg_catalog.btrim(existing_product.code)) =
            pg_catalog.lower(pg_catalog.btrim(new.code))
    );
  end loop;

  return new;
end;
$$;

alter function public.tg_products_assign_code() owner to postgres;

create trigger products_assign_code
  before insert on public.products
  for each row
  execute function public.tg_products_assign_code();

-- BEFORE triggers run alphabetically. The code trigger runs before the audit
-- trigger; the audit trigger remains responsible for all server-owned fields.
create or replace function public.tg_products_set_audit_fields()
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
    new.code := old.code;
    new.created_at := old.created_at;
    new.created_by := old.created_by;
    new.updated_at := now();
    new.updated_by := v_actor;
  end if;

  return new;
end;
$$;

-- Authenticated callers cannot provide or alter code. RLS remains the row
-- authorization boundary; these grants additionally restrict writable fields.
revoke all on table public.products from public, anon, authenticated, service_role;
grant select on table public.products to authenticated;
grant insert (name, description, weight_min_kg, weight_max_kg, is_active)
  on table public.products to authenticated;
grant update (name, description, weight_min_kg, weight_max_kg, is_active)
  on table public.products to authenticated;

-- The SECURITY DEFINER trigger owns sequence access. Neither the sequence nor
-- either trigger function is callable directly by public application roles.
revoke all on sequence public.product_code_seq from public, anon, authenticated, service_role;
revoke execute on function public.tg_products_assign_code()
  from public, anon, authenticated, service_role;
revoke execute on function public.tg_products_set_audit_fields()
  from public, anon, authenticated, service_role;

comment on sequence public.product_code_seq is
  'Monotonic source for server-generated PROD-* business codes. Gaps are expected and values are never reused.';
comment on column public.products.code is
  'Immutable business identifier. PostgreSQL assigns PROD-* for application inserts; postgres-run imports may preserve explicit approved legacy codes.';

commit;
