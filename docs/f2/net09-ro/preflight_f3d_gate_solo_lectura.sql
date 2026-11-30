-- GATE DE CATÁLOGO: solo lectura; una discrepancia aborta con error.
-- No reemplaza revisión humana de políticas, exposición y Security Advisors.
\set ON_ERROR_STOP on
BEGIN READ ONLY;
DO $gate$
DECLARE n integer; h text; x record;
BEGIN
 IF current_user<>'postgres' OR session_user<>'postgres' OR current_database()<>'postgres'
 OR current_setting('server_version_num')::int NOT BETWEEN 170000 AND 179999
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname=current_user AND NOT rolsuper AND rolcreaterole AND rolbypassrls)
 THEN RAISE EXCEPTION 'NET09_GATE_INSTALLER'; END IF;
 IF to_regclass('supabase_migrations.schema_migrations') IS NULL THEN RAISE EXCEPTION 'NET09_GATE_HISTORY_MISSING'; END IF;
 SELECT count(*),md5(string_agg(version,',' ORDER BY version)) INTO n,h FROM supabase_migrations.schema_migrations;
 IF NOT (n=89 AND h='89b720a5218e6a3374cece9edd474168') THEN RAISE EXCEPTION 'NET09_GATE_HISTORY_DRIFT'; END IF;
 IF to_regclass('persist07_sales.worker_control') IS NULL OR NOT EXISTS(SELECT 1 FROM persist07_sales.worker_control WHERE singleton AND NOT enabled) OR has_function_privilege('service_role','public.p07_sales_worker_step(text,text,uuid,text,jsonb)','EXECUTE') OR has_function_privilege('service_role','persist07_sales_api.worker_step(text,text,uuid,text,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'NET09_GATE_WORKER_NOT_CLOSED'; END IF;
 IF NOT has_schema_privilege(current_user,'auth','USAGE') OR NOT has_function_privilege(current_user,'auth.uid()','EXECUTE') OR NOT has_function_privilege(current_user,'auth.jwt()','EXECUTE') OR NOT has_table_privilege(current_user,'auth.sessions','SELECT') THEN RAISE EXCEPTION 'NET09_GATE_AUTH_ACL'; END IF;
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace ns ON ns.oid=c.relnamespace WHERE ns.nspname='public' AND c.relname IN ('profiles','routes','purchase_orders','purchase_order_items','route_lines','notifications') AND c.relkind='r' AND c.relrowsecurity AND pg_get_userbyid(c.relowner)='postgres')<>6 THEN RAISE EXCEPTION 'NET09_GATE_TABLES'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aveliza_net09_reader') OR to_regnamespace('net09_t1_private') IS NOT NULL OR to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') IS NOT NULL OR to_regprocedure('public.t1_ro_route_detail_v1(uuid,integer)') IS NOT NULL OR EXISTS(SELECT 1 FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid JOIN pg_namespace ns ON ns.oid=t.typnamespace WHERE ns.nspname='public' AND t.typname='app_role' AND e.enumlabel='net09_viewer') THEN RAISE EXCEPTION 'NET09_GATE_COLLISION'; END IF;
 IF EXISTS(SELECT 1 FROM public.profiles WHERE role::text='net09_viewer') THEN RAISE EXCEPTION 'NET09_GATE_ASSIGNMENTS'; END IF;
 FOR x IN SELECT * FROM (VALUES
 ('public.is_active_user()','d806d459b187bafd1a9caf68d00aecac'),
 ('public.farm_driver_has_route_to_farm(uuid)','96af5a301b0613aa3a742c2653752bad'),
 ('public.farm_driver_can_upload_media(uuid)','7fc5f6aa546f0506dd7a09dd01b9f382'),
 ('public.mileage_log_owned_by_current_driver(uuid)','999eada228a9d6b5c71bec7af0dfffe0'),
 ('public.mileage_log_photo_path_authorized(uuid,uuid)','600358bf379745ca39dc26321684281c'),
 ('t2.private_subject_eligible(uuid,uuid,text)','1b2d4753e95df49f72d2311934e4d0f2'),
 ('t2.private_permission_command(uuid,text,jsonb,uuid)','b388a3e7a2ec4fd409988da5780a5b31'),
 ('persist07_identity_review.live_actor(boolean)','af4bbe68d8806828b4fbcd2eeb5a5cfb'),
 ('persist07_rpc_review.resolve_principal(boolean)','938ac60c12891e6a2ebbe4faad075877'),
 ('persist06_cloud_gate.verify_admitted_session(uuid,uuid,text,text,uuid,text,bigint,text)','c927fe83940b28cd8f1299e79fc52e86'),
 ('persist06_cloud_gate.verify_write_session(uuid,uuid,text,text,uuid,text,bigint,text)','3b0789b735a4e8cd709c6845ce8303dc'),
 ('persist06_cloud_gate.verify_evidence_session(uuid,uuid,text,text,uuid,text,bigint,text)','f767d5703fb6c5a502c8a8153bf5654d')
 ) AS expected(signature,definition_md5) LOOP
  IF md5(pg_get_functiondef(to_regprocedure(x.signature))) IS DISTINCT FROM x.definition_md5 THEN RAISE EXCEPTION 'NET09_GATE_FUNCTION_DRIFT %',x.signature; END IF;
 END LOOP;
END $gate$;
ROLLBACK;
SELECT 'NET09_PREFLIGHT_GATE_PASS' AS result;
