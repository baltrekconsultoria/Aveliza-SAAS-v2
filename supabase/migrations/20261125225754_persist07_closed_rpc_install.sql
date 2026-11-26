-- P07 CLOSED INSTALLATION CANDIDATE. NOT a tracked migration. No activation.
-- Requires reviewed Supabase catalog/backup/rollback and explicit release decision.
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(260625,6331);
SELECT pg_advisory_xact_lock(260625,6332);
SELECT pg_advisory_xact_lock(262,2206);
DO $p07_guard$
BEGIN
 IF current_database() NOT IN ('postgres','aveliza_persist06_disposable') OR session_user <> 'postgres'
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticator' AND NOT rolsuper AND NOT rolbypassrls)
 OR to_regprocedure('t2.private_permission_command(uuid,text,jsonb,uuid)') IS NULL
 OR to_regprocedure('auth.uid()') IS NULL
 OR md5(pg_get_functiondef('persist06_cloud_ops.allowed(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM 'd2b8d43d7681b1448ac22c193f31a763'
 OR md5(pg_get_functiondef('persist06_cloud_ops.reception_allowed(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM 'a75f75c4e2d3ebc42038ce1ba4470a5e'
 OR md5(pg_get_functiondef('persist06_cloud_ops.route_allowed(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM '404c15d507000a7769ae89d8c6c3fc58'
 OR md5(pg_get_functiondef('t2.private_permission_command(uuid,text,jsonb,uuid)'::regprocedure)) IS DISTINCT FROM 'b388a3e7a2ec4fd409988da5780a5b31'
 OR md5(pg_get_functiondef('t2.private_permission_allowed(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM '4ebe6ec97c76e30700d90dd583a558a8'
 OR md5(pg_get_functiondef('t2.private_subject_eligible(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM '1b2d4753e95df49f72d2311934e4d0f2'
 OR md5(pg_get_functiondef('t2.private_revoke_preview(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM 'a22845dbe651358221e5cda3ad668f86'
 OR md5(pg_get_functiondef('t2.private_manager(uuid)'::regprocedure)) IS DISTINCT FROM 'd2878d813a873606465795d2be0e8c73'
 OR EXISTS(SELECT 1 FROM pg_namespace WHERE nspname IN ('persist07_rpc_review','persist07_identity_review'))
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aveliza_p07_permission_executor')
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'p07_review_%')
 OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname LIKE 'persist06_cloud_%' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity)<>56
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'aveliza_p06_cloud_%' AND (rolcanlogin OR rolbypassrls OR rolsuper))
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings WHERE revoked_at IS NULL AND expires_at>clock_timestamp())
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.admissions WHERE revoked_at IS NULL AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'P07_CLOSED_INSTALL_PRECONDITION'; END IF;
END $p07_guard$;

-- Source: PERSIST07_RPC_TRANSPORT_DISPOSABLE.sql sha256=792ba30abebf8118882c9a7d172a459392f9fcdb633293ac1baf2d42918f6d89
CREATE SCHEMA persist07_rpc_review;
REVOKE ALL ON SCHEMA persist07_rpc_review FROM PUBLIC,anon,service_role;
GRANT USAGE ON SCHEMA persist07_rpc_review TO authenticated,aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
-- The existing managed Auth bridge also uses a narrow postgres-owned private verifier.
-- No actor/session input, no claim rewriting, no general Auth read interface.
CREATE FUNCTION persist07_rpc_review.resolve_principal(p_write boolean)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE claims jsonb; a uuid; s uuid; principal uuid;
BEGIN
 IF session_user <> 'authenticator' OR current_setting('role',true) IS DISTINCT FROM 'authenticated' THEN RETURN NULL; END IF;
 BEGIN
  claims:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  IF jsonb_typeof(claims) IS DISTINCT FROM 'object' OR claims->>'role' IS DISTINCT FROM 'authenticated'
     OR claims->>'aud' IS DISTINCT FROM 'authenticated' OR claims->'is_anonymous' IS DISTINCT FROM 'false'::jsonb
     OR jsonb_typeof(claims->'exp') IS DISTINCT FROM 'number'
     OR (claims->>'exp')::numeric<=extract(epoch FROM clock_timestamp())
  THEN RETURN NULL; END IF;
  a:=auth.uid(); s:=(claims->>'session_id')::uuid;
  IF a IS NULL OR s IS NULL OR a IS DISTINCT FROM (claims->>'sub')::uuid THEN RETURN NULL; END IF;
 EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL;
 END;
 IF NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp())
 OR (p_write AND NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp()))
 THEN RETURN NULL; END IF;
 -- One explicit identity mapping; new valid Auth session needs no per-session P06 admission.
 -- Equality of roles is deliberately conservative; not a production duty-mapping contract.
 SELECT b.principal_id INTO principal
 FROM persist06_cloud_gate.actor_bindings b
 JOIN auth.sessions ss ON ss.user_id=b.auth_actor AND ss.id=s
 JOIN public.profiles live ON live.id=b.auth_actor
 JOIN persist06_cloud_identity.profiles mapped ON mapped.id=b.principal_id
 WHERE b.auth_actor=a AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp())
 AND live.is_active AND mapped.is_active AND live.role::text=mapped.role::text;
 RETURN principal;
END $$;
REVOKE ALL ON FUNCTION persist07_rpc_review.resolve_principal(boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION persist07_rpc_review.resolve_principal(boolean) TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
CREATE FUNCTION persist07_rpc_review.dispatch_read(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE principal uuid; result jsonb; can_write boolean;
BEGIN
 IF current_setting('transaction_read_only')<>'on' OR op IS NULL OR op NOT IN ('SNAPSHOT','READ')
 OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR k IS NULL OR octet_length(p::text)>65536
 THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 principal:=persist07_rpc_review.resolve_principal(false);
 IF principal IS NULL THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 IF op='READ' THEN
  IF p<>'{}'::jsonb THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
  RETURN persist06_cloud_ops.receipt(principal,k);
 END IF;
 result:=persist06_cloud_ops.dispatch_snapshot(principal,p,k);
 can_write:=persist07_rpc_review.resolve_principal(true) IS NOT NULL;
 RETURN result||jsonb_build_object('can_assign',can_write AND (result->>'can_assign')::boolean,
  'can_cancel',can_write AND (result->>'can_cancel')::boolean);
END $$;
CREATE FUNCTION persist07_rpc_review.dispatch_write(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE principal uuid;
BEGIN
 IF current_setting('transaction_read_only')<>'off' OR op IS NULL OR op NOT IN ('ASSIGN','CANCEL','REASSIGN')
 OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR k IS NULL OR octet_length(p::text)>65536
 THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 principal:=persist07_rpc_review.resolve_principal(true);
 IF principal IS NULL THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 RETURN persist06_cloud_ops.command(principal,op,p,k);
END $$;
REVOKE ALL ON FUNCTION persist07_rpc_review.dispatch_read(text,jsonb,uuid),persist07_rpc_review.dispatch_write(text,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION persist07_rpc_review.dispatch_read(text,jsonb,uuid),persist07_rpc_review.dispatch_write(text,jsonb,uuid) TO authenticated;
-- Public wrappers are INVOKER only; privileged implementation remains private.
-- STABLE read wrapper is intended for PostgREST read-only transactions (HTTP proof still pending).
CREATE FUNCTION public.p07_review_dispatch_read(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT persist07_rpc_review.dispatch_read(op,p,k)
$$;
CREATE FUNCTION public.p07_review_dispatch_write(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$
 SELECT persist07_rpc_review.dispatch_write(op,p,k)
$$;
REVOKE ALL ON FUNCTION public.p07_review_dispatch_read(text,jsonb,uuid),public.p07_review_dispatch_write(text,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.p07_review_dispatch_read(text,jsonb,uuid),public.p07_review_dispatch_write(text,jsonb,uuid) TO authenticated;

-- reception: retain P06 projection masks and original domain authorization.
CREATE FUNCTION persist07_rpc_review.reception_read(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE principal uuid; result jsonb; can_write boolean;
BEGIN
 IF current_setting('transaction_read_only')<>'on' OR op IS NULL OR op NOT IN ('SNAPSHOT','READ')
 OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR k IS NULL OR octet_length(p::text)>65536
 THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 principal:=persist07_rpc_review.resolve_principal(false);
 IF principal IS NULL THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 IF op='READ' THEN
  IF p<>'{}'::jsonb THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
  RETURN persist06_cloud_ops.reception_receipt(principal,k);
 END IF;
 result:=persist06_cloud_ops.reception_snapshot(principal,p,k);
 can_write:=persist07_rpc_review.resolve_principal(true) IS NOT NULL;
 RETURN result||jsonb_build_object('permissions',(SELECT jsonb_object_agg(x.key,can_write AND (x.value::text)::boolean) FROM jsonb_each(result->'permissions') x),
    'evidence',CASE WHEN can_write AND (result->'permissions'->>'record')::boolean THEN result->'evidence' ELSE '[]'::jsonb END);
END $$;
CREATE FUNCTION persist07_rpc_review.reception_write(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE principal uuid;
BEGIN
 IF current_setting('transaction_read_only')<>'off' OR op IS NULL OR op NOT IN ('CORRECT','RECORD','CLOSE','RECEIVE')
 OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR k IS NULL OR octet_length(p::text)>65536
 THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 principal:=persist07_rpc_review.resolve_principal(true);
 IF principal IS NULL THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 RETURN persist06_cloud_ops.reception_command(principal,op,p,k);
END $$;
REVOKE ALL ON FUNCTION persist07_rpc_review.reception_read(text,jsonb,uuid),persist07_rpc_review.reception_write(text,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION persist07_rpc_review.reception_read(text,jsonb,uuid),persist07_rpc_review.reception_write(text,jsonb,uuid) TO authenticated;
CREATE FUNCTION public.p07_review_reception_read(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT persist07_rpc_review.reception_read(op,p,k)
$$;
CREATE FUNCTION public.p07_review_reception_write(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$
 SELECT persist07_rpc_review.reception_write(op,p,k)
$$;
REVOKE ALL ON FUNCTION public.p07_review_reception_read(text,jsonb,uuid),public.p07_review_reception_write(text,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.p07_review_reception_read(text,jsonb,uuid),public.p07_review_reception_write(text,jsonb,uuid) TO authenticated;

-- reparto: retain P06 projection masks and original domain authorization.
CREATE FUNCTION persist07_rpc_review.reparto_read(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE principal uuid; result jsonb; can_write boolean;
BEGIN
 IF current_setting('transaction_read_only')<>'on' OR op IS NULL OR op NOT IN ('SNAPSHOT','READ')
 OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR k IS NULL OR octet_length(p::text)>65536
 THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 principal:=persist07_rpc_review.resolve_principal(false);
 IF principal IS NULL THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 IF op='READ' THEN
  IF p<>'{}'::jsonb THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
  RETURN persist06_cloud_ops.route_receipt(principal,k);
 END IF;
 result:=persist06_cloud_ops.route_snapshot(principal,p,k);
 can_write:=persist07_rpc_review.resolve_principal(true) IS NOT NULL;
 RETURN result||jsonb_build_object('permissions',(SELECT jsonb_object_agg(x.key,can_write AND (x.value::text)::boolean) FROM jsonb_each(result->'permissions') x),
    'recipients',CASE WHEN can_write AND (result->'permissions'->>'relocate')::boolean THEN result->'recipients' ELSE '[]'::jsonb END,
    'evidence',(SELECT coalesce(jsonb_agg(e ORDER BY e->>'id'),'[]'::jsonb) FROM jsonb_array_elements(result->'evidence') e WHERE can_write AND ((e->>'purpose'='DELIVERY' AND (result->'permissions'->>'deliver')::boolean) OR (e->>'purpose'='RETURN' AND (result->'permissions'->>'return')::boolean))),
    'handoffs',(SELECT coalesce(jsonb_agg(CASE WHEN can_write AND (result->'permissions'->>'accept')::boolean THEN h ELSE h||jsonb_build_object('destination',null) END ORDER BY h->>'id'),'[]'::jsonb) FROM jsonb_array_elements(result->'handoffs') h));
END $$;
CREATE FUNCTION persist07_rpc_review.reparto_write(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE principal uuid;
BEGIN
 IF current_setting('transaction_read_only')<>'off' OR op IS NULL OR op NOT IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT')
 OR jsonb_typeof(p) IS DISTINCT FROM 'object' OR k IS NULL OR octet_length(p::text)>65536
 THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 principal:=persist07_rpc_review.resolve_principal(true);
 IF principal IS NULL THEN RAISE EXCEPTION 'P07_DENIED' USING ERRCODE='42501'; END IF;
 RETURN persist06_cloud_ops.route_command(principal,op,p,k);
END $$;
REVOKE ALL ON FUNCTION persist07_rpc_review.reparto_read(text,jsonb,uuid),persist07_rpc_review.reparto_write(text,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION persist07_rpc_review.reparto_read(text,jsonb,uuid),persist07_rpc_review.reparto_write(text,jsonb,uuid) TO authenticated;
CREATE FUNCTION public.p07_review_reparto_read(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT persist07_rpc_review.reparto_read(op,p,k)
$$;
CREATE FUNCTION public.p07_review_reparto_write(op text,p jsonb,k uuid)
RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$
 SELECT persist07_rpc_review.reparto_write(op,p,k)
$$;
REVOKE ALL ON FUNCTION public.p07_review_reparto_read(text,jsonb,uuid),public.p07_review_reparto_write(text,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.p07_review_reparto_read(text,jsonb,uuid),public.p07_review_reparto_write(text,jsonb,uuid) TO authenticated;


-- Source: PERSIST07_IDENTITY_PERMISSIONS_DISPOSABLE.sql sha256=cf30d2a98b7804918a9821fcd4fd905dcd0e7b48370e1188a21ca1f769f4c696
CREATE ROLE aveliza_p07_permission_executor NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
GRANT aveliza_p07_permission_executor TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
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
REVOKE ALL ON FUNCTION persist07_identity_review.my_permissions(uuid),persist07_identity_review.permission_command(text,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION persist07_identity_review.my_permissions(uuid),persist07_identity_review.permission_command(text,jsonb,uuid) TO authenticated;
CREATE FUNCTION public.p07_review_my_permissions(p_load uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$ SELECT persist07_identity_review.my_permissions(p_load) $$;
CREATE FUNCTION public.p07_review_permission_command(op text,p jsonb,k uuid) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$ SELECT persist07_identity_review.permission_command(op,p,k) $$;
REVOKE ALL ON FUNCTION public.p07_review_my_permissions(uuid),public.p07_review_permission_command(text,jsonb,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.p07_review_my_permissions(uuid),public.p07_review_permission_command(text,jsonb,uuid) TO authenticated;


-- Source: PERSIST07_OPERATIONAL_IDENTITY_DISPOSABLE.sql sha256=8874ac9d3a74dc295e1e75604b2fe508824d94c5f8185829dd6c8d09a1d4cd34
GRANT USAGE ON SCHEMA persist07_identity_review TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
GRANT EXECUTE ON FUNCTION persist07_identity_review.live_actor(boolean) TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
-- Actual Auth UUID is the domain actor; no arbitrary auth_actor -> principal mapping.
-- Do not provision profiles implicitly. Live and domain roles must agree.
CREATE OR REPLACE FUNCTION persist07_rpc_review.resolve_principal(p_write boolean)
RETURNS uuid LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid;
BEGIN
 PERFORM pg_advisory_xact_lock(262,2206);
 a:=persist07_identity_review.live_actor(p_write);
 IF a IS NULL OR NOT EXISTS(
  SELECT 1 FROM public.profiles live JOIN persist06_cloud_identity.profiles mapped ON mapped.id=live.id
  WHERE live.id=a AND live.is_active AND mapped.is_active AND live.role::text=mapped.role::text
 ) THEN RETURN NULL; END IF;
 RETURN a;
END $$;
-- This Boolean bridge is private, and cannot disclose/load master data directly.
-- Exact load UUID, unit and assigned driver must agree in both domains.
-- A driver's authority is additionally tied to current T2 CHOFER duty and live fleet.
CREATE FUNCTION persist07_identity_review.live_load(a uuid,l uuid,driver_required boolean)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF a IS NULL OR l IS NULL OR driver_required IS NULL
 OR a IS DISTINCT FROM persist07_identity_review.live_actor(false)
 THEN RETURN false; END IF;
 RETURN EXISTS(
 SELECT 1 FROM t2.loads real JOIN persist06_cloud_inventory.loads shadow ON shadow.id=real.id
 JOIN public.fleet_units f ON f.id=real.fleet_unit_id AND f.status='active'
 JOIN public.profiles p ON p.id=a AND p.is_active
 WHERE real.id=l AND real.fleet_unit_id=shadow.fleet_unit_id
 AND real.assigned_driver_profile_id IS NOT DISTINCT FROM shadow.assigned_driver_profile_id
 AND ( (NOT driver_required AND p.role::text='administrator') OR
 (driver_required AND p.role::text='driver' AND real.assigned_driver_profile_id=a
  AND EXISTS(SELECT 1 FROM t2.operational_duties d WHERE d.profile_id=a AND d.duty_code='CHOFER'
   AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>clock_timestamp()))
  AND (SELECT count(*) FROM public.drivers d JOIN public.driver_fleet_assignments fa ON fa.driver_id=d.id
   WHERE d.profile_id=a AND d.status='active' AND fa.fleet_unit_id=real.fleet_unit_id
   AND fa.start_date<=current_date AND fa.end_date IS NULL)=1))
 );
END $$;
REVOKE ALL ON FUNCTION persist07_identity_review.live_load(uuid,uuid,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION persist07_identity_review.live_load(uuid,uuid,boolean) TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
-- Keep prior P06 non-RPC behavior; new RPC path must meet both existing grant
-- and current authoritative T2 load binding. All domain operations including
-- target-load reassignment and receipt lookup recheck the same decision.
CREATE OR REPLACE FUNCTION persist06_cloud_ops.allowed(a uuid,l uuid,op text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(persist06_cloud_inventory.private_manager(a),false)
 AND EXISTS(SELECT 1 FROM persist06_cloud_ops.grants g WHERE g.actor=a AND g.load_id=l AND g.operation=op
 AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()))
 AND CASE WHEN session_user='authenticator' THEN persist07_identity_review.live_load(a,l,false) ELSE true END
$$;
-- Existing reception grant remains a lot-specific authorization, not a T2
-- transfer/empty grant. Real purchase source and scope are a separate contract.
CREATE OR REPLACE FUNCTION persist06_cloud_ops.reception_allowed(a uuid,l uuid,op text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT coalesce(persist06_cloud_inventory.private_manager(a),false)
 AND EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_grants g WHERE g.actor=a AND g.lot_id=l AND g.operation=op
 AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp()))
 AND CASE WHEN session_user='authenticator' THEN a IS NOT NULL AND a=persist07_identity_review.live_actor(false) ELSE true END
$$;
CREATE OR REPLACE FUNCTION persist06_cloud_ops.route_allowed(a uuid,r uuid,op text)
RETURNS boolean LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT EXISTS(
 SELECT 1 FROM persist06_cloud_ops.route_runs x JOIN persist06_cloud_inventory.loads l ON l.id=x.load_id
 JOIN persist06_cloud_identity.profiles p ON p.id=a
 JOIN persist06_cloud_ops.route_grants g ON g.actor=a AND g.route_id=x.id AND g.operation=op
 WHERE x.id=r AND p.is_active AND g.revoked_at IS NULL AND (g.expires_at IS NULL OR g.expires_at>clock_timestamp())
 AND (
 (op IN ('ACCEPT','READ') AND coalesce(persist06_cloud_inventory.private_manager(a),false)
 AND CASE WHEN session_user='authenticator' THEN persist07_identity_review.live_load(a,l.id,false) ELSE true END)
 OR
 (op<>'ACCEPT' AND p.role::text='driver' AND a=x.driver_id AND a=l.assigned_driver_profile_id AND l.fleet_unit_id IS NOT NULL
 AND EXISTS(SELECT 1 FROM persist06_cloud_inventory.operational_duties d WHERE d.profile_id=a AND d.duty_code='CHOFER' AND d.revoked_at IS NULL AND (d.valid_until IS NULL OR d.valid_until>clock_timestamp()))
 AND (SELECT count(*) FROM persist06_cloud_identity.drivers dr JOIN persist06_cloud_identity.driver_fleet_assignments fa ON fa.driver_id=dr.id WHERE dr.profile_id=a AND dr.status='active' AND fa.fleet_unit_id=l.fleet_unit_id AND fa.start_date<=current_date AND fa.end_date IS NULL)=1
 AND CASE WHEN session_user='authenticator' THEN persist07_identity_review.live_load(a,l.id,true) ELSE true END)
 ));
$$;
-- Keep the entire new RPC surface closed, independent of the P06 flags.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist07_rpc_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist07_identity_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SCHEMA persist07_rpc_review,persist07_identity_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.p07_review_dispatch_read(text,jsonb,uuid),public.p07_review_dispatch_write(text,jsonb,uuid),
 public.p07_review_reception_read(text,jsonb,uuid),public.p07_review_reception_write(text,jsonb,uuid),
 public.p07_review_reparto_read(text,jsonb,uuid),public.p07_review_reparto_write(text,jsonb,uuid),
 public.p07_review_my_permissions(uuid),public.p07_review_permission_command(text,jsonb,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT CREATE ON SCHEMA persist07_rpc_review TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
ALTER FUNCTION persist07_rpc_review.dispatch_read(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_reader;
ALTER FUNCTION persist07_rpc_review.dispatch_write(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_writer;
REVOKE CREATE ON SCHEMA persist07_rpc_review FROM aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;

GRANT CREATE ON SCHEMA persist07_rpc_review TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
ALTER FUNCTION persist07_rpc_review.reception_read(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_reader;
ALTER FUNCTION persist07_rpc_review.reception_write(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_writer;
REVOKE CREATE ON SCHEMA persist07_rpc_review FROM aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;

GRANT CREATE ON SCHEMA persist07_rpc_review TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
ALTER FUNCTION persist07_rpc_review.reparto_read(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_reader;
ALTER FUNCTION persist07_rpc_review.reparto_write(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_writer;
REVOKE CREATE ON SCHEMA persist07_rpc_review FROM aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;

GRANT CREATE ON SCHEMA persist07_identity_review TO aveliza_p07_permission_executor;
ALTER FUNCTION persist07_identity_review.my_permissions(uuid) OWNER TO aveliza_p07_permission_executor;
ALTER FUNCTION persist07_identity_review.permission_command(text,jsonb,uuid) OWNER TO aveliza_p07_permission_executor;
REVOKE CREATE ON SCHEMA persist07_identity_review FROM aveliza_p07_permission_executor;

DO $p07_verify$
BEGIN
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'p07_review_%' AND NOT p.prosecdef AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE') AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT has_function_privilege('service_role',p.oid,'EXECUTE'))<>8
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aveliza_p07_permission_executor' AND (rolcanlogin OR rolbypassrls OR rolsuper))
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='r' AND (n.nspname LIKE 'persist06_cloud_%' OR n.nspname='t2') AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') OR has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')))
 THEN RAISE EXCEPTION 'P07_CLOSED_INSTALL_ACL'; END IF;
END $p07_verify$;
COMMIT;
