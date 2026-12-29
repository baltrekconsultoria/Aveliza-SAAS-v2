-- Archivo auxiliar de auditoría; integrado en la candidata, no aplicar solo.
-- P06: mantener las verificaciones firmadas y excluir el perfil dedicado.
DO $$ BEGIN
 IF md5(pg_get_functiondef(to_regprocedure('persist06_cloud_gate.verify_admitted_session(uuid,uuid,text,text,uuid,text,bigint,text)'))) IS DISTINCT FROM 'c927fe83940b28cd8f1299e79fc52e86'
 OR md5(pg_get_functiondef(to_regprocedure('persist06_cloud_gate.verify_write_session(uuid,uuid,text,text,uuid,text,bigint,text)'))) IS DISTINCT FROM '3b0789b735a4e8cd709c6845ce8303dc'
 OR md5(pg_get_functiondef(to_regprocedure('persist06_cloud_gate.verify_evidence_session(uuid,uuid,text,text,uuid,text,bigint,text)'))) IS DISTINCT FROM 'f767d5703fb6c5a502c8a8153bf5654d' THEN RAISE EXCEPTION 'NET09_P06_DEFINITION_DRIFT'; END IF;
END $$;
CREATE OR REPLACE FUNCTION persist06_cloud_gate.verify_admitted_session(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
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
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND p.role::text IS DISTINCT FROM 'net09_viewer' AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()));
END $bridge$;

CREATE OR REPLACE FUNCTION persist06_cloud_gate.verify_write_session(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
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
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND p.role::text IS DISTINCT FROM 'net09_viewer' AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()));
END $bridge$;

CREATE OR REPLACE FUNCTION persist06_cloud_gate.verify_evidence_session(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text)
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
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND p.role::text IS DISTINCT FROM 'net09_viewer' AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()));
END $bridge$;
