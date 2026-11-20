-- DB-02-A / Aveliza T2: DESIGN-ONLY DRAFT. NOT A MIGRATION.
-- DO NOT execute against production or customer Supabase.
-- File deliberately located under docs/db02a/, NOT supabase/migrations/.
-- Schema T2, identifiers, types and status strings are PROPOSALS, not business-approved.
--
-- Safety fuse: opening transaction deliberately aborts, preventing persistence
-- even if this entire file is accidentally submitted to a SQL editor.
-- In a specifically authorized ISOLATED test database only, the operator may
-- remove the DO guard below to inspect/exercise SQL; keep ROLLBACK in place.
-- For an actual approved migration, regenerate via 'supabase migration new'
-- after checking CLI --help; DO NOT copy this file as-is into migrations/.
BEGIN;
DO $db02a_no_execute$
BEGIN
  RAISE EXCEPTION
    'DB02A DESIGN ONLY: non-executable; do not run in Supabase. Isolated QA and approval required.';
END;
$db02a_no_execute$;

-- Each line after the fuse is intentionally unreachable until manual QA authorization.
CREATE SCHEMA t2;
REVOKE ALL ON SCHEMA t2 FROM PUBLIC, anon, authenticated;

-- 1. One load identity per physical DEPARTURE; preparation may precede departure.
-- Reusing the same fleet unit for a later trip does NOT mean reusing load id.
CREATE TABLE t2.loads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fleet_unit_id uuid NULL
    REFERENCES public.fleet_units(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  previous_load_id uuid NULL
    REFERENCES t2.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  created_by uuid NULL
    REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT t2_loads_not_own_predecessor
    CHECK (previous_load_id IS NULL OR previous_load_id <> id)
);
CREATE INDEX t2_loads_fleet_idx ON t2.loads(fleet_unit_id, created_at DESC);
CREATE INDEX t2_loads_prev_idx ON t2.loads(previous_load_id);

-- 2. Physical origin/destination references. Other catalog IDs are *not*
-- asserted to exist in public.destinations/public.origins or sales SharePoint.
-- All non-mobile places require an explicit external reference, which will be
-- mapped to real catalogs during later integration approval.
CREATE TABLE t2.locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  load_id uuid NULL
    REFERENCES t2.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  external_system text NULL,
  external_key text NULL,
  label text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT t2_locations_kind_ck
    CHECK (kind IN ('MOBILE_LOAD', 'FIXED', 'T1_SOURCE', 'CUSTOMER')),
  CONSTRAINT t2_locations_label_ck
    CHECK (length(btrim(label)) BETWEEN 1 AND 160),
  CONSTRAINT t2_locations_target_ck
    CHECK (
      (kind = 'MOBILE_LOAD'
        AND load_id IS NOT NULL
        AND external_system IS NULL
        AND external_key IS NULL)
      OR
      (kind <> 'MOBILE_LOAD'
        AND load_id IS NULL
        AND external_system IS NOT NULL
        AND length(btrim(external_system)) BETWEEN 1 AND 80
        AND external_key IS NOT NULL
        AND length(btrim(external_key)) BETWEEN 1 AND 160)
    ),
  CONSTRAINT t2_locations_mobile_unique UNIQUE(load_id)
);
-- WARNING: external references intentionally NOT unique until source semantics agreed.

-- 3. Idempotency envelope; this alone does NOT enforce balance consistency
-- or replay behavior. Server-side transaction handling belongs to DB-02-B.
CREATE TABLE t2.operation_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_key uuid NOT NULL UNIQUE,
  request_kind text NOT NULL,
  canonical_sha256 text NOT NULL,
  requested_by uuid NULL
    REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  received_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT t2_op_request_kind_ck
    CHECK (length(btrim(request_kind)) BETWEEN 1 AND 80),
  CONSTRAINT t2_op_request_hash_ck
    CHECK (canonical_sha256 ~ '^[0-9a-f]{64}$')
);

