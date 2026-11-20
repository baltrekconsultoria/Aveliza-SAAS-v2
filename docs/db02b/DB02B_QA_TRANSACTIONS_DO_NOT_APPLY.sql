-- DB-02-B QA ONLY. NOT A MIGRATION. NEVER EXECUTE IN CLIENT SUPABASE.
-- Depends on the DB-02-A structure in disposable PostgreSQL 17 with dummy master data.
-- The fusible makes this source deliberately non-applicable as-is.
BEGIN;
DO $db02b_no_execute$
BEGIN
  RAISE EXCEPTION 'DB02B QA ONLY: forbidden to apply to client Supabase';
END;
$db02b_no_execute$;

CREATE SCHEMA t2_qa;
REVOKE ALL ON SCHEMA t2_qa FROM PUBLIC, anon, authenticated;

-- QA opening fixture is NOT an accounting or stock ledger for production.
CREATE TABLE t2_qa.opening_positions (
  location_id uuid NOT NULL REFERENCES t2.locations(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity_unit text NOT NULL CHECK (length(btrim(quantity_unit)) BETWEEN 1 AND 32),
  quantity numeric(18,3) NOT NULL CHECK (quantity >= 0),
  PRIMARY KEY (location_id, product_id, quantity_unit)
);
CREATE TABLE t2_qa.current_positions (
  location_id uuid NOT NULL REFERENCES t2.locations(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  quantity_unit text NOT NULL CHECK (length(btrim(quantity_unit)) BETWEEN 1 AND 32),
  quantity numeric(18,3) NOT NULL CHECK (quantity >= 0),
  PRIMARY KEY (location_id, product_id, quantity_unit)
);

-- Atomically (in one database transaction):
-- * identify request idempotently, *check physical RETURNED event,
-- *enforce SINGLE remainder destination (FIXED or new load),
-- *record one movement + line, *debit source and credit target.
-- Stock grain (product+unit) is an explicit QA simplification, not approved
-- production granularity (condition, lot, birds/kg etc are still undecided).
-- NO GRANTS or operational RLS. Only disposable postgres superuser invokes it.
CREATE FUNCTION t2_qa.transfer_remainder(
  p_request_key uuid,
  p_source_load_id uuid,
  p_target_location_id uuid,
  p_product_id uuid,
  p_qty numeric,
  p_unit text,
  p_actor uuid
) RETURNS uuid
LANGUAGE plpgsql SECURITY INVOKER
SET search_path = pg_catalog
AS $transfer$
DECLARE
  v_source_loc uuid;
  v_source_fleet uuid;
  v_target_kind text;
  v_target_load uuid;
  v_target_previous uuid;
  v_target_fleet uuid;
  v_request_id uuid;
  v_request_hash text;
  v_existing_hash text;
  v_movement_id uuid;
  v_available numeric(18,3);
  v_payload text;
BEGIN
  IF p_request_key IS NULL OR p_source_load_id IS NULL
     OR p_target_location_id IS NULL OR p_product_id IS NULL
     OR p_actor IS NULL OR p_qty IS NULL OR p_unit IS NULL
     OR p_qty <= 0 OR p_qty > 999999999999999.999
     OR p_qty <> round(p_qty,3)
     OR length(btrim(p_unit)) NOT BETWEEN 1 AND 32
     OR btrim(p_unit) <> p_unit THEN
    RAISE EXCEPTION 'Invalid QA transfer input' USING ERRCODE = '22023';
  END IF;

  v_payload := concat_ws('|',
    p_source_load_id::text, p_target_location_id::text,
    p_product_id::text, p_qty::numeric(18,3)::text, p_unit, p_actor::text);
  v_request_hash := encode(sha256(convert_to(v_payload, 'UTF8')), 'hex');

  -- Serialize concurrent requests sharing same idempotency key.
  PERFORM pg_advisory_xact_lock(hashtextextended('DB02B-QA-REQUEST:' || p_request_key::text, 0));
  SELECT r.id, r.canonical_sha256 INTO v_request_id, v_existing_hash
  FROM t2.operation_requests r WHERE r.request_key = p_request_key FOR UPDATE;

  IF FOUND THEN
    IF v_existing_hash <> v_request_hash THEN
      RAISE EXCEPTION 'QA idempotency key reused with different payload'
        USING ERRCODE = '22023';
    END IF;
    SELECT m.id INTO v_movement_id
    FROM t2.movements m WHERE m.operation_request_id = v_request_id;
    IF v_movement_id IS NULL THEN
      RAISE EXCEPTION 'QA idempotency record missing movement';
    END IF;
    RETURN v_movement_id; -- replay, absolutely no second debit/credit
  END IF;

  -- One load row lock serializes different request keys for the same source:
  -- prevents negative balance AND split remainder to two destinations.
  SELECT l.fleet_unit_id, loc.id INTO v_source_fleet, v_source_loc
  FROM t2.loads l
  JOIN t2.locations loc ON loc.load_id = l.id AND loc.kind = 'MOBILE_LOAD'
  WHERE l.id = p_source_load_id
  FOR UPDATE OF l;
  IF NOT FOUND OR v_source_fleet IS NULL THEN
    RAISE EXCEPTION 'QA source load/fleet/location not found';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM t2.load_events e
     WHERE e.load_id = p_source_load_id AND e.event_kind = 'RETURNED'
  ) THEN
    RAISE EXCEPTION 'QA source load not returned';
  END IF;
  IF EXISTS (
    SELECT 1 FROM t2.empty_certifications e
     WHERE e.load_id = p_source_load_id
  ) THEN
    RAISE EXCEPTION 'QA source already certified empty';
  END IF;

  SELECT loc.kind, loc.load_id INTO v_target_kind, v_target_load
  FROM t2.locations loc WHERE loc.id = p_target_location_id;
  IF NOT FOUND OR p_target_location_id = v_source_loc THEN
    RAISE EXCEPTION 'QA target invalid or same as source';
  END IF;
  IF v_target_kind = 'MOBILE_LOAD' THEN
    SELECT l.previous_load_id, l.fleet_unit_id
      INTO v_target_previous, v_target_fleet
    FROM t2.loads l WHERE l.id = v_target_load;
    IF v_target_previous IS DISTINCT FROM p_source_load_id
       OR v_target_fleet IS DISTINCT FROM v_source_fleet THEN
      RAISE EXCEPTION 'QA direct target not next load on same fleet';
    END IF;
    IF EXISTS (SELECT 1 FROM t2.departure_approvals a WHERE a.load_id = v_target_load) THEN
      RAISE EXCEPTION 'QA next departure already approved';
    END IF;
  ELSIF v_target_kind <> 'FIXED' THEN
    RAISE EXCEPTION 'QA remainder destination must be FIXED or next MOBILE_LOAD';
  END IF;

  IF EXISTS (
    SELECT 1 FROM t2.movements m
    WHERE m.source_location_id = v_source_loc
      AND m.movement_kind = 'QA_REMAINDER'
      AND m.target_location_id <> p_target_location_id
  ) THEN
    RAISE EXCEPTION 'QA remainder already assigned to another destination';
  END IF;

  SELECT c.quantity INTO v_available
  FROM t2_qa.current_positions c
  WHERE c.location_id = v_source_loc
    AND c.product_id = p_product_id AND c.quantity_unit = p_unit
  FOR UPDATE;
  IF NOT FOUND OR v_available < p_qty THEN
    RAISE EXCEPTION 'QA insufficient available quantity';
  END IF;

  INSERT INTO t2.operation_requests
    (request_key, request_kind, canonical_sha256, requested_by)
  VALUES (p_request_key, 'QA_REMAINDER', v_request_hash, p_actor)
  RETURNING id INTO v_request_id;

  INSERT INTO t2.movements
    (operation_request_id, source_location_id, target_location_id,
     movement_kind, happened_at, recorded_by)
  VALUES (v_request_id, v_source_loc, p_target_location_id,
          'QA_REMAINDER', clock_timestamp(), p_actor)
  RETURNING id INTO v_movement_id;

  INSERT INTO t2.movement_lines
    (movement_id, line_no, product_id, quantity, quantity_unit)
  VALUES (v_movement_id, 1, p_product_id, p_qty, p_unit);

  UPDATE t2_qa.current_positions
     SET quantity = quantity - p_qty
   WHERE location_id = v_source_loc AND product_id = p_product_id
     AND quantity_unit = p_unit;

  INSERT INTO t2_qa.current_positions
    (location_id, product_id, quantity_unit, quantity)
  VALUES (p_target_location_id, p_product_id, p_unit, p_qty)
  ON CONFLICT (location_id, product_id, quantity_unit)
  DO UPDATE SET quantity = t2_qa.current_positions.quantity + EXCLUDED.quantity;

  RETURN v_movement_id;
END;
$transfer$;

-- Reconciliation reconstructs expected balance from OPENING fixtures
-- plus CONFIRMED QA_REMAINDER movements. A mismatch returns a row.
-- It deliberately does NOT invent a kg conversion or commercial ledger.
CREATE FUNCTION t2_qa.reconciliation_differences()
RETURNS TABLE(
  location_id uuid, product_id uuid, quantity_unit text,
  expected_quantity numeric, actual_quantity numeric
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $reconcile$
  WITH postings AS (
    SELECT m.source_location_id AS location_id,
           line.product_id, line.quantity_unit, -line.quantity AS delta
    FROM t2.movements m
    JOIN t2.movement_lines line ON line.movement_id = m.id
    WHERE m.movement_kind = 'QA_REMAINDER'
    UNION ALL
    SELECT m.target_location_id AS location_id,
           line.product_id, line.quantity_unit, line.quantity AS delta
    FROM t2.movements m
    JOIN t2.movement_lines line ON line.movement_id = m.id
    WHERE m.movement_kind = 'QA_REMAINDER'
  ),
  expected AS (
    SELECT v.location_id, v.product_id, v.quantity_unit,
           sum(v.delta) AS qty
    FROM (
      SELECT o.location_id,o.product_id,o.quantity_unit,o.quantity AS delta
      FROM t2_qa.opening_positions o
      UNION ALL
      SELECT p.location_id,p.product_id,p.quantity_unit,p.delta
      FROM postings p
    ) v
    GROUP BY v.location_id,v.product_id,v.quantity_unit
  ),
  keys AS (
    SELECT e.location_id,e.product_id,e.quantity_unit FROM expected e
    UNION
    SELECT c.location_id,c.product_id,c.quantity_unit FROM t2_qa.current_positions c
  )
  SELECT k.location_id,k.product_id,k.quantity_unit,
         coalesce(e.qty,0)::numeric AS expected_quantity,
         coalesce(c.quantity,0)::numeric AS actual_quantity
  FROM keys k
  LEFT JOIN expected e USING(location_id,product_id,quantity_unit)
  LEFT JOIN t2_qa.current_positions c USING(location_id,product_id,quantity_unit)
  WHERE coalesce(e.qty,0) <> coalesce(c.quantity,0)
$reconcile$;

-- Read-only diagnostic: eligibility evidence, NOT departure authorization.
-- Auxiliary identity, roles, and stock grain still require client approval.
CREATE FUNCTION t2_qa.second_departure_evidence_ready(
  p_previous_load uuid, p_next_load uuid
) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = pg_catalog AS $ready$
  SELECT EXISTS (
    SELECT 1 FROM t2.loads prior
    JOIN t2.loads next
      ON next.previous_load_id = prior.id AND next.id = p_next_load
    JOIN t2.locations source_loc
      ON source_loc.kind = 'MOBILE_LOAD' AND source_loc.load_id = prior.id
    WHERE prior.id = p_previous_load
      AND prior.id <> next.id
      AND prior.fleet_unit_id IS NOT NULL
      AND prior.fleet_unit_id = next.fleet_unit_id
      AND EXISTS (
        SELECT 1 FROM t2.load_events e
        WHERE e.load_id = prior.id AND e.event_kind = 'RETURNED'
      )
      AND EXISTS (
        SELECT 1 FROM t2.empty_certifications c WHERE c.load_id = prior.id
      )
      AND NOT EXISTS (
        SELECT 1 FROM t2_qa.current_positions p
        WHERE p.location_id = source_loc.id AND p.quantity <> 0
      )
      AND NOT EXISTS (
        SELECT 1 FROM t2_qa.reconciliation_differences()
      )
      AND (
        SELECT count(DISTINCT m.target_location_id)
        FROM t2.movements m
        WHERE m.source_location_id = source_loc.id
          AND m.movement_kind = 'QA_REMAINDER'
      ) <= 1
      AND NOT EXISTS (
        SELECT 1 FROM t2.movements m
        JOIN t2.locations target ON target.id = m.target_location_id
        WHERE m.source_location_id = source_loc.id
          AND m.movement_kind = 'QA_REMAINDER'
          AND NOT (
            target.kind = 'FIXED'
            OR (target.kind = 'MOBILE_LOAD' AND target.load_id = next.id)
          )
      )
  )
$ready$;

-- QA tables/functions remain inaccessible to anon/authenticated.
ALTER TABLE t2_qa.opening_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.opening_positions FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.current_positions ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.current_positions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA t2_qa FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA t2_qa FROM PUBLIC, anon, authenticated;
-- No GRANT, no policy, no SECURITY DEFINER, no real user accounts.
ROLLBACK;
