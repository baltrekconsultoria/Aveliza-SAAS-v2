-- PERSIST-06C.3.3b | isolated QA schema migration candidate | SCHEMA ONLY.
-- Derived from verified source DDL at 80ab6b0eb4a974bfaa1ce6b7acb09a27a8cc4168; original disposable scripts unchanged.
-- No hosted installation authorization; no login roles, functions, real data, Auth changes or credentials.
-- Execute atomically (migration runner / psql --single-transaction). Do not remove guard.
DO $guard$ BEGIN
 IF current_setting('server_version_num')::int<170000 OR current_setting('server_version_num')::int>=180000
 OR EXISTS(SELECT 1 FROM pg_namespace WHERE nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate'))
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('aveliza_p06_cloud_ro','aveliza_p06_cloud_reader','aveliza_p06_cloud_writer'))
 THEN RAISE EXCEPTION 'P06_CLOUD_PREFLIGHT_DENIED'; END IF;
END $guard$;
CREATE SCHEMA persist06_cloud_identity;
REVOKE ALL ON SCHEMA persist06_cloud_identity FROM PUBLIC,anon,authenticated,service_role;
CREATE SCHEMA persist06_cloud_inventory;
REVOKE ALL ON SCHEMA persist06_cloud_inventory FROM PUBLIC,anon,authenticated,service_role;
CREATE SCHEMA persist06_cloud_ops;
REVOKE ALL ON SCHEMA persist06_cloud_ops FROM PUBLIC,anon,authenticated,service_role;
CREATE SCHEMA persist06_cloud_gate;
REVOKE ALL ON SCHEMA persist06_cloud_gate FROM PUBLIC,anon,authenticated,service_role;
-- Source: scripts/qa/int04Bootstrap.disposable.sql
CREATE TABLE persist06_cloud_identity.profiles(
 id uuid PRIMARY KEY,is_active boolean NOT NULL DEFAULT true,role text NOT NULL
);

CREATE TABLE persist06_cloud_identity.fleet_units(id uuid PRIMARY KEY,status text NOT NULL);

CREATE TABLE persist06_cloud_identity.drivers(
 id uuid PRIMARY KEY,profile_id uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id),status text NOT NULL
);

CREATE TABLE persist06_cloud_identity.driver_fleet_assignments(
 id uuid PRIMARY KEY,driver_id uuid NOT NULL REFERENCES persist06_cloud_identity.drivers(id),
 fleet_unit_id uuid NOT NULL REFERENCES persist06_cloud_identity.fleet_units(id),
 start_date date NOT NULL,end_date date
);

-- Source: scripts/qa/int04ReferenceDb02M.disposable.sql
CREATE TABLE persist06_cloud_inventory.loads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fleet_unit_id uuid NULL REFERENCES persist06_cloud_identity.fleet_units(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  previous_load_id uuid NULL REFERENCES persist06_cloud_inventory.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  assigned_driver_profile_id uuid NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  created_by uuid NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT t2_load_not_self CHECK (previous_load_id IS NULL OR previous_load_id <> id),
  CONSTRAINT t2_load_one_successor UNIQUE (previous_load_id)
);

CREATE INDEX t2_load_fleet_idx ON persist06_cloud_inventory.loads(fleet_unit_id, created_at DESC);

CREATE TABLE persist06_cloud_inventory.operational_duties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  duty_code text NOT NULL CHECK (duty_code IN ('AUXILIAR','CHOFER')),
  assigned_by uuid NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz NULL,
  revoked_at timestamptz NULL,
  revoked_by uuid NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  reason text NULL CHECK (reason IS NULL OR length(reason) <= 500),
  CONSTRAINT t2_duty_dates CHECK (valid_until IS NULL OR valid_until > assigned_at),
  CONSTRAINT t2_duty_revoke_dates CHECK (revoked_at IS NULL OR revoked_at >= assigned_at),
  CONSTRAINT t2_duty_revoke_actor CHECK (revoked_at IS NULL OR revoked_by IS NOT NULL)
);

CREATE UNIQUE INDEX t2_duty_one_unrevoked_idx
  ON persist06_cloud_inventory.operational_duties(profile_id, duty_code) WHERE revoked_at IS NULL;