-- 4. Physically meaningful movement: source and destination must differ.
-- NO automatic stock debit/credit; cannot be booked without future
-- business validation, concurrency guard, permission checking and audit.
CREATE TABLE t2.movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  operation_request_id uuid NOT NULL UNIQUE
    REFERENCES t2.operation_requests(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  source_location_id uuid NOT NULL
    REFERENCES t2.locations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  target_location_id uuid NOT NULL
    REFERENCES t2.locations(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  movement_kind text NOT NULL,
  recorded_by uuid NULL
    REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  happened_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT t2_movements_distinct_endpoints_ck
    CHECK (source_location_id <> target_location_id),
  CONSTRAINT t2_movements_kind_ck
    CHECK (length(btrim(movement_kind)) BETWEEN 1 AND 80)
);
CREATE INDEX t2_movements_source_idx ON t2.movements(source_location_id, happened_at);
CREATE INDEX t2_movements_target_idx ON t2.movements(target_location_id, happened_at);

-- 5. A line is one measurable quantity WITH UNIT. It is NOT a weighed value.
-- Product FK left optional until T2/T1 product taxonomy is formally mapped.
-- Individual javas/birds/kg are intentionally not automatically convertible.
CREATE TABLE t2.movement_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movement_id uuid NOT NULL
    REFERENCES t2.movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  line_no integer NOT NULL,
  product_id uuid NULL
    REFERENCES public.products(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  product_source_ref text NULL,
  condition_code text NULL,
  source_trace_ref text NULL,
  quantity numeric(18,3) NOT NULL,
  quantity_unit text NOT NULL,
  CONSTRAINT t2_movement_lines_no_ck CHECK (line_no > 0),
  CONSTRAINT t2_movement_lines_quantity_ck CHECK (quantity > 0),
  CONSTRAINT t2_movement_lines_unit_ck
    CHECK (length(btrim(quantity_unit)) BETWEEN 1 AND 32),
  CONSTRAINT t2_movement_lines_product_ck
    CHECK (product_id IS NOT NULL OR nullif(btrim(product_source_ref),'') IS NOT NULL),
  CONSTRAINT t2_movement_lines_unique_line UNIQUE(movement_id, line_no)
);
CREATE INDEX t2_movement_lines_product_idx
  ON t2.movement_lines(product_id, quantity_unit);

-- 6. Independent LOAD lifecycle events; status transitions not yet approved.
-- Do not create "CLOSED" automatically because earlier load may remain
-- unliquidated after its complete return/transfer.
CREATE TABLE t2.load_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id uuid NOT NULL
    REFERENCES t2.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  event_kind text NOT NULL,
  occurred_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  actor_profile_id uuid NULL
    REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  external_actor_label text NULL,
  CONSTRAINT t2_load_events_kind_ck
    CHECK (length(btrim(event_kind)) BETWEEN 1 AND 80),
  CONSTRAINT t2_load_events_actor_ck
    CHECK (actor_profile_id IS NOT NULL
      OR nullif(btrim(external_actor_label),'') IS NOT NULL)
);
CREATE INDEX t2_load_events_history_idx
  ON t2.load_events(load_id, occurred_at, id);

-- 7. Operational measurement evidence ONLY, not CONTROL or balance itself.
-- Measured gross/tare/net distinctions depend on HW04 protocol and business
-- validation. At least one actually MEASURED kg value must exist.
-- There is no obligation to attach this record to direct T2->T2 movement.
CREATE TABLE t2.weighing_evidence (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  movement_id uuid NOT NULL
    REFERENCES t2.movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  measured_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  scale_code text NULL,
  gross_kg numeric(18,3) NULL,
  tare_kg numeric(18,3) NULL,
  net_kg numeric(18,3) NULL,
  measurement_source text NOT NULL,
  stability_verified boolean NOT NULL DEFAULT false,
  recorded_by uuid NULL
    REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  CONSTRAINT t2_weighing_some_measurement_ck
    CHECK (num_nonnulls(gross_kg, tare_kg, net_kg) >= 1),
  CONSTRAINT t2_weighing_gross_ck CHECK (gross_kg IS NULL OR gross_kg >= 0),
  CONSTRAINT t2_weighing_tare_ck CHECK (tare_kg IS NULL OR tare_kg >= 0),
  CONSTRAINT t2_weighing_net_ck CHECK (net_kg IS NULL OR net_kg >= 0),
  CONSTRAINT t2_weighing_source_ck
    CHECK (length(btrim(measurement_source)) BETWEEN 1 AND 80)
);
CREATE INDEX t2_weighing_by_movement_idx ON t2.weighing_evidence(movement_id);

