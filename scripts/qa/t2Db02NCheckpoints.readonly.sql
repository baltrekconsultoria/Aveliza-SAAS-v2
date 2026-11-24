-- DB-02-N: inspection-only checkpoints for TI, never DML or DDL.
-- Run BEFORE creating C-002 and AGAIN AFTER HTTP/JWT tests.
-- Snapshot contains aggregate QA evidence, no account credentials or personal data.
-- The only authorized fixture is the single root C-001 in t2.loads.
WITH root AS (
  SELECT id, fleet_unit_id, assigned_driver_profile_id
  FROM t2.loads WHERE previous_load_id IS NULL
), successor AS (
  SELECT c.*
  FROM t2.loads c
  JOIN root r ON c.previous_load_id = r.id
), inherited AS (
  SELECT g.id, g.profile_id, g.load_id, g.action_code, g.inherited_from_grant_id,
         g.revoked_at, g.expires_at
  FROM t2.action_grants g
  JOIN successor s ON s.id = g.load_id
  WHERE g.grant_mode = 'INHERITED'
)
SELECT
 (SELECT count(*)::int FROM root) AS root_count,
 (SELECT count(*)::int FROM successor) AS successor_count,
 (SELECT count(*)::int FROM t2.load_readiness r JOIN root l ON l.id=r.load_id
  WHERE r.physically_empty_certified AND r.balance_zero_verified) AS certified_root_count,
 (SELECT count(*)::int FROM t2.action_grants g JOIN root l ON l.id=g.load_id
  WHERE g.action_code='load.create_next' AND g.revoked_at IS NULL
    AND (g.expires_at IS NULL OR g.expires_at>now())) AS active_create_next,
 (SELECT count(*)::int FROM t2.action_grants g JOIN root l ON l.id=g.load_id
  WHERE g.profile_id=l.assigned_driver_profile_id
    AND g.action_code IN ('transfer.record','empty.record')
    AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>now())) AS active_root_driver_grants,
 (SELECT count(*)::int FROM inherited) AS inherited_grants,
 (SELECT count(*)::int FROM inherited i JOIN t2.action_grants g ON g.id=i.inherited_from_grant_id
  JOIN root r ON r.id=g.load_id
  WHERE g.profile_id=i.profile_id AND g.action_code=i.action_code
    AND i.profile_id=r.assigned_driver_profile_id) AS valid_inheritance_links,
 (SELECT count(*)::int FROM inherited
  WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at>now())) AS active_inherited,
 (SELECT count(*)::int FROM inherited WHERE revoked_at IS NOT NULL) AS revoked_inherited,
 (SELECT count(*)::int FROM t2.permission_operations WHERE operation_type='load.create_next') AS create_next_receipts,
 (SELECT count(*)::int FROM t2.permission_operations WHERE operation_type='revoke') AS revoke_receipts,
 (SELECT count(*)::int FROM t2.permission_audit_events WHERE event_type='AUTO_INHERITED') AS inherited_audit_events,
 (SELECT count(*)::int FROM t2.permission_audit_events WHERE event_type IN ('REVOKED_SUBTREE','REVOKED_LOAD')) AS revoke_audit_events,
 (SELECT count(*)::int FROM successor s JOIN root r ON s.fleet_unit_id=r.fleet_unit_id
    AND s.assigned_driver_profile_id=r.assigned_driver_profile_id) AS same_truck_same_driver
;
-- Expected BEFORE race: root=1, successor=0, certified_root=1, active_create_next=1,
-- active_root_driver_grants=2, inherited=0.
-- Expected AFTER successful race BEFORE revocation: root=1, successor=1,
-- inherited=2, valid_inheritance_links=2, active_inherited=2,
-- create_next_receipts=1, inherited_audit_events=2, same_truck_same_driver=1.
-- Expected AFTER two explicit QA revocations on C-002: revoked_inherited=2,
-- active_inherited=0, revoke_receipts=2, revoke_audit_events increased by 2,
-- root grants still active. A SUBTREE revoke on a leaf is NOT evidence of
-- descendant cascade; that test needs another safe isolated fixture.
