-- REVIEW ONLY. Do not apply to hosted Supabase. No live actor/session binding yet.
BEGIN;
CREATE SCHEMA t2_inventory_qa;
REVOKE ALL ON SCHEMA t2_inventory_qa FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE t2_inventory_qa.pilot_control (
 singleton boolean PRIMARY KEY CHECK(singleton), enabled boolean NOT NULL DEFAULT false,
 expires_at timestamptz NOT NULL
);
INSERT INTO t2_inventory_qa.pilot_control VALUES(true,false,clock_timestamp());
CREATE TABLE t2_inventory_qa.pilot_actors(id uuid PRIMARY KEY,active boolean NOT NULL DEFAULT false);
CREATE TABLE t2_inventory_qa.pilot_grants(actor_id uuid NOT NULL REFERENCES t2_inventory_qa.pilot_actors(id),
 operation text NOT NULL CHECK(operation IN ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART','RETURN_REQUEST','RETURN_ACCEPT')),
 expires_at timestamptz NOT NULL, PRIMARY KEY(actor_id,operation));
CREATE TABLE t2_inventory_qa.inventory_buckets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_id text NOT NULL CHECK (scope_id = 'SYNTHETIC_QA'),
  location_id text NOT NULL CHECK (length(btrim(location_id)) BETWEEN 1 AND 120),
  zone text NOT NULL CHECK (zone IN ('TEMPORAL','STOCK')),
  lot_ref text NOT NULL CHECK (length(btrim(lot_ref)) BETWEEN 1 AND 200),
  product_ref text NOT NULL CHECK (length(btrim(product_ref)) BETWEEN 1 AND 200),
  variant_ref text,
  size_ref text,
  sex text,
  condition_ref text,
  unit text NOT NULL CHECK (unit IN ('UND','JABAS','KG_MILLI')),
  physical_qty bigint NOT NULL DEFAULT 0 CHECK (physical_qty >= 0),
  reserved_qty bigint NOT NULL DEFAULT 0 CHECK (reserved_qty >= 0),
  version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
  CONSTRAINT inventory_bucket_reserved_le_physical CHECK (reserved_qty <= physical_qty)
);
CREATE INDEX inventory_buckets_lot_idx ON t2_inventory_qa.inventory_buckets(scope_id,lot_ref,product_ref);

CREATE TABLE t2_inventory_qa.inventory_demands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  external_order_id text NOT NULL CHECK (length(btrim(external_order_id)) BETWEEN 1 AND 240),
  external_line_id text NOT NULL CHECK (length(btrim(external_line_id)) BETWEEN 1 AND 240),
  product_ref text NOT NULL CHECK (length(btrim(product_ref)) BETWEEN 1 AND 200),
  variant_ref text,
  size_ref text,
  sex text,
  condition_ref text,
  unit text NOT NULL CHECK (unit IN ('UND','JABAS','KG_MILLI')),
  pending_qty bigint NOT NULL DEFAULT 0 CHECK (pending_qty >= 0),
  version bigint NOT NULL DEFAULT 0 CHECK (version >= 0),
  CONSTRAINT inventory_demand_external_line UNIQUE (external_order_id,external_line_id)
);

