-- PERSIST-06C.3.3b | Alternative for Supabase managed Auth: private boolean session verifier.
-- Candidate only. Install atomically after CI. No Auth ACL/policy/ownership changes.
-- Official reference: https://supabase.com/kb/troubleshooting/permission-errors-when-granting-custom-roles-access-to-the-auth-schema-9e32e7
DO $guard$ BEGIN
 IF current_user<>'postgres'
 OR to_regprocedure('persist06_cloud_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text)') IS NULL
 OR to_regprocedure('persist06_cloud_gate.verify_admitted_session(uuid,uuid,text,text,uuid,text,bigint,text)') IS NOT NULL
 OR (SELECT count(*) FROM persist06_cloud_gate.control WHERE singleton AND NOT enabled)<>1
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.signing_key) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.admissions)
 OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('aveliza_p06_cloud_reader','aveliza_p06_cloud_ro') AND NOT rolcanlogin AND NOT rolbypassrls AND NOT rolsuper AND NOT rolcreaterole)<>2
 OR has_schema_privilege('aveliza_p06_cloud_reader','auth','USAGE')
 OR has_any_column_privilege('aveliza_p06_cloud_reader','auth.sessions','SELECT,INSERT,UPDATE,REFERENCES')
 OR has_any_column_privilege('aveliza_p06_cloud_reader','public.profiles','SELECT,INSERT,UPDATE,REFERENCES')
 OR has_schema_privilege('aveliza_p06_cloud_ro','auth','USAGE')
 OR EXISTS(SELECT 1 FROM pg_policy WHERE polname LIKE 'p06_cloud_admitted_%')
 OR NOT has_schema_privilege(current_user,'auth','USAGE')
 OR NOT has_column_privilege(current_user,'auth.sessions','id','SELECT')
 OR NOT has_column_privilege(current_user,'auth.sessions','user_id','SELECT')
 OR NOT has_column_privilege(current_user,'auth.sessions','not_after','SELECT')
 OR NOT has_column_privilege(current_user,'public.profiles','id','SELECT')
 OR NOT has_column_privilege(current_user,'public.profiles','is_active','SELECT')
 OR NOT has_function_privilege(current_user,'auth.uid()','EXECUTE')
 OR NOT pg_has_role(current_user,'aveliza_p06_cloud_reader','SET')
 THEN RAISE EXCEPTION 'P06_AUTH_BRIDGE_PREFLIGHT_DENIED'; END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_proc WHERE oid=to_regprocedure('persist06_cloud_gate.invoke(uuid,uuid,text,text,uuid,text,bigint,text)') AND pg_get_userbyid(proowner)='aveliza_p06_cloud_reader' AND prosecdef)
 THEN RAISE EXCEPTION 'P06_AUTH_BRIDGE_OWNER_DENIED'; END IF;
END $guard$;
-- This is a deliberately narrow trust boundary: postgres can read managed Auth,
-- but the only capability delegated is a signed, admitted, boolean lookup.
-- Independent HMAC check ensures a caller-set claim alone is never sufficient.
CREATE FUNCTION persist06_cloud_gate.verify_admitted_session(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $bridge$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint;
BEGIN
 IF session_user<>'aveliza_p06_cloud_ro' OR current_setting('transaction_read_only')<>'on'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR m NOT IN ('DISPATCH','RECEPTION','REPARTO') OR op NOT IN ('READ','SNAPSHOT')
 THEN RETURN false; END IF;
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp()) THEN RETURN false; END IF;
 SELECT sk.secret INTO secret FROM persist06_cloud_gate.signing_key sk WHERE singleton;
 IF secret IS NULL THEN RETURN false; END IF;
 expected:=extensions.hmac(convert_to('P06B-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 OR auth.uid() IS DISTINCT FROM a THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings b JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=a AND ad.session_id=s AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND p.is_active) THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions ss JOIN public.profiles p ON p.id=ss.user_id
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()));
END $bridge$;
REVOKE ALL ON FUNCTION persist06_cloud_gate.verify_admitted_session(uuid,uuid,text,text,uuid,text,bigint,text) FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_ro;
GRANT EXECUTE ON FUNCTION persist06_cloud_gate.verify_admitted_session(uuid,uuid,text,text,uuid,text,bigint,text) TO aveliza_p06_cloud_reader;
-- Preserve the gateway's restricted owner. Temporary schema CREATE is revoked
-- in the same transaction; postgres has SET membership from migration 81.
GRANT CREATE ON SCHEMA persist06_cloud_gate TO aveliza_p06_cloud_reader;
SET LOCAL ROLE aveliza_p06_cloud_reader;
CREATE OR REPLACE FUNCTION persist06_cloud_gate.invoke(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint; payload jsonb; result jsonb; principal uuid; previous_sub text; session_ok boolean;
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
 -- Snapshot functions require an exact context and current scoped READ grant.
 -- Mask mutation capabilities and evidence/destinations for the read-only profile.
 IF m='DISPATCH' THEN
  result:=persist06_cloud_ops.dispatch_snapshot(principal,payload,k);
  RETURN result||jsonb_build_object('can_assign',false,'can_cancel',false);
 ELSIF m='RECEPTION' THEN
  result:=persist06_cloud_ops.reception_snapshot(principal,payload,k);
  RETURN result||jsonb_build_object('permissions',jsonb_build_object('correct',false,'record',false,'close',false,'receive',false),'evidence','[]'::jsonb);
 ELSE
  result:=persist06_cloud_ops.route_snapshot(principal,payload,k);
  RETURN result||jsonb_build_object('permissions',jsonb_build_object('arrive',false,'deliver',false,'return',false,'handoff',false,'relocate',false,'accept',false),'recipients','[]'::jsonb,'evidence','[]'::jsonb,
   'handoffs',(SELECT coalesce(jsonb_agg(h||jsonb_build_object('destination',null) ORDER BY h->>'id'),'[]'::jsonb) FROM jsonb_array_elements(result->'handoffs') h));
 END IF;
END $$;
RESET ROLE;
REVOKE CREATE ON SCHEMA persist06_cloud_gate FROM aveliza_p06_cloud_reader;
-- No new roles, login, policies, data, secrets or grants on managed tables.
