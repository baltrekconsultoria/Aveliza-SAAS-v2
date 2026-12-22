-- Undoes 20261222240000. Run first in the rollback sequence, with no open evaluation sessions.
-- Leaves the install window open so the earlier rollbacks can reach the private schema; close it last with
-- 20261219000000_f2_des_hosted_install_window.rollback.sql.
begin;set local lock_timeout='5s';set local statement_timeout='30s';
create role f2_des_install_window nologin inherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
do $$begin
 execute 'grant f2_eval_executor to f2_des_install_window with inherit true, set true';
 execute format('grant f2_des_install_window to %I with inherit true, set true',current_user);
end$$;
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
 loop execute format('alter table %s owner to %I',item::regclass,current_user);end loop;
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
 loop execute format('alter function %s owner to %I',item::regprocedure,current_user);end loop;
end$$;
drop policy f2_des_synthetic_read on t2.inventory_buckets;
drop policy f2_des_synthetic_reserve on t2.inventory_buckets;
drop policy f2_des_synthetic_read on t2.inventory_receipts;
drop policy f2_des_synthetic_read on t2.inventory_arrivals;
revoke all on t2.inventory_buckets,t2.inventory_arrivals,t2.inventory_receipts from f2_eval_executor;
revoke update(reserved_qty,physical_qty,version) on t2.inventory_buckets from f2_eval_executor;
revoke usage on schema t2 from f2_eval_executor;
do $$
declare item text;
begin
 foreach item in array array['public.f2_vehicles','public.f2_vehicle_sites','public.f2_drivers','public.f2_driver_sites']
 loop execute format('drop policy f2_des_read on %s',item::regclass);execute format('drop policy f2_des_lock on %s',item::regclass);end loop;
end$$;
drop policy if exists f2_des_read on public.sites;
drop policy if exists f2_des_lock on public.sites;
drop policy if exists f2_des_read on public.site_users;
revoke all on public.sites,public.site_users,public.f2_vehicles,public.f2_vehicle_sites,public.f2_drivers,public.f2_driver_sites from f2_eval_executor;
revoke update(created_at) on public.sites,public.f2_vehicles,public.f2_drivers from f2_eval_executor;
revoke update(available) on public.f2_vehicle_sites,public.f2_driver_sites from f2_eval_executor;
commit;
