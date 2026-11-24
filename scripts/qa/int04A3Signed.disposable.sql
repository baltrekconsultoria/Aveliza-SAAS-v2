\set ON_ERROR_STOP on
-- Only in CI, after the original disposable session guard test.
ALTER TABLE auth.sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth.sessions FORCE ROW LEVEL SECURITY;
CREATE FUNCTION t2_inventory_qa.hosted_session_eligible(p_actor uuid,p_session uuid)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $check$
 SELECT session_user='aveliza_t2_pilot_rw'
 AND p_actor IS NOT NULL AND p_session IS NOT NULL
 AND EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_actor AND (s.not_after IS NULL OR s.not_after>clock_timestamp()))
 AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND p.is_active AND p.role::text='administrator')
$check$;
REVOKE ALL ON FUNCTION t2_inventory_qa.hosted_session_eligible(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role,aveliza_t2_pilot_rw;
GRANT EXECUTE ON FUNCTION t2_inventory_qa.hosted_session_eligible(uuid,uuid) TO aveliza_t2_pilot_owner;
\ir ../../docs/int04/INT04_A3_SIGNED_TRAINING_REVIEW.sql
BEGIN;
INSERT INTO t2_inventory_qa.assertion_key VALUES(true,decode(repeat('ab',32),'hex'));
INSERT INTO public.profiles(id,is_active,role) VALUES ('a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3',true,'administrator');
INSERT INTO auth.sessions VALUES ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3',clock_timestamp()+interval '1 hour');
INSERT INTO t2_inventory_qa.pilot_actors VALUES ('a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3',true);
INSERT INTO t2_inventory_qa.pilot_grants VALUES ('a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3','ARRIVAL',clock_timestamp()+interval '1 hour');
INSERT INTO t2_inventory_qa.inventory_buckets(id,scope_id,location_id,zone,lot_ref,product_ref,unit) VALUES ('10000000-0000-4000-8000-000000000001','SYNTHETIC_QA','QA','TEMPORAL','QA-LOT','QA-PRODUCT','UND');
UPDATE t2_inventory_qa.pilot_control SET enabled=true,expires_at=clock_timestamp()+interval '1 hour';
\set actor 'a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3'
\set sid 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'
\set key '50000000-0000-4000-8000-000000000001'
\set body '{"arrival_ref":"QA-SIGNED","bucket_id":"10000000-0000-4000-8000-000000000001","lot_ref":"QA-LOT"}'
SELECT floor(extract(epoch from clock_timestamp()))::bigint+20 AS expiry \gset
SELECT encode(extensions.hmac(convert_to(:'actor'||':'||:'sid'||':ARRIVAL:'||:'key'||':'||:'expiry'||':'||:'body','UTF8'),decode(repeat('ab',32),'hex'),'sha256'),'hex') AS sig \gset
SELECT encode(extensions.hmac(convert_to(:'actor'||':'||:'sid'||':READ:'||:'key'||':'||:'expiry'||':{}','UTF8'),decode(repeat('ab',32),'hex'),'sha256'),'hex') AS read_sig \gset
SET SESSION AUTHORIZATION aveliza_t2_pilot_rw;
DO $qa$
BEGIN
 BEGIN
 PERFORM key_bytes FROM t2_inventory_qa.assertion_key;
 RAISE EXCEPTION 'A3_KEY_READ_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
 PERFORM t2_inventory_qa.execute_session_command(gen_random_uuid(),gen_random_uuid(),'ARRIVAL','{}',gen_random_uuid());
 RAISE EXCEPTION 'A3_UNSIGNED_ALLOWED';
 EXCEPTION WHEN insufficient_privilege THEN NULL; END;
 BEGIN
 PERFORM t2_inventory_qa.execute_training_command('a3a3a3a3-a3a3-43a3-83a3-a3a3a3a3a3a3','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','ARRIVAL','{}',gen_random_uuid(),floor(extract(epoch from clock_timestamp()))::bigint+20,repeat('0',64));
 RAISE EXCEPTION 'A3_BAD_MAC_ALLOWED';
 EXCEPTION WHEN raise_exception THEN IF SQLERRM<>'A3_SESSION_DENIED' THEN RAISE; END IF; END;
END $qa$;
SELECT (t2_inventory_qa.execute_training_command(:'actor',:'sid','ARRIVAL',:'body',:'key',:'expiry',:'sig')->>'ok')='true' AS accepted \gset
\if :accepted
\else
\quit 1
\endif
SELECT (t2_inventory_qa.execute_training_command(:'actor',:'sid','ARRIVAL',:'body',:'key',:'expiry',:'sig')->>'replayed')='true' AS replayed \gset
\if :replayed
\else
\quit 1
\endif
SELECT jsonb_array_length(t2_inventory_qa.execute_training_command(:'actor',:'sid','READ','{}',:'key',:'expiry',:'read_sig')->'snapshot'->'arrivals')=1 AS persisted \gset
\if :persisted
\else
\quit 1
\endif
RESET SESSION AUTHORIZATION;
DO $qa$ BEGIN IF (SELECT count(*) FROM t2_inventory_qa.inventory_audit_events)<>1 THEN RAISE EXCEPTION 'A3_SIGNED_AUDIT'; END IF; END $qa$;
DELETE FROM auth.sessions WHERE id=:'sid';
SET SESSION AUTHORIZATION aveliza_t2_pilot_rw;
-- psql expects an error here; verify its exact SQLSTATE before continuing.
\set ON_ERROR_STOP off
SELECT t2_inventory_qa.execute_training_command(:'actor',:'sid','READ','{}',:'key',:'expiry',:'read_sig');
\set denied :SQLSTATE
\set ON_ERROR_STOP on
ROLLBACK;
SELECT :'denied'='P0001' AS revoked_denied \gset
\if :revoked_denied
\else
\quit 1
\endif
SELECT 'A3_SIGNED_SQL_PASS' AS result;
