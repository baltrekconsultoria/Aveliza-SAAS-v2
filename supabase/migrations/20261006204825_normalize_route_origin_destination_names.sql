begin;

-- Canonical form for Route origin/destination catalog names:
-- trim outer whitespace, collapse inner whitespace, uppercase, then remove
-- accented vowels (including dieresis) while deliberately leaving Ñ intact.
create function public.normalize_route_location_name(p_name text)
returns text
language sql
security invoker
set search_path = ''
as $$
  select pg_catalog.translate(
    pg_catalog.upper(
      pg_catalog.btrim(
        pg_catalog.regexp_replace(
          p_name,
          '[[:space:]]+',
          ' ',
          'g'
        )
      )
    ),
    'ÁÉÍÓÚÜÀÈÌÒÙÄËÏÖÂÊÎÔÛ',
    'AEIOUUAEIOUAEIOUAEIOU'
  );
$$;

alter function public.normalize_route_location_name(text) owner to postgres;
revoke execute on function public.normalize_route_location_name(text)
  from public, anon, authenticated, service_role;

create function public.tg_normalize_route_location_name()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.name := public.normalize_route_location_name(new.name);
  return new;
end;
$$;

alter function public.tg_normalize_route_location_name() owner to postgres;
revoke execute on function public.tg_normalize_route_location_name()
  from public, anon, authenticated, service_role;

-- Do not silently merge catalog records if their canonical forms collide.
do $$
declare
  v_collisions text;
begin
  select pg_catalog.string_agg(normalized_name, ', ' order by normalized_name)
    into v_collisions
  from (
    select public.normalize_route_location_name(o.name) as normalized_name
    from public.origins as o
    group by public.normalize_route_location_name(o.name)
    having pg_catalog.count(*) > 1
  ) as collisions;

  if v_collisions is not null then
    raise exception using
      errcode = '23505',
      message = 'route_location_name_normalization_collision',
      detail = 'Origins would collide after normalization: ' || v_collisions,
      hint = 'Resolve the duplicate catalog names manually before rerunning this migration.';
  end if;

  select pg_catalog.string_agg(normalized_name, ', ' order by normalized_name)
    into v_collisions
  from (
    select public.normalize_route_location_name(d.name) as normalized_name
    from public.destinations as d
    group by public.normalize_route_location_name(d.name)
    having pg_catalog.count(*) > 1
  ) as collisions;

  if v_collisions is not null then
    raise exception using
      errcode = '23505',
      message = 'route_location_name_normalization_collision',
      detail = 'Destinations would collide after normalization: ' || v_collisions,
      hint = 'Resolve the duplicate catalog names manually before rerunning this migration.';
  end if;
end;
$$;

create trigger origins_normalize_name
  before insert or update of name on public.origins
  for each row
  execute function public.tg_normalize_route_location_name();

create trigger destinations_normalize_name
  before insert or update of name on public.destinations
  for each row
  execute function public.tg_normalize_route_location_name();

update public.origins
set name = public.normalize_route_location_name(name)
where name is distinct from public.normalize_route_location_name(name);

update public.destinations
set name = public.normalize_route_location_name(name)
where name is distinct from public.normalize_route_location_name(name);

-- This is a one-time format repair for existing snapshots.  It follows only
-- the established foreign keys; later catalog renames remain snapshots.
alter table public.routes disable trigger routes_audit_invariants;

update public.routes as r
set
  origin = o.name,
  destination_snapshot = d.name
from public.origins as o
cross join public.destinations as d
where r.origin_id = o.id
  and r.destination_id = d.id
  and (
    r.origin is distinct from o.name
    or r.destination_snapshot is distinct from d.name
  );

alter table public.routes enable trigger routes_audit_invariants;

commit;
