-- Exact upstream DB02 branch SQL copied for isolated CI only.
-- DO NOT move this file into supabase/migrations or apply to hosted DB.

-- DB-02-N: P06 private command engine; installed on shared Supabase, NO public RPC.
-- Requires prior DB-02-M schema. No data seeding and no changes to public/auth.
-- Backend verifies JWT independently; SQL checks active account and current grants.
-- This is a constrained foundation, NOT approval of real T2 departure/stock.
DO $guard$ BEGIN
 IF to_regclass('t2.action_grants') IS NULL OR to_regclass('t2.loads') IS NULL
 THEN RAISE EXCEPTION 'DB02N requires DB02M'; END IF;
END $guard$;

-- Only a privileged, separately reviewed reconciliation writer may populate
-- this attestation. The Edge Function below has NO endpoint to write it.
CREATE TABLE t2.load_readiness (
  load_id uuid PRIMARY KEY REFERENCES t2.loads(id) ON DELETE RESTRICT,
  physically_empty_certified boolean NOT NULL DEFAULT false,
  balance_zero_verified boolean NOT NULL DEFAULT false,
  customer_certificate_ref text NOT NULL CHECK(length(btrim(customer_certificate_ref)) BETWEEN 1 AND 240),
  reconciliation_evidence_ref text NOT NULL CHECK(length(btrim(reconciliation_evidence_ref)) BETWEEN 1 AND 240),
  reviewed_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE t2.load_readiness ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.load_readiness FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE t2.load_readiness FROM PUBLIC, anon, authenticated, service_role;

-- Policy decision is computed at use-time; no JWT custom metadata.
CREATE FUNCTION t2.private_subject_eligible(
 p_subject uuid,p_load uuid,p_action text
) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $eligible$
 SELECT EXISTS (
  SELECT 1 FROM t2.loads l
  JOIN public.profiles p ON p.id=p_subject AND p.is_active
  WHERE l.id=p_load AND l.fleet_unit_id IS NOT NULL
  AND (
   (p_action IN ('transfer.record','empty.record','return.release',
                  'departure.approve','load.create_next')
      AND EXISTS(
        SELECT 1 FROM t2.operational_duties d
        WHERE d.profile_id=p.id AND d.duty_code='AUXILIAR'
          AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>now())
      ))
   OR (p_action='return.release' AND p.role::text='administrator')
   OR (p_action IN ('transfer.record','empty.record') AND p.role::text='driver'
        AND l.assigned_driver_profile_id=p.id
        AND EXISTS (
          SELECT 1 FROM t2.operational_duties d
          WHERE d.profile_id=p.id AND d.duty_code='CHOFER'
            AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>now())
        )
        AND (
           SELECT count(*) FROM public.drivers dr
           JOIN public.driver_fleet_assignments a ON a.driver_id=dr.id
           WHERE dr.profile_id=p.id AND dr.status='active'
             AND a.fleet_unit_id=l.fleet_unit_id
             AND a.start_date<=current_date
             AND (a.end_date IS NULL OR a.end_date>=current_date)
        )=1)
  )
 );
$eligible$;

CREATE FUNCTION t2.private_permission_allowed(
 p_actor uuid,p_load uuid,p_action text
) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $allowed$
 SELECT t2.private_subject_eligible(p_actor,p_load,p_action)
 AND EXISTS(
  SELECT 1 FROM t2.action_grants g
  WHERE g.profile_id=p_actor AND g.load_id=p_load AND g.action_code=p_action
    AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>now())
 );
$allowed$;

CREATE FUNCTION t2.private_manager(p_actor uuid)
 RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $manager$
 SELECT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_actor
              AND p.is_active=true AND p.role::text='administrator');
$manager$;

