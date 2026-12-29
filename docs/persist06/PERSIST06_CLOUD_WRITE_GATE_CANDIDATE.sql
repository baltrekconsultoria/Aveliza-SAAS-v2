-- PERSIST-06C.3.3b | private signed write gateway candidate. No hosted activation.
-- Requires migrations 80/81/82 and separately reviewed write core. Atomic installation.
DO $guard$ BEGIN
 IF current_user<>'postgres' OR to_regprocedure('persist06_cloud_gate.verify_admitted_session(uuid,uuid,text,text,uuid,text,bigint,text)') IS NULL
 OR to_regprocedure('persist06_cloud_ops.command(uuid,text,jsonb,uuid)') IS NULL
 OR to_regprocedure('persist06_cloud_ops.reception_command(uuid,text,jsonb,uuid)') IS NULL
 OR to_regprocedure('persist06_cloud_ops.route_command(uuid,text,jsonb,uuid)') IS NULL
 OR (SELECT count(*) FROM persist06_cloud_gate.control WHERE singleton AND NOT enabled)<>1
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.signing_key) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.admissions)
 OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('aveliza_p06_cloud_writer','aveliza_p06_cloud_reader','aveliza_p06_cloud_ro') AND NOT rolcanlogin AND NOT rolbypassrls AND NOT rolsuper AND NOT rolcreaterole)<>3
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aveliza_p06_cloud_rw')
 OR has_schema_privilege('aveliza_p06_cloud_writer','persist06_cloud_gate','USAGE') OR has_schema_privilege('aveliza_p06_cloud_writer','auth','USAGE')
 OR pg_has_role('aveliza_p06_cloud_ro','aveliza_p06_cloud_writer','MEMBER') OR pg_has_role('aveliza_p06_cloud_reader','aveliza_p06_cloud_writer','MEMBER')
 OR NOT has_column_privilege(current_user,'auth.sessions','id','SELECT') OR NOT has_column_privilege(current_user,'auth.sessions','user_id','SELECT') OR NOT has_column_privilege(current_user,'auth.sessions','not_after','SELECT')
 OR NOT has_column_privilege(current_user,'public.profiles','id','SELECT') OR NOT has_column_privilege(current_user,'public.profiles','is_active','SELECT')
 THEN RAISE EXCEPTION 'P06_WRITE_GATE_PREFLIGHT_DENIED'; END IF;
