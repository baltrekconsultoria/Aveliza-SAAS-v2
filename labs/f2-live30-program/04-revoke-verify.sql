\set ON_ERROR_STOP on
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM f30_lab.scopes WHERE actor='40000000-0000-0000-0000-000000000001' AND day='2030-01-31' AND kind='resource' AND object_id='rev-resource' AND revoked_at IS NOT NULL)
 OR (SELECT revision FROM f30_lab.days WHERE day='2030-01-31')<>0
 OR EXISTS (SELECT 1 FROM f30_lab.history WHERE day='2030-01-31')
 OR EXISTS (SELECT 1 FROM f30_lab.audit WHERE day='2030-01-31')
 OR EXISTS (SELECT 1 FROM f30_lab.receipts WHERE day='2030-01-31')
 THEN RAISE EXCEPTION 'revocation race invariant failed'; END IF;
END $$;
SELECT 'F30_REVOKE_RACE_PASS';
