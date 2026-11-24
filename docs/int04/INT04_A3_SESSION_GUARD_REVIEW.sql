-- Disposable review only. Trusted Edge verifies JWT; DB role credential is a trust boundary.
BEGIN;
GRANT USAGE ON SCHEMA auth,public TO aveliza_t2_pilot_owner;
GRANT SELECT(id,user_id,not_after) ON auth.sessions TO aveliza_t2_pilot_owner;
GRANT SELECT(id,is_active,role) ON public.profiles TO aveliza_t2_pilot_owner;
-- Hosted effective RLS on auth.sessions must be separately reviewed; fail closed if invisible.
CREATE POLICY a3_owner_admin_lookup ON public.profiles FOR SELECT TO aveliza_t2_pilot_owner
 USING (is_active AND role::text='administrator' AND id::text=current_setting('aveliza.a3_actor',true));
CREATE FUNCTION t2_inventory_qa.execute_session_command(p_actor uuid,p_session uuid,p_operation text,p_payload jsonb,p_request_key uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $guard$
BEGIN
 IF session_user <> 'aveliza_t2_pilot_rw' OR p_actor IS NULL OR p_session IS NULL THEN RAISE EXCEPTION 'A3_SESSION_DENIED'; END IF;
 PERFORM pg_advisory_xact_lock(262,3307);
 PERFORM pg_catalog.set_config('aveliza.a3_actor',p_actor::text,true);
 IF NOT EXISTS(SELECT 1 FROM auth.sessions s WHERE s.id=p_session AND s.user_id=p_actor AND (s.not_after IS NULL OR s.not_after>clock_timestamp()))
 OR NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=p_actor AND p.is_active AND p.role::text='administrator')
 THEN RAISE EXCEPTION 'A3_SESSION_DENIED'; END IF;
 RETURN t2_inventory_qa.private_inventory_command(p_actor,p_operation,p_payload,p_request_key);
END $guard$;
GRANT CREATE ON SCHEMA t2_inventory_qa TO aveliza_t2_pilot_owner;
ALTER FUNCTION t2_inventory_qa.execute_session_command(uuid,uuid,text,jsonb,uuid) OWNER TO aveliza_t2_pilot_owner;
REVOKE CREATE ON SCHEMA t2_inventory_qa FROM aveliza_t2_pilot_owner;
REVOKE ALL ON FUNCTION t2_inventory_qa.execute_session_command(uuid,uuid,text,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION t2_inventory_qa.execute_session_command(uuid,uuid,text,jsonb,uuid) TO aveliza_t2_pilot_rw;
-- Writer remains NOLOGIN; raw command remains inaccessible.
COMMIT;
