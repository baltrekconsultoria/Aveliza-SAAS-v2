-- F5B: consultas de inventario exclusivamente SELECT, sin datos comerciales.
-- Informe auxiliar, NO sustituye el gate de instalación ejecutado por postgres.
SELECT current_setting('server_version_num')::integer BETWEEN 170000 AND 179999 AS pg17,
       count(*) AS migration_count,
       md5(string_agg(version,',' ORDER BY version)) AS ordered_history_md5
FROM supabase_migrations.schema_migrations;

SELECT (SELECT count(*)=1 AND bool_and(NOT enabled) FROM persist07_sales.worker_control WHERE singleton) AS worker_control_closed,
       NOT has_function_privilege('service_role','public.p07_sales_worker_step(text,text,uuid,text,jsonb)','EXECUTE') AS public_worker_no_service_execute,
       NOT has_function_privilege('service_role','persist07_sales_api.worker_step(text,text,uuid,text,jsonb)','EXECUTE') AS private_worker_no_service_execute,
       (SELECT count(*) FROM persist07_sales.worker_recovery WHERE expires_at>statement_timestamp()) AS unexpired_worker_leases,
       NOT EXISTS(SELECT 1 FROM public.profiles WHERE role::text='net09_viewer') AS no_net09_profiles,
       to_regnamespace('net09_t1_private') IS NULL AS private_schema_absent,
       to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') IS NULL AS list_rpc_absent,
       to_regprocedure('public.t1_ro_route_detail_v1(uuid,integer)') IS NULL AS detail_rpc_absent;

SELECT rolname,rolcanlogin,rolsuper,rolcreaterole,rolbypassrls
FROM pg_roles WHERE rolname IN ('postgres','aveliza_net09_reader','aveliza_p07_sales_reader','aveliza_p07_sales_writer') ORDER BY rolname;

SELECT n.nspname,c.relname,pg_get_userbyid(c.relowner) AS owner,c.relrowsecurity,c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE c.relkind='r' AND ((n.nspname='public' AND c.relname IN ('profiles','routes','purchase_orders','purchase_order_items','route_lines','notifications')) OR (n.nspname='persist07_sales' AND c.relname IN ('worker_control','worker_recovery')))
ORDER BY n.nspname,c.relname;

-- Alcanza únicamente las sesiones visibles a este rol: 0 no acredita por sí solo
-- ausencia de ejecuciones. Data/TI debe confirmar exclusividad y drenaje del worker.
SELECT COALESCE((SELECT rolsuper FROM pg_roles WHERE rolname=current_user),false)
       OR pg_has_role(current_user,'pg_read_all_stats','MEMBER') AS activity_metadata_visible,
       count(*) FILTER (WHERE pid<>pg_backend_pid() AND state='active' AND query ILIKE '%p07_sales_worker%') AS visible_named_worker_queries
FROM pg_stat_activity;

-- Hashes esperados y ausencia de colisiones NET-09. NULL o false es parada.
-- Comparación previa a instalación. NULL o false es bloqueo, no aprobación.
WITH expected(signature, definition_md5) AS (VALUES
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
)
SELECT signature, definition_md5 AS expected_md5,
       md5(pg_get_functiondef(to_regprocedure(signature))) AS actual_md5,
       md5(pg_get_functiondef(to_regprocedure(signature))) IS NOT DISTINCT FROM definition_md5 AS matches
FROM expected ORDER BY signature;
SELECT to_regnamespace('net09_t1_private') IS NULL AS private_schema_absent,
       NOT EXISTS (SELECT FROM pg_roles WHERE rolname='aveliza_net09_reader') AS reader_role_absent,
       to_regprocedure('public.t1_ro_routes_by_date_v1(date,integer,integer)') IS NULL AS list_absent,
       to_regprocedure('public.t1_ro_route_detail_v1(uuid,integer)') IS NULL AS detail_absent,
       NOT EXISTS (SELECT FROM pg_enum e JOIN pg_type t ON t.oid=e.enumtypid JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='public' AND t.typname='app_role' AND e.enumlabel='net09_viewer') AS enum_absent;
