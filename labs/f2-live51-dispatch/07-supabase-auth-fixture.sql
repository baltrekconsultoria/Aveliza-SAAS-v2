-- Disposable local Supabase Auth/PostgREST fixture; NEVER install in hosted environments.
BEGIN;
CREATE SCHEMA f52_auth_fixture;
REVOKE ALL ON SCHEMA f52_auth_fixture FROM PUBLIC;
GRANT USAGE ON SCHEMA f52_auth_fixture TO f51_boundary_owner;
CREATE FUNCTION f52_auth_fixture.principal() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE claims jsonb; actor uuid; sid uuid;
BEGIN
 IF session_user <> 'authenticator' OR current_setting('role',true) IS DISTINCT FROM 'authenticated' THEN RETURN NULL; END IF;
 BEGIN
  claims:=nullif(current_setting('request.jwt.claims',true),'')::jsonb;
  IF claims->>'role' IS DISTINCT FROM 'authenticated' OR claims->>'aud' IS DISTINCT FROM 'authenticated' OR claims->'is_anonymous' IS DISTINCT FROM 'false'::jsonb OR jsonb_typeof(claims->'exp') IS DISTINCT FROM 'number' OR (claims->>'exp')::numeric<=extract(epoch FROM clock_timestamp()) THEN RETURN NULL; END IF;
  actor:=auth.uid(); sid:=(claims->>'session_id')::uuid;
  IF actor IS NULL OR sid IS NULL OR actor IS DISTINCT FROM (claims->>'sub')::uuid THEN RETURN NULL; END IF;
 EXCEPTION WHEN invalid_text_representation OR numeric_value_out_of_range THEN RETURN NULL; END;
 IF NOT EXISTS(SELECT 1 FROM auth.sessions s JOIN public.profiles p ON p.id=s.user_id WHERE s.id=sid AND s.user_id=actor AND (s.not_after IS NULL OR s.not_after>clock_timestamp()) AND p.is_active) THEN RETURN NULL; END IF;
 RETURN actor;
END $$;
REVOKE ALL ON FUNCTION f52_auth_fixture.principal() FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION f52_auth_fixture.principal() TO f51_boundary_owner;
GRANT CREATE ON SCHEMA f51_private TO f51_boundary_owner;
SET LOCAL ROLE f51_boundary_owner;
CREATE OR REPLACE FUNCTION f51_private.current_login() RETURNS name LANGUAGE sql STABLE SET search_path='' AS $$ SELECT f52_auth_fixture.principal()::text::name $$;
CREATE OR REPLACE FUNCTION f51_private.authorize(p_day date,p_resource text) RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s f51_private.actor_scope%ROWTYPE; destination uuid; v_actor uuid;
BEGIN
 v_actor:=f52_auth_fixture.principal();
 IF v_actor IS NULL THEN RAISE EXCEPTION 'scope denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO s FROM f51_private.actor_scope WHERE login=v_actor::text::name AND actor=v_actor AND day=p_day FOR SHARE;
 IF NOT FOUND OR s.revoked_at IS NOT NULL OR s.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'scope denied' USING ERRCODE='42501'; END IF;
 SELECT d.destination INTO destination FROM f51_private.resource_destination d WHERE resource=p_resource FOR SHARE;
 IF destination IS NULL OR destination<>s.destination THEN RAISE EXCEPTION 'destination unverified or different' USING ERRCODE='42501'; END IF;
 RETURN s.actor;
END $$;
RESET ROLE;
REVOKE CREATE ON SCHEMA f51_private FROM f51_boundary_owner;
GRANT USAGE ON SCHEMA f51_api TO authenticated;
GRANT EXECUTE ON FUNCTION f51_api.save_program(uuid,text,date,text,text,text,integer,numeric,jsonb),f51_api.capture(uuid,date,text,text,text,numeric),f51_api.read_program(date,text),f51_api.read_receipt(date,uuid) TO authenticated;
CREATE FUNCTION public.f52_fixture_save(p_request uuid,p_id text,p_day date,p_demand text,p_resource text,p_source text,p_expected integer,p_quantity numeric,p_assignments jsonb) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$ SELECT f51_api.save_program(p_request,p_id,p_day,p_demand,p_resource,p_source,p_expected,p_quantity,p_assignments) $$;
CREATE FUNCTION public.f52_fixture_capture(p_request uuid,p_day date,p_program text,p_order text,p_truck text,p_quantity numeric) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$ SELECT f51_api.capture(p_request,p_day,p_program,p_order,p_truck,p_quantity) $$;
GRANT EXECUTE ON FUNCTION f51_api.save_batch(uuid,date,jsonb),f51_api.read_batch(date,uuid) TO authenticated;
CREATE FUNCTION public.f54_fixture_save_batch(p_request uuid,p_day date,p_items jsonb) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$ SELECT f51_api.save_batch(p_request,p_day,p_items) $$;
CREATE FUNCTION public.f54_fixture_read_batch(p_day date,p_request uuid) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$ SELECT f51_api.read_batch(p_day,p_request) $$;
REVOKE ALL ON FUNCTION public.f54_fixture_save_batch(uuid,date,jsonb),public.f54_fixture_read_batch(date,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.f54_fixture_save_batch(uuid,date,jsonb),public.f54_fixture_read_batch(date,uuid) TO authenticated;
CREATE FUNCTION public.f52_fixture_receipt(p_day date,p_request uuid) RETURNS jsonb LANGUAGE sql VOLATILE SECURITY INVOKER SET search_path='' AS $$ SELECT f51_api.read_receipt(p_day,p_request) $$;
REVOKE ALL ON FUNCTION public.f52_fixture_receipt(date,uuid) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.f52_fixture_receipt(date,uuid) TO authenticated;
REVOKE ALL ON FUNCTION public.f52_fixture_save(uuid,text,date,text,text,text,integer,numeric,jsonb),public.f52_fixture_capture(uuid,date,text,text,text,numeric) FROM PUBLIC,anon,service_role;
GRANT EXECUTE ON FUNCTION public.f52_fixture_save(uuid,text,date,text,text,text,integer,numeric,jsonb),public.f52_fixture_capture(uuid,date,text,text,text,numeric) TO authenticated;
COMMIT;