CREATE TABLE persist06_cloud_inventory.action_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  load_id uuid NOT NULL REFERENCES persist06_cloud_inventory.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  action_code text NOT NULL CHECK (action_code IN
    ('transfer.record','empty.record','return.release','departure.approve','load.create_next')),
  grant_mode text NOT NULL CHECK (grant_mode IN ('MANUAL','INHERITED')),
  inherited_from_grant_id uuid NULL REFERENCES persist06_cloud_inventory.action_grants(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  granted_by uuid NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NULL,
  revoked_at timestamptz NULL,
  revoked_by uuid NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  revocation_reason text NULL CHECK (revocation_reason IS NULL OR length(revocation_reason) <= 500),
  creation_request_key uuid NULL,
  CONSTRAINT t2_grant_mode_source CHECK
    ((grant_mode = 'MANUAL' AND inherited_from_grant_id IS NULL AND granted_by IS NOT NULL)
      OR (grant_mode = 'INHERITED' AND inherited_from_grant_id IS NOT NULL)),
  CONSTRAINT t2_grant_no_self_source CHECK
    (inherited_from_grant_id IS NULL OR inherited_from_grant_id <> id),
  CONSTRAINT t2_grant_expiry CHECK (expires_at IS NULL OR expires_at > granted_at),
  CONSTRAINT t2_grant_revocation CHECK (revoked_at IS NULL OR revoked_at >= granted_at),
  CONSTRAINT t2_grant_revoker CHECK (revoked_at IS NULL OR revoked_by IS NOT NULL)
);

CREATE UNIQUE INDEX t2_grant_one_unrevoked_idx
  ON persist06_cloud_inventory.action_grants(profile_id,load_id,action_code) WHERE revoked_at IS NULL;

CREATE INDEX t2_grant_origin_idx ON persist06_cloud_inventory.action_grants(inherited_from_grant_id);

CREATE INDEX t2_grant_load_idx ON persist06_cloud_inventory.action_grants(load_id,action_code);

CREATE TABLE persist06_cloud_inventory.permission_operations (
  request_key uuid PRIMARY KEY,
  operation_type text NOT NULL CHECK (operation_type IN
    ('duty.assign','duty.revoke','grant','revoke','load.create_next')),
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  actor_profile_id uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  result_json jsonb NULL CHECK (result_json IS NULL OR jsonb_typeof(result_json) = 'object'),
  received_at timestamptz NOT NULL DEFAULT now(),
  committed_at timestamptz NULL,
  CONSTRAINT t2_op_result_coherence CHECK
    ((committed_at IS NULL AND result_json IS NULL)
      OR (committed_at IS NOT NULL AND result_json IS NOT NULL))
);

CREATE TABLE persist06_cloud_inventory.permission_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type IN
    ('DUTY_ASSIGNED','DUTY_REVOKED','MANUAL_GRANTED','AUTO_INHERITED',
     'REVOKED_LOAD','REVOKED_SUBTREE','DENIED')),
  actor_profile_id uuid NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  subject_profile_id uuid NULL REFERENCES persist06_cloud_identity.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  grant_id uuid NULL REFERENCES persist06_cloud_inventory.action_grants(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  source_load_id uuid NULL REFERENCES persist06_cloud_inventory.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  target_load_id uuid NULL REFERENCES persist06_cloud_inventory.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  request_key uuid NULL,
  reason text NULL CHECK (reason IS NULL OR length(reason) <= 500),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object')
);

CREATE INDEX t2_permission_audit_time_idx
  ON persist06_cloud_inventory.permission_audit_events(occurred_at DESC);

CREATE INDEX t2_permission_audit_grant_idx
  ON persist06_cloud_inventory.permission_audit_events(grant_id,occurred_at DESC);

-- Source: scripts/qa/int04ReferenceDb02N.disposable.sql
CREATE TABLE persist06_cloud_inventory.load_readiness (
  load_id uuid PRIMARY KEY REFERENCES persist06_cloud_inventory.loads(id) ON DELETE RESTRICT,
  physically_empty_certified boolean NOT NULL DEFAULT false,
  balance_zero_verified boolean NOT NULL DEFAULT false,
  customer_certificate_ref text NOT NULL CHECK(length(btrim(customer_certificate_ref)) BETWEEN 1 AND 240),
  reconciliation_evidence_ref text NOT NULL CHECK(length(btrim(reconciliation_evidence_ref)) BETWEEN 1 AND 240),
  reviewed_by uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id) ON DELETE RESTRICT,
  reviewed_at timestamptz NOT NULL DEFAULT now()
);

