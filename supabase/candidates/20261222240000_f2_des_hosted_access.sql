-- AVZ-INT-04: minimum runtime access for the DES evaluation on a managed, non-superuser `postgres`; closes the install window.
-- DES functions and private tables move to f2_eval_executor (nologin, nobypassrls), like the installed evaluation objects.
-- On t2 it only sees SYNTHETIC_QA buckets and their arrivals/receipts, and only changes a bucket's reservation columns.
-- No API role gains anything; productive inventory rows stay invisible. Requires 20261219000000..20261222230000.
-- des_qa_provision_source stays owned by postgres: provisioning QA sources needs the window reopened for that step.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
do $$begin
 if not exists(select 1 from pg_catalog.pg_roles where rolname='f2_des_install_window') then raise exception 'DES_WINDOW_REQUIRED';end if;
 if to_regprocedure('f2_eval_private.des_ticket_source_guard()') is null then raise exception 'DES_HOSTED_ACCESS_PREREQUISITE';end if;
end$$;
grant create on schema public to f2_eval_executor;
do $$
declare item text;
begin
 foreach item in array array[
  'f2_eval_private.des_excess_claims',
  'f2_eval_private.des_excess_context',
  'f2_eval_private.des_excess_sources',
  'f2_eval_private.des_ordinary_saved_definitions',
  'f2_eval_private.des_synthetic_consumptions',
  'f2_eval_private.des_synthetic_ordinary_sources']
 loop execute format('alter table %s owner to f2_eval_executor',item::regclass);end loop;
 foreach item in array array[
  'f2_eval_private.t2_vehicle_availability_guard()',
  'public.f2_eval_t2_drivers(date)',
  'public.f2_eval_close_load(date,bigint,uuid,text,uuid)',
  'public.f2_eval_close_load(date,bigint,uuid,text,uuid,jsonb)',
  'public.f2_eval_emit_ticket(date,bigint,uuid,text,text)',
  'public.f2_eval_authorize_departure(date,bigint,uuid,text)',
  'f2_eval_private.des_synthetic_claim(uuid,date,jsonb,numeric,jsonb)',
  'public.f2_eval_excess_sources(date,text)',
  'f2_eval_private.des_excess_context_begin()',
  'f2_eval_private.des_excess_context_end()',
  'f2_eval_private.des_origin_excess_valid(jsonb,text,numeric)',
  'f2_eval_private.des_synthetic_departure()',
  'public.f2_eval_ticket_modules(date)',
  'public.f2_eval_bind_synthetic_source(date,text,uuid)',
  'f2_eval_private.des_ordinary_release()',
  'f2_eval_private.des_ticket_coverage_guard()',
  'f2_eval_private.des_require_scope_readonly(date)',
  'f2_eval_private.des_day_shared_readonly(date)',
  'f2_eval_private.des_require_orders_readonly(date,jsonb)',
  'f2_eval_private.des_read_site(uuid)',
  'public.f2_eval_synthetic_bindings(date)',
  'f2_eval_private.des_list_closed_valid(jsonb)',
  'f2_eval_private.des_list_closed_guard()',
  'f2_eval_private.des_ticket_source_guard()']
 loop execute format('alter function %s owner to f2_eval_executor',item::regprocedure);end loop;
end$$;
revoke create on schema public from f2_eval_executor;

grant usage on schema t2 to f2_eval_executor;
grant select on t2.inventory_buckets,t2.inventory_arrivals,t2.inventory_receipts to f2_eval_executor;
grant update(reserved_qty,physical_qty,version) on t2.inventory_buckets to f2_eval_executor;
create policy f2_des_synthetic_read on t2.inventory_buckets for select to f2_eval_executor using(scope_id='SYNTHETIC_QA');
create policy f2_des_synthetic_reserve on t2.inventory_buckets for update to f2_eval_executor using(scope_id='SYNTHETIC_QA') with check(scope_id='SYNTHETIC_QA');
create policy f2_des_synthetic_read on t2.inventory_receipts for select to f2_eval_executor using(exists(select 1 from t2.inventory_buckets b where b.id=bucket_id and b.scope_id='SYNTHETIC_QA'));
create policy f2_des_synthetic_read on t2.inventory_arrivals for select to f2_eval_executor using(exists(select 1 from t2.inventory_buckets b where b.id=bucket_id and b.scope_id='SYNTHETIC_QA'));


-- Site and T2 master reads used by close, ticket and availability checks. Master RLS stays on: read-only policies.
grant select on public.sites,public.site_users,public.f2_vehicles,public.f2_vehicle_sites,public.f2_drivers,public.f2_driver_sites to f2_eval_executor;
create policy f2_des_read on public.f2_vehicles for select to f2_eval_executor using(true);
create policy f2_des_read on public.f2_vehicle_sites for select to f2_eval_executor using(true);
create policy f2_des_read on public.f2_drivers for select to f2_eval_executor using(true);
create policy f2_des_read on public.f2_driver_sites for select to f2_eval_executor using(true);
-- The functions lock these rows FOR SHARE, which needs an UPDATE privilege and, under RLS, an UPDATE policy.
-- `with check(false)` lets the lock through and rejects any actual write to the masters. The privilege is put on
-- `created_at`, so the executor holds none over identifiers, codes, names or status.
grant update(created_at) on public.sites,public.f2_vehicles,public.f2_drivers to f2_eval_executor;
grant update(available) on public.f2_vehicle_sites,public.f2_driver_sites to f2_eval_executor;
create policy f2_des_lock on public.f2_vehicles for update to f2_eval_executor using(true) with check(false);
create policy f2_des_lock on public.f2_vehicle_sites for update to f2_eval_executor using(true) with check(false);
create policy f2_des_lock on public.f2_drivers for update to f2_eval_executor using(true) with check(false);
create policy f2_des_lock on public.f2_driver_sites for update to f2_eval_executor using(true) with check(false);

-- The destination has RLS on both site tables (read 2026-12-22). It is required here: without it the column grant
-- that FOR SHARE needs would allow rewriting sites.created_at. With it, the lock passes and every write is rejected.
do $$begin
 if exists(select 1 from pg_catalog.pg_class where oid in ('public.sites'::regclass,'public.site_users'::regclass) and not relrowsecurity) then
  raise exception 'DES_SITE_RLS_REQUIRED';
 end if;
end$$;
create policy f2_des_read on public.sites for select to f2_eval_executor using(true);
create policy f2_des_lock on public.sites for update to f2_eval_executor using(true) with check(false);
create policy f2_des_read on public.site_users for select to f2_eval_executor using(true);

drop role f2_des_install_window;
commit;
