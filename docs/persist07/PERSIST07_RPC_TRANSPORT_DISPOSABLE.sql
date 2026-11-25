-- PERSIST-07.1: RPC transport proof. DISPOSABLE CI ONLY, NOT A MIGRATION.
-- Existing P06 tables, policies, commands and receipt functions are reused without modifications.
\set ON_ERROR_STOP on
BEGIN;
DO $guard$
BEGIN
 IF current_database() <> 'aveliza_persist06_disposable' OR session_user <> 'postgres'
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticator')
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'aveliza_p06_cloud_%' AND (rolcanlogin OR rolbypassrls OR rolsuper))
 THEN RAISE EXCEPTION 'P07_WRONG_ENVIRONMENT'; END IF;
END $guard$;
-- Emulate PostgREST's role switch locally. No real JWT or cloud credentials.
CREATE ROLE authenticator NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS;
GRANT authenticated,anon TO authenticator WITH SET TRUE, INHERIT FALSE;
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
GRANT CREATE ON SCHEMA persist07_rpc_review TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
ALTER FUNCTION persist07_rpc_review.dispatch_read(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_reader;
ALTER FUNCTION persist07_rpc_review.dispatch_write(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_writer;
REVOKE CREATE ON SCHEMA persist07_rpc_review FROM aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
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
GRANT CREATE ON SCHEMA persist07_rpc_review TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
ALTER FUNCTION persist07_rpc_review.reception_read(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_reader;
ALTER FUNCTION persist07_rpc_review.reception_write(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_writer;
REVOKE CREATE ON SCHEMA persist07_rpc_review FROM aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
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
GRANT CREATE ON SCHEMA persist07_rpc_review TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
ALTER FUNCTION persist07_rpc_review.reparto_read(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_reader;
ALTER FUNCTION persist07_rpc_review.reparto_write(text,jsonb,uuid) OWNER TO aveliza_p06_cloud_writer;
REVOKE CREATE ON SCHEMA persist07_rpc_review FROM aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;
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
COMMIT;
