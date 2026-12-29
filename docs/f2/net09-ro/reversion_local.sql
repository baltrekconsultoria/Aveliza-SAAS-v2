-- Reversión SOLO del ensayo desechable; no es rollback autorizado para alojamiento.
begin;
do $$ begin if current_database()<>'net09_ro_disposable' or current_setting('net09.local_test',true) is distinct from 'yes' or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY'; end if; end $$;
drop function public.t1_ro_routes_by_date_v1(date,integer,integer);
drop function public.t1_ro_route_detail_v1(uuid,integer);
drop policy net09_reader_route on public.routes;
drop policy net09_reader_order on public.purchase_orders;
drop policy net09_reader_order_item on public.purchase_order_items;
drop policy net09_reader_line on public.route_lines;
drop policy net09_reader_grants on net09_t1_private.route_grants;
-- El rol pertenece exclusivamente a esta base desechable. Retira sus funciones y grants.
grant aveliza_net09_reader to current_user with set true, inherit false;
set local role aveliza_net09_reader;
drop function net09_t1_private.list_routes(date,integer,integer),net09_t1_private.route_detail(uuid,integer),net09_t1_private.assert_actor();
set local role postgres;
revoke select(id,code,route_date,departure_order,created_at,status,version,purchase_order_id,purchase_order_code_snapshot,supplier_name_snapshot,fleet_unit_id,fleet_unit_code_snapshot,fleet_unit_plate_snapshot,trailer_plate_snapshot,source_commercial_version) on public.routes from aveliza_net09_reader;
revoke select(id,operational_status,commercial_version,synced_commercial_version) on public.purchase_orders from aveliza_net09_reader;
revoke select(id,purchase_order_id) on public.purchase_order_items from aveliza_net09_reader;
revoke select(id,route_id,purchase_order_item_id,display_order,product_code_snapshot,product_name_snapshot,assigned_crates,actual_crates,birds_per_crate_snapshot) on public.route_lines from aveliza_net09_reader;
revoke select(profile_id,route_id,purchase_order_id,expires_at,revoked_at) on net09_t1_private.route_grants from aveliza_net09_reader;
revoke usage on schema public,net09_t1_private from aveliza_net09_reader;
drop function net09_t1_private.verified_actor();
drop policy net09_notifications_guard on public.notifications;
\ir helpers_heredados_local.sql
-- Solo en base desechable sin usuarios reales: restaurar helper de referencia.
create or replace function public.is_active_user() returns boolean language sql stable security definer set search_path='' as $$select coalesce((select p.is_active from public.profiles p where p.id=auth.uid()),false)$$;
drop table net09_t1_private.route_grants;
drop schema net09_t1_private;
revoke aveliza_net09_reader from current_user;
drop role aveliza_net09_reader;
commit;
do $$ begin
 if to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') is not null or to_regprocedure('public.t1_ro_route_detail_v1(uuid,integer)') is not null or exists(select 1 from pg_roles where rolname='aveliza_net09_reader') or exists(select 1 from pg_namespace where nspname='net09_t1_private') then raise exception 'NET09_ROLLBACK_FAILED'; end if;
 if to_regprocedure('public.warehouse_t2_qa_list_contexts()') is null or not exists(select 1 from pg_policies where schemaname='public' and tablename='routes' and policyname='baseline_routes') then raise exception 'NET09_BASELINE_DAMAGED'; end if;
end $$;
select 'NET09 local rollback and baseline PASS' as result;
