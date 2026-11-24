-- Aveliza INT04 A1. Only additive, empty, private schema objects.
-- Derived from tested INT04 PostgreSQL review SQL; no T1 DML, no API/Edge access.
-- CHANGE CONTROL: A1 only. Never run except via reviewed migration on authorized project.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
DO $gate$
DECLARE
  existing_count integer;
BEGIN
  IF to_regclass('t2.loads') IS NULL OR
     to_regprocedure('t2.private_manager(uuid)') IS NULL OR
     to_regclass('public.profiles') IS NULL THEN
    RAISE EXCEPTION 'INT04_A1_STOP_MISSING_DB02N_DEPENDENCIES';
  END IF;
  IF has_schema_privilege('anon','t2','USAGE')
     OR has_schema_privilege('authenticated','t2','USAGE') THEN
    RAISE EXCEPTION 'INT04_A1_STOP_T2_ALREADY_EXPOSED';
  END IF;
  IF md5(pg_get_functiondef('t2.private_subject_eligible(uuid,uuid,text)'::regprocedure))
       <> '1b2d4753e95df49f72d2311934e4d0f2'
     OR md5(pg_get_functiondef('t2.private_permission_command(uuid,text,jsonb,uuid)'::regprocedure))
       <> 'b388a3e7a2ec4fd409988da5780a5b31'
     OR md5(pg_get_functiondef('t2.private_revoke_preview(uuid,uuid,text)'::regprocedure))
       <> 'a22845dbe651358221e5cda3ad668f86' THEN
    RAISE EXCEPTION 'INT04_A1_STOP_G1_HASH_DRIFT';
  END IF;
  SELECT count(*) INTO existing_count
  FROM pg_catalog.pg_class c
  JOIN pg_catalog.pg_namespace n ON n.oid=c.relnamespace
  WHERE n.nspname='t2' AND c.relname = ANY(ARRAY['inventory_buckets','inventory_demands','inventory_arrivals','inventory_receipts','inventory_reservations','inventory_reservation_lines','inventory_returns','inventory_operation_receipts','inventory_audit_events']);
  IF existing_count>0 THEN
    RAISE EXCEPTION 'INT04_A1_STOP_EXISTING_INVENTORY_OBJECTS count=%', existing_count;
  END IF;
END $gate$;

CREATE TABLE t2.inventory_buckets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  scope_id text NOT NULL CHECK (length(btrim(scope_id)) BETWEEN 1 AND 120),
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
CREATE INDEX inventory_buckets_lot_idx ON t2.inventory_buckets(scope_id,lot_ref,product_ref);

CREATE TABLE t2.inventory_demands (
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

CREATE TABLE t2.inventory_arrivals (
  arrival_ref text PRIMARY KEY CHECK (length(btrim(arrival_ref)) BETWEEN 1 AND 240),
  bucket_id uuid NOT NULL REFERENCES t2.inventory_buckets(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  lot_ref text NOT NULL CHECK (length(btrim(lot_ref)) BETWEEN 1 AND 200),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t2.inventory_receipts (
  business_key text PRIMARY KEY CHECK (length(btrim(business_key)) BETWEEN 1 AND 240),
  arrival_ref text NOT NULL REFERENCES t2.inventory_arrivals(arrival_ref) ON DELETE RESTRICT,
  bucket_id uuid NOT NULL REFERENCES t2.inventory_buckets(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  quantity bigint NOT NULL CHECK (quantity > 0),
  received_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  request_key uuid NOT NULL UNIQUE,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t2.inventory_reservations (
  id uuid PRIMARY KEY,
  status text NOT NULL DEFAULT 'RESERVED'
    CHECK (status IN ('RESERVED','RELEASED','AUTHORIZED','DEPARTED')),
  version bigint NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t2.inventory_reservation_lines (
  reservation_id uuid NOT NULL REFERENCES t2.inventory_reservations(id) ON DELETE RESTRICT,
  demand_id uuid NOT NULL REFERENCES t2.inventory_demands(id) ON DELETE RESTRICT,
  bucket_id uuid NOT NULL REFERENCES t2.inventory_buckets(id) ON DELETE RESTRICT,
  quantity bigint NOT NULL CHECK (quantity > 0),
  PRIMARY KEY(reservation_id,demand_id,bucket_id)
);
CREATE INDEX inventory_reservation_lines_bucket_idx
  ON t2.inventory_reservation_lines(bucket_id);

CREATE TABLE t2.inventory_returns (
  id uuid PRIMARY KEY,
  reservation_id uuid NOT NULL REFERENCES t2.inventory_reservations(id) ON DELETE RESTRICT,
  demand_id uuid NOT NULL REFERENCES t2.inventory_demands(id) ON DELETE RESTRICT,
  source_bucket_id uuid NOT NULL REFERENCES t2.inventory_buckets(id) ON DELETE RESTRICT,
  destination_bucket_id uuid NOT NULL REFERENCES t2.inventory_buckets(id) ON DELETE RESTRICT,
  quantity bigint NOT NULL CHECK (quantity > 0),
  status text NOT NULL DEFAULT 'REQUESTED' CHECK(status IN ('REQUESTED','ACCEPTED')),
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
  requested_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  requested_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  CONSTRAINT inventory_return_date CHECK ((status='REQUESTED' AND accepted_at IS NULL) OR
                                          (status='ACCEPTED' AND accepted_at IS NOT NULL))
);
CREATE INDEX inventory_returns_reservation_line_idx
  ON t2.inventory_returns(reservation_id,demand_id,source_bucket_id);

CREATE TABLE t2.inventory_operation_receipts (
  request_key uuid PRIMARY KEY,
  operation_type text NOT NULL CHECK(operation_type IN
    ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART',
     'RETURN_REQUEST','RETURN_ACCEPT')),
  payload_sha256 text NOT NULL CHECK(payload_sha256 ~ '^[0-9a-f]{64}$'),
  actor_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  result_json jsonb NOT NULL CHECK(jsonb_typeof(result_json)='object'),
  committed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE t2.inventory_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key uuid NOT NULL UNIQUE REFERENCES t2.inventory_operation_receipts(request_key) ON DELETE RESTRICT,
  event_type text NOT NULL CHECK(event_type IN
    ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART',
     'RETURN_REQUEST','RETURN_ACCEPT')),
  actor_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  business_ref text NOT NULL CHECK(length(btrim(business_ref)) BETWEEN 1 AND 240),
  reason text CHECK(reason IS NULL OR length(reason) <= 500),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX inventory_audit_time_idx ON t2.inventory_audit_events(occurred_at DESC);


-- Private schema, every new table forced RLS, no permissive policies.
ALTER TABLE t2.inventory_buckets ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_buckets FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_demands ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_demands FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_arrivals ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_arrivals FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_reservations FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_reservation_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_reservation_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_returns FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_operation_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_operation_receipts FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.inventory_audit_events FORCE ROW LEVEL SECURITY;


REVOKE ALL ON TABLE t2.inventory_buckets FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2.inventory_demands FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2.inventory_arrivals FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2.inventory_receipts FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2.inventory_reservations FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2.inventory_reservation_lines FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2.inventory_returns FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2.inventory_operation_receipts FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON TABLE t2.inventory_audit_events FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
