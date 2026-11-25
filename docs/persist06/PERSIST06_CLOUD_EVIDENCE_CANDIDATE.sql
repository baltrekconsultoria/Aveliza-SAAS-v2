-- PERSIST-06D candidate, only synthetic QA. Install atomically in disposable CI.
-- No new hosted authorization; preserve existing fixture_only checks.
DO $guard$ BEGIN
 IF current_user<>'postgres' OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('aveliza_p06_cloud_ro','aveliza_p06_cloud_rw','aveliza_p06_cloud_reader','aveliza_p06_cloud_writer') AND NOT rolcanlogin AND NOT rolbypassrls AND NOT rolsuper AND NOT rolcreaterole)<>4
 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND NOT enabled)
 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND NOT enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.admissions) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_admissions)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.signing_key) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_signing_key)
 THEN RAISE EXCEPTION 'P06E_PREFLIGHT_DENIED'; END IF;
END $guard$;
CREATE ROLE aveliza_p06_cloud_evidence NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
CREATE TABLE persist06_cloud_gate.evidence_control(singleton boolean PRIMARY KEY CHECK(singleton),enabled boolean NOT NULL,expires_at timestamptz NOT NULL);
CREATE TABLE persist06_cloud_gate.evidence_signing_key(singleton boolean PRIMARY KEY CHECK(singleton),secret bytea NOT NULL CHECK(octet_length(secret)=32));
CREATE TABLE persist06_cloud_gate.evidence_files(
 id uuid PRIMARY KEY,actor uuid NOT NULL,session_id uuid NOT NULL,principal uuid NOT NULL REFERENCES persist06_cloud_identity.profiles(id),
 module text NOT NULL,purpose text NOT NULL,ticket_id uuid REFERENCES persist06_cloud_ops.reception_tickets(id),route_id uuid REFERENCES persist06_cloud_ops.route_runs(id),
 mime text NOT NULL CHECK(mime IN ('image/jpeg','image/png','image/webp')),bytes integer NOT NULL CHECK(bytes BETWEEN 1 AND 5242880),sha256 text NOT NULL CHECK(sha256~'^[0-9a-f]{64}$'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),expires_at timestamptz NOT NULL,status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','ready')),verified_at timestamptz,
 CHECK((module='RECEPTION' AND purpose='WEIGHING' AND ticket_id IS NOT NULL AND route_id IS NULL) OR (module='REPARTO' AND purpose IN ('DELIVERY','RETURN') AND route_id IS NOT NULL AND ticket_id IS NULL)),
 CHECK(expires_at>created_at AND expires_at<=created_at+interval '10 minutes'),
 CHECK((status='pending' AND verified_at IS NULL) OR (status='ready' AND verified_at IS NOT NULL))
);
ALTER TABLE persist06_cloud_gate.evidence_control ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist06_cloud_gate.evidence_control FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist06_cloud_gate.evidence_control FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_ro,aveliza_p06_cloud_rw,aveliza_p06_cloud_reader,aveliza_p06_cloud_evidence;
GRANT SELECT ON persist06_cloud_gate.evidence_control TO aveliza_p06_cloud_writer;
CREATE POLICY p06e_writer_select ON persist06_cloud_gate.evidence_control FOR SELECT TO aveliza_p06_cloud_writer USING (true);
ALTER TABLE persist06_cloud_gate.evidence_signing_key ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist06_cloud_gate.evidence_signing_key FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist06_cloud_gate.evidence_signing_key FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_ro,aveliza_p06_cloud_rw,aveliza_p06_cloud_reader,aveliza_p06_cloud_evidence;
GRANT SELECT ON persist06_cloud_gate.evidence_signing_key TO aveliza_p06_cloud_writer;
CREATE POLICY p06e_writer_select ON persist06_cloud_gate.evidence_signing_key FOR SELECT TO aveliza_p06_cloud_writer USING (true);
ALTER TABLE persist06_cloud_gate.evidence_files ENABLE ROW LEVEL SECURITY;
ALTER TABLE persist06_cloud_gate.evidence_files FORCE ROW LEVEL SECURITY;
REVOKE ALL ON persist06_cloud_gate.evidence_files FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_ro,aveliza_p06_cloud_rw,aveliza_p06_cloud_reader,aveliza_p06_cloud_evidence;
GRANT SELECT ON persist06_cloud_gate.evidence_files TO aveliza_p06_cloud_writer;
CREATE POLICY p06e_writer_select ON persist06_cloud_gate.evidence_files FOR SELECT TO aveliza_p06_cloud_writer USING (true);
INSERT INTO persist06_cloud_gate.evidence_control VALUES(true,false,clock_timestamp());
GRANT USAGE ON SCHEMA persist06_cloud_gate TO aveliza_p06_cloud_evidence;
GRANT INSERT(id,actor,session_id,principal,module,purpose,ticket_id,route_id,mime,bytes,sha256,expires_at) ON persist06_cloud_gate.evidence_files TO aveliza_p06_cloud_writer;
GRANT UPDATE(status,verified_at) ON persist06_cloud_gate.evidence_files TO aveliza_p06_cloud_writer;
CREATE POLICY p06e_writer_insert ON persist06_cloud_gate.evidence_files FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK(status='pending' AND verified_at IS NULL);
CREATE POLICY p06e_writer_ready ON persist06_cloud_gate.evidence_files FOR UPDATE TO aveliza_p06_cloud_writer USING(status='pending') WITH CHECK(status='ready' AND verified_at IS NOT NULL);
GRANT INSERT ON persist06_cloud_ops.reception_evidence,persist06_cloud_ops.route_evidence TO aveliza_p06_cloud_writer;
CREATE POLICY p06e_writer_insert ON persist06_cloud_ops.reception_evidence FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK(fixture_only);
CREATE POLICY p06e_writer_insert ON persist06_cloud_ops.route_evidence FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK(fixture_only);
-- Internal command only, accessed through signed gateway. No new privileged Auth access for writer.
CREATE FUNCTION persist06_cloud_gate.evidence_command(a uuid,s uuid,principal_id uuid,m text,op text,k uuid,p jsonb)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path='' AS $cmd$
DECLARE ctx uuid; purpose_value text; mime_value text; size_value integer; hash_value text; row_value persist06_cloud_gate.evidence_files%ROWTYPE; lot uuid; ref_id uuid;
BEGIN
 IF session_user<>'aveliza_p06_cloud_evidence' OR current_setting('transaction_read_only')<>'off' OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE singleton AND enabled AND expires_at>clock_timestamp()) THEN RAISE EXCEPTION 'P06E_DENIED'; END IF;
 IF jsonb_typeof(p) IS DISTINCT FROM 'object' OR NOT (p ?& ARRAY['context','purpose','mime','bytes','sha256']) OR (SELECT count(*) FROM jsonb_object_keys(p))<>5 OR jsonb_typeof(p->'bytes') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'P06E_INPUT'; END IF;
 ctx:=(p->>'context')::uuid; purpose_value:=p->>'purpose';mime_value:=p->>'mime';size_value:=(p->>'bytes')::integer;hash_value:=p->>'sha256';
 IF ctx IS NULL OR purpose_value IS NULL OR mime_value IS NULL OR mime_value NOT IN ('image/png','image/jpeg','image/webp') OR size_value IS NULL OR size_value NOT BETWEEN 1 AND 5242880 OR hash_value IS NULL OR hash_value!~'^[0-9a-f]{64}$' THEN RAISE EXCEPTION 'P06E_INPUT'; END IF;
 IF m='RECEPTION' AND purpose_value='WEIGHING' THEN
  SELECT t.lot_id INTO lot FROM persist06_cloud_ops.reception_tickets t JOIN persist06_cloud_ops.reception_contexts c ON c.ticket_id=t.id AND c.lot_id=t.lot_id WHERE t.id=ctx AND t.status='OPEN' AND NOT t.day_closed;
  IF lot IS NULL OR NOT persist06_cloud_ops.reception_allowed(principal_id,lot,'RECORD') THEN RAISE EXCEPTION 'P06E_DENIED'; END IF;
 ELSIF m='REPARTO' AND purpose_value IN ('DELIVERY','RETURN') THEN
  IF NOT persist06_cloud_ops.route_allowed(principal_id,ctx,CASE purpose_value WHEN 'DELIVERY' THEN 'DELIVER' ELSE 'RETURN' END) THEN RAISE EXCEPTION 'P06E_DENIED'; END IF;
 ELSE RAISE EXCEPTION 'P06E_INPUT'; END IF;
 SELECT * INTO row_value FROM persist06_cloud_gate.evidence_files WHERE id=k;
 IF FOUND THEN
  IF row_value.actor<>a OR row_value.session_id<>s OR row_value.principal<>principal_id OR row_value.module<>m OR row_value.purpose<>purpose_value OR coalesce(row_value.ticket_id,row_value.route_id)<>ctx OR row_value.mime<>mime_value OR row_value.bytes<>size_value OR row_value.sha256<>hash_value THEN RAISE EXCEPTION 'P06E_CONFLICT'; END IF;
  IF row_value.status='ready' THEN RETURN jsonb_build_object('ok',true,'id',k,'status','ready','replayed',true); END IF;
  IF row_value.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'P06E_EXPIRED'; END IF;
 ELSIF op='INIT' THEN
  INSERT INTO persist06_cloud_gate.evidence_files(id,actor,session_id,principal,module,purpose,ticket_id,route_id,mime,bytes,sha256,expires_at)
  VALUES(k,a,s,principal_id,m,purpose_value,CASE WHEN m='RECEPTION' THEN ctx END,CASE WHEN m='REPARTO' THEN ctx END,mime_value,size_value,hash_value,clock_timestamp()+interval '5 minutes')
  RETURNING * INTO row_value;
 ELSE RAISE EXCEPTION 'P06E_NOT_PENDING'; END IF;
 IF op='INIT' THEN RETURN jsonb_build_object('ok',true,'id',k,'status','pending','expires_at',row_value.expires_at); END IF;
 IF op<>'FINALIZE' THEN RAISE EXCEPTION 'P06E_INPUT'; END IF;
 -- FINALIZE is signed only by trusted server after GET + full verification, never from client assertion.
 UPDATE persist06_cloud_gate.evidence_files SET status='ready',verified_at=clock_timestamp() WHERE id=k AND status='pending' AND expires_at>clock_timestamp() RETURNING id INTO ref_id;
 IF ref_id IS NULL THEN RAISE EXCEPTION 'P06E_CONFLICT'; END IF;
 IF m='RECEPTION' THEN INSERT INTO persist06_cloud_ops.reception_evidence(id,ticket_id,sha256,fixture_only) VALUES(k,ctx,hash_value,true);
 ELSE INSERT INTO persist06_cloud_ops.route_evidence(id,route_id,purpose,sha256,fixture_only) VALUES(k,ctx,purpose_value,hash_value,true); END IF;
 RETURN jsonb_build_object('ok',true,'id',k,'status','ready','replayed',false);
