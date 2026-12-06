\set ON_ERROR_STOP on
INSERT INTO f31_ledger.day_lock VALUES ('2026-12-01'),('2026-12-02');
INSERT INTO f31_ledger.demand VALUES ('d1','v1','male','JABAS',30),('d2','v2','female','JABAS',20);
INSERT INTO f31_ledger.resource VALUES ('r1','source-a','male','JABAS',25),('r2','source-b','female','JABAS',20);
INSERT INTO f31_ledger.resource_ledger VALUES ('r1',0),('r2',0);
INSERT INTO f32_lab.resource_state(resource_id) VALUES ('r1'),('r2');
INSERT INTO f32_lab.order_ref VALUES ('2026-12-01','d1','o1'),('2026-12-01','d1','o2'),('2026-12-02','d2','o3');
INSERT INTO f32_lab.truck_ref VALUES ('2026-12-01','t1'),('2026-12-01','t2'),('2026-12-02','t3');
INSERT INTO f32_lab.zone_ref VALUES ('2026-12-01','z1'),('2026-12-01','z2');
-- Anticipated operational ordering is independent of assignment or receipt.
DO $$ DECLARE denied boolean; prior jsonb; BEGIN
 IF f32_lab.replace_day_sequences('2026-12-01',0,'{"zones":[{"zone":"z1","position":1},{"zone":"z2","position":2}],"trucks":[{"truck":"t2","position":1},{"truck":"t1","position":2}],"orders":[{"truck":"t1","order":"o1","position":1},{"truck":"t1","order":"o2","position":2}]}')<>1 THEN RAISE EXCEPTION 'initial sequence'; END IF;
 IF (SELECT count(*) FROM f31_ledger.program)<>0 THEN RAISE EXCEPTION 'sequence created program'; END IF;
 prior:=(SELECT snapshot FROM f32_lab.sequence_history WHERE day='2026-12-01' AND revision=1);
 denied:=false; BEGIN PERFORM f32_lab.replace_day_sequences('2026-12-01',0,'{"zones":[],"trucks":[],"orders":[]}'); EXCEPTION WHEN serialization_failure THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'stale sequence accepted'; END IF;
 denied:=false; BEGIN PERFORM f32_lab.replace_day_sequences('2026-12-01',1,'{"zones":[{"zone":"unknown","position":1}],"trucks":[],"orders":[]}'); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'unknown zone accepted'; END IF;
 denied:=false; BEGIN PERFORM f32_lab.replace_day_sequences('2026-12-01',1,'{"zones":[{"zone":"z1","position":1},{"zone":"z2","position":1.0}],"trucks":[],"orders":[]}'); EXCEPTION WHEN invalid_parameter_value THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'duplicate numeric position accepted'; END IF;
 IF f32_lab.replace_day_sequences('2026-12-01',1,'{"zones":[{"zone":"z2","position":1}],"trucks":[{"truck":"t1","position":1}],"orders":[{"truck":"t1","order":"o2","position":1}]}')<>2 THEN RAISE EXCEPTION 'sequence revision'; END IF;
 IF (SELECT snapshot FROM f32_lab.sequence_history WHERE day='2026-12-01' AND revision=1)<>prior THEN RAISE EXCEPTION 'sequence history changed'; END IF;
