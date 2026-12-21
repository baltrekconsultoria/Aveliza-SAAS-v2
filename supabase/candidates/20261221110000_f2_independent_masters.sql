-- AVZ-MAE-01A candidate; local review only. Requires T2-11, sites and authenticated admin helper.
-- T1 records remain unchanged. No seed data.
begin;
create table public.f2_vehicles(
 id uuid primary key default gen_random_uuid(), plate text not null check(length(btrim(plate)) between 1 and 40),
 capacity_crates integer check(capacity_crates is null or capacity_crates>0),
 status text not null default 'active' check(status in ('active','inactive','maintenance')),
 created_at timestamptz not null default now(), created_by uuid default auth.uid()
);
create unique index f2_vehicles_plate_unique on public.f2_vehicles(upper(btrim(plate)));
create table public.f2_drivers(
 id uuid primary key default gen_random_uuid(), full_name text not null check(length(btrim(full_name)) between 1 and 160),
 document_number text, license_number text, license_category text, phone text,
 status text not null default 'active' check(status in ('active','inactive','suspended')),
 created_at timestamptz not null default now(), created_by uuid default auth.uid()
);
create table public.f2_vehicle_sites(
 vehicle_id uuid not null references public.f2_vehicles(id), site_id uuid not null references public.sites(id),
 available boolean not null default true, primary key(vehicle_id,site_id)
);
create table public.f2_driver_sites(
 driver_id uuid not null references public.f2_drivers(id), site_id uuid not null references public.sites(id),
 available boolean not null default true, primary key(driver_id,site_id)
);
create table public.f2_driver_vehicle_assignments(
 id uuid primary key default gen_random_uuid(), driver_id uuid not null references public.f2_drivers(id),
 vehicle_id uuid not null references public.f2_vehicles(id), site_id uuid not null references public.sites(id),
 started_at timestamptz not null default now(), ended_at timestamptz, created_by uuid default auth.uid(),
 check(ended_at is null or ended_at>=started_at)
);
-- Availability is evaluated only on creation; later inactivation preserves history.
create function public.f2_master_assignment_available() returns trigger language plpgsql set search_path='' as $$
begin
 if not exists(select 1 from public.f2_vehicles v join public.f2_vehicle_sites vs on vs.vehicle_id=v.id
  join public.sites s on s.id=vs.site_id and s.is_active where v.id=new.vehicle_id and v.status='active' and vs.site_id=new.site_id and vs.available)
 or not exists(select 1 from public.f2_drivers d join public.f2_driver_sites ds on ds.driver_id=d.id
  where d.id=new.driver_id and d.status='active' and ds.site_id=new.site_id and ds.available) then
  raise exception 'F2_MASTER_NOT_AVAILABLE' using errcode='23514';
 end if; return new;
end$$;
create trigger f2_master_assignment_available before insert on public.f2_driver_vehicle_assignments for each row execute function public.f2_master_assignment_available();
revoke all on function public.f2_master_assignment_available() from public,anon,authenticated,service_role;

-- A closed period is preserved; ending a current period is the only accepted update.
create function public.f2_master_assignment_history_guard() returns trigger language plpgsql set search_path='' as $$
begin
 if old.ended_at is not null or new.ended_at is null or
   (to_jsonb(new)-'ended_at') is distinct from (to_jsonb(old)-'ended_at') then
  raise exception 'F2_MASTER_ASSIGNMENT_IMMUTABLE' using errcode='23514';
 end if; return new;
end$$;
create trigger f2_master_assignment_history before update on public.f2_driver_vehicle_assignments for each row execute function public.f2_master_assignment_history_guard();
revoke all on function public.f2_master_assignment_history_guard() from public,anon,authenticated,service_role;

alter table public.f2_vehicles enable row level security;
alter table public.f2_drivers enable row level security;
alter table public.f2_vehicle_sites enable row level security;
alter table public.f2_driver_sites enable row level security;
alter table public.f2_driver_vehicle_assignments enable row level security;
create policy f2_vehicles_admin on public.f2_vehicles for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy f2_drivers_admin on public.f2_drivers for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy f2_vehicle_sites_admin on public.f2_vehicle_sites for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy f2_driver_sites_admin on public.f2_driver_sites for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
create policy f2_assignments_admin on public.f2_driver_vehicle_assignments for all to authenticated using((select public.is_admin())) with check((select public.is_admin()));
revoke all on public.f2_vehicles,public.f2_drivers,public.f2_vehicle_sites,public.f2_driver_sites,public.f2_driver_vehicle_assignments from public,anon,authenticated;
grant select on public.f2_vehicles,public.f2_drivers,public.f2_vehicle_sites,public.f2_driver_sites,public.f2_driver_vehicle_assignments to authenticated;
grant insert(plate,capacity_crates,status),update(plate,capacity_crates,status) on public.f2_vehicles to authenticated;
grant insert(full_name,document_number,license_number,license_category,phone,status),update(full_name,document_number,license_number,license_category,phone,status) on public.f2_drivers to authenticated;
grant insert(vehicle_id,site_id,available),update(available) on public.f2_vehicle_sites to authenticated;
grant insert(driver_id,site_id,available),update(available) on public.f2_driver_sites to authenticated;
grant insert(driver_id,vehicle_id,site_id),update(ended_at) on public.f2_driver_vehicle_assignments to authenticated;

-- T2 selection uses only namespaced IDs. Existing unchanged T1 references remain in the saved snapshot.
create or replace function public.f2_eval_vehicle_active(p_vehicle text) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
begin
 if p_vehicle like 't2:%' then return exists(
  select 1 from public.f2_vehicles v join public.f2_vehicle_sites a on a.vehicle_id=v.id
  join public.sites s on s.id=a.site_id and s.is_active
  where 't2:'||v.id::text=p_vehicle and v.status='active' and a.available and a.site_id=public.f2_eval_actor_site(me));
 end if;
 -- Existing T1 references are immutable and are not revalidated by the T2-11 trigger.
 -- A new or changed vehicle reference must come from the T2 master.
 return false;
end$$;
create or replace function public.f2_eval_vehicle_list() returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare me uuid:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
begin
 return coalesce((select jsonb_agg(jsonb_build_object('id',q.id,'plate',q.plate,'capacity',q.capacity) order by q.plate,q.id) from (
  select 't2:'||v.id::text id,v.plate,coalesce(v.capacity_crates,0) capacity from public.f2_vehicles v
   join public.f2_vehicle_sites a on a.vehicle_id=v.id join public.sites s on s.id=a.site_id and s.is_active
   where v.status='active' and a.available and a.site_id=public.f2_eval_actor_site(me)
 ) q),'[]'::jsonb);
end$$;
commit;
