\set ON_ERROR_STOP on
-- Run as bootstrap superuser only on disposable CI database.
DO $test$
BEGIN
 IF current_database()<>'aveliza_persist07_sales_migration_disposable' THEN RAISE EXCEPTION 'P07_TEST_DB_DENIED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM persist07_sales.worker_control WHERE singleton AND NOT enabled) THEN RAISE EXCEPTION 'P07_CONTROL_NOT_CLOSED'; END IF;
 IF NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='persist07_sales.worker_control'::regclass) THEN RAISE EXCEPTION 'P07_CONTROL_RLS'; END IF;
 IF EXISTS(SELECT 1 FROM (VALUES ('anon'),('authenticated'),('service_role')) r(role_name) WHERE has_table_privilege(r.role_name,'persist07_sales.worker_control','SELECT') OR has_table_privilege(r.role_name,'persist07_sales.worker_control','UPDATE') OR has_table_privilege(r.role_name,'persist07_sales.worker_control','INSERT') OR has_table_privilege(r.role_name,'persist07_sales.worker_control','DELETE')) THEN RAISE EXCEPTION 'P07_CONTROL_DIRECT_ACCESS'; END IF;
 IF has_function_privilege('service_role','public.p07_sales_worker_step(text,text,uuid,text,jsonb)','EXECUTE') OR has_function_privilege('service_role','persist07_sales_api.worker_step(text,text,uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'P07_CONTROL_ACL_OPEN'; END IF;
END
$test$;
SELECT 'P07_CONTROL_CLOSED_PASS';
