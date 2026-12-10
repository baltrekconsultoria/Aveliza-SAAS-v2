-- F54 QA-only extension to the F51 fixture. Not a migration or a PRODUCTIVE endpoint.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_ledger_f31_qa([0-9]+)?$' OR current_setting('port') <> '58491' THEN RAISE EXCEPTION 'isolated fixture required'; END IF;
END $$;
GRANT CREATE ON SCHEMA f51_private,f51_api TO f51_boundary_owner;
SET LOCAL ROLE f51_boundary_owner;
CREATE TABLE f51_private.batch_receipts(actor uuid NOT NULL, request uuid NOT NULL, day date NOT NULL, payload jsonb NOT NULL, result jsonb NOT NULL, PRIMARY KEY(actor,request));
CREATE TABLE f51_private.batch_steps(actor uuid NOT NULL, request uuid NOT NULL, program text NOT NULL, step_request uuid NOT NULL DEFAULT gen_random_uuid(), PRIMARY KEY(actor,request,program), UNIQUE(step_request));
ALTER TABLE f51_private.batch_receipts ENABLE ROW LEVEL SECURITY;
ALTER TABLE f51_private.batch_receipts FORCE ROW LEVEL SECURITY;
CREATE POLICY f54_owner ON f51_private.batch_receipts TO f51_boundary_owner USING(true) WITH CHECK(true);
ALTER TABLE f51_private.batch_steps ENABLE ROW LEVEL SECURITY;
ALTER TABLE f51_private.batch_steps FORCE ROW LEVEL SECURITY;
CREATE POLICY f54_owner ON f51_private.batch_steps TO f51_boundary_owner USING(true) WITH CHECK(true);
-- All nested operations run in the caller transaction. This fixture still lacks a
-- common lock protocol with non-F51 writers, and must never be installed in production.
CREATE FUNCTION f51_api.save_batch(p_request uuid,p_day date,p_items jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE scope_row f51_private.actor_scope%ROWTYPE; old f51_private.batch_receipts%ROWTYPE; item jsonb; step uuid; result jsonb:='[]'::jsonb; response jsonb; lock_id text; grant_key record;
BEGIN
 IF p_request IS NULL OR p_day IS NULL OR jsonb_typeof(p_items) IS DISTINCT FROM 'array' OR jsonb_array_length(p_items)<1 OR jsonb_array_length(p_items)>20 THEN RAISE EXCEPTION 'invalid batch' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM f31_ledger.day_lock WHERE day=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'scope denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO scope_row FROM f51_private.actor_scope WHERE login=f51_private.current_login() AND day=p_day FOR SHARE;
 IF NOT FOUND OR scope_row.revoked_at IS NOT NULL OR scope_row.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'scope denied' USING ERRCODE='42501'; END IF;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) e GROUP BY e->>'id' HAVING count(*)>1 OR coalesce(e->>'id','')='') THEN RAISE EXCEPTION 'duplicate or missing program' USING ERRCODE='22023'; END IF;
 -- Acquire old/new scope rows in one global kind/reference order before resources.
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_items) e WHERE jsonb_typeof(e->'assignments') IS DISTINCT FROM 'array') THEN RAISE EXCEPTION 'invalid item' USING ERRCODE='22023'; END IF;
 FOR grant_key IN
  SELECT kind,reference FROM (
   SELECT 'program'::text AS kind,e->>'id' AS reference FROM jsonb_array_elements(p_items) e
   UNION SELECT 'demand',e->>'demand' FROM jsonb_array_elements(p_items) e
   UNION SELECT 'resource',e->>'resource' FROM jsonb_array_elements(p_items) e
   UNION SELECT 'order',a->>'order' FROM jsonb_array_elements(p_items) e CROSS JOIN LATERAL jsonb_array_elements(e->'assignments') a
   UNION SELECT 'truck',a->>'truck' FROM jsonb_array_elements(p_items) e CROSS JOIN LATERAL jsonb_array_elements(e->'assignments') a
   UNION SELECT 'demand',p.demand_id FROM f31_ledger.program p WHERE p.day=p_day AND p.id IN (SELECT e->>'id' FROM jsonb_array_elements(p_items) e)
   UNION SELECT 'resource',p.resource_id FROM f31_ledger.program p WHERE p.day=p_day AND p.id IN (SELECT e->>'id' FROM jsonb_array_elements(p_items) e)
   UNION SELECT 'order',a.order_id FROM f32_lab.assignments a JOIN f31_ledger.program p ON p.id=a.program_id WHERE p.day=p_day AND p.id IN (SELECT e->>'id' FROM jsonb_array_elements(p_items) e)
   UNION SELECT 'truck',a.truck_id FROM f32_lab.assignments a JOIN f31_ledger.program p ON p.id=a.program_id WHERE p.day=p_day AND p.id IN (SELECT e->>'id' FROM jsonb_array_elements(p_items) e)
  ) q ORDER BY kind COLLATE "C",reference COLLATE "C"
 LOOP
  PERFORM f51_private.require_ref(scope_row.actor,p_day,'save',grant_key.kind,grant_key.reference);
 END LOOP;
 -- Acquire all old/new destination, demand and resource rows by type and ID.
 -- This serializes cooperating batch writers; other write paths remain uncertified.
 FOR lock_id IN SELECT resource FROM (
  SELECT e->>'resource' AS resource FROM jsonb_array_elements(p_items) e
  UNION SELECT p.resource_id FROM f31_ledger.program p WHERE p.day=p_day AND p.id IN (SELECT e->>'id' FROM jsonb_array_elements(p_items) e)
 ) q WHERE resource IS NOT NULL ORDER BY resource LOOP
  PERFORM f51_private.authorize(p_day,lock_id);
 END LOOP;
 FOR lock_id IN SELECT demand FROM (
  SELECT e->>'demand' AS demand FROM jsonb_array_elements(p_items) e
  UNION SELECT p.demand_id FROM f31_ledger.program p WHERE p.day=p_day AND p.id IN (SELECT e->>'id' FROM jsonb_array_elements(p_items) e)
 ) q WHERE demand IS NOT NULL ORDER BY demand LOOP
  PERFORM 1 FROM f31_ledger.demand WHERE id=lock_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown demand' USING ERRCODE='42501'; END IF;
 END LOOP;
 FOR lock_id IN SELECT resource FROM (
  SELECT e->>'resource' AS resource FROM jsonb_array_elements(p_items) e
  UNION SELECT p.resource_id FROM f31_ledger.program p WHERE p.day=p_day AND p.id IN (SELECT e->>'id' FROM jsonb_array_elements(p_items) e)
 ) q WHERE resource IS NOT NULL ORDER BY resource LOOP
  PERFORM 1 FROM f31_ledger.resource WHERE id=lock_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'unknown resource' USING ERRCODE='42501'; END IF;
 END LOOP;
 SELECT * INTO old FROM f51_private.batch_receipts WHERE actor=scope_row.actor AND request=p_request;
 IF FOUND AND (old.day<>p_day OR old.payload<>p_items) THEN RAISE EXCEPTION 'idempotency conflict' USING ERRCODE='22023'; END IF;
 FOR item IN SELECT e FROM jsonb_array_elements(p_items) e ORDER BY e->>'demand',e->>'resource',e->>'id' LOOP
  IF jsonb_typeof(item->'expected') IS DISTINCT FROM 'number' OR jsonb_typeof(item->'quantity') IS DISTINCT FROM 'number' OR jsonb_typeof(item->'assignments') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid item' USING ERRCODE='22023'; END IF;
  INSERT INTO f51_private.batch_steps(actor,request,program) VALUES(scope_row.actor,p_request,item->>'id') ON CONFLICT(actor,request,program) DO NOTHING;
  SELECT step_request INTO step FROM f51_private.batch_steps WHERE actor=scope_row.actor AND request=p_request AND program=item->>'id';
  response:=f51_api.save_program(step,item->>'id',p_day,item->>'demand',item->>'resource',item->>'source',(item->>'expected')::integer,(item->>'quantity')::numeric,item->'assignments');
  result:=result||jsonb_build_array(jsonb_build_object('program',item->>'id','revision',(response->>'revision')::integer));
 END LOOP;
 IF old.request IS NOT NULL THEN
  IF old.result<>result THEN RAISE EXCEPTION 'receipt mismatch' USING ERRCODE='23514'; END IF;
  RETURN jsonb_build_object('items',old.result,'replayed',true);
 END IF;
 INSERT INTO f51_private.batch_receipts VALUES(scope_row.actor,p_request,p_day,p_items,result);
 RETURN jsonb_build_object('items',result,'replayed',false);
