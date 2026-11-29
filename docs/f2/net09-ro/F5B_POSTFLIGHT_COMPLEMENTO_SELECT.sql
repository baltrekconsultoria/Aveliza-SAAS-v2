-- Solo lectura; complementa, no sustituye, postflight_f3d_gate_solo_lectura.sql.
\set ON_ERROR_STOP on
BEGIN READ ONLY;
DO $gate$
DECLARE sig text;
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='aveliza_net09_reader' AND NOT rolcanlogin AND NOT rolsuper AND NOT rolcreatedb AND NOT rolcreaterole AND NOT rolbypassrls AND NOT rolreplication)
 OR to_regnamespace('net09_t1_private') IS NULL THEN RAISE EXCEPTION 'F5B_POST_ROLE_SCHEMA'; END IF;
 FOREACH sig IN ARRAY ARRAY['public.t1_ro_routes_by_date_v1(date,integer,integer)','public.t1_ro_route_detail_v1(uuid,integer)'] LOOP
  IF to_regprocedure(sig) IS NULL OR has_function_privilege('anon',sig,'EXECUTE') OR has_function_privilege('service_role',sig,'EXECUTE') OR NOT has_function_privilege('authenticated',sig,'EXECUTE')
  OR (SELECT prosecdef FROM pg_proc WHERE oid=to_regprocedure(sig)) THEN RAISE EXCEPTION 'F5B_POST_RPC_ACL %',sig; END IF;
 END LOOP;
 IF NOT EXISTS (SELECT 1 FROM pg_policy WHERE polrelid='public.notifications'::regclass AND polname='net09_notifications_guard' AND NOT polpermissive AND polcmd='*') THEN RAISE EXCEPTION 'F5B_POST_RESTRICTIVE_POLICY'; END IF;
 IF (SELECT count(*) FROM pg_policy WHERE (polrelid,polname) IN (('public.routes'::regclass,'net09_reader_route'),('public.purchase_orders'::regclass,'net09_reader_order'),('public.purchase_order_items'::regclass,'net09_reader_order_item'),('public.route_lines'::regclass,'net09_reader_line')))<>4 THEN RAISE EXCEPTION 'F5B_POST_SCOPE_POLICIES'; END IF;
 IF EXISTS (SELECT 1 FROM persist07_sales.worker_recovery WHERE expires_at>statement_timestamp()) THEN RAISE EXCEPTION 'F5B_POST_ACTIVE_LEASE'; END IF;
END $gate$;
ROLLBACK;
SELECT 'NET09_F5B_POSTFLIGHT_COMPLEMENT_PASS' AS result;
