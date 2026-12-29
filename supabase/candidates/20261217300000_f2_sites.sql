-- Candidato: sedes. NO INSTALADO. No modifica tablas existentes ni T1 (destinations solo se consulta).
-- Una sede agrupa destinos T1, usuarios y puntos de pesaje. La zona de entrega comercial NO es la sede.
-- Lectura: cada usuario activo ve su sede y sus destinos; el administrador ve todo.
-- Escritura: solo administradores, por politica de fila. No concede permisos nuevos sobre otros objetos.
begin;

create table public.sites(
 id uuid primary key default gen_random_uuid(),
 code text not null unique check(code ~ '^[a-z0-9_]{2,30}$'),
 name text not null check(length(btrim(name)) between 2 and 60),
 is_active boolean not null default true,
 created_at timestamptz not null default now());

create table public.site_destinations(
 destination_id uuid primary key,
 site_id uuid not null references public.sites(id),
 created_at timestamptz not null default now());

create table public.site_users(
 profile_id uuid primary key references public.profiles(id),
 site_id uuid not null references public.sites(id),
 changed_by uuid not null default auth.uid(),
 changed_at timestamptz not null default now());

create table public.site_weighing_points(
 scale_code text primary key check(scale_code ~ '^[A-Z0-9-]{2,20}$'),
 site_id uuid not null references public.sites(id),
 created_at timestamptz not null default now());

-- Homologacion comercial: valor del campo zona del pedido comercial (TBR_CLIENTES) -> sede. Es independiente
-- del destino de las rutas T1 y de la zona de entrega. Una zona pertenece a una sola sede; el valor vacio no se asigna.
create table public.site_commercial_zones(
 zone_value text primary key check(zone_value=upper(btrim(zone_value)) and length(zone_value) between 2 and 40),
 site_id uuid not null references public.sites(id),
 created_at timestamptz not null default now());

-- El destino debe existir; no se crea clave foranea para no tocar la tabla de T1.
create function public.site_destination_exists() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(select 1 from public.destinations d where d.id=new.destination_id) then
  raise exception 'SITE_DESTINATION_UNKNOWN' using errcode='23503'; end if;
 return new;
end$$;
create trigger site_destination_exists before insert or update on public.site_destinations
 for each row execute function public.site_destination_exists();

alter table public.sites enable row level security;
alter table public.site_destinations enable row level security;
alter table public.site_users enable row level security;
alter table public.site_weighing_points enable row level security;
alter table public.site_commercial_zones enable row level security;

-- Lectura: administrador todo; usuario activo, solo lo de su sede.
create policy sites_read on public.sites for select to authenticated using(
 (select public.is_admin()) or id=(select u.site_id from public.site_users u where u.profile_id=(select auth.uid())));
create policy site_destinations_read on public.site_destinations for select to authenticated using(
 (select public.is_admin()) or site_id=(select u.site_id from public.site_users u where u.profile_id=(select auth.uid())));
create policy site_weighing_points_read on public.site_weighing_points for select to authenticated using(
 (select public.is_admin()) or site_id=(select u.site_id from public.site_users u where u.profile_id=(select auth.uid())));
create policy site_commercial_zones_read on public.site_commercial_zones for select to authenticated using(
 (select public.is_admin()) or site_id=(select u.site_id from public.site_users u where u.profile_id=(select auth.uid())));
create policy site_users_read on public.site_users for select to authenticated using(
 (select public.is_admin()) or profile_id=(select auth.uid()));

-- Escritura: solo administradores.
create policy sites_write on public.sites for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy site_destinations_write on public.site_destinations for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy site_weighing_points_write on public.site_weighing_points for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy site_commercial_zones_write on public.site_commercial_zones for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy site_users_write on public.site_users for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));

revoke all on public.sites,public.site_destinations,public.site_users,public.site_weighing_points,public.site_commercial_zones from public,anon,authenticated;
grant select,insert,update on public.sites,public.site_destinations,public.site_users,public.site_weighing_points,public.site_commercial_zones to authenticated;

commit;