-- 8. CONTROL is a separate repesada observation. It cannot produce
-- stock movement or approve departure: NO movement-side triggers/foreign
-- keys from t2.movements to t2.control_checks.
CREATE TABLE t2.control_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  compared_weighing_id uuid NULL
    REFERENCES t2.weighing_evidence(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  compared_movement_id uuid NULL
    REFERENCES t2.movements(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  observed_kg numeric(18,3) NOT NULL,
  scale_code text NULL,
  observed_at timestamptz NOT NULL,
  checked_by uuid NULL
    REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT t2_control_target_ck
    CHECK (compared_weighing_id IS NOT NULL OR compared_movement_id IS NOT NULL),
  CONSTRAINT t2_control_observed_ck CHECK (observed_kg >= 0)
);
CREATE INDEX t2_control_by_weighing_idx
  ON t2.control_checks(compared_weighing_id);

-- 9. Manual certification of physically empty truck by CLIENT.
-- Client physical certifier need not have a Supabase account; a distinct
-- authenticated recorder/approver can later be required by service logic.
-- This event does NOT imply ledger zero or approved settlement.
CREATE TABLE t2.empty_certifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id uuid NOT NULL
    REFERENCES t2.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  certifier_label text NOT NULL,
  certified_at timestamptz NOT NULL,
  recorded_by uuid NULL
    REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  note text NULL,
  CONSTRAINT t2_empty_cert_label_ck
    CHECK (length(btrim(certifier_label)) BETWEEN 1 AND 160)
);
CREATE INDEX t2_empty_cert_load_idx
  ON t2.empty_certifications(load_id, certified_at DESC);

-- 10. Authorization is independent of empty certification and return.
-- Business "Auxiliar" is NOT a new app_role, and mapping is pending.
-- Presence of this row cannot itself authorize a departure yet.
CREATE TABLE t2.departure_approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  load_id uuid NOT NULL
    REFERENCES t2.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  previous_load_id uuid NULL
    REFERENCES t2.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  approved_by uuid NOT NULL
    REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  approved_at timestamptz NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT t2_approval_diff_load_ck
    CHECK (previous_load_id IS NULL OR previous_load_id <> load_id)
);
CREATE INDEX t2_approval_load_idx
  ON t2.departure_approvals(load_id, approved_at DESC);

-- 11. Append-only INTENT: no UPDATE or DELETE grants/policies.
-- Physical immutability across elevated DB owners still needs a reviewed
-- privileged path and/or triggers in DB-02-B, not claimed here.
CREATE TABLE t2.audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_kind text NOT NULL,
  subject_id uuid NOT NULL,
  action_kind text NOT NULL,
  actor_profile_id uuid NULL
    REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  external_actor_label text NULL,
  occurred_at timestamptz NOT NULL DEFAULT now(),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  CONSTRAINT t2_audit_subject_ck
    CHECK (length(btrim(subject_kind)) BETWEEN 1 AND 80),
  CONSTRAINT t2_audit_action_ck
    CHECK (length(btrim(action_kind)) BETWEEN 1 AND 80),
  CONSTRAINT t2_audit_actor_ck
    CHECK (actor_profile_id IS NOT NULL
      OR nullif(btrim(external_actor_label),'') IS NOT NULL),
  CONSTRAINT t2_audit_details_ck
    CHECK (jsonb_typeof(details) = 'object')
);
CREATE INDEX t2_audit_lookup_idx
  ON t2.audit_events(subject_kind, subject_id, occurred_at);

-- 12. ZERO GRANTS, ZERO POLICIES. Not exposed to REST by default.
-- This is intentionally a 'deny-all' structural draft, NOT operational RLS.
ALTER TABLE t2.loads ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.operation_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.movement_lines ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.load_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.weighing_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.control_checks ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.empty_certifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.departure_approvals ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.audit_events ENABLE ROW LEVEL SECURITY;

ALTER TABLE t2.loads FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.locations FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.operation_requests FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.movements FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.movement_lines FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.load_events FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.weighing_evidence FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.control_checks FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.empty_certifications FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.departure_approvals FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.audit_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA t2 FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA t2 FROM PUBLIC, anon, authenticated;
-- No CREATE POLICY, no GRANT, no SECURITY DEFINER, no service_role frontend.
-- Do not add new values to public.app_role.
--
-- Missing by design: approved balance dimensions, client-specific sales keys,
-- stock ledger/aggregates, reconciliation, load transition triggers,
-- correction/reversal, settlement/merma, provincial buyer, online API, RLS
-- ownership predicates, authenticated Auxiliar mapping, real weighings (HW04).
-- All those are gated by functional validation and isolated tests.
ROLLBACK;
