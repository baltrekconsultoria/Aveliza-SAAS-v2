\set ON_ERROR_STOP on
DO $$ BEGIN
 IF (SELECT count(*) FROM f31_ledger.program)<>1 OR (SELECT count(*) FROM f31_ledger.audit)<>1 OR (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r1')<>15 THEN RAISE EXCEPTION 'unexpected race effects'; END IF;
END $$;
SELECT 'F31_LEDGER_RACE_PASS' AS result;
