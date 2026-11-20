-- DB-02-E / QA ONLY / DO NOT APPLY TO SUPABASE.
-- Two independent stock magnitudes per product: JABAS and AVES (both integer).
-- This is a deliberately separate QA projection, NOT an operational migration.
BEGIN;
DO $db02e_no_execute$
BEGIN
  RAISE EXCEPTION 'DB02E DO NOT APPLY: isolated PG17 disposable QA only.';
END;
$db02e_no_execute$;

CREATE TABLE t2_qa.dual_opening (
  location_id uuid NOT NULL REFERENCES t2.locations(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  condition_code text NOT NULL CHECK (length(btrim(condition_code)) BETWEEN 1 AND 64),
  provenance_code text NOT NULL CHECK (length(btrim(provenance_code)) BETWEEN 1 AND 80),
  crates bigint NOT NULL CHECK (crates >= 0),
  birds bigint NOT NULL CHECK (birds >= 0),
  PRIMARY KEY (location_id,product_id,condition_code,provenance_code)
);
CREATE TABLE t2_qa.dual_current (
  location_id uuid NOT NULL REFERENCES t2.locations(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  condition_code text NOT NULL CHECK (length(btrim(condition_code)) BETWEEN 1 AND 64),
  provenance_code text NOT NULL CHECK (length(btrim(provenance_code)) BETWEEN 1 AND 80),
  crates bigint NOT NULL CHECK (crates >= 0),
  birds bigint NOT NULL CHECK (birds >= 0),
  PRIMARY KEY (location_id,product_id,condition_code,provenance_code)
);
CREATE TABLE t2_qa.dual_transfers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key uuid NOT NULL UNIQUE,
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  source_load_id uuid NOT NULL REFERENCES t2.loads(id) ON DELETE RESTRICT,
  source_location_id uuid NOT NULL REFERENCES t2.locations(id) ON DELETE RESTRICT,
  target_load_id uuid NOT NULL REFERENCES t2.loads(id) ON DELETE RESTRICT,
  target_location_id uuid NOT NULL REFERENCES t2.locations(id) ON DELETE RESTRICT,
  product_id uuid NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  condition_code text NOT NULL,
  provenance_code text NOT NULL,
  crates bigint NOT NULL CHECK (crates >= 0),
  birds bigint NOT NULL CHECK (birds >= 0),
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (crates > 0 OR birds > 0),
  CHECK (source_location_id <> target_location_id),
  CHECK (source_load_id <> target_load_id)
);
CREATE INDEX dual_transfers_from_idx
  ON t2_qa.dual_transfers(source_load_id, occurred_at);

-- This is a *separate* transfer projection to validate BOTH magnitudes.
-- It does not insert into t2.movements, issue weighed readings, or modify
-- DB02B/C data. For production the ledgers must be unified and peer reviewed.
CREATE FUNCTION t2_qa.dual_transfer(
  p_request_key uuid, p_source_load uuid, p_target_location uuid,
  p_product uuid, p_condition text, p_provenance text,
  p_crates bigint, p_birds bigint, p_actor uuid
) RETURNS uuid
LANGUAGE plpgsql VOLATILE SECURITY INVOKER
SET search_path = pg_catalog
AS $dual_transfer$
DECLARE
  v_source_location uuid;
  v_source_fleet uuid;
  v_target_load uuid;
  v_target_previous uuid;
  v_target_fleet uuid;
  v_payload_hash text;
  v_existing_hash text;
  v_existing_id uuid;
  v_balance_crates bigint;
  v_balance_birds bigint;
  v_result uuid;
BEGIN
  IF p_request_key IS NULL OR p_source_load IS NULL
      OR p_target_location IS NULL OR p_product IS NULL OR p_actor IS NULL
      OR p_condition IS NULL OR p_provenance IS NULL
      OR length(btrim(p_condition)) NOT BETWEEN 1 AND 64
      OR length(btrim(p_provenance)) NOT BETWEEN 1 AND 80
      OR p_condition <> btrim(p_condition)
      OR p_provenance <> btrim(p_provenance)
      OR p_crates IS NULL OR p_birds IS NULL
      OR p_crates < 0 OR p_birds < 0
      OR (p_crates = 0 AND p_birds = 0) THEN
    RAISE EXCEPTION 'QA dual transfer input invalid' USING ERRCODE='22023';
  END IF;

  v_payload_hash := encode(sha256(convert_to(
    jsonb_build_object(
      'source_load',p_source_load,'target_location',p_target_location,
      'product',p_product,'condition',p_condition,'provenance',p_provenance,
      'crates',p_crates,'birds',p_birds,'actor',p_actor)::text, 'UTF8')), 'hex');

  PERFORM pg_advisory_xact_lock(
    hashtextextended('DB02E-REQUEST:'||p_request_key::text,0));

  SELECT t.id,t.payload_sha256 INTO v_existing_id,v_existing_hash
  FROM t2_qa.dual_transfers t WHERE t.request_key=p_request_key FOR UPDATE;
  IF FOUND THEN
    IF v_existing_hash <> v_payload_hash THEN
      RAISE EXCEPTION 'QA idempotency mismatch' USING ERRCODE='22023';
    END IF;
    RETURN v_existing_id;
  END IF;

  -- Different request IDs on same source are serialized by the LOAD lock.
  SELECT l.fleet_unit_id,loc.id INTO v_source_fleet,v_source_location
  FROM t2.loads l JOIN t2.locations loc
    ON loc.load_id=l.id AND loc.kind='MOBILE_LOAD'
  WHERE l.id=p_source_load FOR UPDATE OF l;
  IF NOT FOUND OR v_source_fleet IS NULL THEN
    RAISE EXCEPTION 'QA source load not found';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM t2.load_events e
    WHERE e.load_id=p_source_load AND e.event_kind='RETURNED') THEN
    RAISE EXCEPTION 'QA source has not returned';
  END IF;
  IF EXISTS (SELECT 1 FROM t2.empty_certifications c
    WHERE c.load_id=p_source_load) THEN
    RAISE EXCEPTION 'QA already certified empty';
  END IF;

  SELECT loc.load_id INTO v_target_load
  FROM t2.locations loc
  WHERE loc.id=p_target_location AND loc.kind='MOBILE_LOAD';
  IF NOT FOUND OR v_target_load=p_source_load THEN
    RAISE EXCEPTION 'QA target must be a distinct mobile load';
  END IF;
  SELECT l.previous_load_id,l.fleet_unit_id
    INTO v_target_previous,v_target_fleet
  FROM t2.loads l WHERE l.id=v_target_load;
  IF v_target_previous IS DISTINCT FROM p_source_load
      OR v_target_fleet IS DISTINCT FROM v_source_fleet THEN
    RAISE EXCEPTION 'QA next load/vehicle linkage invalid';
  END IF;
  IF EXISTS (SELECT 1 FROM t2.departure_approvals a WHERE a.load_id=v_target_load) THEN
    RAISE EXCEPTION 'QA target already departure-approved';
  END IF;
  IF EXISTS (SELECT 1 FROM t2_qa.dual_transfers t
    WHERE t.source_load_id=p_source_load
      AND t.target_location_id <> p_target_location) THEN
    RAISE EXCEPTION 'QA remainder must have a single destination';
  END IF;

  SELECT c.crates,c.birds INTO v_balance_crates,v_balance_birds
  FROM t2_qa.dual_current c
  WHERE c.location_id=v_source_location
    AND c.product_id=p_product
    AND c.condition_code=p_condition
    AND c.provenance_code=p_provenance
  FOR UPDATE;
  IF NOT FOUND OR v_balance_crates < p_crates OR v_balance_birds < p_birds THEN
    RAISE EXCEPTION 'QA insufficient crates or birds';
  END IF;

  INSERT INTO t2_qa.dual_transfers
    (request_key,payload_sha256,source_load_id,source_location_id,
    target_load_id,target_location_id,product_id,condition_code,
    provenance_code,crates,birds,actor_id)
  VALUES (p_request_key,v_payload_hash,p_source_load,v_source_location,
    v_target_load,p_target_location,p_product,p_condition,p_provenance,
    p_crates,p_birds,p_actor)
  RETURNING id INTO v_result;

  UPDATE t2_qa.dual_current SET
    crates=crates-p_crates,birds=birds-p_birds
  WHERE location_id=v_source_location AND product_id=p_product
    AND condition_code=p_condition AND provenance_code=p_provenance;

  INSERT INTO t2_qa.dual_current
    (location_id,product_id,condition_code,provenance_code,crates,birds)
  VALUES (p_target_location,p_product,p_condition,p_provenance,
          p_crates,p_birds)
  ON CONFLICT (location_id,product_id,condition_code,provenance_code)
  DO UPDATE SET crates=t2_qa.dual_current.crates+EXCLUDED.crates,
                birds=t2_qa.dual_current.birds+EXCLUDED.birds;

  RETURN v_result;
