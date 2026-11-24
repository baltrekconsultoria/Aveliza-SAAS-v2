-- Exact upstream DB02 branch SQL copied for isolated CI only.
-- DO NOT move this file into supabase/migrations or apply to hosted DB.
-- DB-02-M | T2 private structural foundation (same shared Aveliza Supabase).
-- TI waived backup gate on 2026-11-20. NO operational activation or frontend grants.
-- Deliberately NOT the DB-02-A design-only draft. No data writes to public/Auth.
-- No seed data, no user-facing endpoints, no access through PostgREST.
DO $guard$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 't2') THEN
    RAISE EXCEPTION 'DB02M refuses to overwrite existing t2 schema';
  END IF;
  IF to_regclass('public.profiles') IS NULL
     OR to_regclass('public.fleet_units') IS NULL THEN
    RAISE EXCEPTION 'DB02M requires existing public profiles and fleet_units';
  END IF;
END
$guard$;

CREATE SCHEMA t2;
REVOKE ALL ON SCHEMA t2 FROM PUBLIC, anon, authenticated, service_role;

-- Skeleton identity for loads; complete T2 business/stock schema stays gated by P01.
-- UNIQUE previous_load_id guarantees one successor, but NOT its business validity.
CREATE TABLE t2.loads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fleet_unit_id uuid NULL REFERENCES public.fleet_units(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  previous_load_id uuid NULL REFERENCES t2.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  assigned_driver_profile_id uuid NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  created_by uuid NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT t2_load_not_self CHECK (previous_load_id IS NULL OR previous_load_id <> id),
  CONSTRAINT t2_load_one_successor UNIQUE (previous_load_id)
);
CREATE INDEX t2_load_fleet_idx ON t2.loads(fleet_unit_id, created_at DESC);

-- AUXILIAR can be any explicitly approved existing active account; app_role unchanged.
-- CHOFER duty is not by itself authorization to a load.
CREATE TABLE t2.operational_duties (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  duty_code text NOT NULL CHECK (duty_code IN ('AUXILIAR','CHOFER')),
  assigned_by uuid NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  valid_until timestamptz NULL,
  revoked_at timestamptz NULL,
  revoked_by uuid NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  reason text NULL CHECK (reason IS NULL OR length(reason) <= 500),
  CONSTRAINT t2_duty_dates CHECK (valid_until IS NULL OR valid_until > assigned_at),
  CONSTRAINT t2_duty_revoke_dates CHECK (revoked_at IS NULL OR revoked_at >= assigned_at),
  CONSTRAINT t2_duty_revoke_actor CHECK (revoked_at IS NULL OR revoked_by IS NOT NULL)
);
-- Expired but non-revoked duties must be closed explicitly before regrant.
CREATE UNIQUE INDEX t2_duty_one_unrevoked_idx
  ON t2.operational_duties(profile_id, duty_code) WHERE revoked_at IS NULL;

-- All action grants are load-specific. No global/wildcard action grants.
CREATE TABLE t2.action_grants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  load_id uuid NOT NULL REFERENCES t2.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  action_code text NOT NULL CHECK (action_code IN
    ('transfer.record','empty.record','return.release','departure.approve','load.create_next')),
  grant_mode text NOT NULL CHECK (grant_mode IN ('MANUAL','INHERITED')),
  inherited_from_grant_id uuid NULL REFERENCES t2.action_grants(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  granted_by uuid NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  granted_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NULL,
  revoked_at timestamptz NULL,
  revoked_by uuid NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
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
-- Expired grants need an explicit transactional close before a new grant.
CREATE UNIQUE INDEX t2_grant_one_unrevoked_idx
  ON t2.action_grants(profile_id,load_id,action_code) WHERE revoked_at IS NULL;
CREATE INDEX t2_grant_origin_idx ON t2.action_grants(inherited_from_grant_id);
CREATE INDEX t2_grant_load_idx ON t2.action_grants(load_id,action_code);

-- Request-key uniqueness and canonical hashes are the backend idempotency envelope.
-- Not a substitute for transactional operation code.
CREATE TABLE t2.permission_operations (
  request_key uuid PRIMARY KEY,
  operation_type text NOT NULL CHECK (operation_type IN
    ('duty.assign','duty.revoke','grant','revoke','load.create_next')),
  payload_sha256 text NOT NULL CHECK (payload_sha256 ~ '^[0-9a-f]{64}$'),
  actor_profile_id uuid NOT NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  result_json jsonb NULL CHECK (result_json IS NULL OR jsonb_typeof(result_json) = 'object'),
  received_at timestamptz NOT NULL DEFAULT now(),
  committed_at timestamptz NULL,
  CONSTRAINT t2_op_result_coherence CHECK
    ((committed_at IS NULL AND result_json IS NULL)
      OR (committed_at IS NOT NULL AND result_json IS NOT NULL))
);

-- Privileged backend only; do not store credentials, token contents or PII blobs.
CREATE TABLE t2.permission_audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type text NOT NULL CHECK (event_type IN
    ('DUTY_ASSIGNED','DUTY_REVOKED','MANUAL_GRANTED','AUTO_INHERITED',
     'REVOKED_LOAD','REVOKED_SUBTREE','DENIED')),
  actor_profile_id uuid NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  subject_profile_id uuid NULL REFERENCES public.profiles(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  grant_id uuid NULL REFERENCES t2.action_grants(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  source_load_id uuid NULL REFERENCES t2.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  target_load_id uuid NULL REFERENCES t2.loads(id) ON UPDATE RESTRICT ON DELETE RESTRICT,
  request_key uuid NULL,
  reason text NULL CHECK (reason IS NULL OR length(reason) <= 500),
  occurred_at timestamptz NOT NULL DEFAULT now(),
  details jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(details) = 'object')
);
CREATE INDEX t2_permission_audit_time_idx
  ON t2.permission_audit_events(occurred_at DESC);
CREATE INDEX t2_permission_audit_grant_idx
  ON t2.permission_audit_events(grant_id,occurred_at DESC);

-- Private, fail-closed by design: RLS enabled AND forced; zero allow policies.
ALTER TABLE t2.loads ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.loads FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.operational_duties ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.operational_duties FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.action_grants ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.action_grants FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.permission_operations ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.permission_operations FORCE ROW LEVEL SECURITY;
ALTER TABLE t2.permission_audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2.permission_audit_events FORCE ROW LEVEL SECURITY;

REVOKE ALL ON ALL TABLES IN SCHEMA t2 FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA t2 FROM PUBLIC, anon, authenticated, service_role;
-- Any future SQL functions must be separately audited and explicitly REVOKE EXECUTE.
-- Absolutely NO RLS allow policies, GRANTs, security definer functions, or real data seeding.
