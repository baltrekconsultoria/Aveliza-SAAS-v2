-- Corrección P07 solo en base desechable; preservar roles y ACL existentes.
begin;
do $$ begin if current_database() <> 'net09_ro_disposable' or current_setting('net09.local_test',true) is distinct from 'yes' or inet_server_addr() is distinct from '127.0.0.1'::inet then raise exception 'NET09_LOCAL_ONLY';end if;end $$;
-- Verificar los cuerpos vigentes de los dos verificadores P07 antes de reemplazarlos.
do $$ begin
 if md5(pg_get_functiondef(to_regprocedure('persist07_identity_review.live_actor(boolean)'))) is distinct from 'af4bbe68d8806828b4fbcd2eeb5a5cfb'
 or md5(pg_get_functiondef(to_regprocedure('persist07_rpc_review.resolve_principal(boolean)'))) is distinct from '938ac60c12891e6a2ebbe4faad075877'
 then raise exception 'F3C_P07_DEFINITION_DRIFT';end if;
end $$;
CREATE OR REPLACE FUNCTION persist07_identity_review.live_actor(p_write boolean)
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
 WHERE ss.id=s AND ss.user_id=a AND p.is_active AND p.role::text NOT IN ('qa_viewer','net09_viewer') AND (ss.not_after IS NULL OR ss.not_after>clock_timestamp()))
 THEN RETURN NULL; END IF;
 RETURN a;
END $$;

CREATE OR REPLACE FUNCTION persist07_rpc_review.resolve_principal(p_write boolean)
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
 AND live.is_active AND mapped.is_active AND live.role::text=mapped.role::text AND live.role::text <> 'net09_viewer';
 RETURN principal;
END $$;
commit;
