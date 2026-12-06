-- PG17 fixture only; requires isolated F31 ledger fixture, never install in Supabase.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_ledger_f31_qa([0-9]+)?$' OR current_setting('port')<>'58491' THEN RAISE EXCEPTION 'isolated F31 laboratory required'; END IF;
END $$;
CREATE SCHEMA f32_lab;
CREATE TABLE f32_lab.order_ref(day date NOT NULL, demand_id text NOT NULL, order_id text NOT NULL, PRIMARY KEY(day,demand_id,order_id));
CREATE TABLE f32_lab.truck_ref(day date NOT NULL, truck_id text NOT NULL, PRIMARY KEY(day,truck_id));
CREATE TABLE f32_lab.zone_ref(day date NOT NULL, zone_id text NOT NULL, PRIMARY KEY(day,zone_id));
CREATE TABLE f32_lab.assignments(program_id text NOT NULL REFERENCES f31_ledger.program(id), order_id text NOT NULL, truck_id text NOT NULL, quantity numeric NOT NULL CHECK(quantity>0), PRIMARY KEY(program_id,order_id,truck_id));
CREATE TABLE f32_lab.resource_state(resource_id text PRIMARY KEY REFERENCES f31_ledger.resource(id), conflict boolean NOT NULL DEFAULT false, reason text);
CREATE TABLE f32_lab.program_history(program_id text NOT NULL,revision integer NOT NULL,snapshot jsonb NOT NULL,PRIMARY KEY(program_id,revision));
CREATE TABLE f32_lab.day_sequences(day date PRIMARY KEY REFERENCES f31_ledger.day_lock(day), revision integer NOT NULL, value jsonb NOT NULL);
CREATE TABLE f32_lab.sequence_history(day date NOT NULL,revision integer NOT NULL,snapshot jsonb NOT NULL,PRIMARY KEY(day,revision));
CREATE FUNCTION f32_lab.reject_history_mutation() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'history immutable' USING ERRCODE='55000'; END $$;
CREATE TRIGGER history_immutable BEFORE UPDATE OR DELETE ON f32_lab.program_history FOR EACH ROW EXECUTE FUNCTION f32_lab.reject_history_mutation();
CREATE TRIGGER sequence_history_immutable BEFORE UPDATE OR DELETE ON f32_lab.sequence_history FOR EACH ROW EXECUTE FUNCTION f32_lab.reject_history_mutation();

-- Sequence fixture uses known references but does not infer authorization.
-- No assignment, product receipt or stock is required for initial ordering.
CREATE FUNCTION f32_lab.replace_day_sequences(p_day date,p_expected integer,p_value jsonb) RETURNS integer LANGUAGE plpgsql SET search_path='' AS $$
DECLARE current_rev integer; entry jsonb; kind text; pos numeric; next_rev integer;
BEGIN
 IF p_day IS NULL OR p_expected IS NULL OR p_expected<0 OR jsonb_typeof(p_value)<>'object' THEN RAISE EXCEPTION 'invalid sequence request' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM f31_ledger.day_lock WHERE day=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unknown day' USING ERRCODE='42501'; END IF;
 SELECT revision INTO current_rev FROM f32_lab.day_sequences WHERE day=p_day;
 current_rev:=COALESCE(current_rev,0);
 IF current_rev<>p_expected THEN RAISE EXCEPTION 'stale sequence' USING ERRCODE='40001'; END IF;
 FOREACH kind IN ARRAY ARRAY['zones','trucks','orders'] LOOP
  IF jsonb_typeof(p_value->kind) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid sequence list' USING ERRCODE='22023'; END IF;
  FOR entry IN SELECT * FROM jsonb_array_elements(p_value->kind) LOOP
   IF jsonb_typeof(entry->'position') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'invalid position' USING ERRCODE='22023'; END IF;
   pos:=(entry->>'position')::numeric;
   IF pos<1 OR pos<>trunc(pos) THEN RAISE EXCEPTION 'invalid position' USING ERRCODE='22023'; END IF;
   IF kind='zones' AND NOT EXISTS(SELECT 1 FROM f32_lab.zone_ref WHERE day=p_day AND zone_id=entry->>'zone') THEN RAISE EXCEPTION 'unknown zone' USING ERRCODE='42501'; END IF;
   IF kind IN ('trucks','orders') AND NOT EXISTS(SELECT 1 FROM f32_lab.truck_ref WHERE day=p_day AND truck_id=entry->>'truck') THEN RAISE EXCEPTION 'unknown truck' USING ERRCODE='42501'; END IF;
   IF kind='orders' AND NOT EXISTS(SELECT 1 FROM f32_lab.order_ref WHERE day=p_day AND order_id=entry->>'order') THEN RAISE EXCEPTION 'unknown order' USING ERRCODE='42501'; END IF;
  END LOOP;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_value->'zones') e GROUP BY e->>'zone' HAVING count(*)>1) OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_value->'zones') e GROUP BY (e->>'position')::numeric HAVING count(*)>1) OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_value->'trucks') e GROUP BY e->>'truck' HAVING count(*)>1) OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_value->'trucks') e GROUP BY (e->>'position')::numeric HAVING count(*)>1) OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_value->'orders') e GROUP BY e->>'truck',e->>'order' HAVING count(*)>1) OR EXISTS(SELECT 1 FROM jsonb_array_elements(p_value->'orders') e GROUP BY e->>'truck',(e->>'position')::numeric HAVING count(*)>1) THEN RAISE EXCEPTION 'duplicate sequence' USING ERRCODE='22023'; END IF;
 next_rev:=current_rev+1;
 INSERT INTO f32_lab.day_sequences VALUES(p_day,next_rev,p_value) ON CONFLICT(day) DO UPDATE SET revision=EXCLUDED.revision,value=EXCLUDED.value;
 INSERT INTO f32_lab.sequence_history VALUES(p_day,next_rev,p_value);
 RETURN next_rev;
