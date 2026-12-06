\set ON_ERROR_STOP on
SELECT set_config('f32.fixture.expected_qty', :'expected_qty', false);
DO $$ DECLARE expected numeric:=current_setting('f32.fixture.expected_qty')::numeric; BEGIN
 IF (SELECT planned FROM f31_ledger.resource WHERE id='r1')<>15 OR NOT (SELECT conflict FROM f32_lab.resource_state WHERE resource_id='r1') OR (SELECT quantity FROM f31_ledger.program WHERE id='p1')<>expected OR (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r1')<>expected OR (SELECT count(*) FROM f32_lab.program_history WHERE program_id='p1')<>(CASE WHEN expected=19 THEN 2 ELSE 1 END) THEN RAISE EXCEPTION 'unexpected race state'; END IF;
END $$;
SELECT 'F32_CAPACITY_RACE_PASS' AS result;
