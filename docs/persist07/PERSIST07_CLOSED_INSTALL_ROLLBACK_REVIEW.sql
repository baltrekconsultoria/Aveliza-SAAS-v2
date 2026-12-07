-- P07 closed installation reversal candidate; BEFORE activation ONLY.
-- Never run if any P07 operation has been admitted or the release has changed.
-- Requires current catalog and verified exact deployed SHA; no CASCADE, no data deletion.
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(260625,6331);
SELECT pg_advisory_xact_lock(260625,6332);
SELECT pg_advisory_xact_lock(262,2206);
DO $p07_rollback$
BEGIN
 IF current_database() NOT IN ('postgres','aveliza_persist06_disposable') OR session_user<>'postgres'
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'aveliza_p06_cloud_%' AND (rolcanlogin OR rolbypassrls))
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aveliza_p07_permission_executor' AND NOT rolcanlogin AND NOT rolbypassrls AND NOT rolsuper)
 OR (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'p07_review_%' AND NOT p.prosecdef AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE') AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT has_function_privilege('service_role',p.oid,'EXECUTE'))<>8
 THEN RAISE EXCEPTION 'P07_CLOSED_ROLLBACK_PRECONDITION'; END IF;
END $p07_rollback$;
-- Restore the exact preinstallation hosted definitions. CREATE OR REPLACE preserves owner/ACL.
-- definition_md5: d2b8d43d7681b1448ac22c193f31a763
CREATE OR REPLACE FUNCTION persist06_cloud_ops.allowed(a uuid, l uuid, op text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT coalesce(persist06_cloud_inventory.private_manager(a),false) AND EXISTS(SELECT 1 FROM persist06_cloud_ops.grants g WHERE g.actor=a AND g.load_id=l AND g.operation=op AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()))
$function$;

-- definition_md5: a75f75c4e2d3ebc42038ce1ba4470a5e
CREATE OR REPLACE FUNCTION persist06_cloud_ops.reception_allowed(a uuid, l uuid, op text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT coalesce(persist06_cloud_inventory.private_manager(a),false) AND EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_grants g WHERE g.actor=a AND g.lot_id=l AND g.operation=op AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()))
$function$;

-- definition_md5: 404c15d507000a7769ae89d8c6c3fc58
CREATE OR REPLACE FUNCTION persist06_cloud_ops.route_allowed(a uuid, r uuid, op text)
 RETURNS boolean
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 SELECT EXISTS(
 SELECT 1 FROM persist06_cloud_ops.route_runs x JOIN persist06_cloud_inventory.loads l ON l.id=x.load_id JOIN persist06_cloud_identity.profiles p ON p.id=a
 JOIN persist06_cloud_ops.route_grants g ON g.actor=a AND g.route_id=x.id AND g.operation=op
 WHERE x.id=r AND p.is_active AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp())
 AND ((op IN ('ACCEPT','READ') AND coalesce(persist06_cloud_inventory.private_manager(a),false))
 OR (op<>'ACCEPT' AND p.role::text='driver' AND a=x.driver_id AND a=l.assigned_driver_profile_id AND l.fleet_unit_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM persist06_cloud_inventory.operational_duties d WHERE d.profile_id=a AND d.duty_code='CHOFER' AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>clock_timestamp()))
 AND (SELECT count(*) FROM persist06_cloud_identity.drivers dr JOIN persist06_cloud_identity.driver_fleet_assignments fa ON fa.driver_id=dr.id WHERE dr.profile_id=a AND dr.status='active' AND fa.fleet_unit_id=l.fleet_unit_id AND fa.start_date<=current_date AND fa.end_date IS NULL)=1)))
$function$;

