\set ON_ERROR_STOP on
-- Runs after F51 sequential and race fixtures; all values are synthetic.
UPDATE f51_private.actor_scope SET revoked_at=NULL WHERE login='f51_fixture_alice';
UPDATE f51_private.operation_scope SET revoked_at=NULL WHERE actor='00000000-0000-4000-8000-000000000011';
INSERT INTO f31_ledger.demand VALUES ('d2','v2','female','JABAS',20);
INSERT INTO f31_ledger.resource VALUES ('r4','source-female','female','JABAS',20);
INSERT INTO f31_ledger.resource_ledger VALUES ('r4',0);
INSERT INTO f32_lab.resource_state(resource_id) VALUES ('r4');
INSERT INTO f51_private.resource_destination VALUES ('r4','00000000-0000-4000-8000-000000000021');
INSERT INTO f51_private.operation_scope(actor,day,operation,kind,reference,expires_at)
 SELECT '00000000-0000-4000-8000-000000000011'::uuid,'2026-12-01',o.operation,r.kind,r.reference,clock_timestamp()+interval '1 day'
 FROM (VALUES ('read'),('save'),('capture')) o(operation)
 CROSS JOIN (VALUES ('program','p3'),('demand','d2'),('resource','r4')) r(kind,reference);
UPDATE f51_private.operation_scope SET revoked_at=clock_timestamp() WHERE actor='00000000-0000-4000-8000-000000000011' AND day='2026-12-01' AND operation='save' AND kind='program' AND reference='p3';
SET SESSION AUTHORIZATION f51_fixture_alice;
DO $$ DECLARE failed boolean:=false; BEGIN
 BEGIN PERFORM f51_api.save_batch('00000000-0000-4000-8000-000000000100','2026-12-01','[{"id":"p3","demand":"d2","resource":"r4","source":"v2","expected":0,"quantity":5,"assignments":[]}]'); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'unscoped batch accepted'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
UPDATE f51_private.operation_scope SET revoked_at=NULL WHERE actor='00000000-0000-4000-8000-000000000011' AND day='2026-12-01' AND operation='save' AND kind='program' AND reference='p3';
SET SESSION AUTHORIZATION f51_fixture_alice;
DO $$ DECLARE failed boolean; x jsonb; items jsonb; invalid_items jsonb; BEGIN
 items:='[{"id":"p2","demand":"d1","resource":"r1","source":"v1","expected":1,"quantity":0,"assignments":[]},{"id":"p3","demand":"d2","resource":"r4","source":"v2","expected":0,"quantity":5,"assignments":[]}]';
 invalid_items:=jsonb_set(items,'{1,quantity}','30');
 failed:=false; BEGIN PERFORM f51_api.save_batch('00000000-0000-4000-8000-000000000101','2026-12-01',invalid_items); EXCEPTION WHEN invalid_parameter_value THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'batch limit accepted'; END IF;
 -- Second item failed after the first; the entire statement must roll back.
 IF (f51_api.read_program('2026-12-01','p2')->'program'->>'revision')::int<>1 THEN RAISE EXCEPTION 'first item was not rolled back'; END IF;
 x:=f51_api.save_batch('00000000-0000-4000-8000-000000000102','2026-12-01',items);
 IF (x->>'replayed')::boolean OR jsonb_array_length(x->'items')<>2 THEN RAISE EXCEPTION 'batch save failed'; END IF;
 x:=f51_api.save_batch('00000000-0000-4000-8000-000000000102','2026-12-01',items);
 IF NOT (x->>'replayed')::boolean OR jsonb_array_length(x->'items')<>2 THEN RAISE EXCEPTION 'batch replay failed'; END IF;
 x:=f51_api.read_batch('2026-12-01','00000000-0000-4000-8000-000000000102');
 IF jsonb_array_length(x->'items')<>2 THEN RAISE EXCEPTION 'batch receipt missing'; END IF;
 failed:=false; BEGIN PERFORM f51_api.save_batch('00000000-0000-4000-8000-000000000102','2026-12-01',invalid_items); EXCEPTION WHEN invalid_parameter_value THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'conflicting replay accepted'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
DO $$ BEGIN
 IF (SELECT count(*) FROM f51_lab.weighings)<>2 OR (SELECT sum(quantity) FROM f51_lab.weighings)<>12 THEN RAISE EXCEPTION 'weighing history changed'; END IF;
 IF (SELECT count(*) FROM f51_private.batch_receipts)<>1 OR (SELECT count(*) FROM f51_private.batch_steps)<>2 THEN RAISE EXCEPTION 'batch receipt atomicity'; END IF;
END $$;
UPDATE f51_private.actor_scope SET revoked_at=clock_timestamp() WHERE login='f51_fixture_alice';
SET SESSION AUTHORIZATION f51_fixture_alice;
DO $$ DECLARE failed boolean:=false; BEGIN
 BEGIN PERFORM f51_api.read_batch('2026-12-01','00000000-0000-4000-8000-000000000102'); EXCEPTION WHEN insufficient_privilege THEN failed:=true; END;
 IF NOT failed THEN RAISE EXCEPTION 'revoked batch receipt exposed'; END IF;
END $$;
RESET SESSION AUTHORIZATION;
SELECT 'F54_ATOMIC_BATCH_FIXTURE_PASS' AS result;