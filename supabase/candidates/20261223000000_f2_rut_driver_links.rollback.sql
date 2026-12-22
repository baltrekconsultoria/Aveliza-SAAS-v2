begin;
do $$begin
 if exists(select 1 from public.f2_rut_driver_links) then
  raise exception 'RUT_LINK_HISTORY_EXISTS';
 end if;
end$$;
drop table public.f2_rut_driver_links;
drop function public.f2_rut_driver_link_guard();
commit;