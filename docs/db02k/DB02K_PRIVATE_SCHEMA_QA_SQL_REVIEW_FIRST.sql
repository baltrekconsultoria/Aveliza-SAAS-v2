-- DB-02-K / QA PRIVATE SCHEMA / OPERATIONAL SHARED DATABASE
-- APPLY ONLY ON EXPLICITLY AUTHORIZED PROJECT AFTER SAFETY REVIEW.
-- Not operational T2 migration; never expose schema to Data API.
-- Synthetic data only; no foreign keys to real profiles, loads or vehicles.
-- A fresh schema name intentionally fails closed if previously used.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';

CREATE SCHEMA t2_p06_qa;
REVOKE ALL ON SCHEMA t2_p06_qa FROM PUBLIC, anon, authenticated, service_role;

CREATE TABLE t2_p06_qa.principals (
 id uuid PRIMARY KEY,
 app_role text NOT NULL CHECK (app_role IN
   ('administrator','buyer','t1_programmer','driver','qa_viewer')),
 duty_code text NOT NULL CHECK(duty_code IN ('AUXILIAR','CHOFER','ADMINISTRADOR')),
 is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE t2_p06_qa.assignments (
 profile_id uuid NOT NULL REFERENCES t2_p06_qa.principals(id),
 fleet_unit text NOT NULL,
 is_active boolean NOT NULL,
 PRIMARY KEY(profile_id,fleet_unit)
);
CREATE TABLE t2_p06_qa.loads (
 id uuid PRIMARY KEY,
 fleet_unit text NOT NULL,
 driver_id uuid NOT NULL REFERENCES t2_p06_qa.principals(id),
 previous_load_id uuid UNIQUE REFERENCES t2_p06_qa.loads(id),
 request_key uuid UNIQUE,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(previous_load_id IS NULL OR previous_load_id <> id)
);
CREATE TABLE t2_p06_qa.action_grants (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 subject_id uuid NOT NULL REFERENCES t2_p06_qa.principals(id),
 action_code text NOT NULL CHECK(action_code IN ('transfer.record','empty.record')),
 load_id uuid NOT NULL REFERENCES t2_p06_qa.loads(id),
 granted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 expires_at timestamptz NULL,
 revoked_at timestamptz NULL,
 origin_grant_id uuid NULL REFERENCES t2_p06_qa.action_grants(id),
 grant_mode text NOT NULL CHECK(grant_mode IN ('MANUAL','INHERITED')),
 CHECK (expires_at IS NULL OR expires_at > granted_at),
 CHECK ((grant_mode='MANUAL' AND origin_grant_id IS NULL) OR
        (grant_mode='INHERITED' AND origin_grant_id IS NOT NULL)),
 UNIQUE(subject_id,action_code,load_id)
);
CREATE INDEX t2_p06_qa_grants_origin_idx
 ON t2_p06_qa.action_grants(origin_grant_id);
CREATE TABLE t2_p06_qa.audit_events (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 grant_id uuid NOT NULL REFERENCES t2_p06_qa.action_grants(id),
 event_type text NOT NULL CHECK(event_type IN ('INHERITED','REVOKED_LOAD','REVOKED_SUBTREE')),
 action_code text NOT NULL,
 request_key uuid,
 at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- Atomic synthetic next-load creation and copy. It intentionally does NOT
-- implement actual client certified-empty, returned stock, or dispatch gates.
-- Therefore it must never be used for operational loads.
CREATE FUNCTION t2_p06_qa.qa_create_next_and_inherit(
 p_request_key uuid,p_previous_load uuid,p_new_load uuid
) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path=pg_catalog
AS $qa_next$
DECLARE
 v_prev t2_p06_qa.loads%ROWTYPE;
 v_existing t2_p06_qa.loads%ROWTYPE;
 v_actor t2_p06_qa.principals%ROWTYPE;
 v_timestamp timestamptz := clock_timestamp();
BEGIN
 IF p_request_key IS NULL OR p_previous_load IS NULL OR p_new_load IS NULL
    OR p_previous_load = p_new_load THEN
   RAISE EXCEPTION 'QA invalid request' USING ERRCODE='22023';
 END IF;
 -- The source load row lock serializes competing attempts to create its
 -- successor. Unique previous_load_id and request_key are final safeguards.
 SELECT * INTO v_prev FROM t2_p06_qa.loads
 WHERE id=p_previous_load FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'QA source load missing'; END IF;

 SELECT * INTO v_existing FROM t2_p06_qa.loads
 WHERE request_key=p_request_key OR previous_load_id=p_previous_load;
 IF FOUND THEN
   IF v_existing.request_key=p_request_key
      AND v_existing.previous_load_id=p_previous_load
      AND v_existing.id=p_new_load THEN
     RETURN v_existing.id;
   END IF;
   RAISE EXCEPTION 'QA conflicting next load or replay';
 END IF;

 SELECT * INTO v_actor FROM t2_p06_qa.principals WHERE id=v_prev.driver_id;
 IF NOT FOUND OR NOT v_actor.is_active OR v_actor.app_role <> 'driver'
    OR v_actor.duty_code <> 'CHOFER' THEN
   RAISE EXCEPTION 'QA driver identity/duty not eligible';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM t2_p06_qa.assignments a
    WHERE a.profile_id=v_prev.driver_id AND a.fleet_unit=v_prev.fleet_unit
      AND a.is_active) THEN
   RAISE EXCEPTION 'QA driver assignment missing';
 END IF;

 INSERT INTO t2_p06_qa.loads
 (id,fleet_unit,driver_id,previous_load_id,request_key)
 VALUES(p_new_load,v_prev.fleet_unit,v_prev.driver_id,p_previous_load,p_request_key);

 -- A single statement performs grant copy and audit; no unrelated actions.
 WITH inserted AS (
   INSERT INTO t2_p06_qa.action_grants
    (subject_id,action_code,load_id,granted_at,expires_at,
     origin_grant_id,grant_mode)
   SELECT old.subject_id,old.action_code,p_new_load,v_timestamp,
          old.expires_at,old.id,'INHERITED'
   FROM t2_p06_qa.action_grants old
   WHERE old.load_id=p_previous_load
     AND old.subject_id=v_prev.driver_id
     AND old.action_code IN ('transfer.record','empty.record')
     AND old.revoked_at IS NULL
     AND old.granted_at <= v_timestamp
     AND (old.expires_at IS NULL OR old.expires_at > v_timestamp)
   RETURNING id,action_code
 )
 INSERT INTO t2_p06_qa.audit_events(grant_id,event_type,action_code,request_key)
 SELECT id,'INHERITED',action_code,p_request_key FROM inserted;

 RETURN p_new_load;
END;
$qa_next$;

-- Proposed revocation modes for QA only; functionality NOT signed off by TI.
CREATE FUNCTION t2_p06_qa.qa_revoke(
 p_grant_id uuid,p_mode text,p_request_key uuid
) RETURNS integer
LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path=pg_catalog
AS $qa_revoke$
DECLARE v_count integer;
BEGIN
 IF p_grant_id IS NULL OR p_mode NOT IN ('LOAD_ONLY','SUBTREE')
    OR p_request_key IS NULL THEN
   RAISE EXCEPTION 'QA invalid revocation' USING ERRCODE='22023';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM t2_p06_qa.action_grants WHERE id=p_grant_id) THEN
   RAISE EXCEPTION 'QA grant missing';
 END IF;
 WITH RECURSIVE lineage AS (
   SELECT g.id FROM t2_p06_qa.action_grants g
   WHERE g.id=p_grant_id
   UNION ALL
   SELECT child.id FROM t2_p06_qa.action_grants child
   JOIN lineage parent ON child.origin_grant_id=parent.id
 ),
 revoked AS (
   UPDATE t2_p06_qa.action_grants g SET revoked_at=clock_timestamp()
   WHERE g.revoked_at IS NULL
     AND ( (p_mode='LOAD_ONLY' AND g.id=p_grant_id)
        OR (p_mode='SUBTREE' AND g.id IN (SELECT id FROM lineage)) )
   RETURNING g.id,g.action_code
 )
 INSERT INTO t2_p06_qa.audit_events(grant_id,event_type,action_code,request_key)
 SELECT id,CASE WHEN p_mode='SUBTREE' THEN 'REVOKED_SUBTREE' ELSE 'REVOKED_LOAD' END,
   action_code,p_request_key
 FROM revoked;
 GET DIAGNOSTICS v_count = ROW_COUNT;
 RETURN v_count;
