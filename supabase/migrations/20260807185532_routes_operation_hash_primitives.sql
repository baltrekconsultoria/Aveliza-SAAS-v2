create function public.route_normalize_optional_text(p_value text)
returns text
language sql
immutable
parallel safe
security invoker
set search_path = ''
as $$
  select nullif(pg_catalog.btrim(p_value), '');
$$;

create function public.route_hash_canonical_payload(p_canonical_payload jsonb)
returns text
language sql
immutable
strict
parallel safe
security invoker
set search_path = ''
as $$
  select pg_catalog.encode(
    extensions.digest(
      pg_catalog.convert_to(p_canonical_payload::text, 'UTF8'),
      'sha256'
    ),
    'hex'
  );
$$;

alter function public.route_normalize_optional_text(text) owner to postgres;
alter function public.route_hash_canonical_payload(jsonb) owner to postgres;

comment on function public.route_normalize_optional_text(text) is
  'Normalizes optional text with btrim and maps blank values to NULL.';

comment on function public.route_hash_canonical_payload(jsonb) is
  'Hashes caller-built canonical JSONB only; callers exclude request/actor/server fields, normalize observations, order lines by purchase_order_item_id, and cast numeric values to contractual scale.';

revoke execute on function public.route_normalize_optional_text(text)
  from public, anon, authenticated, service_role;
revoke execute on function public.route_hash_canonical_payload(jsonb)
  from public, anon, authenticated, service_role;
