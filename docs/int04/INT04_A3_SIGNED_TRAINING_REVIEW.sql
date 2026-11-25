-- Apply only after CI; no secret values in this file. Existing hosted guard required.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';
DO $gate$ BEGIN
 IF EXISTS(SELECT 1 FROM t2_inventory_qa.pilot_control WHERE enabled) OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aveliza_t2_pilot_rw' AND rolcanlogin) THEN RAISE EXCEPTION 'A3_MUST_BE_OFF'; END IF;
 IF to_regprocedure('extensions.hmac(bytea,bytea,text)') IS NULL THEN RAISE EXCEPTION 'A3_HMAC_UNAVAILABLE'; END IF;
END $gate$;
CREATE TABLE t2_inventory_qa.assertion_key(singleton boolean PRIMARY KEY CHECK(singleton),key_bytes bytea NOT NULL CHECK(octet_length(key_bytes)=32));
ALTER TABLE t2_inventory_qa.assertion_key ENABLE ROW LEVEL SECURITY;
ALTER TABLE t2_inventory_qa.assertion_key FORCE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE t2_inventory_qa.assertion_key FROM PUBLIC,anon,authenticated,service_role,aveliza_t2_pilot_owner,aveliza_t2_pilot_rw;
CREATE FUNCTION t2_inventory_qa.verify_training_assertion(a uuid,s uuid,op text,body text,k uuid,expiry bigint,signature text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $verify$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; current_epoch bigint:=floor(extract(epoch from clock_timestamp()))::bigint;
BEGIN
 IF session_user<>'aveliza_t2_pilot_rw' OR a IS NULL OR s IS NULL OR k IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>16384 OR expiry IS NULL OR expiry<current_epoch OR expiry>current_epoch+30 OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' THEN RETURN false; END IF;
 SELECT key_bytes INTO secret FROM t2_inventory_qa.assertion_key WHERE singleton;
 IF secret IS NULL THEN RETURN false; END IF;
 expected:=extensions.hmac(convert_to(a::text||':'||s::text||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 THEN RETURN false; END IF;
 RETURN t2_inventory_qa.hosted_session_eligible(a,s);
END $verify$;
REVOKE ALL ON FUNCTION t2_inventory_qa.verify_training_assertion(uuid,uuid,text,text,uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role,aveliza_t2_pilot_rw;
GRANT EXECUTE ON FUNCTION t2_inventory_qa.verify_training_assertion(uuid,uuid,text,text,uuid,bigint,text) TO aveliza_t2_pilot_owner;
CREATE FUNCTION t2_inventory_qa.execute_training_command(a uuid,s uuid,op text,body text,k uuid,expiry bigint,signature text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $command$
BEGIN
 IF session_user<>'aveliza_t2_pilot_rw' THEN RAISE EXCEPTION 'A3_SESSION_DENIED'; END IF;
 PERFORM pg_advisory_xact_lock(262,3307);
 IF NOT t2_inventory_qa.verify_training_assertion(a,s,op,body,k,expiry,signature) THEN RAISE EXCEPTION 'A3_SESSION_DENIED'; END IF;
 IF op='READ' THEN
  IF body::jsonb <> '{}'::jsonb OR NOT EXISTS(SELECT 1 FROM t2_inventory_qa.pilot_control WHERE singleton AND enabled AND expires_at>clock_timestamp() FOR SHARE) OR NOT EXISTS(SELECT 1 FROM t2_inventory_qa.pilot_actors WHERE id=a AND active FOR SHARE) OR NOT EXISTS(SELECT 1 FROM t2_inventory_qa.pilot_grants WHERE actor_id=a AND expires_at>clock_timestamp() FOR SHARE) THEN RAISE EXCEPTION 'A3_PILOT_DISABLED'; END IF;
  RETURN jsonb_build_object('ok',true,'snapshot',jsonb_build_object(
   'buckets',(SELECT coalesce(jsonb_agg(to_jsonb(b)),'[]'::jsonb) FROM (SELECT id,location_id,zone,lot_ref,product_ref,unit,physical_qty,reserved_qty,version FROM t2_inventory_qa.inventory_buckets WHERE scope_id='SYNTHETIC_QA' ORDER BY id LIMIT 1000)b),
   'demands',(SELECT coalesce(jsonb_agg(to_jsonb(d)),'[]'::jsonb) FROM (SELECT id,external_order_id,external_line_id,product_ref,unit,pending_qty,version FROM t2_inventory_qa.inventory_demands ORDER BY id LIMIT 1000)d),
   'arrivals',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT arrival_ref,bucket_id,lot_ref,created_at FROM t2_inventory_qa.inventory_arrivals ORDER BY created_at DESC LIMIT 100)x),
   'reservations',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT id,status,version FROM t2_inventory_qa.inventory_reservations ORDER BY created_at DESC LIMIT 1000)x),
   'returns',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT id,reservation_id,demand_id,source_bucket_id,destination_bucket_id,quantity,status FROM t2_inventory_qa.inventory_returns ORDER BY requested_at DESC LIMIT 1000)x),
   'audit',(SELECT coalesce(jsonb_agg(to_jsonb(x)),'[]'::jsonb) FROM (SELECT request_key,event_type,business_ref,occurred_at FROM t2_inventory_qa.inventory_audit_events ORDER BY occurred_at DESC LIMIT 100)x)
  ));
 END IF;
 RETURN t2_inventory_qa.private_inventory_command(a,op,body::jsonb,k);
END $command$;
GRANT aveliza_t2_pilot_owner TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA t2_inventory_qa TO aveliza_t2_pilot_owner;
ALTER FUNCTION t2_inventory_qa.execute_training_command(uuid,uuid,text,text,uuid,bigint,text) OWNER TO aveliza_t2_pilot_owner;
REVOKE CREATE ON SCHEMA t2_inventory_qa FROM aveliza_t2_pilot_owner;
REVOKE SET OPTION FOR aveliza_t2_pilot_owner FROM postgres;
REVOKE ALL ON FUNCTION t2_inventory_qa.execute_training_command(uuid,uuid,text,text,uuid,bigint,text) FROM PUBLIC,anon,authenticated,service_role;
REVOKE EXECUTE ON FUNCTION t2_inventory_qa.execute_session_command(uuid,uuid,text,jsonb,uuid) FROM aveliza_t2_pilot_rw;
GRANT EXECUTE ON FUNCTION t2_inventory_qa.execute_training_command(uuid,uuid,text,text,uuid,bigint,text) TO aveliza_t2_pilot_rw;
DO $gate$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role','aveliza_t2_pilot_rw','aveliza_t2_pilot_owner') AND has_table_privilege(oid,'t2_inventory_qa.assertion_key','SELECT,INSERT,UPDATE,DELETE')) THEN RAISE EXCEPTION 'A3_KEY_ACL'; END IF;
 IF has_function_privilege('aveliza_t2_pilot_rw','t2_inventory_qa.execute_session_command(uuid,uuid,text,jsonb,uuid)','EXECUTE') OR has_function_privilege('aveliza_t2_pilot_rw','t2_inventory_qa.private_inventory_command(uuid,text,jsonb,uuid)','EXECUTE') THEN RAISE EXCEPTION 'A3_UNSIGNED_ACCESS'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role') AND has_function_privilege(oid,'t2_inventory_qa.execute_training_command(uuid,uuid,text,text,uuid,bigint,text)','EXECUTE')) THEN RAISE EXCEPTION 'A3_WEB_ACCESS'; END IF;
END $gate$;
COMMIT;