-- Source: docs/int04/INT04_RELATIONAL_SCHEMA_REVIEW.sql
CREATE TABLE persist06_cloud_inventory.inventory_buckets (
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

CREATE INDEX inventory_buckets_lot_idx ON persist06_cloud_inventory.inventory_buckets(scope_id,lot_ref,product_ref);

CREATE TABLE persist06_cloud_inventory.inventory_demands (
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

CREATE TABLE persist06_cloud_inventory.inventory_arrivals (
  arrival_ref text PRIMARY KEY CHECK (length(btrim(arrival_ref)) BETWEEN 1 AND 240),
  bucket_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_buckets(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  lot_ref text NOT NULL CHECK (length(btrim(lot_ref)) BETWEEN 1 AND 200),
  created_by uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE persist06_cloud_inventory.inventory_receipts (
  business_key text PRIMARY KEY CHECK (length(btrim(business_key)) BETWEEN 1 AND 240),
  arrival_ref text NOT NULL REFERENCES persist06_cloud_inventory.inventory_arrivals(arrival_ref) ON DELETE RESTRICT,
  bucket_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_buckets(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  quantity bigint NOT NULL CHECK (quantity > 0),
  received_by uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id) ON DELETE RESTRICT,
  request_key uuid NOT NULL UNIQUE,
  received_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE persist06_cloud_inventory.inventory_reservations (
  id uuid PRIMARY KEY,
  status text NOT NULL DEFAULT 'RESERVED'
    CHECK (status IN ('RESERVED','RELEASED','AUTHORIZED','DEPARTED')),
  version bigint NOT NULL DEFAULT 1 CHECK (version >= 1),
  created_by uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE persist06_cloud_inventory.inventory_reservation_lines (
  reservation_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_reservations(id) ON DELETE RESTRICT,
  demand_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_demands(id) ON DELETE RESTRICT,
  bucket_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_buckets(id) ON DELETE RESTRICT,
  quantity bigint NOT NULL CHECK (quantity > 0),
  PRIMARY KEY(reservation_id,demand_id,bucket_id)
);

CREATE INDEX inventory_reservation_lines_bucket_idx
  ON persist06_cloud_inventory.inventory_reservation_lines(bucket_id);

CREATE TABLE persist06_cloud_inventory.inventory_returns (
  id uuid PRIMARY KEY,
  reservation_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_reservations(id) ON DELETE RESTRICT,
  demand_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_demands(id) ON DELETE RESTRICT,
  source_bucket_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_buckets(id) ON DELETE RESTRICT,
  destination_bucket_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_buckets(id) ON DELETE RESTRICT,
  quantity bigint NOT NULL CHECK (quantity > 0),
  status text NOT NULL DEFAULT 'REQUESTED' CHECK(status IN ('REQUESTED','ACCEPTED')),
  reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
  requested_by uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id) ON DELETE RESTRICT,
  requested_at timestamptz NOT NULL DEFAULT now(),
  accepted_at timestamptz,
  CONSTRAINT inventory_return_date CHECK ((status='REQUESTED' AND accepted_at IS NULL) OR
                                          (status='ACCEPTED' AND accepted_at IS NOT NULL))
);

CREATE INDEX inventory_returns_reservation_line_idx
  ON persist06_cloud_inventory.inventory_returns(reservation_id,demand_id,source_bucket_id);

CREATE TABLE persist06_cloud_inventory.inventory_operation_receipts (
  request_key uuid PRIMARY KEY,
  operation_type text NOT NULL CHECK(operation_type IN
    ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART',
     'RETURN_REQUEST','RETURN_ACCEPT')),
  payload_sha256 text NOT NULL CHECK(payload_sha256 ~ '^[0-9a-f]{64}$'),
  actor_profile_id uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id) ON DELETE RESTRICT,
  result_json jsonb NOT NULL CHECK(jsonb_typeof(result_json)='object'),
  committed_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE persist06_cloud_inventory.inventory_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key uuid NOT NULL UNIQUE REFERENCES persist06_cloud_inventory.inventory_operation_receipts(request_key) ON DELETE RESTRICT,
  event_type text NOT NULL CHECK(event_type IN
    ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART',
     'RETURN_REQUEST','RETURN_ACCEPT')),
  actor_profile_id uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id) ON DELETE RESTRICT,
  business_ref text NOT NULL CHECK(length(btrim(business_ref)) BETWEEN 1 AND 240),
  reason text CHECK(reason IS NULL OR length(reason) <= 500),
  occurred_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX inventory_audit_time_idx ON persist06_cloud_inventory.inventory_audit_events(occurred_at DESC);

-- Source: docs/persist06/PERSIST06_DISPATCH_DISPOSABLE.sql
CREATE TABLE persist06_cloud_ops.loads(
 id uuid PRIMARY KEY REFERENCES persist06_cloud_inventory.loads(id), capacity_jabas bigint NOT NULL CHECK(capacity_jabas>0),
 capacity_revision text NOT NULL CHECK(length(capacity_revision)>0), version bigint NOT NULL DEFAULT 0 CHECK(version>=0),
 state text NOT NULL DEFAULT 'PLANNING' CHECK(state IN ('PLANNING','LOCKED'))
);

CREATE TABLE persist06_cloud_ops.grants(
 actor uuid REFERENCES persist06_cloud_identity.profiles(id),load_id uuid REFERENCES persist06_cloud_ops.loads(id),
 operation text CHECK(operation IN ('ASSIGN','CANCEL','REASSIGN','READ')),
 PRIMARY KEY(actor,load_id,operation)
);

CREATE TABLE persist06_cloud_ops.demand_sources(
 demand_id uuid PRIMARY KEY REFERENCES persist06_cloud_inventory.inventory_demands(id),revision text NOT NULL CHECK(length(revision)>0)
);

CREATE TABLE persist06_cloud_ops.assignments(
 id uuid PRIMARY KEY,load_id uuid NOT NULL REFERENCES persist06_cloud_ops.loads(id),
 reservation_id uuid NOT NULL UNIQUE REFERENCES persist06_cloud_inventory.inventory_reservations(id),
 jabas bigint NOT NULL CHECK(jabas>0),version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 state text NOT NULL DEFAULT 'ACTIVE' CHECK(state IN ('ACTIVE','CANCELLED'))
);

CREATE TABLE persist06_cloud_ops.receipts(
 request_key uuid PRIMARY KEY,actor uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id),operation text NOT NULL,
 load_id uuid NOT NULL REFERENCES persist06_cloud_ops.loads(id),target_load_id uuid REFERENCES persist06_cloud_ops.loads(id),
 fingerprint text NOT NULL CHECK(fingerprint~'^[0-9a-f]{64}$'),result jsonb NOT NULL,committed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE persist06_cloud_ops.audit(
 request_key uuid PRIMARY KEY REFERENCES persist06_cloud_ops.receipts(request_key),
 assignment_id uuid NOT NULL REFERENCES persist06_cloud_ops.assignments(id),reason text,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- Source: docs/persist06/PERSIST06_RECEPTION_DISPOSABLE.sql
CREATE TABLE persist06_cloud_ops.reception_lots(
 id uuid PRIMARY KEY, purchase_order_id uuid NOT NULL,purchase_order_item_id uuid NOT NULL UNIQUE,
 source_revision text NOT NULL CHECK(length(source_revision)>0),product_ref text NOT NULL,
 native_unit text NOT NULL CHECK(native_unit IN ('UND','JABAS')),version bigint NOT NULL DEFAULT 0 CHECK(version>=0),
 scope text NOT NULL DEFAULT 'SYNTHETIC_QA' CHECK(scope='SYNTHETIC_QA')
);

CREATE TABLE persist06_cloud_ops.reception_grants(
 actor uuid REFERENCES persist06_cloud_identity.profiles(id),lot_id uuid REFERENCES persist06_cloud_ops.reception_lots(id),
 operation text CHECK(operation IN ('CORRECT','RECORD','CLOSE','RECEIVE','READ')),
 PRIMARY KEY(actor,lot_id,operation)
);

CREATE TABLE persist06_cloud_ops.reception_products(product_ref text PRIMARY KEY);

CREATE TABLE persist06_cloud_ops.reception_tickets(
 id uuid PRIMARY KEY,lot_id uuid NOT NULL REFERENCES persist06_cloud_ops.reception_lots(id),
 version bigint NOT NULL DEFAULT 0 CHECK(version>=0),status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','CLOSED')),
 day_closed boolean NOT NULL DEFAULT false
);

CREATE TABLE persist06_cloud_ops.reception_evidence(
 id uuid PRIMARY KEY,ticket_id uuid NOT NULL REFERENCES persist06_cloud_ops.reception_tickets(id),
 sha256 text NOT NULL CHECK(sha256~'^[0-9a-f]{64}$'),fixture_only boolean NOT NULL CHECK(fixture_only)
);

CREATE TABLE persist06_cloud_ops.reception_corrections(
 id uuid PRIMARY KEY,lot_id uuid NOT NULL REFERENCES persist06_cloud_ops.reception_lots(id),
 source_version bigint NOT NULL,product_ref text NOT NULL REFERENCES persist06_cloud_ops.reception_products(product_ref),
 dimension text NOT NULL CHECK(dimension IN ('Macho','Hembra','No aplica')),
 crates bigint CHECK(crates>=0),density numeric CHECK(density>0 AND density<=100000),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 UNIQUE(lot_id,source_version)
);

CREATE TABLE persist06_cloud_ops.reception_weighings(
 id uuid PRIMARY KEY,ticket_id uuid NOT NULL REFERENCES persist06_cloud_ops.reception_tickets(id),
 capture_id uuid NOT NULL UNIQUE,evidence_id uuid NOT NULL UNIQUE REFERENCES persist06_cloud_ops.reception_evidence(id),
 container_id uuid NOT NULL,net_weight_kg numeric NOT NULL CHECK(net_weight_kg>0 AND net_weight_kg<=1000000 AND scale(net_weight_kg)<=3),
 actual_birds bigint NOT NULL CHECK(actual_birds BETWEEN 0 AND 100000),crates bigint NOT NULL CHECK(crates BETWEEN 1 AND 100000),
 captured_at timestamptz NOT NULL CHECK(isfinite(captured_at)),recorded_by uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE persist06_cloud_ops.reception_intakes(
 weighing_id uuid PRIMARY KEY REFERENCES persist06_cloud_ops.reception_weighings(id),
 bucket_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_buckets(id),
 inventory_request_key uuid NOT NULL UNIQUE REFERENCES persist06_cloud_inventory.inventory_operation_receipts(request_key),
 quantity bigint NOT NULL CHECK(quantity>0)
);

CREATE TABLE persist06_cloud_ops.reception_receipts(
 request_key uuid PRIMARY KEY,actor uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id),lot_id uuid NOT NULL REFERENCES persist06_cloud_ops.reception_lots(id),
 operation text NOT NULL,fingerprint text NOT NULL CHECK(fingerprint~'^[0-9a-f]{64}$'),result jsonb NOT NULL,
 committed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE TABLE persist06_cloud_ops.reception_audit(
 request_key uuid PRIMARY KEY REFERENCES persist06_cloud_ops.reception_receipts(request_key),
 business_id uuid NOT NULL,reason text,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

-- Source: docs/persist06/PERSIST06_REPARTO_DISPOSABLE.sql
CREATE TABLE persist06_cloud_ops.route_runs(
 id uuid PRIMARY KEY,load_id uuid NOT NULL UNIQUE REFERENCES persist06_cloud_ops.loads(id),driver_id uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id),
 version bigint NOT NULL DEFAULT 0 CHECK(version>=0)
);

CREATE TABLE persist06_cloud_ops.route_stops(
 id uuid PRIMARY KEY,route_id uuid NOT NULL REFERENCES persist06_cloud_ops.route_runs(id),order_ref text NOT NULL,customer_ref text NOT NULL,
 planned_sequence bigint NOT NULL CHECK(planned_sequence>0),actual_sequence bigint CHECK(actual_sequence>0),
 observed_at timestamptz,arrival_source text CHECK(arrival_source IN ('AUTO','MANUAL')),
 UNIQUE(route_id,planned_sequence),UNIQUE(route_id,actual_sequence),UNIQUE(route_id,order_ref)
);

CREATE TABLE persist06_cloud_ops.route_lines(
 id uuid PRIMARY KEY,stop_id uuid NOT NULL REFERENCES persist06_cloud_ops.route_stops(id),assignment_id uuid NOT NULL REFERENCES persist06_cloud_ops.assignments(id),
 reservation_id uuid NOT NULL,demand_id uuid NOT NULL,bucket_id uuid NOT NULL,
 version bigint NOT NULL DEFAULT 0 CHECK(version>=0),
 FOREIGN KEY(reservation_id,demand_id,bucket_id) REFERENCES persist06_cloud_inventory.inventory_reservation_lines(reservation_id,demand_id,bucket_id),
 UNIQUE(reservation_id,demand_id,bucket_id)
);

CREATE TABLE persist06_cloud_ops.route_grants(
 actor uuid REFERENCES persist06_cloud_identity.profiles(id),route_id uuid REFERENCES persist06_cloud_ops.route_runs(id),
 operation text CHECK(operation IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT','READ')),
 PRIMARY KEY(actor,route_id,operation)
);

CREATE TABLE persist06_cloud_ops.route_evidence(
 id uuid PRIMARY KEY,route_id uuid NOT NULL REFERENCES persist06_cloud_ops.route_runs(id),purpose text NOT NULL CHECK(purpose IN ('DELIVERY','RETURN')),
 sha256 text NOT NULL CHECK(sha256~'^[0-9a-f]{64}$'),fixture_only boolean NOT NULL CHECK(fixture_only)
);

CREATE TABLE persist06_cloud_ops.route_recipients(
 id uuid PRIMARY KEY,stop_id uuid NOT NULL REFERENCES persist06_cloud_ops.route_stops(id),source_demand_id uuid NOT NULL UNIQUE REFERENCES persist06_cloud_inventory.inventory_demands(id),
 source_revision text NOT NULL CHECK(length(source_revision)>0)
);

CREATE TABLE persist06_cloud_ops.route_events(
 request_key uuid PRIMARY KEY,route_id uuid NOT NULL REFERENCES persist06_cloud_ops.route_runs(id),stop_id uuid NOT NULL REFERENCES persist06_cloud_ops.route_stops(id),
 line_id uuid REFERENCES persist06_cloud_ops.route_lines(id),actor uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id),
 operation text NOT NULL CHECK(operation IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT')),
 quantity bigint NOT NULL CHECK(quantity>=0),delivery_key uuid REFERENCES persist06_cloud_ops.route_events(request_key),
 recipient_id uuid REFERENCES persist06_cloud_ops.route_recipients(id),evidence_id uuid UNIQUE REFERENCES persist06_cloud_ops.route_evidence(id),
 reason text,outcome text CHECK(outcome IN ('ENTREGADO','PARCIAL','RECHAZADO')),
 fingerprint text NOT NULL CHECK(fingerprint~'^[0-9a-f]{64}$'),result jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX route_one_delivery ON persist06_cloud_ops.route_events(line_id) WHERE operation='DELIVER';

CREATE TABLE persist06_cloud_ops.route_handoffs(
 id uuid PRIMARY KEY REFERENCES persist06_cloud_ops.route_events(request_key),line_id uuid NOT NULL REFERENCES persist06_cloud_ops.route_lines(id),
 quantity bigint NOT NULL CHECK(quantity>0),accepted_key uuid UNIQUE REFERENCES persist06_cloud_ops.route_events(request_key),
 inventory_return_id uuid UNIQUE REFERENCES persist06_cloud_inventory.inventory_returns(id)
);

-- Source: docs/persist06/PERSIST06_IDENTITY_DISPOSABLE.sql
ALTER TABLE persist06_cloud_ops.grants ADD COLUMN expires_at timestamptz,ADD COLUMN revoked_at timestamptz;

ALTER TABLE persist06_cloud_ops.reception_grants ADD COLUMN expires_at timestamptz,ADD COLUMN revoked_at timestamptz;

ALTER TABLE persist06_cloud_ops.route_grants ADD COLUMN expires_at timestamptz,ADD COLUMN revoked_at timestamptz;

-- Source: docs/persist06/PERSIST06_DISPATCH_READ_DISPOSABLE.sql
CREATE TABLE persist06_cloud_ops.dispatch_offers(
 load_id uuid NOT NULL REFERENCES persist06_cloud_ops.loads(id),
 demand_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_demands(id),
 bucket_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_buckets(id),
 PRIMARY KEY(load_id,demand_id,bucket_id)
);

-- Source: docs/persist06/PERSIST06_OPERATIONS_READ_DISPOSABLE.sql
CREATE TABLE persist06_cloud_ops.reception_contexts(
 lot_id uuid PRIMARY KEY REFERENCES persist06_cloud_ops.reception_lots(id),
 ticket_id uuid NOT NULL UNIQUE REFERENCES persist06_cloud_ops.reception_tickets(id),
 container_id uuid NOT NULL,bucket_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_buckets(id),arrival_ref text NOT NULL
);

CREATE TABLE persist06_cloud_ops.route_return_targets(
 line_id uuid PRIMARY KEY REFERENCES persist06_cloud_ops.route_lines(id),
 destination_bucket_id uuid NOT NULL REFERENCES persist06_cloud_inventory.inventory_buckets(id)
);

-- docs/persist06/PERSIST06_HOSTED_READ_GATE_DISPOSABLE.sql
CREATE TABLE persist06_cloud_gate.control(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL,expires_at timestamptz NOT NULL);

-- docs/persist06/PERSIST06_HOSTED_READ_GATE_DISPOSABLE.sql
CREATE TABLE persist06_cloud_gate.signing_key(singleton boolean PRIMARY KEY CHECK(singleton),secret bytea NOT NULL CHECK(octet_length(secret)=32));

-- Explicit real Auth actor -> synthetic principal mapping. No FK or grant to auth/public.
CREATE TABLE persist06_cloud_gate.actor_bindings(
 auth_actor uuid PRIMARY KEY, principal_id uuid NOT NULL UNIQUE REFERENCES persist06_cloud_identity.profiles(id) ON DELETE RESTRICT,
 expires_at timestamptz NOT NULL, revoked_at timestamptz
);
CREATE TABLE persist06_cloud_gate.admissions(
 actor uuid NOT NULL REFERENCES persist06_cloud_gate.actor_bindings(auth_actor) ON DELETE RESTRICT,
 session_id uuid NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz,
 PRIMARY KEY(actor,session_id)
);
-- Dataset guard, not a substitute for future permission checks.
ALTER TABLE persist06_cloud_inventory.inventory_buckets ADD CONSTRAINT p06_cloud_synthetic_scope CHECK(scope_id='SYNTHETIC_QA');

-- No policies intentionally: no client or runtime access until a separate reviewed migration.
DO $rls$ DECLARE r record; BEGIN
 FOR r IN SELECT n.nspname,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate') AND c.relkind='r' LOOP
  EXECUTE format('ALTER TABLE %I.%I ENABLE ROW LEVEL SECURITY',r.nspname,r.relname);
  EXECUTE format('ALTER TABLE %I.%I FORCE ROW LEVEL SECURITY',r.nspname,r.relname);
 END LOOP;
END $rls$;
REVOKE ALL ON ALL TABLES IN SCHEMA persist06_cloud_identity FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA persist06_cloud_identity FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist06_cloud_identity FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_identity REVOKE ALL ON TABLES FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_identity REVOKE ALL ON SEQUENCES FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_identity REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA persist06_cloud_inventory FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA persist06_cloud_inventory FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist06_cloud_inventory FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_inventory REVOKE ALL ON TABLES FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_inventory REVOKE ALL ON SEQUENCES FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_inventory REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA persist06_cloud_ops FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA persist06_cloud_ops FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist06_cloud_ops FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_ops REVOKE ALL ON TABLES FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_ops REVOKE ALL ON SEQUENCES FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_ops REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL TABLES IN SCHEMA persist06_cloud_gate FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA persist06_cloud_gate FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist06_cloud_gate FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_gate REVOKE ALL ON TABLES FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_gate REVOKE ALL ON SEQUENCES FROM PUBLIC,anon,authenticated,service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA persist06_cloud_gate REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC,anon,authenticated,service_role;
INSERT INTO persist06_cloud_gate.control(singleton,enabled,expires_at) VALUES(true,false,clock_timestamp());