-- Preview carries the exact list of effective grants so the caller can confirm
-- scope; actual revoke rechecks the expected COUNT under a global write lock.
CREATE FUNCTION t2.private_revoke_preview(p_actor uuid,p_grant uuid,p_mode text)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path='' AS $preview$
DECLARE v_out jsonb;
BEGIN
 IF NOT t2.private_manager(p_actor) THEN RAISE EXCEPTION 'T2_FORBIDDEN'; END IF;
 IF p_mode NOT IN ('LOAD_ONLY','SUBTREE') THEN RAISE EXCEPTION 'T2_INVALID_MODE'; END IF;
 IF NOT EXISTS(SELECT 1 FROM t2.action_grants WHERE id=p_grant) THEN
   RAISE EXCEPTION 'T2_NOT_FOUND';
 END IF;
 WITH RECURSIVE chain(id,path) AS (
   SELECT id,ARRAY[id] FROM t2.action_grants WHERE id=p_grant
   UNION ALL
   SELECT c.id,chain.path||c.id FROM t2.action_grants c
   JOIN chain ON c.inherited_from_grant_id=chain.id
   WHERE p_mode='SUBTREE' AND NOT c.id=ANY(chain.path)
 )
 SELECT jsonb_build_object(
    'mode',p_mode,
    'affected_count',count(*) FILTER(WHERE g.revoked_at IS NULL),
    'grants',COALESCE(jsonb_agg(jsonb_build_object(
       'grant_id',g.id,'load_id',g.load_id,'action_code',g.action_code
    ) ORDER BY g.id) FILTER(WHERE g.revoked_at IS NULL),'[]'::jsonb))
 INTO v_out
 FROM chain JOIN t2.action_grants g ON g.id=chain.id;
 RETURN v_out;
END $preview$;

-- All writes are serialized with a dedicated transaction-level advisory lock;
-- idempotency, grants and inheritance commit or roll back together.
CREATE FUNCTION t2.private_permission_command(
 p_actor uuid, p_operation text, p_payload jsonb, p_request_key uuid
) RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path='' AS $command$
DECLARE
 v_profile uuid; v_load uuid; v_action text; v_mode text; v_reason text;
 v_expires timestamptz; v_duty text; v_duty_id uuid; v_grant_id uuid;
 v_hash text; v_existing t2.permission_operations%ROWTYPE;
 v_now timestamptz; v_result jsonb; v_count integer; v_expected integer;
 v_parent t2.loads%ROWTYPE; v_next_id uuid; v_driver uuid; v_orig t2.action_grants%ROWTYPE;
 v_rec record; v_ready t2.load_readiness%ROWTYPE; v_prev jsonb; v_expired uuid;
