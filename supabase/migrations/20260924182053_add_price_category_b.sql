-- Categoría B (Brasa) is persisted as 5. This only widens the existing
-- category domain; it does not change destinations, defaults, history, or
-- price snapshots.
begin;

alter table public.routes
  drop constraint routes_price_category_check;
alter table public.routes
  add constraint routes_price_category_check
    check (default_price_category between 0 and 5);

alter table public.route_lines
  drop constraint route_lines_price_check;
alter table public.route_lines
  add constraint route_lines_price_check
    check (price_per_kg_snapshot >= 0 and price_category between 0 and 5);

-- Keep the current definitions intact, changing only the two category-domain
-- validators in each RPC. The guard makes unexpected source drift fail safely.
do $$
declare
  v_definition text;
begin
  foreach v_definition in array array[
    pg_get_functiondef('public.create_route(jsonb)'::regprocedure),
    pg_get_functiondef('public.update_route(jsonb)'::regprocedure)
  ] loop
    if regexp_count(v_definition, E'\\^\\[0-4\\]\\$') <> 2 then
      raise exception 'Expected exactly two 0..4 category validators in route RPC';
    end if;

    execute replace(v_definition, '^[0-4]$', '^[0-5]$');
  end loop;
end;
$$;

commit;
