-- DB-02-N G4: READ-ONLY in-memory recursive cascade smoke test.
-- NO CREATE/INSERT/UPDATE/DELETE, no real grant IDs, no temporary tables.
-- This tests the shape of the recursive C-001 -> C-002 -> C-003 traversal;
-- DOES NOT demonstrate real private_revoke_preview or JWT invalidation.
WITH RECURSIVE fixture(id,parent_id,revoked_at) AS (
  VALUES
    ('00000000-0000-4000-8000-000000000001'::uuid,NULL::uuid,NULL::timestamptz),
    ('00000000-0000-4000-8000-000000000002'::uuid,'00000000-0000-4000-8000-000000000001'::uuid,NULL::timestamptz),
    ('00000000-0000-4000-8000-000000000003'::uuid,'00000000-0000-4000-8000-000000000002'::uuid,NULL::timestamptz),
    ('00000000-0000-4000-8000-000000000004'::uuid,NULL::uuid,NULL::timestamptz)
), scenarios(name,root_id,mode,expected) AS (
  VALUES
    ('ancestor_SUBTREE','00000000-0000-4000-8000-000000000001'::uuid,'SUBTREE',3),
    ('middle_SUBTREE','00000000-0000-4000-8000-000000000002'::uuid,'SUBTREE',2),
    ('leaf_SUBTREE','00000000-0000-4000-8000-000000000003'::uuid,'SUBTREE',1),
    ('ancestor_LOAD_ONLY','00000000-0000-4000-8000-000000000001'::uuid,'LOAD_ONLY',1)
), chain(scenario_name,id,path) AS (
  SELECT s.name,g.id,ARRAY[g.id] FROM scenarios s JOIN fixture g ON g.id=s.root_id
  UNION ALL
  SELECT ch.scenario_name,c.id,ch.path||c.id
  FROM chain ch JOIN fixture c ON c.parent_id=ch.id
  JOIN scenarios s ON s.name=ch.scenario_name
  WHERE s.mode='SUBTREE' AND NOT c.id=ANY(ch.path)
)
SELECT s.name,s.mode,s.expected,count(g.id)::int AS affected,
       count(g.id)=s.expected AS passed
FROM scenarios s JOIN chain c ON c.scenario_name=s.name
JOIN fixture g ON g.id=c.id AND g.revoked_at IS NULL
GROUP BY s.name,s.mode,s.expected ORDER BY s.name;

-- Expected all passed=true:
-- ancestor_LOAD_ONLY: 1
-- ancestor_SUBTREE: 3
-- middle_SUBTREE: 2
-- leaf_SUBTREE: 1
-- To close G4 fully: actual PostgreSQL private_revoke_preview + private_permission_command
-- over 3 persisted QA generations in a disposable Postgres instance,
-- including idempotency and same-JWT authorization denial after subtree revoke.
