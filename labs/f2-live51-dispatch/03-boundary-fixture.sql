-- Disposable fixture: session_user is not Supabase JWT; never install.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_ledger_f31_qa([0-9]+)?$' OR current_setting('port') <> '58491' THEN RAISE EXCEPTION 'isolated fixture required'; END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('f51_boundary_owner','f51_boundary_client','f51_fixture_alice','f51_fixture_bob')) THEN RAISE EXCEPTION 'fixture roles already exist'; END IF;
END $$;
CREATE ROLE f51_boundary_owner NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE f51_boundary_client NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE ROLE f51_fixture_alice LOGIN NOSUPERUSER NOBYPASSRLS IN ROLE f51_boundary_client;
CREATE ROLE f51_fixture_bob LOGIN NOSUPERUSER NOBYPASSRLS IN ROLE f51_boundary_client;
REVOKE ALL ON SCHEMA f31_ledger,f32_lab,f51_lab FROM PUBLIC;
REVOKE ALL ON ALL TABLES IN SCHEMA f31_ledger,f32_lab,f51_lab FROM PUBLIC,f51_boundary_client;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA f31_ledger,f32_lab,f51_lab FROM PUBLIC,f51_boundary_client;
GRANT USAGE ON SCHEMA f31_ledger,f32_lab,f51_lab TO f51_boundary_owner;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA f31_ledger,f32_lab,f51_lab TO f51_boundary_owner;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA f31_ledger,f32_lab,f51_lab TO f51_boundary_owner;
CREATE SCHEMA f51_private AUTHORIZATION f51_boundary_owner;
CREATE SCHEMA f51_api AUTHORIZATION f51_boundary_owner;
REVOKE ALL ON SCHEMA f51_private,f51_api FROM PUBLIC;
GRANT USAGE ON SCHEMA f51_api TO f51_boundary_client;
SET LOCAL ROLE f51_boundary_owner;
CREATE TABLE f51_private.actor_scope(login name NOT NULL, day date NOT NULL, actor uuid NOT NULL, destination uuid NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz, PRIMARY KEY(login,day));
CREATE TABLE f51_private.resource_destination(resource text PRIMARY KEY, destination uuid NOT NULL);
CREATE TABLE f51_private.request_ids(actor uuid NOT NULL, request uuid NOT NULL, internal uuid NOT NULL DEFAULT gen_random_uuid(), PRIMARY KEY(actor,request), UNIQUE(internal));
CREATE TABLE f51_private.operation_scope(actor uuid NOT NULL, day date NOT NULL, operation text NOT NULL CHECK(operation IN ('read','save','capture')), kind text NOT NULL CHECK(kind IN ('program','demand','resource','order','truck')), reference text NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz, PRIMARY KEY(actor,day,operation,kind,reference));
CREATE FUNCTION f51_private.require_ref(p_actor uuid,p_day date,p_operation text,p_kind text,p_reference text) RETURNS void LANGUAGE plpgsql SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM f51_private.operation_scope WHERE actor=p_actor AND day=p_day AND operation=p_operation AND kind=p_kind AND reference=p_reference AND revoked_at IS NULL AND expires_at>clock_timestamp() FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'operation or reference denied' USING ERRCODE='42501'; END IF;
END $$;
-- Restrict to the synthetic QA namespace; this is not a PRODUCTIVE implementation.
CREATE FUNCTION f51_private.authorize(p_day date,p_resource text) RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $$
DECLARE s f51_private.actor_scope%ROWTYPE; destination uuid;
BEGIN
 SELECT * INTO s FROM f51_private.actor_scope WHERE login=session_user AND day=p_day FOR SHARE;
 IF NOT FOUND OR s.revoked_at IS NOT NULL OR s.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'scope denied' USING ERRCODE='42501'; END IF;
 SELECT d.destination INTO destination FROM f51_private.resource_destination d WHERE resource=p_resource FOR SHARE;
 IF destination IS NULL OR destination<>s.destination THEN RAISE EXCEPTION 'destination unverified or different' USING ERRCODE='42501'; END IF;
 RETURN s.actor;
END $$;
CREATE FUNCTION f51_private.internal_request(p_actor uuid,p_request uuid) RETURNS uuid LANGUAGE plpgsql SET search_path='' AS $$
DECLARE result uuid;
BEGIN
 IF p_request IS NULL THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 INSERT INTO f51_private.request_ids(actor,request) VALUES(p_actor,p_request) ON CONFLICT(actor,request) DO NOTHING;
 SELECT internal INTO result FROM f51_private.request_ids WHERE actor=p_actor AND request=p_request;
 RETURN result;
