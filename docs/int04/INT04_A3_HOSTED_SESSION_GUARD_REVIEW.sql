-- Hosted adaptation: narrowly scoped read-only boolean bridge. No auth ACL or RLS changes.
BEGIN;
SET LOCAL lock_timeout='2s';
SET LOCAL statement_timeout='20s';
CREATE FUNCTION t2_inventory_qa.hosted_session_eligible(p_actor uuid,p_session uuid)
RETURNS boolean LANGUAGE sql VOLATILE SECURITY DEFINER SET search_path='' AS $check$
 SELECT session_user='aveliza_t2_pilot_rw'
 AND p_actor IS NOT NULL AND p_session IS NOT NULL
 AND EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_actor AND (s.not_after IS NULL OR s.not_after>clock_timestamp()))
 AND EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND p.is_active AND p.role::text='administrator')
$check$;
REVOKE ALL ON FUNCTION t2_inventory_qa.hosted_session_eligible(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role,aveliza_t2_pilot_rw;
GRANT EXECUTE ON FUNCTION t2_inventory_qa.hosted_session_eligible(uuid,uuid) TO aveliza_t2_pilot_owner;
CREATE FUNCTION t2_inventory_qa.execute_session_command(p_actor uuid,p_session uuid,p_operation text,p_payload jsonb,p_request_key uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $guard$
BEGIN
 IF session_user <> 'aveliza_t2_pilot_rw' OR p_actor IS NULL OR p_session IS NULL THEN RAISE EXCEPTION 'A3_SESSION_DENIED'; END IF;
 PERFORM pg_advisory_xact_lock(262,3307);
 IF NOT t2_inventory_qa.hosted_session_eligible(p_actor,p_session) THEN RAISE EXCEPTION 'A3_SESSION_DENIED'; END IF;
 RETURN t2_inventory_qa.private_inventory_command(p_actor,p_operation,p_payload,p_request_key);
END $guard$;
GRANT aveliza_t2_pilot_owner TO postgres WITH SET TRUE;
GRANT CREATE ON SCHEMA t2_inventory_qa TO aveliza_t2_pilot_owner;
ALTER FUNCTION t2_inventory_qa.execute_session_command(uuid,uuid,text,jsonb,uuid) OWNER TO aveliza_t2_pilot_owner;
REVOKE CREATE ON SCHEMA t2_inventory_qa FROM aveliza_t2_pilot_owner;
REVOKE SET OPTION FOR aveliza_t2_pilot_owner FROM postgres;
REVOKE ALL ON FUNCTION t2_inventory_qa.execute_session_command(uuid,uuid,text,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION t2_inventory_qa.execute_session_command(uuid,uuid,text,jsonb,uuid) TO aveliza_t2_pilot_rw;
DO $gate$
BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('aveliza_t2_pilot_owner','aveliza_t2_pilot_rw') AND (rolcanlogin OR rolbypassrls OR rolsuper)) OR EXISTS(SELECT 1 FROM t2_inventory_qa.pilot_control WHERE enabled) THEN RAISE EXCEPTION 'A3_PREMATURE_ENABLE'; END IF;
 IF pg_has_role('postgres','aveliza_t2_pilot_owner','SET') OR pg_has_role('aveliza_t2_pilot_rw','aveliza_t2_pilot_owner','MEMBER') THEN RAISE EXCEPTION 'A3_MEMBERSHIP'; END IF;
 IF has_function_privilege('aveliza_t2_pilot_rw','t2_inventory_qa.hosted_session_eligible(uuid,uuid)'::regprocedure,'EXECUTE') OR has_function_privilege('aveliza_t2_pilot_rw','t2_inventory_qa.private_inventory_command(uuid,text,jsonb,uuid)'::regprocedure,'EXECUTE') THEN RAISE EXCEPTION 'A3_RAW_ACCESS'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('anon','authenticated','service_role') AND (has_function_privilege(oid,'t2_inventory_qa.hosted_session_eligible(uuid,uuid)'::regprocedure,'EXECUTE') OR has_function_privilege(oid,'t2_inventory_qa.execute_session_command(uuid,uuid,text,jsonb,uuid)'::regprocedure,'EXECUTE'))) THEN RAISE EXCEPTION 'A3_WEB_ACCESS'; END IF;
END $gate$;
COMMIT;
