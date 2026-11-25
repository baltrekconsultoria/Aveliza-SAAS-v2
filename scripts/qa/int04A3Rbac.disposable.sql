\set ON_ERROR_STOP on
BEGIN;
DO $qa$
DECLARE r record;
BEGIN
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('aveliza_t2_pilot_owner','aveliza_t2_pilot_rw') AND (rolcanlogin OR rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolreplication OR rolinherit)) THEN RAISE EXCEPTION 'A3_ROLE_FLAGS'; END IF;
 IF pg_has_role('aveliza_t2_pilot_rw','aveliza_t2_pilot_owner','MEMBER') THEN RAISE EXCEPTION 'A3_OWNER_MEMBERSHIP'; END IF;
 FOR r IN SELECT c.oid,c.relname FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='t2_inventory_qa' AND c.relkind='r' LOOP
 IF has_table_privilege('aveliza_t2_pilot_rw',r.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER') THEN RAISE EXCEPTION 'A3_DIRECT_ACCESS %',r.relname; END IF;
 END LOOP;
 IF has_schema_privilege('aveliza_t2_pilot_rw','t2','USAGE') OR has_schema_privilege('aveliza_t2_pilot_owner','t2','USAGE') THEN RAISE EXCEPTION 'A3_REAL_SCHEMA_ACCESS'; END IF;
 IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role','aveliza_t2_pilot_rw') AND has_function_privilege(oid,'t2_inventory_qa.private_inventory_command(uuid,text,jsonb,uuid)'::regprocedure,'EXECUTE')) THEN RAISE EXCEPTION 'A3_PREMATURE_EXECUTE'; END IF;
END $qa$;
SET LOCAL ROLE aveliza_t2_pilot_rw;
DO $qa$
BEGIN
 BEGIN
 PERFORM 1 FROM t2_inventory_qa.inventory_buckets;
 RAISE EXCEPTION 'A3_DIRECT_READ_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
 PERFORM t2_inventory_qa.private_inventory_command(gen_random_uuid(),'ARRIVAL','{}',gen_random_uuid());
 RAISE EXCEPTION 'A3_PREMATURE_EXECUTE_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $qa$;
RESET ROLE;
-- Temporary grant ONLY inside rolled-back fixture: exercise SECURITY DEFINER with real RLS.
GRANT EXECUTE ON FUNCTION t2_inventory_qa.private_inventory_command(uuid,text,jsonb,uuid) TO aveliza_t2_pilot_rw;
INSERT INTO t2_inventory_qa.pilot_actors VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
INSERT INTO t2_inventory_qa.pilot_grants VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ARRIVAL',clock_timestamp()+interval '1 hour');
INSERT INTO t2_inventory_qa.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit) VALUES ('10000000-0000-4000-8000-000000000001','SYNTHETIC_QA','QA','TEMPORAL','QA-LOT','QA-PRODUCT','UND');
UPDATE t2_inventory_qa.pilot_control SET enabled=true,expires_at=clock_timestamp()+interval '1 hour';
-- Lock-only policy must not permit mutation even by function owner.
SET LOCAL ROLE aveliza_t2_pilot_owner;
DO $qa$
BEGIN
 PERFORM 1 FROM t2_inventory_qa.pilot_control WHERE singleton AND enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'A3_CONTROL_LOCK_FAILED'; END IF;
 BEGIN
 UPDATE t2_inventory_qa.pilot_control SET enabled=false WHERE singleton;
 RAISE EXCEPTION 'A3_OWNER_CONTROL_UPDATE_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
 UPDATE t2_inventory_qa.pilot_actors SET active=false WHERE id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 RAISE EXCEPTION 'A3_OWNER_ACTOR_UPDATE_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
 UPDATE t2_inventory_qa.pilot_grants SET expires_at=clock_timestamp() WHERE actor_id='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 RAISE EXCEPTION 'A3_OWNER_GRANT_UPDATE_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $qa$;
RESET ROLE;
SET LOCAL ROLE aveliza_t2_pilot_rw;
DO $qa$
DECLARE result jsonb;
BEGIN
 result:=t2_inventory_qa.private_inventory_command('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','ARRIVAL','{"arrival_ref":"QA-ARRIVAL","bucket_id":"10000000-0000-4000-8000-000000000001","lot_ref":"QA-LOT"}','50000000-0000-4000-8000-000000000001');
 IF result->>'ok' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'A3_COMMAND_FAILED'; END IF;
 BEGIN
 PERFORM t2_inventory_qa.private_inventory_command('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','RECEIVE','{}',gen_random_uuid());
 RAISE EXCEPTION 'A3_UNGRANTED_OPERATION_ALLOWED';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'T2_INV_FORBIDDEN' THEN RAISE; END IF; END;
END $qa$;
RESET ROLE;
DO $qa$
BEGIN
 IF (SELECT count(*) FROM t2_inventory_qa.inventory_arrivals)<>1 OR (SELECT count(*) FROM t2_inventory_qa.inventory_audit_events)<>1 THEN RAISE EXCEPTION 'A3_AUDIT_MISMATCH'; END IF;
 RAISE NOTICE 'A3_RBAC_DISPOSABLE_PASS';
END $qa$;
ROLLBACK;