END $$;
CREATE FUNCTION f51_api.save_program(p_request uuid,p_id text,p_day date,p_demand text,p_resource text,p_source text,p_expected integer,p_quantity numeric,p_assignments jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; internal uuid; entry jsonb; previous record; old_assignment record;
BEGIN
 PERFORM 1 FROM f31_ledger.day_lock WHERE day=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'scope denied' USING ERRCODE='42501'; END IF;
 actor:=f51_private.authorize(p_day,p_resource);
 PERFORM f51_private.require_ref(actor,p_day,'save','program',p_id);
 -- Replacement must not silently remove references outside the caller's scope.
 SELECT demand_id,resource_id INTO previous FROM f31_ledger.program WHERE id=p_id AND day=p_day;
 IF FOUND THEN
  PERFORM f51_private.require_ref(actor,p_day,'save','demand',previous.demand_id);
  PERFORM f51_private.require_ref(actor,p_day,'save','resource',previous.resource_id);
  FOR old_assignment IN SELECT order_id,truck_id FROM f32_lab.assignments WHERE program_id=p_id LOOP
   PERFORM f51_private.require_ref(actor,p_day,'save','order',old_assignment.order_id);
   PERFORM f51_private.require_ref(actor,p_day,'save','truck',old_assignment.truck_id);
  END LOOP;
 END IF;
 PERFORM f51_private.require_ref(actor,p_day,'save','demand',p_demand);
 PERFORM f51_private.require_ref(actor,p_day,'save','resource',p_resource);
 IF jsonb_typeof(p_assignments) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid assignments' USING ERRCODE='22023'; END IF;
 FOR entry IN SELECT * FROM jsonb_array_elements(p_assignments) LOOP
  PERFORM f51_private.require_ref(actor,p_day,'save','order',entry->>'order');
  PERFORM f51_private.require_ref(actor,p_day,'save','truck',entry->>'truck');
 END LOOP;
 internal:=f51_private.internal_request(actor,p_request);
 RETURN f51_lab.save_program(internal,p_id,p_day,p_demand,p_resource,p_source,p_expected,p_quantity,p_assignments);
END $$;
CREATE FUNCTION f51_api.capture(p_request uuid,p_day date,p_program text,p_order text,p_truck text,p_quantity numeric) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE actor uuid; internal uuid; resource text; demand text;
BEGIN
 PERFORM 1 FROM f31_ledger.day_lock WHERE day=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'scope denied' USING ERRCODE='42501'; END IF;
 SELECT resource_id,demand_id INTO resource,demand FROM f31_ledger.program WHERE id=p_program AND day=p_day;
 actor:=f51_private.authorize(p_day,resource);
 PERFORM f51_private.require_ref(actor,p_day,'capture','program',p_program);
 PERFORM f51_private.require_ref(actor,p_day,'capture','demand',demand);
 PERFORM f51_private.require_ref(actor,p_day,'capture','resource',resource);
 PERFORM f51_private.require_ref(actor,p_day,'capture','order',p_order);
 PERFORM f51_private.require_ref(actor,p_day,'capture','truck',p_truck);
 internal:=f51_private.internal_request(actor,p_request);
 RETURN f51_lab.capture(internal,p_day,p_program,p_order,p_truck,p_quantity);
END $$;
CREATE FUNCTION f51_api.read_program(p_day date,p_program text) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE resource text; demand text; actor uuid; entry record;
BEGIN
 PERFORM 1 FROM f31_ledger.day_lock WHERE day=p_day FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'scope denied' USING ERRCODE='42501'; END IF;
 SELECT resource_id,demand_id INTO resource,demand FROM f31_ledger.program WHERE id=p_program AND day=p_day;
 actor:=f51_private.authorize(p_day,resource);
 PERFORM f51_private.require_ref(actor,p_day,'read','program',p_program);
 PERFORM f51_private.require_ref(actor,p_day,'read','resource',resource);
 PERFORM f51_private.require_ref(actor,p_day,'read','demand',demand);
 FOR entry IN SELECT order_id,truck_id FROM f32_lab.assignments WHERE program_id=p_program LOOP
  PERFORM f51_private.require_ref(actor,p_day,'read','order',entry.order_id);
  PERFORM f51_private.require_ref(actor,p_day,'read','truck',entry.truck_id);
 END LOOP;
 RETURN f51_lab.read_program(p_day,p_program);
END $$;
RESET ROLE;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA f51_private,f51_api FROM PUBLIC;
GRANT EXECUTE ON FUNCTION f51_api.save_program(uuid,text,date,text,text,text,integer,numeric,jsonb),f51_api.capture(uuid,date,text,text,text,numeric),f51_api.read_program(date,text) TO f51_boundary_client;
COMMIT;