-- AVZ-RUT-02A: vínculo local de identidad T2; candidato sujeto a pruebas.
begin;
create table public.f2_rut_driver_links (
 id uuid primary key default gen_random_uuid(),
 profile_id uuid not null references public.profiles(id),
 driver_id uuid not null references public.f2_drivers(id),
 created_at timestamptz not null default clock_timestamp(),
 created_by uuid not null default auth.uid(),
 revoked_at timestamptz,
 revoked_by uuid,
 check ((revoked_at is null) = (revoked_by is null))
);
create unique index f2_rut_driver_links_profile_active on public.f2_rut_driver_links(profile_id) where revoked_at is null;
create unique index f2_rut_driver_links_driver_active on public.f2_rut_driver_links(driver_id) where revoked_at is null;
create function public.f2_rut_driver_link_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='INSERT' then
  if new.revoked_at is not null or new.revoked_by is not null or new.created_by is distinct from auth.uid() then
   raise exception 'RUT_LINK_INVALID' using errcode='23514';
  end if;
  if not exists(select 1 from public.profiles p where p.id=new.profile_id and p.is_active)
   or not exists(select 1 from public.f2_drivers d where d.id=new.driver_id and d.status='active') then
   raise exception 'RUT_LINK_INACTIVE' using errcode='23514';
  end if;
 else
  if old.revoked_at is not null or new.revoked_at is null or new.revoked_by is distinct from auth.uid()
   or (to_jsonb(new)-'revoked_at'-'revoked_by') is distinct from (to_jsonb(old)-'revoked_at'-'revoked_by') then
   raise exception 'RUT_LINK_IMMUTABLE' using errcode='23514';
  end if;
  new.revoked_at:=clock_timestamp();
 end if;
 return new;
end $$;
create trigger f2_rut_driver_link_guard before insert or update on public.f2_rut_driver_links for each row execute function public.f2_rut_driver_link_guard();
alter table public.f2_rut_driver_links enable row level security;
create policy f2_rut_driver_link_admin on public.f2_rut_driver_links for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.f2_rut_driver_links from public,anon,authenticated,service_role;
grant select on public.f2_rut_driver_links to authenticated;
grant insert(profile_id,driver_id),update(revoked_at,revoked_by) on public.f2_rut_driver_links to authenticated;
revoke all on function public.f2_rut_driver_link_guard() from public,anon,authenticated,service_role;
commit;