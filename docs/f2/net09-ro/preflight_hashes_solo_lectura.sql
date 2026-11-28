-- Comparación previa a instalación. NULL o false es bloqueo, no aprobación.
BEGIN READ ONLY;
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
ROLLBACK;