END;
$dual_transfer$;

CREATE FUNCTION t2_qa.dual_reconciliation_differences()
RETURNS TABLE(
  location_id uuid,product_id uuid,condition_code text,provenance_code text,
  expected_crates numeric,actual_crates numeric,
  expected_birds numeric,actual_birds numeric
)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog
AS $dual_reconcile$
 WITH postings AS (
   SELECT t.source_location_id AS location_id,t.product_id,t.condition_code,
          t.provenance_code,-t.crates::numeric AS crates,-t.birds::numeric AS birds
   FROM t2_qa.dual_transfers t
   UNION ALL
   SELECT t.target_location_id,t.product_id,t.condition_code,
          t.provenance_code,t.crates::numeric,t.birds::numeric
   FROM t2_qa.dual_transfers t
 ), expected AS (
   SELECT location_id,product_id,condition_code,provenance_code,
          sum(crates) AS crates,sum(birds) AS birds
   FROM (
     SELECT o.location_id,o.product_id,o.condition_code,o.provenance_code,
            o.crates::numeric,o.birds::numeric
     FROM t2_qa.dual_opening o
     UNION ALL
     SELECT p.location_id,p.product_id,p.condition_code,p.provenance_code,
            p.crates,p.birds FROM postings p
   ) x GROUP BY location_id,product_id,condition_code,provenance_code
 ), keys AS (
   SELECT e.location_id,e.product_id,e.condition_code,e.provenance_code
   FROM expected e
   UNION
   SELECT c.location_id,c.product_id,c.condition_code,c.provenance_code
   FROM t2_qa.dual_current c
 )
 SELECT k.location_id,k.product_id,k.condition_code,k.provenance_code,
        coalesce(e.crates,0),coalesce(c.crates,0)::numeric,
        coalesce(e.birds,0),coalesce(c.birds,0)::numeric
 FROM keys k
 LEFT JOIN expected e USING(location_id,product_id,condition_code,provenance_code)
 LEFT JOIN t2_qa.dual_current c
   USING(location_id,product_id,condition_code,provenance_code)
 WHERE coalesce(e.crates,0)<>coalesce(c.crates,0)
    OR coalesce(e.birds,0)<>coalesce(c.birds,0)