END $$;
CREATE FUNCTION f51_api.read_batch(p_day date,p_request uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE scope_row f51_private.actor_scope%ROWTYPE; saved f51_private.batch_receipts%ROWTYPE; item jsonb; a jsonb;
BEGIN
 PERFORM 1 FROM f31_ledger.day_lock WHERE day=p_day FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'scope denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO scope_row FROM f51_private.actor_scope WHERE login=f51_private.current_login() AND day=p_day FOR SHARE;
 IF NOT FOUND OR scope_row.revoked_at IS NOT NULL OR scope_row.expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'scope denied' USING ERRCODE='42501'; END IF;
 SELECT * INTO saved FROM f51_private.batch_receipts WHERE actor=scope_row.actor AND request=p_request AND day=p_day;
 IF NOT FOUND THEN RETURN NULL; END IF;
 FOR item IN SELECT * FROM jsonb_array_elements(saved.payload) LOOP
  PERFORM f51_private.authorize(p_day,item->>'resource');
  PERFORM f51_private.require_ref(scope_row.actor,p_day,'read','demand',item->>'demand');
  PERFORM f51_private.require_ref(scope_row.actor,p_day,'read','resource',item->>'resource');
  FOR a IN SELECT * FROM jsonb_array_elements(item->'assignments') LOOP
   PERFORM f51_private.require_ref(scope_row.actor,p_day,'read','order',a->>'order');
   PERFORM f51_private.require_ref(scope_row.actor,p_day,'read','truck',a->>'truck');
  END LOOP;
  PERFORM f51_api.read_program(p_day,item->>'id');
 END LOOP;
 RETURN jsonb_build_object('items',saved.result);
END $$;
RESET ROLE;
REVOKE CREATE ON SCHEMA f51_private,f51_api FROM f51_boundary_owner;
REVOKE ALL ON FUNCTION f51_api.save_batch(uuid,date,jsonb) FROM PUBLIC;
REVOKE ALL ON FUNCTION f51_api.read_batch(date,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION f51_api.save_batch(uuid,date,jsonb),f51_api.read_batch(date,uuid) TO f51_boundary_client;
COMMIT;