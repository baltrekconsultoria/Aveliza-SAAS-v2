-- Metadata only. Confirm the project in Supabase Dashboard before executing.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout='15s';
SELECT current_database() AS database_name,current_user AS executor,
 to_regclass('supabase_migrations.schema_migrations') IS NOT NULL AS history_present,
 to_regnamespace('p07_verified_scope') IS NULL AS target_schema_absent,
 to_regprocedure('public.p07_verified_order_scope_v1(date,text)') IS NULL AS target_detail_rpc_absent,
 to_regprocedure('public.p07_verified_order_granted_ids_v1(date,text)') IS NULL AS target_list_rpc_absent,
 to_regprocedure('persist07_sales_api.can_read_orders()') IS NOT NULL AS existing_auth_helper_present,
 to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') IS NOT NULL AS routes_rpc_present,
 to_regprocedure('public.t1_ro_route_detail_v1(uuid,integer)') IS NOT NULL AS detail_rpc_present;
SELECT count(*) AS migration_versions,count(DISTINCT version) AS unique_versions,
 count(*) FILTER(WHERE version='20261207215914') AS candidate_version_present
FROM supabase_migrations.schema_migrations;
SELECT enabled AS sales_worker_enabled FROM persist07_sales.worker_control;
SELECT count(*) AS total,
 count(*) FILTER(WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at>statement_timestamp())) AS unrevoked_unexpired,
 count(*) FILTER(WHERE revoked_at IS NOT NULL) AS revoked
FROM net09_t1_private.route_grants;
COMMIT;