DROP FUNCTION public.p07_review_dispatch_read(text,jsonb,uuid),public.p07_review_dispatch_write(text,jsonb,uuid),public.p07_review_reception_read(text,jsonb,uuid),public.p07_review_reception_write(text,jsonb,uuid),public.p07_review_reparto_read(text,jsonb,uuid),public.p07_review_reparto_write(text,jsonb,uuid),public.p07_review_my_permissions(uuid),public.p07_review_permission_command(text,jsonb,uuid) RESTRICT;
DROP FUNCTION persist07_rpc_review.dispatch_read(text,jsonb,uuid),persist07_rpc_review.dispatch_write(text,jsonb,uuid),persist07_rpc_review.reception_read(text,jsonb,uuid),persist07_rpc_review.reception_write(text,jsonb,uuid),persist07_rpc_review.reparto_read(text,jsonb,uuid),persist07_rpc_review.reparto_write(text,jsonb,uuid),persist07_rpc_review.resolve_principal(boolean) RESTRICT;
DROP FUNCTION persist07_identity_review.my_permissions(uuid),persist07_identity_review.permission_command(text,jsonb,uuid),persist07_identity_review.live_load(uuid,uuid,boolean),persist07_identity_review.live_actor(boolean) RESTRICT;
DROP SCHEMA persist07_rpc_review,persist07_identity_review RESTRICT;
DROP POLICY p07_permission_active_profile ON public.profiles;
DROP POLICY p07_permission_active_unit ON public.fleet_units;
DROP POLICY p07_permission_active_driver ON public.drivers;
DROP POLICY p07_permission_open_assignment ON public.driver_fleet_assignments;
DO $policy$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['loads','operational_duties','action_grants','permission_operations','load_readiness'] LOOP
 EXECUTE format('DROP POLICY p07_permission_read ON t2.%I',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['loads','operational_duties','action_grants','permission_operations','permission_audit_events'] LOOP
 EXECUTE format('DROP POLICY p07_permission_insert ON t2.%I',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['loads','permission_operations'] LOOP
 EXECUTE format('DROP POLICY p07_permission_lock ON t2.%I',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['operational_duties','action_grants'] LOOP
 EXECUTE format('DROP POLICY p07_permission_revoke ON t2.%I',t);
 END LOOP;
END $policy$;
REVOKE SELECT(id,is_active,role) ON public.profiles FROM aveliza_p07_permission_executor;
REVOKE SELECT(id,status) ON public.fleet_units FROM aveliza_p07_permission_executor;
REVOKE SELECT(id,profile_id,status) ON public.drivers FROM aveliza_p07_permission_executor;
REVOKE SELECT(driver_id,fleet_unit_id,start_date,end_date) ON public.driver_fleet_assignments FROM aveliza_p07_permission_executor;
REVOKE UPDATE(id) ON t2.loads FROM aveliza_p07_permission_executor;
REVOKE UPDATE(request_key) ON t2.permission_operations FROM aveliza_p07_permission_executor;
REVOKE UPDATE(revoked_at,revoked_by,reason) ON t2.operational_duties FROM aveliza_p07_permission_executor;
REVOKE UPDATE(revoked_at,revoked_by,revocation_reason) ON t2.action_grants FROM aveliza_p07_permission_executor;
REVOKE ALL PRIVILEGES ON t2.loads,t2.operational_duties,t2.action_grants,t2.permission_operations,t2.load_readiness,t2.permission_audit_events FROM aveliza_p07_permission_executor;
REVOKE EXECUTE ON FUNCTION t2.private_subject_eligible(uuid,uuid,text),t2.private_permission_allowed(uuid,uuid,text),t2.private_manager(uuid),t2.private_revoke_preview(uuid,uuid,text),t2.private_permission_command(uuid,text,jsonb,uuid) FROM aveliza_p07_permission_executor;
REVOKE ALL ON SCHEMA t2,public,extensions FROM aveliza_p07_permission_executor;
DROP ROLE aveliza_p07_permission_executor;
-- RLS was already enabled on four hosted public tables before install; leave it enabled.
DO $post$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_namespace WHERE nspname IN ('persist07_rpc_review','persist07_identity_review'))
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'p07_review_%')
 OR EXISTS(SELECT 1 FROM pg_policies WHERE policyname LIKE 'p07_permission_%')
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aveliza_p07_permission_executor')
 OR md5(pg_get_functiondef('persist06_cloud_ops.allowed(uuid,uuid,text)'::regprocedure))<>'d2b8d43d7681b1448ac22c193f31a763'
 OR md5(pg_get_functiondef('persist06_cloud_ops.reception_allowed(uuid,uuid,text)'::regprocedure))<>'a75f75c4e2d3ebc42038ce1ba4470a5e'
 OR md5(pg_get_functiondef('persist06_cloud_ops.route_allowed(uuid,uuid,text)'::regprocedure))<>'404c15d507000a7769ae89d8c6c3fc58'
 THEN RAISE EXCEPTION 'P07_ROLLBACK_POSTCONDITION'; END IF;
END $post$;
COMMIT;
