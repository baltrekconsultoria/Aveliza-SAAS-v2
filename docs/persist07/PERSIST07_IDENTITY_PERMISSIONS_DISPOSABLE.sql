-- P07.1.3 isolated identity and permission-administration candidate; NOT A MIGRATION.
-- Reuses DB02M/N review contract and actual Auth UUID; no P06 actor binding.
\set ON_ERROR_STOP on
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR session_user<>'postgres'
 OR to_regprocedure('t2.private_permission_command(uuid,text,jsonb,uuid)') IS NULL
 OR to_regprocedure('persist07_rpc_review.resolve_principal(boolean)') IS NULL
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE enabled)
 THEN RAISE EXCEPTION 'P07_IDENTITY_WRONG_ENVIRONMENT'; END IF;
END $$;
CREATE ROLE aveliza_p07_permission_executor NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
CREATE SCHEMA persist07_identity_review;
REVOKE ALL ON SCHEMA persist07_identity_review FROM PUBLIC,anon,service_role;
GRANT USAGE ON SCHEMA persist07_identity_review TO authenticated,aveliza_p07_permission_executor;
-- Narrow live identity verifier. No caller-supplied actor, no JWT rewriting, no Auth table grants.
CREATE FUNCTION persist07_identity_review.live_actor(p_write boolean)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE c jsonb; a uuid; s uuid;
BEGIN
 IF session_user<>'authenticator' OR current_setting('role',true) IS DISTINCT FROM 'authenticated' THEN RETURN NULL; END IF;
 BEGIN
  c:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  IF jsonb_typeof(c) IS DISTINCT FROM 'object' OR c->>'role' IS DISTINCT FROM 'authenticated'
  OR c->>'aud' IS DISTINCT FROM 'authenticated' OR c->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
  OR jsonb_typeof(c->'exp') IS DISTINCT FROM 'number'
  OR (c->>'exp')::numeric<=extract(epoch FROM clock_timestamp()) THEN RETURN NULL; END IF;
  a:=auth.uid(); s:=(c->>'session_id')::uuid;
  IF a IS NULL OR s IS NULL OR a IS DISTINCT FROM (c->>'sub')::uuid THEN RETURN NULL; END IF;
 EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
 END;
 IF NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp())
 OR (p_write AND NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp()))
 THEN RETURN NULL; END IF;
 IF NOT EXISTS(SELECT 1 FROM auth.sessions ss JOIN public.profiles p ON p.id=ss.user_id
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND p.role::text<>'qa_viewer' AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()))
 THEN RETURN NULL; END IF;
 RETURN a;
