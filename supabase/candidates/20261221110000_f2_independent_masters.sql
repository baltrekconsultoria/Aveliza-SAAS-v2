-- AVZ-MAE-01A candidate; local review only. Requires T2-11, PES-02C, sites and authenticated admin helper.
-- T1 records remain unchanged. No seed data.
begin;
do $$begin
 if to_regprocedure('f2_eval_private.capture_site_current(uuid)') is null
  or to_regprocedure('f2_eval_private.confirmed_capture_guard()') is null
  or to_regprocedure('public.f2_eval_vehicle_active(text)') is null
  or to_regprocedure('public.f2_eval_vehicle_list()') is null
  or not exists(select 1 from pg_catalog.pg_trigger where tgrelid='f2_eval_private.session_current'::regclass and tgname='f2_eval_x_site_capture' and not tgisinternal and tgenabled in ('O','A'))
  or not exists(select 1 from pg_catalog.pg_trigger where tgrelid='f2_eval_private.session_current'::regclass and tgname='f2_eval_y_confirmed_capture' and not tgisinternal and tgenabled in ('O','A'))
  or (select count(*) from pg_catalog.pg_trigger where not tgisinternal and tgenabled in ('O','A') and ((tgrelid='public.site_users'::regclass and tgname in ('f2_eval_site_admin_user_order','f2_eval_site_user_barrier')) or (tgrelid='public.sites'::regclass and tgname in ('f2_eval_site_admin_set_order','f2_eval_site_set_barrier'))))<>4
  or not exists(select 1 from pg_catalog.pg_trigger where tgrelid='f2_eval_private.session_current'::regclass and tgname='f2_eval_z_truck_confirmation' and not tgisinternal and tgenabled in ('O','A')) then
  raise exception 'F2_MASTER_PREREQUISITE';
 end if;
end$$;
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
declare site_active boolean; vehicle_status text; driver_status text; vehicle_available boolean; driver_available boolean;
begin
 -- Lock in this fixed order and use the post-wait row values. A concurrent update
 -- either commits first and is observed, or waits until this assignment commits.
 select s.is_active into site_active from public.sites s where s.id=new.site_id for share;
 select v.status into vehicle_status from public.f2_vehicles v where v.id=new.vehicle_id for share;
 select d.status into driver_status from public.f2_drivers d where d.id=new.driver_id for share;
 select a.available into vehicle_available from public.f2_vehicle_sites a where a.vehicle_id=new.vehicle_id and a.site_id=new.site_id for share;
 select a.available into driver_available from public.f2_driver_sites a where a.driver_id=new.driver_id and a.site_id=new.site_id for share;
 if site_active is distinct from true or vehicle_status is distinct from 'active' or driver_status is distinct from 'active'
    or vehicle_available is distinct from true or driver_available is distinct from true then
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
-- Revalidate and hold T2 vehicle/site availability on new references and on
-- confirmation. Existing confirmed snapshots and subsequent captures remain
-- readable even if the vehicle is later disabled.
create function f2_eval_private.t2_vehicle_availability_guard() returns trigger
language plpgsql security definer set search_path='' as $$
declare prior jsonb; r record; me uuid; k uuid; site uuid; site_active boolean; vehicle_status text; available boolean;
begin
 select payload into prior from f2_eval_private.session_current where actor=new.actor and day=new.day;
 prior:=coalesce(prior,'{}'::jsonb);
 for r in
  select e.key truck,e.value vehicle from jsonb_each_text(coalesce(new.payload->'trailerVehicles','{}'::jsonb)) e
  where e.value like 't2:%' and
   ((prior->'trailerVehicles'->>e.key) is distinct from e.value
    or (e.key in (select f2_eval_private.confirmed_trucks(new.payload))
        and e.key not in (select f2_eval_private.confirmed_trucks(prior))))
  order by e.value collate "C",e.key collate "C"
 loop
  me:=(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub')::uuid;
  if me is null then raise exception 'EVAL_CONFIRM_DENIED' using errcode='23514';end if;
  perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:active-set',0));
  for k in select distinct x from unnest(array[me,new.actor]) x order by x loop
   perform pg_advisory_xact_lock_shared(hashtextextended('f2:site:actor:'||k::text,0));
  end loop;
  site:=f2_eval_private.capture_site_current(me);
  if site is null or f2_eval_private.capture_site_current(new.actor) is distinct from site then
   raise exception 'EVAL_CONFIRM_DENIED' using errcode='23514';
  end if;
  select s.is_active into site_active from public.sites s where s.id=site for share;
  select v.status into vehicle_status from public.f2_vehicles v where 't2:'||v.id::text=r.vehicle for share;
  select a.available into available from public.f2_vehicle_sites a join public.f2_vehicles v on v.id=a.vehicle_id
   where 't2:'||v.id::text=r.vehicle and a.site_id=site for share of a;
  if site_active is distinct from true or vehicle_status is distinct from 'active' or available is distinct from true then
   raise exception 'EVAL_VEHICLE_UNKNOWN' using errcode='23514';
  end if;
 end loop;
 return new;
end$$;
revoke all on function f2_eval_private.t2_vehicle_availability_guard() from public,anon,authenticated,service_role;
grant execute on function f2_eval_private.t2_vehicle_availability_guard() to f2_eval_executor;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set true',current_user);end$$;
set role f2_eval_executor;
create trigger f2_eval_zz_t2_vehicle_availability before insert or update on f2_eval_private.session_current
 for each row execute function f2_eval_private.t2_vehicle_availability_guard();
reset role;
do $$begin execute format('grant f2_eval_executor to %I with inherit false, set false',current_user);end$$;
commit;