END $$;
DO $$ DECLARE denied boolean; snap jsonb; BEGIN
 IF f32_lab.save_program('p1','2026-12-01','d1','r1','v1',0,20,'[{"order":"o1","truck":"t1","quantity":8},{"order":"o2","truck":"t2","quantity":7}]')<>1 THEN RAISE EXCEPTION 'save p1'; END IF;
 IF f32_lab.save_program('p2','2026-12-02','d2','r2','v2',0,10,'[{"order":"o3","truck":"t3","quantity":10}]')<>1 THEN RAISE EXCEPTION 'save p2'; END IF;
 snap:=(SELECT snapshot FROM f32_lab.program_history WHERE program_id='p1' AND revision=1);
 denied:=false; BEGIN PERFORM f32_lab.observe_capacity('r1',19,false); EXCEPTION WHEN invalid_parameter_value THEN denied:=true; END;
 IF NOT denied OR (SELECT planned FROM f31_ledger.resource WHERE id='r1')<>25 THEN RAISE EXCEPTION 'unsafe operational reduction'; END IF;
 IF f32_lab.observe_capacity('r1',15,true)<>'conflict' THEN RAISE EXCEPTION 'external conflict absent'; END IF;
 IF (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r1')<>20 OR (SELECT count(*) FROM f32_lab.assignments WHERE program_id='p1')<>2 OR (SELECT snapshot FROM f32_lab.program_history WHERE program_id='p1' AND revision=1)<>snap THEN RAISE EXCEPTION 'external change damaged planning'; END IF;
 denied:=false; BEGIN PERFORM f32_lab.save_program('p1','2026-12-01','d1','r1','v1',1,15,'[]'); EXCEPTION WHEN check_violation OR invalid_parameter_value THEN denied:=true; END;
 IF NOT denied OR (SELECT revision FROM f31_ledger.program WHERE id='p1')<>1 THEN RAISE EXCEPTION 'conflict failed closed'; END IF;
 IF f32_lab.save_program('p2','2026-12-02','d2','r2','v2',1,9,'[{"order":"o3","truck":"t3","quantity":9}]')<>2 THEN RAISE EXCEPTION 'unaffected resource blocked'; END IF;
 IF f32_lab.observe_capacity('r1',20,true)<>'conflict' OR NOT (SELECT conflict FROM f32_lab.resource_state WHERE resource_id='r1') THEN RAISE EXCEPTION 'equal capacity cleared conflict without review'; END IF;
 IF f32_lab.observe_capacity('r1',25,true)<>'conflict' OR NOT (SELECT conflict FROM f32_lab.resource_state WHERE resource_id='r1') THEN RAISE EXCEPTION 'recovery cleared conflict without review'; END IF;
 denied:=false; BEGIN PERFORM f32_lab.save_program('p1','2026-12-01','d1','r1','v1',1,20,'[{"order":"o1","truck":"wrong","quantity":1}]'); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'unknown truck accepted'; END IF;
 denied:=false; BEGIN PERFORM f32_lab.save_program('p1','2026-12-01','d1','r1','v1',1,20,'[{"order":"wrong","truck":"t1","quantity":1}]'); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'unknown order accepted'; END IF;
 denied:=false; BEGIN PERFORM f32_lab.save_program('p1','2026-12-01','d1','r1','v1',1,19,'[{"order":"o1","truck":"t1","quantity":5}]'); EXCEPTION WHEN check_violation THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'recovered capacity unlocked conflict'; END IF;
 IF f32_lab.save_program('p2','2026-12-02','d2','r2','v2',2,8,'[{"order":"o3","truck":"t3","quantity":5}]')<>3 THEN RAISE EXCEPTION 'unaffected revision failed'; END IF;
 IF (SELECT snapshot FROM f32_lab.program_history WHERE program_id='p1' AND revision=1)<>snap THEN RAISE EXCEPTION 'old snapshot changed'; END IF;
 denied:=false; BEGIN UPDATE f32_lab.program_history SET snapshot='{}' WHERE program_id='p1'; EXCEPTION WHEN object_not_in_prerequisite_state THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'history mutation accepted'; END IF;
END $$;
BEGIN;
SELECT f32_lab.save_program('p2','2026-12-02','d2','r2','v2',3,7,'[]');
ROLLBACK;
DO $$ BEGIN
 IF (SELECT revision FROM f31_ledger.program WHERE id='p2')<>3 OR (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r2')<>8 OR (SELECT count(*) FROM f32_lab.program_history WHERE program_id='p2')<>3 THEN RAISE EXCEPTION 'rollback failed'; END IF;
END $$;
SELECT 'F32_PLANNING_SEQUENTIAL_PASS' AS result;