BEGIN
 IF p_actor IS NULL OR p_request_key IS NULL OR jsonb_typeof(p_payload)<>'object'
    OR p_operation NOT IN ('duty.assign','duty.revoke','grant','revoke','load.create_next')
 THEN RAISE EXCEPTION 'T2_BAD_REQUEST'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.profiles WHERE id=p_actor AND is_active=true)
 THEN RAISE EXCEPTION 'T2_FORBIDDEN'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(262,2206);
 v_now:=clock_timestamp();
 v_hash:=pg_catalog.encode(extensions.digest(
    pg_catalog.convert_to(p_operation||'|'||p_payload::text,'UTF8'),'sha256'),'hex');
 SELECT * INTO v_existing FROM t2.permission_operations WHERE request_key=p_request_key FOR UPDATE;
 IF FOUND THEN
   IF v_existing.operation_type<>p_operation OR v_existing.payload_sha256<>v_hash
      OR v_existing.actor_profile_id<>p_actor OR v_existing.committed_at IS NULL
   THEN RAISE EXCEPTION 'T2_IDEMPOTENCY_CONFLICT'; END IF;
   -- A revoked permission must not resurrect via a replay of an earlier success.
   -- Replay of a mutation is a receipt, NOT a fresh authorization.
   RETURN v_existing.result_json || jsonb_build_object('replayed',true);
 END IF;
 IF p_operation IN ('duty.assign','duty.revoke','grant','revoke')
    AND NOT t2.private_manager(p_actor)
 THEN RAISE EXCEPTION 'T2_FORBIDDEN'; END IF;

 IF p_operation='duty.assign' THEN
   v_profile:=(p_payload->>'profile_id')::uuid;
   v_duty:=p_payload->>'duty_code';
   v_reason:=p_payload->>'reason';
   IF v_profile IS NULL OR v_duty NOT IN ('AUXILIAR','CHOFER')
     OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=v_profile AND p.is_active
       AND (v_duty='AUXILIAR' OR p.role::text='driver'))
   THEN RAISE EXCEPTION 'T2_INVALID_SUBJECT'; END IF;
   IF v_duty='CHOFER' AND NOT EXISTS(
     SELECT 1 FROM public.drivers WHERE profile_id=v_profile AND status='active')
   THEN RAISE EXCEPTION 'T2_INVALID_DRIVER'; END IF;
   v_expires:=NULLIF(p_payload->>'expires_at','')::timestamptz;
   IF v_expires IS NOT NULL AND v_expires<=v_now
   THEN RAISE EXCEPTION 'T2_INVALID_EXPIRY'; END IF;
   UPDATE t2.operational_duties SET revoked_at=v_now,revoked_by=p_actor,
     reason='Expired duty replaced'
   WHERE profile_id=v_profile AND duty_code=v_duty AND revoked_at IS NULL
       AND valid_until IS NOT NULL AND valid_until<=v_now;
   IF EXISTS(SELECT 1 FROM t2.operational_duties WHERE profile_id=v_profile
      AND duty_code=v_duty AND revoked_at IS NULL)
   THEN RAISE EXCEPTION 'T2_DUTY_ALREADY_ACTIVE'; END IF;
   INSERT INTO t2.operational_duties(profile_id,duty_code,assigned_by,valid_until,reason)
   VALUES (v_profile,v_duty,p_actor,v_expires,v_reason) RETURNING id INTO v_duty_id;
   INSERT INTO t2.permission_audit_events(event_type,actor_profile_id,subject_profile_id,request_key)
   VALUES('DUTY_ASSIGNED',p_actor,v_profile,p_request_key);
   v_result:=jsonb_build_object('ok',true,'duty_id',v_duty_id);

 ELSIF p_operation='duty.revoke' THEN
   v_duty_id:=(p_payload->>'duty_id')::uuid;
   v_reason:=p_payload->>'reason';
   IF nullif(btrim(v_reason),'') IS NULL OR length(v_reason)>500
   THEN RAISE EXCEPTION 'T2_REASON_REQUIRED'; END IF;
   UPDATE t2.operational_duties SET revoked_at=v_now,revoked_by=p_actor,reason=v_reason
     WHERE id=v_duty_id AND revoked_at IS NULL RETURNING profile_id INTO v_profile;
   IF NOT FOUND THEN RAISE EXCEPTION 'T2_NOT_FOUND_OR_REVOKED'; END IF;
   INSERT INTO t2.permission_audit_events(event_type,actor_profile_id,subject_profile_id,request_key,reason)
   VALUES('DUTY_REVOKED',p_actor,v_profile,p_request_key,v_reason);
   v_result:=jsonb_build_object('ok',true,'revoked_duty_id',v_duty_id);

 ELSIF p_operation='grant' THEN
   v_profile:=(p_payload->>'profile_id')::uuid;
   v_load:=(p_payload->>'load_id')::uuid;
   v_action:=p_payload->>'action_code';
   v_reason:=p_payload->>'reason';
   IF v_action NOT IN ('transfer.record','empty.record','return.release',
                       'departure.approve','load.create_next')
     OR NOT t2.private_subject_eligible(v_profile,v_load,v_action)
   THEN RAISE EXCEPTION 'T2_INELIGIBLE_GRANT'; END IF;
   v_expires:=NULLIF(p_payload->>'expires_at','')::timestamptz;
   IF v_expires IS NOT NULL AND v_expires<=v_now
   THEN RAISE EXCEPTION 'T2_INVALID_EXPIRY'; END IF;
   -- Explicitly retire expired rights before replacing; unique partial index remains valid.
   FOR v_expired IN SELECT id FROM t2.action_grants WHERE profile_id=v_profile
     AND load_id=v_load AND action_code=v_action AND revoked_at IS NULL
     AND expires_at IS NOT NULL AND expires_at<=v_now LOOP
     UPDATE t2.action_grants SET revoked_at=v_now,revoked_by=p_actor,
       revocation_reason='Expired right replaced' WHERE id=v_expired;
   END LOOP;
   IF EXISTS(SELECT 1 FROM t2.action_grants WHERE profile_id=v_profile
     AND load_id=v_load AND action_code=v_action AND revoked_at IS NULL)
   THEN RAISE EXCEPTION 'T2_GRANT_ALREADY_ACTIVE'; END IF;
   INSERT INTO t2.action_grants(profile_id,load_id,action_code,grant_mode,
      granted_by,expires_at)
   VALUES(v_profile,v_load,v_action,'MANUAL',p_actor,v_expires)
   RETURNING id INTO v_grant_id;
   INSERT INTO t2.permission_audit_events(event_type,actor_profile_id,
      subject_profile_id,grant_id,target_load_id,request_key,reason)
   VALUES('MANUAL_GRANTED',p_actor,v_profile,v_grant_id,v_load,p_request_key,v_reason);
   v_result:=jsonb_build_object('ok',true,'grant_id',v_grant_id);

 ELSIF p_operation='revoke' THEN
   v_grant_id:=(p_payload->>'grant_id')::uuid;
   v_mode:=p_payload->>'mode';
   v_reason:=p_payload->>'reason';
   v_expected:=(p_payload->>'expected_count')::integer;
   IF nullif(btrim(v_reason),'') IS NULL OR length(v_reason)>500
      OR v_expected IS NULL OR v_expected<1
   THEN RAISE EXCEPTION 'T2_CONFIRMATION_REQUIRED'; END IF;
   v_prev:=t2.private_revoke_preview(p_actor,v_grant_id,v_mode);
   v_count:=(v_prev->>'affected_count')::integer;
   IF v_expected<>v_count OR v_count=0 THEN RAISE EXCEPTION 'T2_SCOPE_CHANGED'; END IF;
   FOR v_rec IN
     WITH RECURSIVE chain(id,path) AS (
       SELECT id,ARRAY[id] FROM t2.action_grants WHERE id=v_grant_id
       UNION ALL
       SELECT c.id,chain.path||c.id FROM t2.action_grants c JOIN chain
         ON c.inherited_from_grant_id=chain.id
       WHERE v_mode='SUBTREE' AND NOT c.id=ANY(chain.path)
     )
     SELECT g.id,g.profile_id,g.load_id FROM chain
        JOIN t2.action_grants g ON g.id=chain.id WHERE g.revoked_at IS NULL
   LOOP
     UPDATE t2.action_grants SET revoked_at=v_now,revoked_by=p_actor,
        revocation_reason=v_reason WHERE id=v_rec.id AND revoked_at IS NULL;
     INSERT INTO t2.permission_audit_events(event_type,actor_profile_id,
       subject_profile_id,grant_id,target_load_id,request_key,reason)
     VALUES(CASE WHEN v_mode='SUBTREE' THEN 'REVOKED_SUBTREE' ELSE 'REVOKED_LOAD' END,
       p_actor,v_rec.profile_id,v_rec.id,v_rec.load_id,p_request_key,v_reason);
   END LOOP;
   v_result:=jsonb_build_object('ok',true,'revoked_count',v_count,'mode',v_mode);

 ELSIF p_operation='load.create_next' THEN
   v_load:=(p_payload->>'previous_load_id')::uuid;
   v_driver:=(p_payload->>'driver_profile_id')::uuid;
   IF v_load IS NULL OR v_driver IS NULL
      OR NOT t2.private_permission_allowed(p_actor,v_load,'load.create_next')
   THEN RAISE EXCEPTION 'T2_NO_CREATE_PERMISSION'; END IF;
   SELECT * INTO v_parent FROM t2.loads WHERE id=v_load FOR UPDATE;
   IF NOT FOUND OR v_parent.fleet_unit_id IS NULL THEN
     RAISE EXCEPTION 'T2_INVALID_PARENT'; END IF;
   IF NOT EXISTS(SELECT 1 FROM public.fleet_units
     WHERE id=v_parent.fleet_unit_id AND status='active')
   THEN RAISE EXCEPTION 'T2_UNIT_INACTIVE'; END IF;
   IF EXISTS(SELECT 1 FROM t2.loads WHERE previous_load_id=v_load)
   THEN RAISE EXCEPTION 'T2_SUCCESSOR_ALREADY_EXISTS'; END IF;
   SELECT * INTO v_ready FROM t2.load_readiness WHERE load_id=v_load;
   IF NOT FOUND OR v_ready.physically_empty_certified IS DISTINCT FROM true
     OR v_ready.balance_zero_verified IS DISTINCT FROM true
     OR NOT EXISTS(
       SELECT 1 FROM public.profiles rp WHERE rp.id=v_ready.reviewed_by AND rp.is_active
         AND EXISTS(SELECT 1 FROM t2.operational_duties d
           WHERE d.profile_id=rp.id AND d.duty_code='AUXILIAR' AND d.revoked_at IS NULL
           AND (d.valid_until IS NULL OR d.valid_until>v_now))
     )
   THEN RAISE EXCEPTION 'T2_READINESS_NOT_VERIFIED'; END IF;
   IF NOT EXISTS(
     SELECT 1 FROM public.profiles p WHERE p.id=v_driver AND p.is_active
       AND p.role::text='driver'
   ) OR (
      SELECT count(*) FROM public.drivers d
      JOIN public.driver_fleet_assignments a ON a.driver_id=d.id
      WHERE d.profile_id=v_driver AND d.status='active'
        AND a.fleet_unit_id=v_parent.fleet_unit_id
        AND a.start_date<=current_date
        AND (a.end_date IS NULL OR a.end_date>=current_date)
   )<>1 THEN RAISE EXCEPTION 'T2_DRIVER_ASSIGNMENT_REQUIRED'; END IF;
   INSERT INTO t2.loads(fleet_unit_id,previous_load_id,
      assigned_driver_profile_id,created_by)
   VALUES(v_parent.fleet_unit_id,v_load,v_driver,p_actor) RETURNING id INTO v_next_id;
   -- No old-driver rights for a replacement driver. No blanket inherit.
   IF v_driver IS NOT DISTINCT FROM v_parent.assigned_driver_profile_id THEN
     FOR v_orig IN SELECT * FROM t2.action_grants
       WHERE load_id=v_load AND profile_id=v_driver
         AND action_code IN('transfer.record','empty.record')
         AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>v_now)
     LOOP
       IF NOT t2.private_permission_allowed(v_driver,v_load,v_orig.action_code)
          OR NOT t2.private_subject_eligible(v_driver,v_next_id,v_orig.action_code)
       THEN CONTINUE; END IF;
       INSERT INTO t2.action_grants(profile_id,load_id,action_code,grant_mode,
         inherited_from_grant_id,granted_by,expires_at,creation_request_key)
       VALUES(v_driver,v_next_id,v_orig.action_code,'INHERITED',
         v_orig.id,p_actor,v_orig.expires_at,p_request_key)
       RETURNING id INTO v_grant_id;
       INSERT INTO t2.permission_audit_events(event_type,actor_profile_id,
         subject_profile_id,grant_id,source_load_id,target_load_id,request_key)
       VALUES('AUTO_INHERITED',p_actor,v_driver,v_grant_id,v_load,v_next_id,p_request_key);
     END LOOP;
   END IF;
   v_result:=jsonb_build_object('ok',true,'load_id',v_next_id,
      'previous_load_id',v_load,'departure_approved',false,
      'inherited_grants',(SELECT count(*) FROM t2.action_grants
        WHERE load_id=v_next_id AND grant_mode='INHERITED'));
 END IF;

 INSERT INTO t2.permission_operations(request_key,operation_type,payload_sha256,
    actor_profile_id,result_json,committed_at)
 VALUES (p_request_key,p_operation,v_hash,p_actor,v_result,v_now);
 RETURN v_result;
END $command$;

-- Private schema: all function EXECUTE privileges explicitly deny public/API.
REVOKE ALL ON FUNCTION t2.private_subject_eligible(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION t2.private_permission_allowed(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION t2.private_manager(uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION t2.private_revoke_preview(uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION t2.private_permission_command(uuid,text,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA t2 REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;
