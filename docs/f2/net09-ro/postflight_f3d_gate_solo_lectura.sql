-- F3D: gate de postflight, ejecutar antes de crear identidades o concesiones.
\set ON_ERROR_STOP on
BEGIN READ ONLY;
DO $gate$
DECLARE n integer; h text;
BEGIN
 SELECT count(*),md5(string_agg(version,',' ORDER BY version)) INTO n,h FROM supabase_migrations.schema_migrations;
 IF n<>90 OR h<>'b2213366de1c171b29a4ea7e1ce423fe' THEN RAISE EXCEPTION 'NET09_POST_HISTORY_DRIFT'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE role::text='net09_viewer') OR EXISTS(SELECT 1 FROM net09_t1_private.route_grants) THEN RAISE EXCEPTION 'NET09_POST_UNEXPECTED_ASSIGNMENTS'; END IF;
 IF has_function_privilege('anon','public.t1_ro_routes_by_date_v1(date,integer,integer)','EXECUTE') OR NOT has_function_privilege('authenticated','public.t1_ro_routes_by_date_v1(date,integer,integer)','EXECUTE') OR has_table_privilege('authenticated','net09_t1_private.route_grants','SELECT') OR pg_has_role('authenticated','aveliza_net09_reader','MEMBER') OR NOT (SELECT relrowsecurity AND relforcerowsecurity FROM pg_class WHERE oid='net09_t1_private.route_grants'::regclass) THEN RAISE EXCEPTION 'NET09_POST_ACL_DRIFT'; END IF;
 IF NOT EXISTS(SELECT 1 FROM persist07_sales.worker_control WHERE singleton AND NOT enabled) OR has_function_privilege('service_role','public.p07_sales_worker_step(text,text,uuid,text,jsonb)','EXECUTE') OR has_function_privilege('service_role','persist07_sales_api.worker_step(text,text,uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'NET09_POST_WORKER_NOT_CLOSED'; END IF;
END $gate$;
ROLLBACK;
SELECT 'NET09_F3D_POSTFLIGHT_GATE_PASS' AS result;