END $$;

-- Writer coordinates on the same resource row as f31_ledger.save. External
-- observations never delete programs, assignments, ledger or prior history.
CREATE FUNCTION f32_lab.observe_capacity(p_resource text,p_quantity numeric,p_external boolean) RETURNS text LANGUAGE plpgsql SET search_path='' AS $$
DECLARE used numeric; source_total numeric;
BEGIN
 IF p_resource IS NULL OR p_quantity IS NULL OR p_quantity<0 OR p_external IS NULL THEN RAISE EXCEPTION 'invalid capacity' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM f31_ledger.resource WHERE id=p_resource FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unknown resource' USING ERRCODE='42501'; END IF;
 SELECT allocated INTO used FROM f31_ledger.resource_ledger WHERE resource_id=p_resource FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'missing ledger' USING ERRCODE='23514'; END IF;
 SELECT COALESCE(sum(quantity),0) INTO source_total FROM f31_ledger.program WHERE resource_id=p_resource;
 IF used<>source_total THEN RAISE EXCEPTION 'ledger mismatch' USING ERRCODE='23514'; END IF;
 IF NOT p_external AND p_quantity<used THEN RAISE EXCEPTION 'adjustment below commitments' USING ERRCODE='22023'; END IF;
 UPDATE f31_ledger.resource SET planned=p_quantity WHERE id=p_resource;
 INSERT INTO f32_lab.resource_state(resource_id,conflict,reason) VALUES(p_resource,p_quantity<used,CASE WHEN p_quantity<used THEN 'external_capacity_below_commitments' ELSE NULL END)
 ON CONFLICT(resource_id) DO UPDATE SET
  conflict=f32_lab.resource_state.conflict OR EXCLUDED.conflict,
  reason=CASE WHEN f32_lab.resource_state.conflict THEN f32_lab.resource_state.reason ELSE EXCLUDED.reason END;
 RETURN CASE WHEN (SELECT conflict FROM f32_lab.resource_state WHERE resource_id=p_resource) THEN 'conflict' ELSE 'ok' END;
END $$;

CREATE FUNCTION f32_lab.save_program(p_id text,p_day date,p_demand text,p_resource text,p_source_revision text,p_expected integer,p_quantity numeric,p_assignments jsonb) RETURNS integer LANGUAGE plpgsql SET search_path='' AS $$
DECLARE entry jsonb; assigned numeric:=0; n numeric; rev integer; actual_conflict boolean;
BEGIN
 IF jsonb_typeof(p_assignments) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'assignments required' USING ERRCODE='22023'; END IF;
 FOR entry IN SELECT * FROM jsonb_array_elements(p_assignments) LOOP
  IF jsonb_typeof(entry->'quantity') IS DISTINCT FROM 'number' OR COALESCE(entry->>'order','')='' OR COALESCE(entry->>'truck','')='' THEN RAISE EXCEPTION 'invalid assignment' USING ERRCODE='22023'; END IF;
  n:=(entry->>'quantity')::numeric;
  IF n<=0 OR NOT EXISTS(SELECT 1 FROM f32_lab.order_ref WHERE day=p_day AND demand_id=p_demand AND order_id=entry->>'order') OR NOT EXISTS(SELECT 1 FROM f32_lab.truck_ref WHERE day=p_day AND truck_id=entry->>'truck') THEN RAISE EXCEPTION 'unknown reference' USING ERRCODE='42501'; END IF;
  assigned:=assigned+n;
 END LOOP;
 IF EXISTS(SELECT 1 FROM jsonb_array_elements(p_assignments) e GROUP BY e->>'order',e->>'truck' HAVING count(*)>1) THEN RAISE EXCEPTION 'duplicate assignment' USING ERRCODE='22023'; END IF;
 -- F31 locks day->demand->resource->program and reconciles resource ledger.
 rev:=f31_ledger.save(p_id,p_day,p_demand,p_resource,p_source_revision,p_expected,p_quantity,assigned);
 SELECT conflict INTO actual_conflict FROM f32_lab.resource_state WHERE resource_id=p_resource;
 IF actual_conflict IS NULL OR actual_conflict THEN RAISE EXCEPTION 'resource conflict or state missing' USING ERRCODE='23514'; END IF;
 DELETE FROM f32_lab.assignments WHERE program_id=p_id;
 INSERT INTO f32_lab.assignments SELECT p_id,e->>'order',e->>'truck',(e->>'quantity')::numeric FROM jsonb_array_elements(p_assignments) e;
 INSERT INTO f32_lab.program_history(program_id,revision,snapshot)
 SELECT p_id,rev,jsonb_build_object('program',to_jsonb(p),'assignments',p_assignments) FROM f31_ledger.program p WHERE p.id=p_id;
 RETURN rev;
END $$;
COMMIT;