END $$;
REVOKE ALL ON FUNCTION persist07_identity_review.live_actor(boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION persist07_identity_review.live_actor(boolean) TO aveliza_p07_permission_executor;

-- Technical role is private and can only access the existing permissions engine.
GRANT USAGE ON SCHEMA t2,public,extensions TO aveliza_p07_permission_executor;
GRANT SELECT(id,is_active,role) ON public.profiles TO aveliza_p07_permission_executor;
GRANT SELECT(id,status) ON public.fleet_units TO aveliza_p07_permission_executor;
GRANT SELECT(id,profile_id,status) ON public.drivers TO aveliza_p07_permission_executor;
GRANT SELECT(driver_id,fleet_unit_id,start_date,end_date) ON public.driver_fleet_assignments TO aveliza_p07_permission_executor;
-- Hosted master tables have RLS; emulate that boundary rather than testing with RLS off.
-- Candidate only, review exact live policy interactions before any hosted migration.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fleet_units ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.drivers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.driver_fleet_assignments ENABLE ROW LEVEL SECURITY;
CREATE POLICY p07_permission_active_profile ON public.profiles FOR SELECT TO aveliza_p07_permission_executor USING (is_active);
CREATE POLICY p07_permission_active_unit ON public.fleet_units FOR SELECT TO aveliza_p07_permission_executor USING (status='active');
CREATE POLICY p07_permission_active_driver ON public.drivers FOR SELECT TO aveliza_p07_permission_executor USING (status='active');
-- Live T2 eligibility requires open-ended assignment; the older CI reference also accepts future end dates.
-- Conservative role-specific predicate matches the current hosted open assignment rule.
CREATE POLICY p07_permission_open_assignment ON public.driver_fleet_assignments FOR SELECT TO aveliza_p07_permission_executor USING (start_date<=current_date AND end_date IS NULL);
GRANT SELECT ON t2.loads,t2.operational_duties,t2.action_grants,t2.permission_operations,t2.load_readiness TO aveliza_p07_permission_executor;
GRANT INSERT ON t2.loads,t2.operational_duties,t2.action_grants,t2.permission_operations,t2.permission_audit_events TO aveliza_p07_permission_executor;
-- FOR UPDATE requires a column UPDATE grant even for locking only; policy rejects actual changes.
GRANT UPDATE(id) ON t2.loads TO aveliza_p07_permission_executor;
GRANT UPDATE(request_key) ON t2.permission_operations TO aveliza_p07_permission_executor;
GRANT UPDATE(revoked_at,revoked_by,reason) ON t2.operational_duties TO aveliza_p07_permission_executor;
GRANT UPDATE(revoked_at,revoked_by,revocation_reason) ON t2.action_grants TO aveliza_p07_permission_executor;
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['loads','operational_duties','action_grants','permission_operations','load_readiness'] LOOP
 EXECUTE format('CREATE POLICY p07_permission_read ON t2.%I FOR SELECT TO aveliza_p07_permission_executor USING (true)',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['loads','operational_duties','action_grants','permission_operations','permission_audit_events'] LOOP
 EXECUTE format('CREATE POLICY p07_permission_insert ON t2.%I FOR INSERT TO aveliza_p07_permission_executor WITH CHECK (true)',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['loads','permission_operations'] LOOP
 EXECUTE format('CREATE POLICY p07_permission_lock ON t2.%I FOR UPDATE TO aveliza_p07_permission_executor USING (true) WITH CHECK (false)',t);
 END LOOP;
 FOREACH t IN ARRAY ARRAY['operational_duties','action_grants'] LOOP
 EXECUTE format('CREATE POLICY p07_permission_revoke ON t2.%I FOR UPDATE TO aveliza_p07_permission_executor USING (true) WITH CHECK (revoked_at IS NOT NULL AND revoked_by IS NOT NULL)',t);
 END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION t2.private_subject_eligible(uuid,uuid,text),t2.private_permission_allowed(uuid,uuid,text),t2.private_manager(uuid),t2.private_revoke_preview(uuid,uuid,text),t2.private_permission_command(uuid,text,jsonb,uuid) TO aveliza_p07_permission_executor;
-- Only the caller's capabilities for one load, not a list of other users' grants.
CREATE FUNCTION persist07_identity_review.my_permissions(p_load uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; w boolean;
BEGIN
 IF current_setting('transaction_read_only')<>'on' OR p_load IS NULL THEN RAISE EXCEPTION 'P07_IDENTITY_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(262,2206);
 a:=persist07_identity_review.live_actor(false);
 IF a IS NULL THEN RAISE EXCEPTION 'P07_IDENTITY_DENIED' USING ERRCODE='42501'; END IF;
 w:=persist07_identity_review.live_actor(true) IS NOT NULL;
 RETURN (SELECT jsonb_object_agg(action,w AND t2.private_permission_allowed(a,p_load,action))
 FROM unnest(ARRAY['transfer.record','empty.record','return.release','departure.approve','load.create_next']) action);
END $$;
-- Existing command engine only; strict payload shape, caller cannot pass actor.
CREATE FUNCTION persist07_identity_review.permission_command(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid; required_keys text[]; optional_keys text[]; x text;
BEGIN
 IF current_setting('transaction_read_only')<>'off' OR op IS NULL OR k IS NULL
 OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR octet_length(p::text)>8192
 THEN RAISE EXCEPTION 'P07_IDENTITY_DENIED' USING ERRCODE='42501'; END IF;
 CASE op
 WHEN 'duty.assign' THEN required_keys:=ARRAY['profile_id','duty_code']; optional_keys:=ARRAY['reason','expires_at'];
 WHEN 'duty.revoke' THEN required_keys:=ARRAY['duty_id','reason']; optional_keys:=ARRAY[]::text[];
 WHEN 'grant' THEN required_keys:=ARRAY['profile_id','load_id','action_code']; optional_keys:=ARRAY['reason','expires_at'];
 WHEN 'revoke' THEN required_keys:=ARRAY['grant_id','mode','reason','expected_count']; optional_keys:=ARRAY[]::text[];
 WHEN 'load.create_next' THEN required_keys:=ARRAY['previous_load_id','driver_profile_id']; optional_keys:=ARRAY[]::text[];
 ELSE RAISE EXCEPTION 'P07_IDENTITY_DENIED' USING ERRCODE='42501';
 END CASE;
 IF EXISTS(SELECT 1 FROM jsonb_object_keys(p) j WHERE NOT(j=ANY(required_keys||optional_keys))) THEN RAISE EXCEPTION 'P07_IDENTITY_DENIED' USING ERRCODE='42501'; END IF;
 FOREACH x IN ARRAY required_keys LOOP
 IF NOT(p?x) OR p->x='null'::jsonb OR (x<>'expected_count' AND (jsonb_typeof(p->x)<>'string' OR nullif(btrim(p->>x),'') IS NULL))
 OR (x='expected_count' AND jsonb_typeof(p->x)<>'number') THEN RAISE EXCEPTION 'P07_IDENTITY_DENIED' USING ERRCODE='42501'; END IF;
 END LOOP;
 PERFORM pg_advisory_xact_lock(262,2206);
 a:=persist07_identity_review.live_actor(true);
 IF a IS NULL THEN RAISE EXCEPTION 'P07_IDENTITY_DENIED' USING ERRCODE='42501'; END IF;
 IF op='load.create_next' THEN
  IF NOT t2.private_permission_allowed(a,(p->>'previous_load_id')::uuid,'load.create_next') THEN RAISE EXCEPTION 'P07_IDENTITY_DENIED' USING ERRCODE='42501'; END IF;
 ELSIF NOT t2.private_manager(a) THEN RAISE EXCEPTION 'P07_IDENTITY_DENIED' USING ERRCODE='42501'; END IF;
 RETURN t2.private_permission_command(a,op,p,k);
END $$;
GRANT CREATE ON SCHEMA persist07_identity_review TO aveliza_p07_permission_executor;
ALTER FUNCTION persist07_identity_review.my_permissions(uuid) OWNER TO aveliza_p07_permission_executor;
ALTER FUNCTION persist07_identity_review.permission_command(text,jsonb,uuid) OWNER TO aveliza_p07_permission_executor;
REVOKE CREATE ON SCHEMA persist07_identity_review FROM aveliza_p07_permission_executor;
REVOKE ALL ON FUNCTION persist07_identity_review.my_permissions(uuid),persist07_identity_review.permission_command(text,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION persist07_identity_review.my_permissions(uuid),persist07_identity_review.permission_command(text,jsonb,uuid) TO authenticated;
CREATE FUNCTION public.p07_review_my_permissions(p_load uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT persist07_identity_review.my_permissions(p_load) $$;
CREATE FUNCTION public.p07_review_permission_command(op text,p jsonb,k uuid) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$ SELECT persist07_identity_review.permission_command(op,p,k) $$;
REVOKE ALL ON FUNCTION public.p07_review_my_permissions(uuid),public.p07_review_permission_command(text,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.p07_review_my_permissions(uuid),public.p07_review_permission_command(text,jsonb,uuid) TO authenticated;
COMMIT;
