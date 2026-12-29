\set ON_ERROR_STOP on
INSERT INTO f31_ledger.day_lock VALUES ('2026-12-01'),('2026-12-02');
INSERT INTO f31_ledger.demand VALUES ('d1','revision-1','male','JABAS',30);
INSERT INTO f31_ledger.resource VALUES ('r1','source-1','male','JABAS',25);
INSERT INTO f31_ledger.resource VALUES ('r2','source-2','male','JABAS',100);
INSERT INTO f31_ledger.resource_ledger VALUES ('r1',0);
INSERT INTO f31_ledger.resource_ledger VALUES ('r2',0);
DO $$ DECLARE rejected boolean; BEGIN
 IF f31_ledger.save('p1','2026-12-01','d1','r1','revision-1',0,15,15)<>1 THEN RAISE EXCEPTION 'first revision'; END IF;
 IF f31_ledger.save('p2','2026-12-02','d1','r1','revision-1',0,10,10)<>1 THEN RAISE EXCEPTION 'second program'; END IF;
 IF (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r1')<>25 THEN RAISE EXCEPTION 'expected 25'; END IF;
 rejected:=false; BEGIN PERFORM f31_ledger.save('p2','2026-12-02','d1','r1','revision-1',1,11,10); EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'overallocated'; END IF;
 IF (SELECT revision FROM f31_ledger.program WHERE id='p2')<>1 OR (SELECT count(*) FROM f31_ledger.audit)<>2 OR (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r1')<>25 THEN RAISE EXCEPTION 'failed command left side effects'; END IF;
 IF f31_ledger.save('p2','2026-12-02','d1','r1','revision-1',1,5,5)<>2 THEN RAISE EXCEPTION 'release failed'; END IF;
 IF (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r1')<>20 THEN RAISE EXCEPTION 'release not reflected'; END IF;
 rejected:=false; BEGIN PERFORM f31_ledger.save('p3','2026-12-02','d1','r2','revision-1',0,11,0); EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected OR (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r2')<>0 THEN RAISE EXCEPTION 'global demand limit bypassed'; END IF;
 rejected:=false; BEGIN PERFORM f31_ledger.save('p2','2026-12-02','d1','r1','revision-1',1,5,5); EXCEPTION WHEN serialization_failure THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'stale revision accepted'; END IF;
 UPDATE f31_ledger.resource_ledger SET allocated=19 WHERE resource_id='r1';
 rejected:=false; BEGIN PERFORM f31_ledger.save('p2','2026-12-02','d1','r1','revision-1',2,5,5); EXCEPTION WHEN check_violation THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'ledger drift accepted'; END IF;
 UPDATE f31_ledger.resource_ledger SET allocated=20 WHERE resource_id='r1';
END $$;
BEGIN;
SELECT f31_ledger.save('p2','2026-12-02','d1','r1','revision-1',2,7,7);
ROLLBACK;
DO $$ BEGIN
 IF (SELECT allocated FROM f31_ledger.resource_ledger WHERE resource_id='r1')<>20 OR (SELECT revision FROM f31_ledger.program WHERE id='p2')<>2 OR (SELECT count(*) FROM f31_ledger.audit)<>3 THEN RAISE EXCEPTION 'rollback failed'; END IF;
END $$;
SELECT 'F31_LEDGER_SEQUENTIAL_PASS' AS result;
