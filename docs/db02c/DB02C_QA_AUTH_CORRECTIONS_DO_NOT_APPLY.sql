-- DB-02-C: GUARDED QA-ONLY authorization/correction prototype.
-- NOT A MIGRATION. NEVER RUN ON ANY CUSTOMER OR PRODUCTION SUPABASE DATABASE.
-- Depends on DB-02-A and DB-02-B disposable PostgreSQL schemas.
-- Actor UUIDs are deliberately MOCK claims, not verified Supabase principals.
BEGIN;
DO $db02c_no_execute$
BEGIN
  RAISE EXCEPTION 'DB02C QA only. Refuse all customer Supabase execution.';
END;
$db02c_no_execute$;

-- Mock role/capability fixture; not a new app_role value or real authorization store.
-- A mock application can call the functions only as database owner in disposable CI.
CREATE TABLE t2_qa.mock_actors (
  actor_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE RESTRICT,
  existing_app_role text NOT NULL
    CHECK (existing_app_role IN ('administrator','buyer','t1_programmer','driver','qa_viewer')),
  active boolean NOT NULL DEFAULT true
);
CREATE TABLE t2_qa.mock_action_permissions (
  actor_id uuid NOT NULL REFERENCES t2_qa.mock_actors(actor_id) ON DELETE RESTRICT,
  load_id uuid NOT NULL REFERENCES t2.loads(id) ON DELETE RESTRICT,
  action text NOT NULL
    CHECK (action IN ('TRANSFER_RECORD', 'CORRECTION_REQUEST',
                     'CORRECTION_APPROVE', 'DEPARTURE_APPROVE')),
  PRIMARY KEY (actor_id, load_id, action)
);

-- The original physical movement stays immutable.
-- An approved compensation is a ledger adjustment in QA, not a new physical movement.
CREATE TABLE t2_qa.correction_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key uuid NOT NULL UNIQUE,
  original_movement_id uuid NOT NULL UNIQUE
    REFERENCES t2.movements(id) ON DELETE RESTRICT,
  requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 8 AND 500),
  requested_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE t2_qa.correction_applications (
  correction_request_id uuid PRIMARY KEY
    REFERENCES t2_qa.correction_requests(id) ON DELETE RESTRICT,
  approved_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  approved_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE FUNCTION t2_qa.mock_can(
  p_actor uuid, p_load uuid, p_action text
) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER
SET search_path = pg_catalog
AS $mock_can$
  SELECT EXISTS (
    SELECT 1 FROM t2_qa.mock_actors a
    JOIN t2_qa.mock_action_permissions p ON p.actor_id = a.actor_id
    WHERE a.actor_id = p_actor AND a.active IS TRUE
      AND p.load_id = p_load AND p.action = p_action
  )
$mock_can$;

-- A wrapper for QA authorization behavior ONLY; DB02B's underlying function
-- remains privileged and MUST NOT be exposed in actual Supabase.
CREATE FUNCTION t2_qa.mock_authorized_transfer(
  p_request_key uuid,
  p_source_load_id uuid,
  p_target_location_id uuid,
  p_product_id uuid,
  p_qty numeric,
  p_unit text,
  p_actor uuid
) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path = pg_catalog
AS $transfer_gate$
BEGIN
  IF NOT t2_qa.mock_can(p_actor,p_source_load_id,'TRANSFER_RECORD') THEN
    RAISE EXCEPTION 'QA permission denied: transfer' USING ERRCODE = '42501';
  END IF;
  RETURN t2_qa.transfer_remainder(
    p_request_key,p_source_load_id,p_target_location_id,
    p_product_id,p_qty,p_unit,p_actor);
END;
$transfer_gate$;

CREATE FUNCTION t2_qa.mock_request_correction(
  p_request_key uuid, p_original_movement_id uuid, p_actor uuid, p_reason text
) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path = pg_catalog
AS $request_correction$
DECLARE
  v_source_load uuid;
  v_existing t2_qa.correction_requests%ROWTYPE;
  v_id uuid;
BEGIN
  IF p_request_key IS NULL OR p_original_movement_id IS NULL
      OR p_actor IS NULL OR p_reason IS NULL
      OR length(btrim(p_reason)) NOT BETWEEN 8 AND 500 THEN
    RAISE EXCEPTION 'QA invalid correction request' USING ERRCODE='22023';
  END IF;
  SELECT loc.load_id INTO v_source_load
  FROM t2.movements m JOIN t2.locations loc ON loc.id=m.source_location_id
  WHERE m.id=p_original_movement_id AND loc.kind='MOBILE_LOAD'
    AND m.movement_kind='QA_REMAINDER';
  IF NOT FOUND OR NOT t2_qa.mock_can(p_actor,v_source_load,'CORRECTION_REQUEST') THEN
    RAISE EXCEPTION 'QA permission denied: correction request' USING ERRCODE='42501';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('DB02C-REQ:'||p_request_key::text,0));
  SELECT * INTO v_existing
  FROM t2_qa.correction_requests WHERE request_key=p_request_key FOR UPDATE;
  IF FOUND THEN
    IF v_existing.original_movement_id IS DISTINCT FROM p_original_movement_id
      OR v_existing.requested_by IS DISTINCT FROM p_actor
      OR v_existing.reason IS DISTINCT FROM btrim(p_reason) THEN
      RAISE EXCEPTION 'QA correction request key reused with different payload'
        USING ERRCODE='22023';
    END IF;
    RETURN v_existing.id;
  END IF;
  INSERT INTO t2_qa.correction_requests
    (request_key,original_movement_id,requested_by,reason)
  VALUES (p_request_key,p_original_movement_id,p_actor,btrim(p_reason))
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$request_correction$;

