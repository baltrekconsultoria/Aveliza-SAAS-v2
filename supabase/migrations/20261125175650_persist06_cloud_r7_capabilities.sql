-- PERSIST-06C.3.3b | scoped R7 snapshot capabilities; candidate only.
-- No new roles, data, login or activation. Requires formal migrations 80-84.
DO $guard$ BEGIN
 IF current_user<>'postgres' OR to_regprocedure('persist06_cloud_gate.invoke_write(uuid,uuid,text,text,uuid,text,bigint,text)') IS NULL
 OR NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('persist06_cloud_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text)') AND pg_get_userbyid(proowner)='aveliza_p06_cloud_reader' AND prosecdef)
 OR (SELECT count(*) FROM persist06_cloud_gate.control WHERE singleton AND NOT enabled)<>1
 OR (SELECT count(*) FROM persist06_cloud_gate.write_control WHERE singleton AND NOT enabled)<>1
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.signing_key) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_signing_key) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.admissions) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_admissions)
 OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('aveliza_p06_cloud_reader','aveliza_p06_cloud_ro','aveliza_p06_cloud_writer','aveliza_p06_cloud_rw') AND NOT rolcanlogin AND NOT rolbypassrls)<>4
 OR has_table_privilege('aveliza_p06_cloud_reader','persist06_cloud_gate.write_signing_key','SELECT') OR has_table_privilege('aveliza_p06_cloud_reader','persist06_cloud_gate.write_admissions','SELECT')
 THEN RAISE EXCEPTION 'P06_CAPABILITIES_PREFLIGHT_DENIED'; END IF;
END $guard$;
GRANT SELECT ON persist06_cloud_gate.write_control,persist06_cloud_gate.write_admissions TO aveliza_p06_cloud_reader;
CREATE POLICY p06_cloud_reader_write_control ON persist06_cloud_gate.write_control FOR SELECT TO aveliza_p06_cloud_reader USING (true);
CREATE POLICY p06_cloud_reader_write_admissions ON persist06_cloud_gate.write_admissions FOR SELECT TO aveliza_p06_cloud_reader USING (true);
GRANT CREATE ON SCHEMA persist06_cloud_gate TO aveliza_p06_cloud_reader;
SET LOCAL ROLE aveliza_p06_cloud_reader;
CREATE OR REPLACE FUNCTION persist06_cloud_gate.invoke(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint; payload jsonb; result jsonb; principal uuid; previous_sub text; session_ok boolean; write_ok boolean;
BEGIN
 IF current_setting('transaction_read_only')<>'on' OR session_user<>'aveliza_p06_cloud_ro'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR m NOT IN ('DISPATCH','RECEPTION','REPARTO') OR op NOT IN ('READ','SNAPSHOT')
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 -- Same lock order as P06; fresh grant checks and admission at invocation.
 -- This does not claim to serialize with Supabase Auth logout itself.
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 SELECT sk.secret INTO secret FROM persist06_cloud_gate.signing_key sk WHERE singleton;
 IF secret IS NULL THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 expected:=extensions.hmac(convert_to('P06B-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 SELECT b.principal_id INTO principal FROM persist06_cloud_gate.actor_bindings b
 JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor
 JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=a AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.session_id=s AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND p.is_active;
 IF principal IS NULL THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 -- The actor has already been authenticated and HMAC-bound by the server.
 -- Transaction-local claim is only a consistency check, never authority.
 previous_sub:=current_setting('request.jwt.claim.sub',true);
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 session_ok:=persist06_cloud_gate.verify_admitted_session(a,s,m,op,k,body,expiry,signature);
 PERFORM set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
 IF session_ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 payload:=body::jsonb;
 IF jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 IF op='READ' THEN
  IF payload<>'{}'::jsonb THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
  IF m='DISPATCH' THEN RETURN persist06_cloud_ops.receipt(principal,k);
  ELSIF m='RECEPTION' THEN RETURN persist06_cloud_ops.reception_receipt(principal,k);
  ELSE RETURN persist06_cloud_ops.route_receipt(principal,k); END IF;
 END IF;
 -- UI capabilities are hints only; commands recheck all grants and live session.
 -- This lookup occurs after the existing signed Auth/session and READ checks.
 SELECT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp())
 AND EXISTS(SELECT 1 FROM persist06_cloud_gate.write_admissions wa WHERE wa.actor=a AND wa.session_id=s AND wa.module=m AND wa.revoked_at IS NULL AND wa.expires_at>clock_timestamp())
 INTO write_ok;
 IF m='DISPATCH' THEN
  result:=persist06_cloud_ops.dispatch_snapshot(principal,payload,k);
  RETURN result||jsonb_build_object('can_assign',write_ok AND (result->>'can_assign')::boolean,'can_cancel',write_ok AND (result->>'can_cancel')::boolean);
 ELSIF m='RECEPTION' THEN
  result:=persist06_cloud_ops.reception_snapshot(principal,payload,k);
  RETURN result||jsonb_build_object('permissions',(SELECT jsonb_object_agg(x.key,write_ok AND (x.value::text)::boolean) FROM jsonb_each(result->'permissions') x),
    'evidence',CASE WHEN write_ok AND (result->'permissions'->>'record')::boolean THEN result->'evidence' ELSE '[]'::jsonb END);
 ELSE
  result:=persist06_cloud_ops.route_snapshot(principal,payload,k);
  RETURN result||jsonb_build_object('permissions',(SELECT jsonb_object_agg(x.key,write_ok AND (x.value::text)::boolean) FROM jsonb_each(result->'permissions') x),
    'recipients',CASE WHEN write_ok AND (result->'permissions'->>'relocate')::boolean THEN result->'recipients' ELSE '[]'::jsonb END,
    'evidence',(SELECT coalesce(jsonb_agg(e ORDER BY e->>'id'),'[]'::jsonb) FROM jsonb_array_elements(result->'evidence') e WHERE write_ok AND ((e->>'purpose'='DELIVERY' AND (result->'permissions'->>'deliver')::boolean) OR (e->>'purpose'='RETURN' AND (result->'permissions'->>'return')::boolean))),
    'handoffs',(SELECT coalesce(jsonb_agg(CASE WHEN write_ok AND (result->'permissions'->>'accept')::boolean THEN h ELSE h||jsonb_build_object('destination',null) END ORDER BY h->>'id'),'[]'::jsonb) FROM jsonb_array_elements(result->'handoffs') h));
 END IF;
END $$;
RESET ROLE;
REVOKE CREATE ON SCHEMA persist06_cloud_gate FROM aveliza_p06_cloud_reader;
-- Reader can inspect admission metadata, never write signing keys or invoke mutations.
