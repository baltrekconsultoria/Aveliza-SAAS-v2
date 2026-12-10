\set ON_ERROR_STOP on
INSERT INTO f31_ledger.day_lock VALUES ('2026-12-01');
INSERT INTO f31_ledger.demand VALUES ('d1','v1','male','JABAS',30);
INSERT INTO f31_ledger.resource VALUES ('r1','source-a','male','JABAS',25);
INSERT INTO f31_ledger.resource_ledger VALUES ('r1',0);
INSERT INTO f32_lab.resource_state(resource_id) VALUES ('r1');
INSERT INTO f32_lab.order_ref VALUES ('2026-12-01','d1','o1'),('2026-12-01','d1','o2');
INSERT INTO f32_lab.truck_ref VALUES ('2026-12-01','t1'),('2026-12-01','t2');
DO $$ DECLARE r jsonb; blocked boolean; old jsonb; BEGIN
 r:=f51_lab.save_program('00000000-0000-4000-8000-000000000001','p1','2026-12-01','d1','r1','v1',0,25,'[{"order":"o1","truck":"t1","quantity":15},{"order":"o2","truck":"t2","quantity":10}]');
 IF (r->>'revision')::int<>1 OR (r->>'replayed')::boolean THEN RAISE EXCEPTION 'initial revision'; END IF;
 r:=f51_lab.save_program('00000000-0000-4000-8000-000000000001','p1','2026-12-01','d1','r1','v1',0,25,'[{"order":"o1","truck":"t1","quantity":15},{"order":"o2","truck":"t2","quantity":10}]');
 IF NOT (r->>'replayed')::boolean OR (SELECT count(*) FROM f32_lab.program_history)<>1 THEN RAISE EXCEPTION 'save replay'; END IF;
 PERFORM f51_lab.capture('00000000-0000-4000-8000-000000000002','2026-12-01','p1','o1','t1',8);
 r:=f51_lab.capture('00000000-0000-4000-8000-000000000002','2026-12-01','p1','o1','t1',8);
 IF NOT (r->>'replayed')::boolean OR (SELECT count(*) FROM f51_lab.weighings)<>1 THEN RAISE EXCEPTION 'capture replay'; END IF;
 blocked:=false; BEGIN PERFORM f51_lab.capture('00000000-0000-4000-8000-000000000003','2026-12-01','p1','o1','t1',8); EXCEPTION WHEN invalid_parameter_value THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'overcapture'; END IF;
 old:=(SELECT snapshot FROM f32_lab.program_history WHERE program_id='p1' AND revision=1);
 blocked:=false; BEGIN PERFORM f51_lab.save_program('00000000-0000-4000-8000-000000000004','p1','2026-12-01','d1','r1','v1',1,20,'[{"order":"o1","truck":"t1","quantity":10}]'); EXCEPTION WHEN object_not_in_prerequisite_state THEN blocked:=true; END;
 IF NOT blocked OR (SELECT revision FROM f31_ledger.program WHERE id='p1')<>1 OR (SELECT count(*) FROM f51_lab.receipts)<>2 THEN RAISE EXCEPTION 'weighed change not atomic'; END IF;
 r:=f51_lab.save_program('00000000-0000-4000-8000-000000000005','p1','2026-12-01','d1','r1','v1',1,20,'[{"order":"o1","truck":"t1","quantity":15},{"order":"o2","truck":"t2","quantity":5}]');
 IF (r->>'revision')::int<>2 OR (SELECT snapshot FROM f32_lab.program_history WHERE program_id='p1' AND revision=1)<>old OR (SELECT quantity FROM f51_lab.weighings LIMIT 1)<>8 THEN RAISE EXCEPTION 'unweighed change'; END IF;
 IF (f51_lab.read_program('2026-12-01','p1')->'program'->>'revision')::int<>2 OR f51_lab.read_program('2026-12-02','p1') IS NOT NULL OR (f51_lab.read_receipt('2026-12-01','00000000-0000-4000-8000-000000000005')->>'revision')::int<>2 OR f51_lab.read_receipt('2026-12-02','00000000-0000-4000-8000-000000000005') IS NOT NULL THEN RAISE EXCEPTION 'recovery scope'; END IF;
 blocked:=false; BEGIN PERFORM f51_lab.save_program('00000000-0000-4000-8000-000000000007','p1','2026-12-01','d1','r1','v1',1,20,'[{"order":"o1","truck":"t1","quantity":15}]'); EXCEPTION WHEN serialization_failure THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'stale revision accepted'; END IF;
 blocked:=false; BEGIN PERFORM f51_lab.save_program('00000000-0000-4000-8000-000000000005','p1','2026-12-01','d1','r1','v1',1,19,'[]'); EXCEPTION WHEN invalid_parameter_value THEN blocked:=true; END;
 IF NOT blocked OR (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r1')<>20 THEN RAISE EXCEPTION 'idempotency conflict'; END IF;
END $$;
BEGIN;
SELECT f51_lab.capture('00000000-0000-4000-8000-000000000006','2026-12-01','p1','o2','t2',4);
ROLLBACK;
DO $$ BEGIN
 IF (SELECT count(*) FROM f51_lab.weighings)<>1 OR (SELECT count(*) FROM f51_lab.receipts)<>3 THEN RAISE EXCEPTION 'capture rollback'; END IF;
END $$;
SELECT 'F51_DISPATCH_SYNTHETIC_PASS' AS result;
