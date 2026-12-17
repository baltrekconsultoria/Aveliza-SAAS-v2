-- Reversion de 20261217300000_f2_sites.sql. Solo quita las cinco tablas de sedes y el control de destino;
-- no toca perfiles, destinos ni T1. Pierde las asignaciones de sede registradas desde la instalacion.
begin;
drop table public.site_commercial_zones;
drop table public.site_weighing_points;
-- cascade solo retira las politicas de las otras tablas de sedes que consultan esta.
drop table public.site_users cascade;
drop table public.site_destinations;
drop table public.sites;
drop function public.site_destination_exists();
commit;
