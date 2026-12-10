\set ON_ERROR_STOP on
DO $$ BEGIN
 IF EXISTS (SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('f31_ledger','f32_lab','f51_lab') AND c.relkind='r' AND NOT (c.relrowsecurity AND c.relforcerowsecurity)) THEN RAISE EXCEPTION 'fixture RLS not forced'; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='f51_boundary_owner' AND (rolcanlogin OR rolbypassrls OR rolsuper)) THEN RAISE EXCEPTION 'unsafe owner'; END IF;
 IF has_table_privilege('f51_boundary_client','f31_ledger.program','SELECT') OR has_table_privilege('f51_boundary_client','f51_lab.weighings','UPDATE') THEN RAISE EXCEPTION 'direct fixture grants'; END IF;
END $$;
INSERT INTO f31_ledger.day_lock VALUES ('2026-12-01');
INSERT INTO f31_ledger.demand VALUES ('d1','v1','male','JABAS',30);
INSERT INTO f31_ledger.resource VALUES ('r1','source-a','male','JABAS',25),('r2','source-b','male','JABAS',25),('r3','source-c','male','JABAS',25);
INSERT INTO f31_ledger.resource_ledger VALUES ('r1',0),('r2',0),('r3',0);
INSERT INTO f32_lab.resource_state(resource_id) VALUES ('r1'),('r2'),('r3');
INSERT INTO f32_lab.order_ref VALUES ('2026-12-01','d1','o1'),('2026-12-01','d1','o2');
INSERT INTO f32_lab.truck_ref VALUES ('2026-12-01','t1'),('2026-12-01','t2');
INSERT INTO f51_private.actor_scope VALUES ('f51_fixture_alice','2026-12-01','00000000-0000-4000-8000-000000000011','00000000-0000-4000-8000-000000000021',clock_timestamp()+interval '1 day',NULL);
INSERT INTO f51_private.resource_destination VALUES ('r1','00000000-0000-4000-8000-000000000021'),('r2','00000000-0000-4000-8000-000000000022');
INSERT INTO f51_private.operation_scope(actor,day,operation,kind,reference,expires_at)
 SELECT a.actor,'2026-12-01',o.operation,r.kind,r.reference,clock_timestamp()+interval '1 day'
 FROM (VALUES ('00000000-0000-4000-8000-000000000011'::uuid),('00000000-0000-4000-8000-000000000012'::uuid)) a(actor)
 CROSS JOIN (VALUES ('read'),('save'),('capture')) o(operation)
 CROSS JOIN (VALUES ('program','p1'),('program','p2'),('program','x'),('demand','d1'),('resource','r1'),('resource','r2'),('resource','r3'),('order','o1'),('order','o2'),('truck','t1'),('truck','t2')) r(kind,reference);
SET SESSION AUTHORIZATION f51_fixture_alice;
DO $$ DECLARE x jsonb; blocked boolean; BEGIN
 blocked:=false; BEGIN PERFORM f31_ledger.save('x','2026-12-01','d1','r1','v1',0,1,0); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'direct ledger allowed'; END IF;
 blocked:=false; BEGIN PERFORM f32_lab.save_program('x','2026-12-01','d1','r1','v1',0,1,'[]'); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'direct planning allowed'; END IF;
 blocked:=false; BEGIN PERFORM f51_lab.capture('00000000-0000-4000-8000-000000000001','2026-12-01','x','o1','t1',1); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'direct capture allowed'; END IF;
 blocked:=false; BEGIN PERFORM f51_api.save_program('00000000-0000-4000-8000-000000000001','x','2026-12-01','d1','r2','v1',0,1,'[]'); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'other destination allowed'; END IF;
 blocked:=false; BEGIN PERFORM f51_api.save_program('00000000-0000-4000-8000-000000000001','x','2026-12-01','d1','r3','v1',0,1,'[]'); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'unknown destination allowed'; END IF;
 x:=f51_api.save_program('00000000-0000-4000-8000-000000000001','p1','2026-12-01','d1','r1','v1',0,25,'[{"order":"o1","truck":"t1","quantity":15},{"order":"o2","truck":"t2","quantity":10}]');
 IF (x->>'revision')::int<>1 THEN RAISE EXCEPTION 'save failed'; END IF;
 x:=f51_api.save_program('00000000-0000-4000-8000-000000000001','p1','2026-12-01','d1','r1','v1',0,25,'[{"order":"o1","truck":"t1","quantity":15},{"order":"o2","truck":"t2","quantity":10}]');
 IF NOT (x->>'replayed')::boolean THEN RAISE EXCEPTION 'replay failed'; END IF;
 PERFORM f51_api.capture('00000000-0000-4000-8000-000000000002','2026-12-01','p1','o1','t1',8);
 blocked:=false; BEGIN PERFORM f51_api.save_program('00000000-0000-4000-8000-000000000003','p1','2026-12-01','d1','r1','v1',1,20,'[{"order":"o1","truck":"t1","quantity":10}]'); EXCEPTION WHEN object_not_in_prerequisite_state THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'weighed assignment changed'; END IF;
 IF (f51_api.read_program('2026-12-01','p1')->'program'->>'revision')::int<>1 THEN RAISE EXCEPTION 'read failed'; END IF;
 IF (f51_api.read_receipt('2026-12-01','00000000-0000-4000-8000-000000000001')->>'revision')::int<>1 THEN RAISE EXCEPTION 'receipt recovery failed'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
