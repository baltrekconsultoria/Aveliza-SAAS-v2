-- P07.1.4: bind operations to live Auth UUID and authoritative T2 load/driver.
-- Disposable CI only. Apply AFTER prior P06/P07 regression steps.
-- No changes to historical P06 grants, domains, synthetic scope or evidence rules.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR session_user<>'postgres'
 OR to_regprocedure('persist07_identity_review.live_actor(boolean)') IS NULL
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE enabled)
 THEN RAISE EXCEPTION 'P07_LINK_WRONG_ENVIRONMENT'; END IF;
END $$;
GRANT USAGE ON SCHEMA persist07_identity_review TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
GRANT EXECUTE ON FUNCTION persist07_identity_review.live_actor(boolean) TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
-- Actual Auth UUID is the domain actor; no arbitrary auth_actor -> principal mapping.
-- Do not provision profiles implicitly. Live and domain roles must agree.
CREATE OR REPLACE FUNCTION persist07_rpc_review.resolve_principal(p_write boolean)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(262,2206);
 a:=persist07_identity_review.live_actor(p_write);
 IF a IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.profiles live JOIN persist06_cloud_identity.profiles mapped ON mapped.id=live.id
  WHERE live.id=a AND live.is_active AND mapped.is_active AND live.role::text=mapped.role::text
 ) THEN RETURN NULL; END IF;
 RETURN a;
END $$;
-- This Boolean bridge is private, and cannot disclose/load master data directly.
-- Exact load UUID, unit and assigned driver must agree in both domains.
-- A driver's authority is additionally tied to current T2 CHOFER duty and live fleet.
CREATE FUNCTION persist07_identity_review.live_load(a uuid,l uuid,driver_required boolean)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF a IS NULL OR l IS NULL OR driver_required IS NULL
 OR a IS DISTINCT FROM persist07_identity_review.live_actor(false)
 THEN RETURN false; END IF;
 RETURN EXISTS(
 SELECT 1 FROM t2.loads real JOIN persist06_cloud_inventory.loads shadow ON shadow.id=real.id
 JOIN public.fleet_units f ON f.id=real.fleet_unit_id AND f.status='active'
 JOIN public.profiles p ON p.id=a AND p.is_active
 WHERE real.id=l AND real.fleet_unit_id=shadow.fleet_unit_id
 AND real.assigned_driver_profile_id IS NOT DISTINCT FROM shadow.assigned_driver_profile_id
 AND ( (NOT driver_required AND p.role::text='administrator') OR
 (driver_required AND p.role::text='driver' AND real.assigned_driver_profile_id=a
  AND EXISTS(SELECT 1 FROM t2.operational_duties d WHERE d.profile_id=a AND d.duty_code='CHOFER'
   AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>clock_timestamp()))
  AND (SELECT count(*) FROM public.drivers d JOIN public.driver_fleet_assignments fa ON fa.driver_id=d.id
   WHERE d.profile_id=a AND d.status='active' AND fa.fleet_unit_id=real.fleet_unit_id
   AND fa.start_date<=current_date AND fa.end_date IS NULL)=1))
 );
END $$;
REVOKE ALL ON FUNCTION persist07_identity_review.live_load(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION persist07_identity_review.live_load(uuid,uuid,boolean) TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
-- Keep prior P06 non-RPC behavior; new RPC path must meet both existing grant
-- and current authoritative T2 load binding. All domain operations including
-- target-load reassignment and receipt lookup recheck the same decision.
CREATE OR REPLACE FUNCTION persist06_cloud_ops.allowed(a uuid,l uuid,op text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(persist06_cloud_inventory.private_manager(a),false)
 AND EXISTS(SELECT 1 FROM persist06_cloud_ops.grants g WHERE g.actor=a AND g.load_id=l AND g.operation=op
 AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()))
 AND CASE WHEN session_user='authenticator' THEN persist07_identity_review.live_load(a,l,false) ELSE true END
$$;
-- Existing reception grant remains a lot-specific authorization, not a T2
-- transfer/empty grant. Real purchase source and scope are a separate contract.
CREATE OR REPLACE FUNCTION persist06_cloud_ops.reception_allowed(a uuid,l uuid,op text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(persist06_cloud_inventory.private_manager(a),false)
 AND EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_grants g WHERE g.actor=a AND g.lot_id=l AND g.operation=op
 AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()))
 AND CASE WHEN session_user='authenticator' THEN a IS NOT NULL AND a=persist07_identity_review.live_actor(false) ELSE true END
$$;
CREATE OR REPLACE FUNCTION persist06_cloud_ops.route_allowed(a uuid,r uuid,op text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(
 SELECT 1 FROM persist06_cloud_ops.route_runs x JOIN persist06_cloud_inventory.loads l ON l.id=x.load_id
 JOIN persist06_cloud_identity.profiles p ON p.id=a
 JOIN persist06_cloud_ops.route_grants g ON g.actor=a AND g.route_id=x.id AND g.operation=op
 WHERE x.id=r AND p.is_active AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp())
 AND (
 (op IN ('ACCEPT','READ') AND coalesce(persist06_cloud_inventory.private_manager(a),false)
 AND CASE WHEN session_user='authenticator' THEN persist07_identity_review.live_load(a,l.id,false) ELSE true END)
 OR
 (op<>'ACCEPT' AND p.role::text='driver' AND a=x.driver_id AND a=l.assigned_driver_profile_id AND l.fleet_unit_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM persist06_cloud_inventory.operational_duties d WHERE d.profile_id=a AND d.duty_code='CHOFER' AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>clock_timestamp()))
 AND (SELECT count(*) FROM persist06_cloud_identity.drivers dr JOIN persist06_cloud_identity.driver_fleet_assignments fa ON fa.driver_id=dr.id WHERE dr.profile_id=a AND dr.status='active' AND fa.fleet_unit_id=l.fleet_unit_id AND fa.start_date<=current_date AND fa.end_date IS NULL)=1
 AND CASE WHEN session_user='authenticator' THEN persist07_identity_review.live_load(a,l.id,true) ELSE true END)
 ));
$$;
COMMIT;
