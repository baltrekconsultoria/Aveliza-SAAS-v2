\set ON_ERROR_STOP on
DO $postflight$
DECLARE n integer;
BEGIN
 SELECT count(*) INTO n FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='persist07_sales' AND c.relkind='r';
 IF n<>12 THEN RAISE EXCEPTION 'P07_TABLE_COUNT %',n; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname='persist07_sales' AND c.relkind='r' AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity)) THEN RAISE EXCEPTION 'P07_RLS_REQUIRED'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('aveliza_p07_sales_reader','aveliza_p07_sales_writer') AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication)) THEN RAISE EXCEPTION 'P07_ROLE_PRIVILEGE'; END IF;
 IF EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace s ON s.oid=p.pronamespace CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) AS r(role_name) WHERE ((s.nspname='public' AND p.proname IN ('p07_sales_worker_step','p07_sales_sync_start','p07_sales_apply_page','p07_sales_sync_fail')) OR (s.nspname='persist07_sales_api' AND p.proname IN ('worker_step','sync_start','sync_apply_page','sync_fail'))) AND has_function_privilege(r.role_name,p.oid,'EXECUTE')) THEN RAISE EXCEPTION 'P07_INGESTION_OPEN'; END IF;
 IF EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace CROSS JOIN (VALUES ('anon'),('authenticated'),('service_role')) AS r(role_name) WHERE s.nspname='persist07_sales' AND c.relkind='r' AND (has_table_privilege(r.role_name,c.oid,'SELECT') OR has_table_privilege(r.role_name,c.oid,'INSERT') OR has_table_privilege(r.role_name,c.oid,'UPDATE') OR has_table_privilege(r.role_name,c.oid,'DELETE'))) THEN RAISE EXCEPTION 'P07_DIRECT_TABLE_ACCESS'; END IF;
 IF EXISTS(SELECT 1 FROM persist07_sales.worker_recovery) THEN RAISE EXCEPTION 'P07_WORKER_NOT_EMPTY'; END IF;
END
$postflight$;
SELECT 'P07_CLOSED_INSTALL_POSTFLIGHT_PASS';
