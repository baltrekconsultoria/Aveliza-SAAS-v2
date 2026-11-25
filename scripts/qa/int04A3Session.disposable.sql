\set ON_ERROR_STOP on
BEGIN;
CREATE SCHEMA auth;
CREATE TABLE auth.sessions(id uuid PRIMARY KEY,user_id uuid NOT NULL,not_after timestamptz);
COMMIT;
\ir ../../docs/int04/INT04_A3_SESSION_GUARD_REVIEW.sql
-- The review script commits its DDL; all following fixture data is rolled back.
BEGIN;
INSERT INTO public.profiles(id,is_active,role) VALUES ('a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3',true,'administrator');
INSERT INTO auth.sessions VALUES
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3',clock_timestamp()+interval '1 hour'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3',clock_timestamp()-interval '1 hour');
INSERT INTO t2_inventory_qa.pilot_actors VALUES ('a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3',true);
INSERT INTO t2_inventory_qa.pilot_grants VALUES ('a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3','ARRIVAL',clock_timestamp()+interval '1 hour');
INSERT INTO t2_inventory_qa.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit) VALUES ('10000000-0000-4000-8000-000000000001','SYNTHETIC_QA','QA','TEMPORAL','QA-LOT','QA-PRODUCT','UND');
UPDATE t2_inventory_qa.pilot_control SET enabled=true,expires_at=clock_timestamp()+interval '1 hour';
SET SESSION AUTHORIZATION aveliza_t2_pilot_rw;
DO $qa$
DECLARE actor uuid:='a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3'; sid uuid:='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'; k uuid:='50000000-0000-4000-8000-000000000001'; payload jsonb:='{"arrival_ref":"QA-SESSION","bucket_id":"10000000-0000-4000-8000-000000000001","lot_ref":"QA-LOT"}';
BEGIN
 IF (t2_inventory_qa.execute_session_command(actor,sid,'ARRIVAL',payload,k)->>'ok') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'A3_SESSION_COMMAND_FAILED'; END IF;
 IF (t2_inventory_qa.execute_session_command(actor,sid,'ARRIVAL',payload,k)->>'replayed') IS DISTINCT FROM 'true' THEN RAISE EXCEPTION 'A3_SESSION_REPLAY_FAILED'; END IF;
 BEGIN
 PERFORM t2_inventory_qa.execute_session_command(actor,'cccccccc-cccc-4ccc-8ccc-cccccccccccc','ARRIVAL',payload,k);
 RAISE EXCEPTION 'A3_EXPIRED_ACCEPTED';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'A3_SESSION_DENIED' THEN RAISE; END IF; END;
 BEGIN
 PERFORM t2_inventory_qa.execute_session_command('dddddddd-dddd-4ddd-8ddd-dddddddddddd',sid,'ARRIVAL',payload,k);
 RAISE EXCEPTION 'A3_WRONG_SUBJECT_ACCEPTED';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'A3_SESSION_DENIED' THEN RAISE; END IF; END;
 BEGIN
 PERFORM t2_inventory_qa.private_inventory_command(actor,'ARRIVAL',payload,k);
 RAISE EXCEPTION 'A3_RAW_COMMAND_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
END $qa$;
RESET SESSION AUTHORIZATION;
DELETE FROM auth.sessions WHERE id='bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
SET SESSION AUTHORIZATION aveliza_t2_pilot_rw;
DO $qa$
BEGIN
 BEGIN
 PERFORM t2_inventory_qa.execute_session_command('a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','ARRIVAL','{}','50000000-0000-4000-8000-000000000001');
 RAISE EXCEPTION 'A3_REVOKED_ACCEPTED';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'A3_SESSION_DENIED' THEN RAISE; END IF; END;
END $qa$;
RESET SESSION AUTHORIZATION;
DO $qa$
BEGIN
 IF (SELECT count(*) FROM t2_inventory_qa.inventory_audit_events)<>1 THEN RAISE EXCEPTION 'A3_SESSION_AUDIT_COUNT'; END IF;
 RAISE NOTICE 'A3_SESSION_DISPOSABLE_PASS';
END $qa$;
ROLLBACK;