END;
$qa_revoke$;

CREATE FUNCTION t2_p06_qa.qa_can_execute(
 p_profile uuid,p_action text,p_load uuid
) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path=pg_catalog
AS $qa_check$
 SELECT EXISTS (
  SELECT 1
  FROM t2_p06_qa.action_grants g
  JOIN t2_p06_qa.loads l ON l.id=g.load_id
  JOIN t2_p06_qa.principals p ON p.id=g.subject_id
  JOIN t2_p06_qa.assignments a
    ON a.profile_id=p.id AND a.fleet_unit=l.fleet_unit AND a.is_active
  WHERE g.subject_id=p_profile AND g.action_code=p_action AND g.load_id=p_load
    AND p.is_active AND p.app_role='driver' AND p.duty_code='CHOFER'
    AND g.revoked_at IS NULL
    AND g.granted_at<=clock_timestamp()
    AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp())
 )
$qa_check$;

ALTER TABLE t2_p06_qa.principals ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_p06_qa.principals FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_p06_qa.assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_p06_qa.assignments FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_p06_qa.loads ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_p06_qa.loads FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_p06_qa.action_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_p06_qa.action_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_p06_qa.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_p06_qa.audit_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA t2_p06_qa
 FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA t2_p06_qa
 FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA t2_p06_qa
 FROM PUBLIC, anon, authenticated, service_role;
COMMIT;
