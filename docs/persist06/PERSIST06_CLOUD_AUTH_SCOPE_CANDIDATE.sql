-- PERSIST-06C.3.3b | owner-assisted Auth scope candidate. NOT applied to hosted.
-- Requires authority for auth schema USAGE grants and both table owners; current MCP postgres lacks it.
-- Execute atomically only after approval and recovery/rollback review. Never grant BYPASSRLS.
DO $guard$ BEGIN
 IF to_regprocedure('persist06_cloud_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text)') IS NULL
 OR (SELECT count(*) FROM persist06_cloud_gate.control WHERE singleton AND NOT enabled)<>1
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.signing_key) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.admissions)
 OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('aveliza_p06_cloud_reader','aveliza_p06_cloud_ro') AND NOT rolcanlogin AND NOT rolbypassrls AND NOT rolsuper AND NOT rolcreaterole)<>2
 OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE (n.nspname,c.relname) IN (('auth','sessions'),('public','profiles')) AND c.relrowsecurity)<>2
 THEN RAISE EXCEPTION 'P06_AUTH_PREFLIGHT_DENIED'; END IF;
 IF NOT has_schema_privilege(current_user,'auth','USAGE WITH GRANT OPTION')
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE (n.nspname,c.relname) IN (('auth','sessions'),('public','profiles')) AND NOT pg_has_role(current_user,c.relowner,'USAGE'))
 THEN RAISE EXCEPTION 'P06_AUTH_OWNER_REQUIRED'; END IF;
 IF has_any_column_privilege('aveliza_p06_cloud_reader','auth.sessions','SELECT,INSERT,UPDATE,REFERENCES')
 OR has_any_column_privilege('aveliza_p06_cloud_reader','public.profiles','SELECT,INSERT,UPDATE,REFERENCES')
 OR has_schema_privilege('aveliza_p06_cloud_ro','auth','USAGE')
 THEN RAISE EXCEPTION 'P06_AUTH_UNEXPECTED_PRIVILEGE'; END IF;
END $guard$;
GRANT USAGE ON SCHEMA auth,public TO aveliza_p06_cloud_reader;
GRANT SELECT(id,user_id,not_after) ON auth.sessions TO aveliza_p06_cloud_reader;
GRANT SELECT(id,is_active) ON public.profiles TO aveliza_p06_cloud_reader;
-- Explicit permissive policy plus restrictive guard, so future permissive policies
-- cannot widen the dedicated reader's scope. No policy for gateway/web roles.
CREATE POLICY p06_cloud_admitted_session ON auth.sessions FOR SELECT TO aveliza_p06_cloud_reader USING (
 session_user='aveliza_p06_cloud_ro' AND current_setting('transaction_read_only')='on'
 AND EXISTS(SELECT 1 FROM persist06_cloud_gate.control c WHERE c.singleton AND c.enabled AND c.expires_at>clock_timestamp())
 AND EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings b
 JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor
 JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=sessions.user_id AND ad.session_id=sessions.id
 AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND p.is_active)
);
CREATE POLICY p06_cloud_admitted_session_guard ON auth.sessions AS RESTRICTIVE FOR SELECT TO aveliza_p06_cloud_reader USING (
 session_user='aveliza_p06_cloud_ro' AND current_setting('transaction_read_only')='on'
 AND EXISTS(SELECT 1 FROM persist06_cloud_gate.control c WHERE c.singleton AND c.enabled AND c.expires_at>clock_timestamp())
 AND EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings b
 JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor
 JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=sessions.user_id AND ad.session_id=sessions.id
 AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND p.is_active)
);
CREATE POLICY p06_cloud_admitted_profile ON public.profiles FOR SELECT TO aveliza_p06_cloud_reader USING (
 session_user='aveliza_p06_cloud_ro' AND current_setting('transaction_read_only')='on'
 AND EXISTS(SELECT 1 FROM persist06_cloud_gate.control c WHERE c.singleton AND c.enabled AND c.expires_at>clock_timestamp())
 AND EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings b
 JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor
 JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=profiles.id 
 AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND p.is_active)
);
CREATE POLICY p06_cloud_admitted_profile_guard ON public.profiles AS RESTRICTIVE FOR SELECT TO aveliza_p06_cloud_reader USING (
 session_user='aveliza_p06_cloud_ro' AND current_setting('transaction_read_only')='on'
 AND EXISTS(SELECT 1 FROM persist06_cloud_gate.control c WHERE c.singleton AND c.enabled AND c.expires_at>clock_timestamp())
 AND EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings b
 JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor
 JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=profiles.id 
 AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND p.is_active)
);
-- Do not seed, enable login, store signing keys or switch ON.
