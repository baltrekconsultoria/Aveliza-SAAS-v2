-- PERSIST-06B.2. Local review only. No hosted Auth modification.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR to_regprocedure('persist06_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text)') IS NULL THEN RAISE EXCEPTION 'P06_WRONG_DATABASE'; END IF;
END $$;
ALTER TABLE persist06_qa.grants ADD COLUMN expires_at timestamptz,ADD COLUMN revoked_at timestamptz;
ALTER TABLE persist06_qa.reception_grants ADD COLUMN expires_at timestamptz,ADD COLUMN revoked_at timestamptz;
ALTER TABLE persist06_qa.route_grants ADD COLUMN expires_at timestamptz,ADD COLUMN revoked_at timestamptz;
GRANT SELECT ON t2.operational_duties TO persist06_executor;
CREATE POLICY persist06_executor_duty_read ON t2.operational_duties FOR SELECT TO persist06_executor USING (true);
GRANT SELECT(id,profile_id,status) ON public.drivers TO persist06_executor;
GRANT SELECT(driver_id,fleet_unit_id,start_date,end_date) ON public.driver_fleet_assignments TO persist06_executor;
-- Reuse P06 eligibility conditions (G1: roster must be OPEN). Do not
-- treat transfer.record/empty.record as permission to deliver or relocate.
CREATE OR REPLACE FUNCTION persist06_qa.allowed(a uuid,l uuid,op text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(t2.private_manager(a),false) AND EXISTS(SELECT 1 FROM persist06_qa.grants g WHERE g.actor=a AND g.load_id=l AND g.operation=op AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()))
$$;
CREATE OR REPLACE FUNCTION persist06_qa.reception_allowed(a uuid,l uuid,op text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(t2.private_manager(a),false) AND EXISTS(SELECT 1 FROM persist06_qa.reception_grants g WHERE g.actor=a AND g.lot_id=l AND g.operation=op AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()))
$$;
CREATE OR REPLACE FUNCTION persist06_qa.route_allowed(a uuid,r uuid,op text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(
 SELECT 1 FROM persist06_qa.route_runs x JOIN t2.loads l ON l.id=x.load_id JOIN public.profiles p ON p.id=a
 JOIN persist06_qa.route_grants g ON g.actor=a AND g.route_id=x.id AND g.operation=op
 WHERE x.id=r AND p.is_active AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp())
 AND ((op IN ('ACCEPT','READ') AND coalesce(t2.private_manager(a),false))
 OR (op<>'ACCEPT' AND p.role::text='driver' AND a=x.driver_id AND a=l.assigned_driver_profile_id AND l.fleet_unit_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM t2.operational_duties d WHERE d.profile_id=a AND d.duty_code='CHOFER' AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>clock_timestamp()))
 AND (SELECT count(*) FROM public.drivers dr JOIN public.driver_fleet_assignments fa ON fa.driver_id=dr.id WHERE dr.profile_id=a AND dr.status='active' AND fa.fleet_unit_id=l.fleet_unit_id AND fa.start_date<=current_date AND fa.end_date IS NULL)=1)))
$$;
COMMIT;
