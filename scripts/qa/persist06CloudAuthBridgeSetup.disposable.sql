-- CI only. Remove the prior owner-assisted fixture policies before testing the managed alternative.
DO $$ BEGIN IF current_database()<>'aveliza_persist06_disposable' THEN RAISE EXCEPTION 'P06_WRONG_DATABASE'; END IF; END $$;
DROP POLICY p06_cloud_admitted_session ON auth.sessions;
DROP POLICY p06_cloud_admitted_session_guard ON auth.sessions;
DROP POLICY p06_cloud_admitted_profile ON public.profiles;
DROP POLICY p06_cloud_admitted_profile_guard ON public.profiles;
REVOKE SELECT(id,user_id,not_after) ON auth.sessions FROM aveliza_p06_cloud_reader;
REVOKE SELECT(id,is_active) ON public.profiles FROM aveliza_p06_cloud_reader;
REVOKE USAGE ON SCHEMA auth,public FROM aveliza_p06_cloud_reader;
-- Exact claim-resolution shape observed in hosted auth.uid(), synthetic DB only.
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT coalesce(nullif(current_setting('request.jwt.claim.sub',true),''),(nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'sub'))::uuid
$$;