END $guard$;
CREATE ROLE aveliza_p06_cloud_rw NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
GRANT aveliza_p06_cloud_writer TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
CREATE TABLE persist06_cloud_gate.write_control(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE persist06_cloud_gate.write_signing_key(singleton boolean PRIMARY KEY CHECK(singleton),secret bytea NOT NULL CHECK(octet_length(secret)=32));
CREATE TABLE persist06_cloud_gate.write_admissions(actor uuid NOT NULL,session_id uuid NOT NULL,module text NOT NULL CHECK(module IN ('DISPATCH','RECEPTION','REPARTO')),expires_at timestamptz NOT NULL,revoked_at timestamptz,PRIMARY KEY(actor,session_id,module),FOREIGN KEY(actor,session_id) REFERENCES persist06_cloud_gate.admissions(actor,session_id) ON DELETE RESTRICT);
ALTER TABLE persist06_cloud_gate.write_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist06_cloud_gate.write_control FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist06_cloud_gate.write_control FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_reader,aveliza_p06_cloud_ro,aveliza_p06_cloud_rw;
ALTER TABLE persist06_cloud_gate.write_signing_key ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist06_cloud_gate.write_signing_key FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist06_cloud_gate.write_signing_key FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_reader,aveliza_p06_cloud_ro,aveliza_p06_cloud_rw;
ALTER TABLE persist06_cloud_gate.write_admissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist06_cloud_gate.write_admissions FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist06_cloud_gate.write_admissions FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_reader,aveliza_p06_cloud_ro,aveliza_p06_cloud_rw;
INSERT INTO persist06_cloud_gate.write_control VALUES(true,false,clock_timestamp());
GRANT USAGE ON SCHEMA persist06_cloud_gate TO aveliza_p06_cloud_writer,aveliza_p06_cloud_rw;
GRANT SELECT ON persist06_cloud_gate.control TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_gate_select ON persist06_cloud_gate.control FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_gate.actor_bindings TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_gate_select ON persist06_cloud_gate.actor_bindings FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_gate.admissions TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_gate_select ON persist06_cloud_gate.admissions FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_gate.write_control TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_gate_select ON persist06_cloud_gate.write_control FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_gate.write_signing_key TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_gate_select ON persist06_cloud_gate.write_signing_key FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_gate.write_admissions TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_gate_select ON persist06_cloud_gate.write_admissions FOR SELECT TO aveliza_p06_cloud_writer USING (true);
-- Read signing key remains inaccessible to writer. No direct Auth grants.
CREATE FUNCTION persist06_cloud_gate.verify_write_session(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $bridge$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint;
BEGIN
 IF session_user<>'aveliza_p06_cloud_rw' OR current_setting('transaction_read_only')<>'off'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR NOT ((m='DISPATCH' AND op IN ('ASSIGN','CANCEL','REASSIGN')) OR (m='RECEPTION' AND op IN ('CORRECT','RECORD','CLOSE','RECEIVE')) OR (m='REPARTO' AND op IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT')))
 THEN RETURN false; END IF;
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp()) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp()) THEN RETURN false; END IF;
 SELECT sk.secret INTO secret FROM persist06_cloud_gate.write_signing_key sk WHERE singleton;
 IF secret IS NULL THEN RETURN false; END IF;
 expected:=extensions.hmac(convert_to('P06W-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 OR auth.uid() IS DISTINCT FROM a THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings b JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor JOIN persist06_cloud_gate.write_admissions wa ON wa.actor=ad.actor AND wa.session_id=ad.session_id AND wa.module=m JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=a AND ad.session_id=s AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND wa.revoked_at IS NULL AND wa.expires_at>clock_timestamp() AND p.is_active) THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions ss JOIN public.profiles p ON p.id=ss.user_id
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()));
END $bridge$;
REVOKE ALL ON FUNCTION persist06_cloud_gate.verify_write_session(uuid,uuid,text,text,uuid,text,bigint,text) FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_reader,aveliza_p06_cloud_ro,aveliza_p06_cloud_rw;
GRANT EXECUTE ON FUNCTION persist06_cloud_gate.verify_write_session(uuid,uuid,text,text,uuid,text,bigint,text) TO aveliza_p06_cloud_writer;
CREATE FUNCTION persist06_cloud_gate.invoke_write(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint; payload jsonb; result jsonb; principal uuid; previous_sub text; session_ok boolean;
BEGIN
 IF current_setting('transaction_read_only')<>'off' OR session_user<>'aveliza_p06_cloud_rw'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR NOT ((m='DISPATCH' AND op IN ('ASSIGN','CANCEL','REASSIGN')) OR (m='RECEPTION' AND op IN ('CORRECT','RECORD','CLOSE','RECEIVE')) OR (m='REPARTO' AND op IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT')))
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 -- Same lock order as P06; fresh grant checks and admission at invocation.
 -- This does not claim to serialize with Supabase Auth logout itself.
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp()) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 SELECT sk.secret INTO secret FROM persist06_cloud_gate.write_signing_key sk WHERE singleton;
 IF secret IS NULL THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 expected:=extensions.hmac(convert_to('P06W-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 SELECT b.principal_id INTO principal FROM persist06_cloud_gate.actor_bindings b
 JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor JOIN persist06_cloud_gate.write_admissions wa ON wa.actor=ad.actor AND wa.session_id=ad.session_id AND wa.module=m
 JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=a AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.session_id=s AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND wa.revoked_at IS NULL AND wa.expires_at>clock_timestamp() AND p.is_active;
 IF principal IS NULL THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 -- The actor has already been authenticated and HMAC-bound by the server.
 -- Transaction-local claim is only a consistency check, never authority.
 previous_sub:=current_setting('request.jwt.claim.sub',true);
 PERFORM set_config('request.jwt.claim.sub',a::text,true);
 session_ok:=persist06_cloud_gate.verify_write_session(a,s,m,op,k,body,expiry,signature);
 PERFORM set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
 IF session_ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 payload:=body::jsonb;
 IF jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 IF m='DISPATCH' THEN RETURN persist06_cloud_ops.command(principal,op,payload,k);
 ELSIF m='RECEPTION' THEN RETURN persist06_cloud_ops.reception_command(principal,op,payload,k);
 ELSE RETURN persist06_cloud_ops.route_command(principal,op,payload,k); END IF;
END $$;
REVOKE ALL ON FUNCTION persist06_cloud_gate.invoke_write(uuid,uuid,text,text,uuid,text,bigint,text) FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_reader,aveliza_p06_cloud_ro;
GRANT EXECUTE ON FUNCTION persist06_cloud_gate.invoke_write(uuid,uuid,text,text,uuid,text,bigint,text) TO aveliza_p06_cloud_rw;
GRANT CREATE ON SCHEMA persist06_cloud_gate TO aveliza_p06_cloud_writer;
ALTER FUNCTION persist06_cloud_gate.invoke_write(uuid,uuid,text,text,uuid,text,bigint,text) OWNER TO aveliza_p06_cloud_writer;
REVOKE CREATE ON SCHEMA persist06_cloud_gate FROM aveliza_p06_cloud_writer;
-- Master control and independent write control must both be ON; neither is enabled here.
-- No LOGIN, no seed, no Auth policy changes, no gateway role membership.
