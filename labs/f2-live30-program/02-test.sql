\set ON_ERROR_STOP on
-- Synthetic identities and amounts only. Run as disposable local cluster admin.
DO $$ DECLARE r text; BEGIN
 FOREACH r IN ARRAY ARRAY['f30_alice','f30_bob'] LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN EXECUTE format('CREATE ROLE %I LOGIN IN ROLE f30_client',r); END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR NOT rolcanlogin)) OR NOT pg_has_role(r,'f30_client','member') THEN RAISE EXCEPTION 'unsafe test role %',r; END IF;
 END LOOP;
END $$;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname='f30_scope_admin') THEN CREATE ROLE f30_scope_admin LOGIN IN ROLE f30_scope_manager; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='f30_scope_admin' AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR NOT rolcanlogin)) OR NOT pg_has_role('f30_scope_admin','f30_scope_manager','member') THEN RAISE EXCEPTION 'unsafe scope admin fixture'; END IF;
END $$;
INSERT INTO f30_lab.actors VALUES ('f30_alice','00000000-0000-0000-0000-000000000001',true),('f30_bob','00000000-0000-0000-0000-000000000002',true);
INSERT INTO f30_lab.days(day) VALUES ('2026-12-01');
INSERT INTO f30_lab.demand VALUES ('2026-12-01','d1','source-1','order-1','line-1','p1','s1','male','JABAS',30);
INSERT INTO f30_lab.resource VALUES ('2026-12-01','r1','p1','s1','male','JABAS',25),('2026-12-01','r2','p1','s1','male','JABAS',25);
INSERT INTO f30_lab.scopes VALUES
 ('00000000-0000-0000-0000-000000000001','2026-12-01','day','program',now()+interval '1 day',NULL),
 ('00000000-0000-0000-0000-000000000001','2026-12-01','demand','d1',now()+interval '1 day',NULL),
 ('00000000-0000-0000-0000-000000000001','2026-12-01','resource','r1',now()+interval '1 day',NULL),
 ('00000000-0000-0000-0000-000000000001','2026-12-01','resource','r2',now()+interval '1 day',NULL),
 ('00000000-0000-0000-0000-000000000002','2026-12-01','day','program',now()-interval '1 second',NULL);
SET SESSION AUTHORIZATION f30_alice;
DO $$
DECLARE p jsonb := '{"day":"2026-12-01","distributions":[{"id":"dist1","demandId":"d1","resourceId":"r1","sourceRevision":"source-1","quantity":25}],"assignments":[{"id":"a1","distributionId":"dist1","truck":"t1","quantity":15},{"id":"a2","distributionId":"dist1","truck":"t2","quantity":10}],"sequences":{"zones":[],"trucks":[],"orders":[]}}'; r jsonb; rejected boolean;
BEGIN
 r:=f30_lab.save('2026-12-01',0,'10000000-0000-0000-0000-000000000001','first',p);
 IF (r->>'revision')::int<>1 THEN RAISE EXCEPTION 'initial revision'; END IF;
 r:=f30_lab.save('2026-12-01',0,'10000000-0000-0000-0000-000000000001','first',p);
 IF (r->>'replay')::boolean IS NOT TRUE THEN RAISE EXCEPTION 'replay'; END IF;
 rejected:=false; BEGIN PERFORM f30_lab.save('2026-12-01',0,'10000000-0000-0000-0000-000000000001','different',p); EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'idempotency mismatch accepted'; END IF;
 rejected:=false; BEGIN PERFORM f30_lab.save('2026-12-01',0,'10000000-0000-0000-0000-000000000002','stale',p); EXCEPTION WHEN serialization_failure THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'stale revision accepted'; END IF;
 rejected:=false; BEGIN PERFORM f30_lab.save('2026-12-01',1,'10000000-0000-0000-0000-000000000003','excess',jsonb_set(p,'{assignments,0,quantity}','16')); EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'excess accepted'; END IF;
 rejected:=false; BEGIN PERFORM f30_lab.save('2026-12-01',1,'10000000-0000-0000-0000-000000000005','resource excess',jsonb_set(p,'{distributions,0,quantity}','26')); EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'resource limit accepted'; END IF;
 rejected:=false; BEGIN PERFORM f30_lab.save('2026-12-01',1,'10000000-0000-0000-0000-000000000006','demand excess',jsonb_set(p,'{distributions}',p->'distributions' || '[{"id":"dist2","demandId":"d1","resourceId":"r2","sourceRevision":"source-1","quantity":6}]'::jsonb)); EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'demand limit accepted'; END IF;
 rejected:=false; BEGIN PERFORM f30_lab.save('2026-12-01',1,'10000000-0000-0000-0000-000000000007','duplicate sequence',jsonb_set(p,'{sequences,zones}','[{"zoneId":"z1","position":1},{"zoneId":"z2","position":1}]')); EXCEPTION WHEN invalid_parameter_value THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'duplicate sequence accepted'; END IF;
 rejected:=false; BEGIN INSERT INTO f30_lab.history(day,revision,actor,reason,snapshot) VALUES('2026-12-01',99,'00000000-0000-0000-0000-000000000001','direct',p); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'direct DML accepted'; END IF;
 r:=f30_lab.save('2026-12-01',1,'10000000-0000-0000-0000-000000000004','release',jsonb_set(p,'{assignments,0,quantity}','5'));
 IF (r->>'revision')::int<>2 THEN RAISE EXCEPTION 'second revision'; END IF;
 r:=f30_lab.read('2026-12-01',1);
 IF (r#>>'{assignments,0,quantity}')::int<>15 OR (f30_lab.read('2026-12-01',NULL)#>>'{assignments,0,quantity}')::int<>5 THEN RAISE EXCEPTION 'history not preserved'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
INSERT INTO f30_lab.weighing_guard VALUES('2026-12-01','a1');
SET SESSION AUTHORIZATION f30_alice;
DO $$ DECLARE rejected boolean:=false; p jsonb; BEGIN
 p:=f30_lab.read('2026-12-01',NULL);
 BEGIN PERFORM f30_lab.save('2026-12-01',2,'10000000-0000-0000-0000-000000000008','after weighing',p); EXCEPTION WHEN object_not_in_prerequisite_state THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'change after weighing accepted'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
SET SESSION AUTHORIZATION f30_bob;
DO $$ DECLARE rejected boolean:=false; BEGIN
 BEGIN PERFORM f30_lab.read('2026-12-01',NULL); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'unscoped read accepted'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
SET SESSION AUTHORIZATION f30_scope_admin;
DO $$ DECLARE denied boolean:=false; BEGIN
 BEGIN UPDATE f30_lab.scopes SET revoked_at=clock_timestamp(); EXCEPTION WHEN insufficient_privilege THEN denied:=true; END;
 IF NOT denied THEN RAISE EXCEPTION 'direct scope update accepted'; END IF;
 IF NOT f30_lab.revoke_scope('2026-12-01','00000000-0000-0000-0000-000000000001','resource','r1') THEN RAISE EXCEPTION 'revocation failed'; END IF;
 IF f30_lab.revoke_scope('2026-12-01','00000000-0000-0000-0000-000000000001','resource','r1') THEN RAISE EXCEPTION 'repeat revocation accepted'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
SET SESSION AUTHORIZATION f30_alice;
DO $$ DECLARE rejected boolean:=false; BEGIN
 BEGIN PERFORM f30_lab.read('2026-12-01',NULL); EXCEPTION WHEN insufficient_privilege THEN rejected:=true; END;
 IF NOT rejected THEN RAISE EXCEPTION 'revoked resource still readable'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
SELECT 'f30 fixture assertions passed' AS result;