CREATE TABLE t2_inventory_qa.inventory_arrivals (
  arrival_ref text PRIMARY KEY CHECK (length(btrim(arrival_ref)) BETWEEN 1 AND 240),
  bucket_id uuid NOT NULL REFERENCES t2_inventory_qa.inventory_buckets(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  lot_ref text NOT NULL CHECK (length(btrim(lot_ref)) BETWEEN 1 AND 200),
  created_by uuid NOT NULL REFERENCES t2_inventory_qa.pilot_actors(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t2_inventory_qa.inventory_receipts (
  business_key text PRIMARY KEY CHECK (length(btrim(business_key)) BETWEEN 1 AND 240),
  arrival_ref text NOT NULL REFERENCES t2_inventory_qa.inventory_arrivals(arrival_ref) ON DELETE RESTRICT,
  bucket_id uuid NOT NULL REFERENCES t2_inventory_qa.inventory_buckets(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  quantity bigint NOT NULL CHECK (quantity > 0),
  received_by uuid NOT NULL REFERENCES t2_inventory_qa.pilot_actors(id) ON DELETE RESTRICT,
  request_key uuid NOT NULL UNIQUE,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t2_inventory_qa.inventory_reservations (
  id uuid PRIMARY KEY,
  status text NOT NULL DEFAULT 'RESERVED'
    CHECK (status IN ('RESERVED','RELEASED','AUTHORIZED','DEPARTED')),
  version bigint NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by uuid NOT NULL REFERENCES t2_inventory_qa.pilot_actors(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t2_inventory_qa.inventory_reservation_lines (
  reservation_id uuid NOT NULL REFERENCES t2_inventory_qa.inventory_reservations(id) ON DELETE RESTRICT,
  demand_id uuid NOT NULL REFERENCES t2_inventory_qa.inventory_demands(id) ON DELETE RESTRICT,
  bucket_id uuid NOT NULL REFERENCES t2_inventory_qa.inventory_buckets(id) ON DELETE RESTRICT,
  quantity bigint NOT NULL CHECK (quantity > 0),
  PRIMARY KEY(reservation_id,demand_id,bucket_id)
);
CREATE INDEX inventory_reservation_lines_bucket_idx
  ON t2_inventory_qa.inventory_reservation_lines(bucket_id);

CREATE TABLE t2_inventory_qa.inventory_returns (
  id uuid PRIMARY KEY,
  reservation_id uuid NOT NULL REFERENCES t2_inventory_qa.inventory_reservations(id) ON DELETE RESTRICT,
  demand_id uuid NOT NULL REFERENCES t2_inventory_qa.inventory_demands(id) ON DELETE RESTRICT,
  source_bucket_id uuid NOT NULL REFERENCES t2_inventory_qa.inventory_buckets(id) ON DELETE RESTRICT,
  destination_bucket_id uuid NOT NULL REFERENCES t2_inventory_qa.inventory_buckets(id) ON DELETE RESTRICT,
  quantity bigint NOT NULL CHECK (quantity > 0),
  status text NOT NULL DEFAULT 'REQUESTED' CHECK(status IN ('REQUESTED','ACCEPTED')),
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
  requested_by uuid NOT NULL REFERENCES t2_inventory_qa.pilot_actors(id) ON DELETE RESTRICT,
  requested_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  CONSTRAINT inventory_return_date CHECK ((status='REQUESTED' AND accepted_at IS NULL) OR
                                          (status='ACCEPTED' AND accepted_at IS NOT NULL))
);
CREATE INDEX inventory_returns_reservation_line_idx
  ON t2_inventory_qa.inventory_returns(reservation_id,demand_id,source_bucket_id);

CREATE TABLE t2_inventory_qa.inventory_operation_receipts (
  request_key uuid PRIMARY KEY,
  operation_type text NOT NULL CHECK(operation_type IN
    ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART',
     'RETURN_REQUEST','RETURN_ACCEPT')),
  payload_sha256 text NOT NULL CHECK(payload_sha256 ~ '^[0-9a-f]{64}$'),
  actor_profile_id uuid NOT NULL REFERENCES t2_inventory_qa.pilot_actors(id) ON DELETE RESTRICT,
  result_json jsonb NOT NULL CHECK(jsonb_typeof(result_json)='object'),
  committed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t2_inventory_qa.inventory_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key uuid NOT NULL UNIQUE REFERENCES t2_inventory_qa.inventory_operation_receipts(request_key) ON DELETE RESTRICT,
  event_type text NOT NULL CHECK(event_type IN
    ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART',
     'RETURN_REQUEST','RETURN_ACCEPT')),
  actor_profile_id uuid NOT NULL REFERENCES t2_inventory_qa.pilot_actors(id) ON DELETE RESTRICT,
  business_ref text NOT NULL CHECK(length(btrim(business_ref)) BETWEEN 1 AND 240),
  reason text CHECK(reason IS NULL OR length(reason) <= 500),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_audit_time_idx ON t2_inventory_qa.inventory_audit_events(occurred_at DESC);


-- Private schema, every new table forced RLS, no permissive policies.
ALTER TABLE t2_inventory_qa.inventory_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_buckets FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_demands ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_demands FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_arrivals ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_arrivals FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_reservations FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_reservation_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_reservation_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_returns FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_operation_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_operation_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.inventory_audit_events FORCE ROW LEVEL SECURITY;


REVOKE ALL ON TABLE t2_inventory_qa.inventory_buckets FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2_inventory_qa.inventory_demands FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2_inventory_qa.inventory_arrivals FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2_inventory_qa.inventory_receipts FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2_inventory_qa.inventory_reservations FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2_inventory_qa.inventory_reservation_lines FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2_inventory_qa.inventory_returns FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2_inventory_qa.inventory_operation_receipts FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2_inventory_qa.inventory_audit_events FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION t2_inventory_qa.private_inventory_command(
  p_actor uuid, p_operation text, p_payload jsonb, p_request_key uuid
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $command$
DECLARE
  v_hash text;
  v_prior t2_inventory_qa.inventory_operation_receipts%ROWTYPE;
  v_bucket t2_inventory_qa.inventory_buckets%ROWTYPE;
  v_target t2_inventory_qa.inventory_buckets%ROWTYPE;
  v_arr t2_inventory_qa.inventory_arrivals%ROWTYPE;
  v_res t2_inventory_qa.inventory_reservations%ROWTYPE;
  v_ret t2_inventory_qa.inventory_returns%ROWTYPE;
  v_demand t2_inventory_qa.inventory_demands%ROWTYPE;
  v_line record;
  v_agg record;
  v_arrival text; v_business text; v_ref text; v_reason text;
  v_bucket_id uuid; v_to_id uuid; v_reservation_id uuid;
  v_return_id uuid; v_demand_id uuid;
  v_quantity bigint; v_expected bigint; v_target_expected bigint;
  v_lines jsonb;
  v_result jsonb;
BEGIN
  IF p_actor IS NULL OR p_request_key IS NULL OR p_operation IS NULL OR
     p_operation NOT IN ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE',
                         'DEPART','RETURN_REQUEST','RETURN_ACCEPT') OR
     p_payload IS NULL OR jsonb_typeof(p_payload)<>'object'
  THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;

  -- Safe but deliberately restrictive: this reviewed proposal is not a
  -- substitute for operation-scoped T2 permissions, duties and load checks.
  PERFORM pg_advisory_xact_lock(262,3307);
  PERFORM 1 FROM t2_inventory_qa.pilot_control WHERE singleton AND enabled AND expires_at > clock_timestamp() FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'A3_PILOT_DISABLED'; END IF;
  PERFORM 1 FROM t2_inventory_qa.pilot_actors a JOIN t2_inventory_qa.pilot_grants g ON g.actor_id=a.id
    WHERE a.id=p_actor AND a.active AND g.operation=p_operation AND g.expires_at>clock_timestamp() FOR SHARE OF a,g;
  IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_FORBIDDEN'; END IF;
  IF octet_length(p_payload::text)>16384 THEN RAISE EXCEPTION 'A3_PAYLOAD_LIMIT'; END IF;
  IF (SELECT count(*) FROM t2_inventory_qa.inventory_operation_receipts)>=1000 THEN RAISE EXCEPTION 'A3_OPERATION_LIMIT'; END IF;
  v_hash := encode(pg_catalog.sha256(convert_to(
     p_actor::text || ':' || p_operation || ':' || p_payload::text,'UTF8'
  )),'hex');

  SELECT * INTO v_prior FROM t2_inventory_qa.inventory_operation_receipts
    WHERE request_key=p_request_key;
  IF FOUND THEN
    IF v_prior.payload_sha256<>v_hash OR v_prior.operation_type<>p_operation
       OR v_prior.actor_profile_id<>p_actor THEN
      RAISE EXCEPTION 'T2_INV_IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN v_prior.result_json || jsonb_build_object('replayed',true);
  END IF;

  v_reason := nullif(btrim(p_payload->>'reason'),'');
  IF v_reason IS NOT NULL AND length(v_reason)>500 THEN
    RAISE EXCEPTION 'T2_INV_BAD_REQUEST';
  END IF;

  IF p_operation='ARRIVAL' THEN
    v_arrival := p_payload->>'arrival_ref';
    v_bucket_id := (p_payload->>'bucket_id')::uuid;
    IF v_arrival IS NULL OR length(btrim(v_arrival))=0 OR
       v_bucket_id IS NULL OR nullif(btrim(p_payload->>'lot_ref'),'') IS NULL
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    SELECT * INTO v_bucket FROM t2_inventory_qa.inventory_buckets WHERE id=v_bucket_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_bucket.lot_ref<>(p_payload->>'lot_ref') THEN RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    INSERT INTO t2_inventory_qa.inventory_arrivals(arrival_ref,bucket_id,lot_ref,created_by)
      VALUES(v_arrival,v_bucket_id,v_bucket.lot_ref,p_actor);
    v_ref:=v_arrival;

  ELSIF p_operation='RECEIVE' THEN
    v_arrival:=p_payload->>'arrival_ref';
    v_business:=p_payload->>'business_key';
    v_bucket_id:=(p_payload->>'bucket_id')::uuid;
    v_quantity:=(p_payload->>'quantity')::bigint;
    v_expected:=(p_payload->>'expected_version')::bigint;
    IF nullif(btrim(v_business),'') IS NULL OR nullif(btrim(v_arrival),'') IS NULL
      OR v_bucket_id IS NULL OR v_quantity IS NULL OR (v_quantity<=0 OR v_quantity>100000) OR v_expected IS NULL
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    IF EXISTS(SELECT 1 FROM t2_inventory_qa.inventory_receipts WHERE business_key=v_business) THEN
      RAISE EXCEPTION 'T2_INV_DUPLICATE_BUSINESS_RECEIPT';
    END IF;
    SELECT * INTO v_arr FROM t2_inventory_qa.inventory_arrivals WHERE arrival_ref=v_arrival;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    SELECT * INTO v_bucket FROM t2_inventory_qa.inventory_buckets WHERE id=v_bucket_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_arr.bucket_id<>v_bucket_id OR v_arr.lot_ref<>v_bucket.lot_ref THEN
      RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    IF v_bucket.version<>v_expected THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
    UPDATE t2_inventory_qa.inventory_buckets SET physical_qty=physical_qty+v_quantity,
      version=version+1 WHERE id=v_bucket_id;
    INSERT INTO t2_inventory_qa.inventory_receipts
      (business_key,arrival_ref,bucket_id,quantity,received_by,request_key)
      VALUES(v_business,v_arrival,v_bucket_id,v_quantity,p_actor,p_request_key);
    v_ref:=v_business;

  ELSIF p_operation='MOVE' THEN
    v_bucket_id:=(p_payload->>'from_bucket_id')::uuid;
    v_to_id:=(p_payload->>'to_bucket_id')::uuid;
    v_quantity:=(p_payload->>'quantity')::bigint;
    v_expected:=(p_payload->>'expected_from_version')::bigint;
    v_target_expected:=(p_payload->>'expected_to_version')::bigint;
    IF v_bucket_id IS NULL OR v_to_id IS NULL OR v_bucket_id=v_to_id
      OR v_quantity IS NULL OR (v_quantity<=0 OR v_quantity>100000) OR v_expected IS NULL OR v_target_expected IS NULL
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    PERFORM 1 FROM t2_inventory_qa.inventory_buckets WHERE id IN (v_bucket_id,v_to_id) ORDER BY id FOR UPDATE;
    SELECT * INTO v_bucket FROM t2_inventory_qa.inventory_buckets WHERE id=v_bucket_id;
    SELECT * INTO v_target FROM t2_inventory_qa.inventory_buckets WHERE id=v_to_id;
    IF v_bucket.id IS NULL OR v_target.id IS NULL THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_bucket.version<>v_expected OR v_target.version<>v_target_expected
    THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
    IF (v_bucket.scope_id,v_bucket.lot_ref,v_bucket.product_ref,v_bucket.variant_ref,
        v_bucket.size_ref,v_bucket.sex,v_bucket.condition_ref,v_bucket.unit)
       IS DISTINCT FROM
       (v_target.scope_id,v_target.lot_ref,v_target.product_ref,v_target.variant_ref,
        v_target.size_ref,v_target.sex,v_target.condition_ref,v_target.unit)
    THEN RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    IF v_bucket.physical_qty-v_bucket.reserved_qty<v_quantity THEN
      RAISE EXCEPTION 'T2_INV_INSUFFICIENT_AVAILABLE'; END IF;
    UPDATE t2_inventory_qa.inventory_buckets SET physical_qty=physical_qty-v_quantity,
      version=version+1 WHERE id=v_bucket_id;
    UPDATE t2_inventory_qa.inventory_buckets SET physical_qty=physical_qty+v_quantity,
      version=version+1 WHERE id=v_to_id;
    v_ref:=v_bucket_id::text||':'||v_to_id::text;

  ELSIF p_operation='RESERVE' THEN
    v_reservation_id:=(p_payload->>'reservation_id')::uuid;
    v_lines:=p_payload->'lines';
    IF v_reservation_id IS NULL OR v_lines IS NULL OR jsonb_typeof(v_lines)<>'array'
       OR jsonb_array_length(v_lines)=0 OR jsonb_array_length(v_lines)>100
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    IF EXISTS(SELECT 1 FROM t2_inventory_qa.inventory_reservations WHERE id=v_reservation_id)
    THEN RAISE EXCEPTION 'T2_INV_DUPLICATE_ID'; END IF;

    -- Explicitly reject missing, nonpositive, duplicate (demand,bucket) lines.
    IF EXISTS (
      SELECT 1 FROM jsonb_to_recordset(v_lines) AS x(
        demand_id uuid,bucket_id uuid,quantity bigint,
        expected_demand_version bigint,expected_bucket_version bigint)
      WHERE x.demand_id IS NULL OR x.bucket_id IS NULL OR x.quantity IS NULL
        OR (x.quantity<=0 OR x.quantity>100000) OR x.expected_demand_version IS NULL
        OR x.expected_bucket_version IS NULL
    ) THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    IF (
      SELECT count(*)<>count(DISTINCT (x.demand_id,x.bucket_id))
      FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid,bucket_id uuid)
    ) THEN RAISE EXCEPTION 'T2_INV_DUPLICATE_LINE'; END IF;

    PERFORM 1 FROM t2_inventory_qa.inventory_demands WHERE id IN (
      SELECT x.demand_id FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid)
    ) ORDER BY id FOR UPDATE;
    PERFORM 1 FROM t2_inventory_qa.inventory_buckets WHERE id IN (
      SELECT x.bucket_id FROM jsonb_to_recordset(v_lines) AS x(bucket_id uuid)
    ) ORDER BY id FOR UPDATE;

    FOR v_line IN SELECT * FROM jsonb_to_recordset(v_lines) AS x(
      demand_id uuid,bucket_id uuid,quantity bigint,
      expected_demand_version bigint,expected_bucket_version bigint)
    LOOP
      SELECT * INTO v_demand FROM t2_inventory_qa.inventory_demands WHERE id=v_line.demand_id;
      SELECT * INTO v_bucket FROM t2_inventory_qa.inventory_buckets WHERE id=v_line.bucket_id;
      IF v_demand.id IS NULL OR v_bucket.id IS NULL THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
      IF v_demand.version<>v_line.expected_demand_version OR
         v_bucket.version<>v_line.expected_bucket_version
      THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
      IF v_bucket.zone<>'STOCK' THEN RAISE EXCEPTION 'T2_INV_TEMPORAL_UNAPPROVED'; END IF;
      IF (v_bucket.product_ref,v_bucket.variant_ref,v_bucket.size_ref,
          v_bucket.sex,v_bucket.condition_ref,v_bucket.unit)
         IS DISTINCT FROM
         (v_demand.product_ref,v_demand.variant_ref,v_demand.size_ref,
          v_demand.sex,v_demand.condition_ref,v_demand.unit)
      THEN RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    END LOOP;
    FOR v_agg IN
      SELECT x.demand_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid,quantity bigint)
      GROUP BY x.demand_id
    LOOP
      IF (SELECT pending_qty FROM t2_inventory_qa.inventory_demands WHERE id=v_agg.id)<v_agg.q THEN
        RAISE EXCEPTION 'T2_INV_INSUFFICIENT_DEMAND'; END IF;
    END LOOP;
    FOR v_agg IN
      SELECT x.bucket_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(bucket_id uuid,quantity bigint)
      GROUP BY x.bucket_id
    LOOP
      IF (SELECT physical_qty-reserved_qty FROM t2_inventory_qa.inventory_buckets WHERE id=v_agg.id)<v_agg.q THEN
        RAISE EXCEPTION 'T2_INV_INSUFFICIENT_AVAILABLE'; END IF;
    END LOOP;
    INSERT INTO t2_inventory_qa.inventory_reservations(id,created_by) VALUES(v_reservation_id,p_actor);
    FOR v_agg IN
      SELECT x.demand_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid,quantity bigint)
      GROUP BY x.demand_id
    LOOP
      UPDATE t2_inventory_qa.inventory_demands SET pending_qty=pending_qty-v_agg.q,version=version+1
        WHERE id=v_agg.id;
    END LOOP;
    FOR v_agg IN
      SELECT x.bucket_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(bucket_id uuid,quantity bigint)
      GROUP BY x.bucket_id
    LOOP
      UPDATE t2_inventory_qa.inventory_buckets SET reserved_qty=reserved_qty+v_agg.q,version=version+1
        WHERE id=v_agg.id;
    END LOOP;
    INSERT INTO t2_inventory_qa.inventory_reservation_lines(reservation_id,demand_id,bucket_id,quantity)
      SELECT v_reservation_id,x.demand_id,x.bucket_id,x.quantity
      FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid,bucket_id uuid,quantity bigint);
    v_ref:=v_reservation_id::text;

  ELSIF p_operation IN ('UNDO','AUTHORIZE','DEPART') THEN
    v_reservation_id:=(p_payload->>'reservation_id')::uuid;
    v_expected:=(p_payload->>'expected_version')::bigint;
    IF v_reservation_id IS NULL OR v_expected IS NULL THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    SELECT * INTO v_res FROM t2_inventory_qa.inventory_reservations
       WHERE id=v_reservation_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_res.version<>v_expected THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
    IF (p_operation='UNDO' AND v_res.status<>'RESERVED') OR
       (p_operation='AUTHORIZE' AND v_res.status<>'RESERVED') OR
       (p_operation='DEPART' AND v_res.status<>'AUTHORIZED')
    THEN RAISE EXCEPTION 'T2_INV_STATE'; END IF;

    IF p_operation='UNDO' THEN
      IF v_reason IS NULL THEN RAISE EXCEPTION 'T2_INV_REASON_REQUIRED'; END IF;
      FOR v_agg IN SELECT demand_id AS id, sum(quantity)::bigint AS q
         FROM t2_inventory_qa.inventory_reservation_lines WHERE reservation_id=v_reservation_id
         GROUP BY demand_id
      LOOP
        UPDATE t2_inventory_qa.inventory_demands SET pending_qty=pending_qty+v_agg.q,version=version+1
          WHERE id=v_agg.id;
      END LOOP;
      FOR v_agg IN SELECT bucket_id AS id,sum(quantity)::bigint AS q
         FROM t2_inventory_qa.inventory_reservation_lines WHERE reservation_id=v_reservation_id
         GROUP BY bucket_id
      LOOP
        UPDATE t2_inventory_qa.inventory_buckets SET reserved_qty=reserved_qty-v_agg.q,
          version=version+1 WHERE id=v_agg.id;
      END LOOP;
      UPDATE t2_inventory_qa.inventory_reservations SET status='RELEASED',version=version+1 WHERE id=v_reservation_id;
    ELSIF p_operation='AUTHORIZE' THEN
      IF v_res.created_by=p_actor THEN RAISE EXCEPTION 'A3_SEPARATION_REQUIRED'; END IF;
      UPDATE t2_inventory_qa.inventory_reservations SET status='AUTHORIZED',version=version+1 WHERE id=v_reservation_id;
    ELSE
      -- Uses the same reservation materialization: physical and reserved -qty.
      -- Demand was already decremented at RESERVE and is not decremented twice.
      FOR v_agg IN SELECT bucket_id AS id,sum(quantity)::bigint AS q
        FROM t2_inventory_qa.inventory_reservation_lines WHERE reservation_id=v_reservation_id
        GROUP BY bucket_id
      LOOP
        UPDATE t2_inventory_qa.inventory_buckets SET physical_qty=physical_qty-v_agg.q,
          reserved_qty=reserved_qty-v_agg.q,version=version+1
          WHERE id=v_agg.id AND reserved_qty>=v_agg.q AND physical_qty>=v_agg.q;
        IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_INSUFFICIENT_PHYSICAL'; END IF;
      END LOOP;
      UPDATE t2_inventory_qa.inventory_reservations SET status='DEPARTED',version=version+1 WHERE id=v_reservation_id;
    END IF;
    v_ref:=v_reservation_id::text;

  ELSIF p_operation='RETURN_REQUEST' THEN
    v_return_id:=(p_payload->>'return_id')::uuid;
    v_reservation_id:=(p_payload->>'reservation_id')::uuid;
    v_demand_id:=(p_payload->>'demand_id')::uuid;
    v_bucket_id:=(p_payload->>'source_bucket_id')::uuid;
    v_to_id:=(p_payload->>'destination_bucket_id')::uuid;
    v_quantity:=(p_payload->>'quantity')::bigint;
    IF v_reason IS NULL OR v_return_id IS NULL OR v_reservation_id IS NULL OR
       v_demand_id IS NULL OR v_bucket_id IS NULL OR v_to_id IS NULL OR
       v_quantity IS NULL OR (v_quantity<=0 OR v_quantity>100000)
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    SELECT * INTO v_res FROM t2_inventory_qa.inventory_reservations WHERE id=v_reservation_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_res.status<>'DEPARTED' THEN RAISE EXCEPTION 'T2_INV_STATE'; END IF;
    SELECT * INTO v_bucket FROM t2_inventory_qa.inventory_buckets WHERE id=v_bucket_id;
    SELECT * INTO v_target FROM t2_inventory_qa.inventory_buckets WHERE id=v_to_id;
    SELECT * INTO v_demand FROM t2_inventory_qa.inventory_demands WHERE id=v_demand_id;
    IF v_bucket.id IS NULL OR v_target.id IS NULL OR v_demand.id IS NULL
    THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF (v_bucket.scope_id,v_bucket.lot_ref,v_bucket.product_ref,v_bucket.variant_ref,
        v_bucket.size_ref,v_bucket.sex,v_bucket.condition_ref,v_bucket.unit)
       IS DISTINCT FROM
       (v_target.scope_id,v_target.lot_ref,v_target.product_ref,v_target.variant_ref,
        v_target.size_ref,v_target.sex,v_target.condition_ref,v_target.unit)
    THEN RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    SELECT quantity INTO v_expected FROM t2_inventory_qa.inventory_reservation_lines
      WHERE reservation_id=v_reservation_id AND demand_id=v_demand_id
        AND bucket_id=v_bucket_id;
    IF v_expected IS NULL THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_quantity+(SELECT coalesce(sum(quantity),0) FROM t2_inventory_qa.inventory_returns
       WHERE reservation_id=v_reservation_id AND demand_id=v_demand_id
         AND source_bucket_id=v_bucket_id)>v_expected
    THEN RAISE EXCEPTION 'T2_INV_RETURN_EXCEEDS_DEPARTED'; END IF;
    INSERT INTO t2_inventory_qa.inventory_returns
      (id,reservation_id,demand_id,source_bucket_id,destination_bucket_id,
       quantity,status,reason,requested_by)
    VALUES(v_return_id,v_reservation_id,v_demand_id,v_bucket_id,v_to_id,
           v_quantity,'REQUESTED',v_reason,p_actor);
    v_ref:=v_return_id::text;

  ELSIF p_operation='RETURN_ACCEPT' THEN
    v_return_id:=(p_payload->>'return_id')::uuid;
    v_expected:=(p_payload->>'expected_destination_version')::bigint;
    IF v_return_id IS NULL OR v_expected IS NULL THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    SELECT * INTO v_ret FROM t2_inventory_qa.inventory_returns WHERE id=v_return_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_ret.requested_by=p_actor THEN RAISE EXCEPTION 'A3_SEPARATION_REQUIRED'; END IF;
    IF v_ret.status<>'REQUESTED' THEN RAISE EXCEPTION 'T2_INV_STATE'; END IF;
    SELECT * INTO v_target FROM t2_inventory_qa.inventory_buckets WHERE id=v_ret.destination_bucket_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_target.zone<>'TEMPORAL' THEN RAISE EXCEPTION 'T2_INV_RETURN_STOCK_UNAPPROVED'; END IF;
    IF v_target.version<>v_expected THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
    UPDATE t2_inventory_qa.inventory_buckets SET physical_qty=physical_qty+v_ret.quantity,version=version+1
      WHERE id=v_ret.destination_bucket_id;
    UPDATE t2_inventory_qa.inventory_returns SET status='ACCEPTED',accepted_at=now() WHERE id=v_return_id;
    v_ref:=v_return_id::text;
  END IF;

  v_result:=jsonb_build_object('ok',true,'operation',p_operation,'business_ref',v_ref,'replayed',false);
  INSERT INTO t2_inventory_qa.inventory_operation_receipts
    (request_key,operation_type,payload_sha256,actor_profile_id,result_json)
  VALUES(p_request_key,p_operation,v_hash,p_actor,v_result);
  INSERT INTO t2_inventory_qa.inventory_audit_events
    (request_key,event_type,actor_profile_id,business_ref,reason)
  VALUES(p_request_key,p_operation,p_actor,v_ref,v_reason);
  RETURN v_result;
END;
$command$;

-- PostgreSQL defaults EXECUTE on new functions to PUBLIC. Remove it explicitly.
REVOKE ALL ON FUNCTION t2_inventory_qa.private_inventory_command(uuid,text,jsonb,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
ALTER TABLE t2_inventory_qa.pilot_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.pilot_control FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.pilot_actors ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.pilot_actors FORCE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.pilot_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.pilot_grants FORCE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA t2_inventory_qa FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
