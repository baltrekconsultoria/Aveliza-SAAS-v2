\set ON_ERROR_STOP on
-- Synthetic fixture in a fresh F30 database; no production data.
INSERT INTO f30_lab.actors VALUES ('f30_alice','00000000-0000-0000-0000-000000000001',true);
INSERT INTO f30_lab.days(day) VALUES ('2026-12-01');
INSERT INTO f30_lab.demand VALUES ('2026-12-01','d1','source-1','order-1','line-1','p1','s1','male','JABAS',30);
INSERT INTO f30_lab.resource VALUES ('2026-12-01','r1','p1','s1','male','JABAS',25);
INSERT INTO f30_lab.scopes VALUES
 ('00000000-0000-0000-0000-000000000001','2026-12-01','day','program',now()+interval '1 day',NULL),
 ('00000000-0000-0000-0000-000000000001','2026-12-01','demand','d1',now()+interval '1 day',NULL),
 ('00000000-0000-0000-0000-000000000001','2026-12-01','resource','r1',now()+interval '1 day',NULL);
SET SESSION AUTHORIZATION f30_alice;
SELECT f30_lab.save('2026-12-01',0,'10000000-0000-0000-0000-000000000001','fixture',
 '{"day":"2026-12-01","distributions":[{"id":"dist1","demandId":"d1","resourceId":"r1","sourceRevision":"source-1","quantity":25}],"assignments":[],"sequences":{"zones":[],"trucks":[],"orders":[]}}');
RESET SESSION AUTHORIZATION;
-- This controlled fixture simulates a source revision after the saved snapshot.
UPDATE f30_lab.demand SET source_revision='source-2' WHERE day='2026-12-01' AND id='d1';
SET SESSION AUTHORIZATION f30_alice;
DO $$ DECLARE r jsonb; denied boolean:=false; BEGIN
 r:=f30_lab.read('2026-12-01',1);
 IF r#>>'{distributions,0,sourceRevision}' IS DISTINCT FROM 'source-1' THEN RAISE EXCEPTION 'historical snapshot changed or unavailable'; END IF;
 BEGIN
  PERFORM f30_lab.save('2026-12-01',0,'10000000-0000-0000-0000-000000000001','fixture',
   '{"day":"2026-12-01","distributions":[{"id":"dist1","demandId":"d1","resourceId":"r1","sourceRevision":"source-1","quantity":25}],"assignments":[],"sequences":{"zones":[],"trucks":[],"orders":[]}}');
 EXCEPTION WHEN invalid_parameter_value THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'replay accepted after source change'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
UPDATE f30_lab.scopes SET revoked_at=clock_timestamp() WHERE kind='resource' AND object_id='r1';
SET SESSION AUTHORIZATION f30_alice;
DO $$ DECLARE denied boolean:=false; BEGIN
 BEGIN PERFORM f30_lab.read('2026-12-01',1); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'history visible after scope revocation'; END IF;
END $$;
DO $$ DECLARE denied boolean:=false; BEGIN
 BEGIN
  PERFORM f30_lab.save('2026-12-01',0,'10000000-0000-0000-0000-000000000001','fixture',
   '{"day":"2026-12-01","distributions":[{"id":"dist1","demandId":"d1","resourceId":"r1","sourceRevision":"source-1","quantity":25}],"assignments":[],"sequences":{"zones":[],"trucks":[],"orders":[]}}');
 EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'replay accepted after revocation'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
DO $$ BEGIN
 IF (SELECT count(*) FROM f30_lab.history)<>1 OR (SELECT count(*) FROM f30_lab.audit)<>1 OR (SELECT count(*) FROM f30_lab.receipts)<>1 THEN RAISE EXCEPTION 'unexpected replay effects'; END IF;
END $$;
SELECT 'f31 history fixture passed' AS result;