END $cmd$;
REVOKE ALL ON FUNCTION persist06_cloud_gate.evidence_command(uuid,uuid,uuid,text,text,uuid,jsonb) FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_reader,aveliza_p06_cloud_ro,aveliza_p06_cloud_rw,aveliza_p06_cloud_evidence;
GRANT EXECUTE ON FUNCTION persist06_cloud_gate.evidence_command(uuid,uuid,uuid,text,text,uuid,jsonb) TO aveliza_p06_cloud_writer;
CREATE FUNCTION persist06_cloud_gate.verify_evidence_session(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS boolean LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $bridge$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint;
BEGIN
 IF session_user<>'aveliza_p06_cloud_evidence' OR current_setting('transaction_read_only')<>'off'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR NOT (m IN ('RECEPTION','REPARTO') AND op IN ('INIT','FINALIZE'))
 THEN RETURN false; END IF;
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp()) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp()) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE singleton AND enabled AND expires_at>clock_timestamp()) THEN RETURN false; END IF;
 SELECT sk.secret INTO secret FROM persist06_cloud_gate.evidence_signing_key sk WHERE singleton;
 IF secret IS NULL THEN RETURN false; END IF;
 expected:=extensions.hmac(convert_to('P06E-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
 supplied:=decode(signature,'hex');
 FOR i IN 0..31 LOOP diff:=diff | (get_byte(expected,i) # get_byte(supplied,i)); END LOOP;
 IF diff<>0 OR auth.uid() IS DISTINCT FROM a THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings b JOIN persist06_cloud_gate.admissions ad ON ad.actor=b.auth_actor JOIN persist06_cloud_gate.write_admissions wa ON wa.actor=ad.actor AND wa.session_id=ad.session_id AND wa.module=m JOIN persist06_cloud_identity.profiles p ON p.id=b.principal_id
 WHERE b.auth_actor=a AND ad.session_id=s AND b.revoked_at IS NULL AND b.expires_at>clock_timestamp()
 AND ad.revoked_at IS NULL AND ad.expires_at>clock_timestamp() AND wa.revoked_at IS NULL AND wa.expires_at>clock_timestamp() AND p.is_active) THEN RETURN false; END IF;
 RETURN EXISTS(SELECT 1 FROM auth.sessions ss JOIN public.profiles p ON p.id=ss.user_id
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()));
END $bridge$;
REVOKE ALL ON FUNCTION persist06_cloud_gate.verify_evidence_session(uuid,uuid,text,text,uuid,text,bigint,text) FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_reader,aveliza_p06_cloud_ro,aveliza_p06_cloud_evidence;
GRANT EXECUTE ON FUNCTION persist06_cloud_gate.verify_evidence_session(uuid,uuid,text,text,uuid,text,bigint,text) TO aveliza_p06_cloud_writer;

CREATE FUNCTION persist06_cloud_gate.invoke_evidence(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
RETURNS jsonb LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path='' AS $$
DECLARE secret bytea; expected bytea; supplied bytea; diff integer:=0; i integer; now_epoch bigint; payload jsonb; result jsonb; principal uuid; previous_sub text; session_ok boolean;
BEGIN
 IF current_setting('transaction_read_only')<>'off' OR session_user<>'aveliza_p06_cloud_evidence'
 OR a IS NULL OR s IS NULL OR k IS NULL OR m IS NULL OR op IS NULL OR body IS NULL OR octet_length(body)>65536
 OR expiry IS NULL OR signature IS NULL OR signature!~'^[0-9a-f]{64}$' OR NOT (m IN ('RECEPTION','REPARTO') AND op IN ('INIT','FINALIZE'))
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 -- Same lock order as P06; fresh grant checks and admission at invocation.
 -- This does not claim to serialize with Supabase Auth logout itself.
 PERFORM pg_advisory_xact_lock(260625,6331);
 PERFORM pg_advisory_xact_lock(260625,6332);
 now_epoch:=floor(extract(epoch FROM clock_timestamp()))::bigint;
 IF expiry<=now_epoch OR expiry>now_epoch+30 OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE singleton AND enabled AND expires_at>clock_timestamp()) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE singleton AND enabled AND expires_at>clock_timestamp()) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE singleton AND enabled AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 SELECT sk.secret INTO secret FROM persist06_cloud_gate.evidence_signing_key sk WHERE singleton;
 IF secret IS NULL THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 expected:=extensions.hmac(convert_to('P06E-v1:'||a::text||':'||s::text||':'||m||':'||op||':'||k::text||':'||expiry::text||':'||body,'UTF8'),secret,'sha256');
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
 session_ok:=persist06_cloud_gate.verify_evidence_session(a,s,m,op,k,body,expiry,signature);
 PERFORM set_config('request.jwt.claim.sub',coalesce(previous_sub,''),true);
 IF session_ok IS DISTINCT FROM true THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 payload:=body::jsonb;
 IF jsonb_typeof(payload) IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'P06_HOSTED_DENIED'; END IF;
 RETURN persist06_cloud_gate.evidence_command(a,s,principal,m,op,k,payload);
END $$;
REVOKE ALL ON FUNCTION persist06_cloud_gate.invoke_evidence(uuid,uuid,text,text,uuid,text,bigint,text) FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_reader,aveliza_p06_cloud_ro,aveliza_p06_cloud_rw;
GRANT EXECUTE ON FUNCTION persist06_cloud_gate.invoke_evidence(uuid,uuid,text,text,uuid,text,bigint,text) TO aveliza_p06_cloud_evidence;
GRANT CREATE ON SCHEMA persist06_cloud_gate TO aveliza_p06_cloud_writer;
ALTER FUNCTION persist06_cloud_gate.invoke_evidence(uuid,uuid,text,text,uuid,text,bigint,text) OWNER TO aveliza_p06_cloud_writer;
REVOKE CREATE ON SCHEMA persist06_cloud_gate FROM aveliza_p06_cloud_writer;

REVOKE ALL ON FUNCTION persist06_cloud_gate.verify_evidence_session(uuid,uuid,text,text,uuid,text,bigint,text) FROM aveliza_p06_cloud_rw;
-- Existing P06 controls and private roles remain OFF / NOLOGIN. New channel separately OFF.
