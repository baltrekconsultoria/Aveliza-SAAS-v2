\set ON_ERROR_STOP on
DO $$ BEGIN
 IF (SELECT revision FROM f30_lab.days WHERE day='2030-01-30')<>1
 OR (SELECT count(*) FROM f30_lab.history WHERE day='2030-01-30')<>1
 OR (SELECT count(*) FROM f30_lab.audit WHERE day='2030-01-30')<>1
 OR (SELECT count(*) FROM f30_lab.receipts WHERE day='2030-01-30')<>1
 OR (SELECT (snapshot#>>'{distributions,0,quantity}')::numeric FROM f30_lab.history WHERE day='2030-01-30' AND revision=1)<>20
 THEN RAISE EXCEPTION 'race invariant failed'; END IF;
END $$;
SELECT 'F30_RACE_PASS';