SET SESSION AUTHORIZATION f51_fixture_bob;
DO $$ DECLARE blocked boolean:=false; BEGIN
 BEGIN PERFORM f51_api.read_program('2026-12-01','p1'); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'other actor allowed'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
INSERT INTO f51_private.actor_scope VALUES ('f51_fixture_bob','2026-12-01','00000000-0000-4000-8000-000000000012','00000000-0000-4000-8000-000000000021',clock_timestamp()+interval '1 day',NULL);
SET SESSION AUTHORIZATION f51_fixture_bob;
DO $$ DECLARE x jsonb; BEGIN
 x:=f51_api.save_program('00000000-0000-4000-8000-000000000001','p2','2026-12-01','d1','r1','v1',0,0,'[]');
 IF (x->>'replayed')::boolean OR (x->>'revision')::int<>1 THEN RAISE EXCEPTION 'request IDs not isolated by actor'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
-- Corrupt fixture linkage only to prove that a previous foreign destination fails closed.
UPDATE f31_ledger.program SET resource_id='r2' WHERE id='p1';
SET SESSION AUTHORIZATION f51_fixture_alice;
DO $$ DECLARE blocked boolean:=false; BEGIN
 BEGIN PERFORM f51_api.save_program('00000000-0000-4000-8000-000000000007','p1','2026-12-01','d1','r1','v1',1,20,'[{"order":"o1","truck":"t1","quantity":15},{"order":"o2","truck":"t2","quantity":5}]'); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'previous foreign destination accepted'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
UPDATE f31_ledger.program SET resource_id='r1' WHERE id='p1';
UPDATE f51_private.operation_scope SET revoked_at=clock_timestamp() WHERE actor='00000000-0000-4000-8000-000000000011' AND operation='save' AND kind='order' AND reference='o2';
SET SESSION AUTHORIZATION f51_fixture_alice;
DO $$ DECLARE blocked boolean:=false; BEGIN
 BEGIN PERFORM f51_api.save_program('00000000-0000-4000-8000-000000000006','p1','2026-12-01','d1','r1','v1',1,20,'[{"order":"o1","truck":"t1","quantity":15}]'); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'removed reference outside scope'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
UPDATE f51_private.operation_scope SET revoked_at=clock_timestamp() WHERE actor='00000000-0000-4000-8000-000000000011' AND operation='capture' AND kind='truck' AND reference='t2';
SET SESSION AUTHORIZATION f51_fixture_alice;
DO $$ DECLARE blocked boolean:=false; BEGIN
 BEGIN PERFORM f51_api.capture('00000000-0000-4000-8000-000000000004','2026-12-01','p1','o2','t2',1); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'revoked operation reference allowed'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
UPDATE f51_private.actor_scope SET revoked_at=clock_timestamp() WHERE login='f51_fixture_alice';
SET SESSION AUTHORIZATION f51_fixture_alice;
DO $$ DECLARE blocked boolean:=false; BEGIN
 BEGIN PERFORM f51_api.save_program('00000000-0000-4000-8000-000000000001','p1','2026-12-01','d1','r1','v1',0,25,'[{"order":"o1","truck":"t1","quantity":15},{"order":"o2","truck":"t2","quantity":10}]'); EXCEPTION WHEN insufficient_privilege THEN blocked:=true; END;
 IF NOT blocked THEN RAISE EXCEPTION 'revoked replay allowed'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
SELECT 'F51_BOUNDARY_FIXTURE_PASS' AS result;