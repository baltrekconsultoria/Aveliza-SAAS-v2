-- DB-02-N: read-only IDs needed by local QA revocation script AFTER C-002 race.
-- Synthetic C-001 ONLY. Returns no JWT, user email or private Auth information.
-- Do not post raw UUIDs in chat or attach them to public issues.
SELECT
 c.id AS qa_c002_load_id,
 max(g.id::text) FILTER (WHERE g.action_code='transfer.record') AS qa_c002_transfer_grant_id,
 max(g.id::text) FILTER (WHERE g.action_code='empty.record') AS qa_c002_empty_grant_id,
 count(g.id)::int AS inherited_grant_count
FROM t2.loads c
JOIN t2.loads root ON root.id=c.previous_load_id
LEFT JOIN t2.action_grants g ON g.load_id=c.id AND g.grant_mode='INHERITED'
WHERE root.id='10608e68-cd0d-4add-9979-44853e427d6d'::uuid
GROUP BY c.id
ORDER BY c.id;
-- Expected after race BEFORE revocations: exactly 1 row with both grant IDs
-- non-null and inherited_grant_count = 2. Otherwise: STOP and reconcile.