-- A conservative complete-only undo of one direct quantities-only QA movement.
-- Rejects after physical empty certification, departure, or downstream spending.
-- No correction of real weighing, partial returns, or province orders.
CREATE FUNCTION t2_qa.mock_approve_correction(
  p_correction_request_id uuid, p_actor uuid
) RETURNS boolean
LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path = pg_catalog
AS $approve_correction$
DECLARE
  v_req t2_qa.correction_requests%ROWTYPE;
  v_source_loc uuid;
  v_target_loc uuid;
  v_source_load uuid;
  v_target_load uuid;
  v_target_kind text;
  v_product uuid;
  v_unit text;
  v_qty numeric(18,3);
  v_line_count integer;
  v_available numeric(18,3);
BEGIN
  SELECT * INTO v_req FROM t2_qa.correction_requests
  WHERE id=p_correction_request_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'QA correction request does not exist';
  END IF;
  SELECT m.source_location_id,m.target_location_id,
         sl.load_id,tl.load_id,tl.kind
    INTO v_source_loc,v_target_loc,v_source_load,v_target_load,v_target_kind
  FROM t2.movements m
  JOIN t2.locations sl ON sl.id=m.source_location_id AND sl.kind='MOBILE_LOAD'
  JOIN t2.locations tl ON tl.id=m.target_location_id
  WHERE m.id=v_req.original_movement_id AND m.movement_kind='QA_REMAINDER';
  IF NOT FOUND OR v_target_kind <> 'MOBILE_LOAD' THEN
    RAISE EXCEPTION 'QA correction only allowed for direct T2-to-T2 quantity movement';
  END IF;
  IF NOT t2_qa.mock_can(p_actor,v_source_load,'CORRECTION_APPROVE')
    OR p_actor=v_req.requested_by THEN
    RAISE EXCEPTION 'QA permission denied or self-approval of correction'
      USING ERRCODE='42501';
  END IF;

  -- Serialize against DB02B transfers on same source, destination and the
  -- next-load departure approval (conservative QA only).
  PERFORM 1 FROM t2.loads WHERE id IN (v_source_load,v_target_load)
    ORDER BY id FOR UPDATE;
  IF EXISTS (SELECT 1 FROM t2_qa.correction_applications
      WHERE correction_request_id=v_req.id) THEN
    RETURN false; -- stable no-op on repeated approval
  END IF;

  IF EXISTS (SELECT 1 FROM t2.empty_certifications WHERE load_id=v_source_load)
    OR EXISTS (SELECT 1 FROM t2.departure_approvals
              WHERE load_id=v_target_load OR previous_load_id=v_source_load)
    OR EXISTS (SELECT 1 FROM t2.movements
              WHERE source_location_id=v_target_loc) THEN
    RAISE EXCEPTION 'QA correction blocked: certified, departed, or downstream consumed';
  END IF;

  SELECT count(*) INTO v_line_count FROM t2.movement_lines
    WHERE movement_id=v_req.original_movement_id;
  IF v_line_count <> 1 THEN
    RAISE EXCEPTION 'QA correction supports exactly one movement line';
  END IF;
  SELECT product_id,quantity_unit,quantity INTO v_product,v_unit,v_qty
  FROM t2.movement_lines WHERE movement_id=v_req.original_movement_id;
  IF v_product IS NULL THEN
    RAISE EXCEPTION 'QA correction requires product id';
  END IF;
  SELECT quantity INTO v_available
  FROM t2_qa.current_positions
  WHERE location_id=v_target_loc AND product_id=v_product AND quantity_unit=v_unit
  FOR UPDATE;
  IF NOT FOUND OR v_available < v_qty THEN
    RAISE EXCEPTION 'QA correction blocked: target has insufficient remainder';
  END IF;
  INSERT INTO t2_qa.correction_applications (correction_request_id,approved_by)
  VALUES (v_req.id,p_actor);

  UPDATE t2_qa.current_positions
  SET quantity=quantity-v_qty
  WHERE location_id=v_target_loc AND product_id=v_product AND quantity_unit=v_unit;
  INSERT INTO t2_qa.current_positions
    (location_id,product_id,quantity_unit,quantity)
  VALUES (v_source_loc,v_product,v_unit,v_qty)
  ON CONFLICT (location_id,product_id,quantity_unit)
  DO UPDATE SET quantity=t2_qa.current_positions.quantity+EXCLUDED.quantity;

  RETURN true;
END;
$approve_correction$;