$dual_reconcile$;

-- Read-only QA diagnostic. It is NOT an approval for a new departure.
CREATE FUNCTION t2_qa.dual_origin_empty(p_load uuid)
RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path=pg_catalog
AS $dual_empty$
 SELECT EXISTS (
   SELECT 1 FROM t2.loads l
   JOIN t2.locations src ON src.load_id=l.id AND src.kind='MOBILE_LOAD'
   WHERE l.id=p_load
     AND EXISTS (SELECT 1 FROM t2.load_events e
       WHERE e.load_id=p_load AND e.event_kind='RETURNED')
     AND EXISTS (SELECT 1 FROM t2.empty_certifications c
       WHERE c.load_id=p_load)
     AND NOT EXISTS (SELECT 1 FROM t2_qa.dual_current x
       WHERE x.location_id=src.id AND (x.crates<>0 OR x.birds<>0))
     AND NOT EXISTS (SELECT 1 FROM t2_qa.dual_reconciliation_differences())
     AND (SELECT count(DISTINCT t.target_location_id)
         FROM t2_qa.dual_transfers t WHERE t.source_load_id=p_load)<=1
 )
$dual_empty$;

ALTER TABLE t2_qa.dual_opening ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.dual_opening FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.dual_current ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.dual_current FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.dual_transfers ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_qa.dual_transfers FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA t2_qa FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA t2_qa FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA t2_qa FROM PUBLIC, anon, authenticated;
-- No GRANT, no CREATE POLICY, no SECURITY DEFINER, no connected user accounts.
ROLLBACK;