-- QA reconcilier includes *non-physical* approved compensation postings.
-- The original DB02B reconcilier does not know corrections; do not claim it
-- remains valid for corrected movements.
CREATE FUNCTION t2_qa.reconciliation_differences_c()
RETURNS TABLE (
  location_id uuid, product_id uuid, quantity_unit text,
  expected_quantity numeric, actual_quantity numeric
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog
AS $recon_c$
 WITH postings AS (
   SELECT m.source_location_id location_id,ln.product_id,ln.quantity_unit,
          -ln.quantity delta
   FROM t2.movements m JOIN t2.movement_lines ln ON ln.movement_id=m.id
   WHERE m.movement_kind='QA_REMAINDER'
   UNION ALL
   SELECT m.target_location_id,ln.product_id,ln.quantity_unit,ln.quantity
   FROM t2.movements m JOIN t2.movement_lines ln ON ln.movement_id=m.id
   WHERE m.movement_kind='QA_REMAINDER'
   UNION ALL
   SELECT m.source_location_id,ln.product_id,ln.quantity_unit,ln.quantity
   FROM t2_qa.correction_applications a
     JOIN t2_qa.correction_requests r ON r.id=a.correction_request_id
     JOIN t2.movements m ON m.id=r.original_movement_id
     JOIN t2.movement_lines ln ON ln.movement_id=m.id
   UNION ALL
   SELECT m.target_location_id,ln.product_id,ln.quantity_unit,-ln.quantity
   FROM t2_qa.correction_applications a
     JOIN t2_qa.correction_requests r ON r.id=a.correction_request_id
     JOIN t2.movements m ON m.id=r.original_movement_id
     JOIN t2.movement_lines ln ON ln.movement_id=m.id
 ), expected AS (
   SELECT location_id,product_id,quantity_unit,sum(delta) qty
   FROM (
      SELECT location_id,product_id,quantity_unit,quantity delta
      FROM t2_qa.opening_positions
      UNION ALL
      SELECT location_id,product_id,quantity_unit,delta FROM postings
   ) x GROUP BY location_id,product_id,quantity_unit
 ), keys AS (
   SELECT location_id,product_id,quantity_unit FROM expected
   UNION
   SELECT location_id,product_id,quantity_unit FROM t2_qa.current_positions
 )
 SELECT k.location_id,k.product_id,k.quantity_unit,
   coalesce(e.qty,0)::numeric,coalesce(p.quantity,0)::numeric
 FROM keys k
 LEFT JOIN expected e USING(location_id,product_id,quantity_unit)
 LEFT JOIN t2_qa.current_positions p USING(location_id,product_id,quantity_unit)
 WHERE coalesce(e.qty,0) <> coalesce(p.quantity,0)
$recon_c$;

-- An approval is simulated by explicit ACTOR+LOAD permission fixture.
-- The user is NOT authorized merely because its existing role is administrator.
-- Supabase Auth identity, permission provenance and actor validation are PENDING.
CREATE FUNCTION t2_qa.mock_approve_departure(
 p_prior_load uuid,p_next_load uuid,p_actor uuid
) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=pg_catalog
AS $departure_gate$
DECLARE
 v_previous uuid;
 v_existing_id uuid;
 v_existing_actor uuid;
 v_approval uuid;
BEGIN
 IF NOT t2_qa.mock_can(p_actor,p_next_load,'DEPARTURE_APPROVE') THEN
   RAISE EXCEPTION 'QA permission denied: departure' USING ERRCODE='42501';
 END IF;
 -- Serialize both approvals and transfers that lock this load.
 SELECT previous_load_id INTO v_previous
 FROM t2.loads WHERE id=p_next_load FOR UPDATE;
 IF NOT FOUND OR v_previous IS DISTINCT FROM p_prior_load THEN
   RAISE EXCEPTION 'QA previous load mismatch';
 END IF;
 IF NOT t2_qa.second_departure_evidence_ready(p_prior_load,p_next_load)
   OR EXISTS (SELECT 1 FROM t2_qa.reconciliation_differences_c()) THEN
   RAISE EXCEPTION 'QA second departure evidence not ready';
 END IF;
 SELECT id,approved_by INTO v_existing_id,v_existing_actor
 FROM t2.departure_approvals WHERE load_id=p_next_load
 ORDER BY approved_at,id LIMIT 1;
 IF FOUND THEN
   IF v_existing_actor <> p_actor THEN
     RAISE EXCEPTION 'QA departure already approved by different actor';
   END IF;
   RETURN v_existing_id;
 END IF;
 INSERT INTO t2.departure_approvals
  (load_id,previous_load_id,approved_by,approved_at)
 VALUES(p_next_load,p_prior_load,p_actor,clock_timestamp())
 RETURNING id INTO v_approval;
 RETURN v_approval;
END;
$departure_gate$;

ALTER TABLE t2_qa.mock_actors ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.mock_actors FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.mock_action_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.mock_action_permissions FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.correction_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.correction_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.correction_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.correction_applications FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA t2_qa FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA t2_qa FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA t2_qa FROM PUBLIC, anon, authenticated;
-- No GRANT, no SECURITY DEFINER, no CREATE POLICY, no Supabase extension.
ROLLBACK;
