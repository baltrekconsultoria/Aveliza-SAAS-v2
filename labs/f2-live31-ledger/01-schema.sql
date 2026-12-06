-- Isolated PG17 experiment only. No identity, auth, RLS or production installation.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_ledger_f31_qa([0-9]+)?$' OR current_setting('port') <> '58491' THEN
  RAISE EXCEPTION 'isolated F31 ledger laboratory required';
 END IF;
END $$;
CREATE SCHEMA f31_ledger;
CREATE TABLE f31_ledger.day_lock (day date PRIMARY KEY);
CREATE TABLE f31_ledger.demand (id text PRIMARY KEY, source_revision text NOT NULL, component text NOT NULL, unit text NOT NULL, original numeric NOT NULL CHECK(original>=0));
-- Keys and planned quantities are test fixtures, not physical availability.
CREATE TABLE f31_ledger.resource (id text PRIMARY KEY, source_id text NOT NULL, component text NOT NULL, unit text NOT NULL, planned numeric NOT NULL CHECK(planned>=0), UNIQUE(source_id,id,component,unit));
CREATE TABLE f31_ledger.resource_ledger (resource_id text PRIMARY KEY REFERENCES f31_ledger.resource(id), allocated numeric NOT NULL CHECK(allocated>=0));
CREATE TABLE f31_ledger.program (id text PRIMARY KEY, day date NOT NULL REFERENCES f31_ledger.day_lock(day), demand_id text NOT NULL REFERENCES f31_ledger.demand(id), resource_id text NOT NULL REFERENCES f31_ledger.resource(id), revision integer NOT NULL CHECK(revision>0), quantity numeric NOT NULL CHECK(quantity>=0), assigned numeric NOT NULL CHECK(assigned>=0 AND assigned<=quantity));
CREATE TABLE f31_ledger.audit (program_id text NOT NULL, revision integer NOT NULL, quantity numeric NOT NULL, assigned numeric NOT NULL, PRIMARY KEY(program_id,revision));
CREATE FUNCTION f31_ledger.save(p_id text,p_day date,p_demand text,p_resource text,p_source_revision text,p_expected integer,p_quantity numeric,p_assigned numeric) RETURNS integer LANGUAGE plpgsql SET search_path='' AS $$
DECLARE d f31_ledger.demand%ROWTYPE; r f31_ledger.resource%ROWTYPE; old f31_ledger.program%ROWTYPE; allocated numeric; demand_used numeric; resource_used numeric; next_revision integer;
BEGIN
 IF coalesce(p_id,'')='' OR p_quantity IS NULL OR p_assigned IS NULL OR p_quantity<0 OR p_assigned<0 OR p_assigned>p_quantity OR p_expected IS NULL OR p_expected<0 THEN RAISE EXCEPTION 'invalid quantity or request' USING ERRCODE='22023'; END IF;
 -- Identity/scope is intentionally NOT modelled. The next lock order is day, demand, resource, program.
 PERFORM 1 FROM f31_ledger.day_lock WHERE day=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'day missing' USING ERRCODE='42501'; END IF;
 SELECT * INTO d FROM f31_ledger.demand WHERE id=p_demand FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'demand missing' USING ERRCODE='42501'; END IF;
 SELECT * INTO r FROM f31_ledger.resource WHERE id=p_resource FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'resource missing' USING ERRCODE='42501'; END IF;
 SELECT * INTO old FROM f31_ledger.program WHERE id=p_id FOR UPDATE;
 IF FOUND THEN
  IF old.day<>p_day OR old.demand_id<>p_demand OR old.resource_id<>p_resource THEN RAISE EXCEPTION 'changing keys unsupported' USING ERRCODE='22023'; END IF;
  IF old.revision<>p_expected THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='40001'; END IF;
 ELSE
  IF p_expected<>0 THEN RAISE EXCEPTION 'revision conflict' USING ERRCODE='40001'; END IF;
 END IF;
 IF d.source_revision IS DISTINCT FROM p_source_revision OR d.component<>r.component OR d.unit<>r.unit THEN RAISE EXCEPTION 'source mismatch' USING ERRCODE='22023'; END IF;
 SELECT COALESCE(sum(quantity),0) INTO resource_used FROM f31_ledger.program WHERE resource_id=p_resource;
 SELECT l.allocated INTO allocated FROM f31_ledger.resource_ledger l WHERE l.resource_id=p_resource FOR UPDATE;
 IF NOT FOUND OR allocated<>resource_used THEN RAISE EXCEPTION 'ledger mismatch' USING ERRCODE='23514'; END IF;
 SELECT COALESCE(sum(quantity),0) INTO demand_used FROM f31_ledger.program WHERE demand_id=p_demand;
 IF demand_used-COALESCE(old.quantity,0)+p_quantity>d.original OR resource_used-COALESCE(old.quantity,0)+p_quantity>r.planned THEN RAISE EXCEPTION 'planning limit exceeded' USING ERRCODE='22023'; END IF;
 next_revision:=COALESCE(old.revision,0)+1;
 IF old.id IS NULL THEN
  INSERT INTO f31_ledger.program VALUES(p_id,p_day,p_demand,p_resource,next_revision,p_quantity,p_assigned) ON CONFLICT(id) DO NOTHING;
  IF NOT FOUND THEN RAISE EXCEPTION 'concurrent program identity' USING ERRCODE='40001'; END IF;
 ELSE
  UPDATE f31_ledger.program SET revision=next_revision,quantity=p_quantity,assigned=p_assigned WHERE id=p_id;
 END IF;
 UPDATE f31_ledger.resource_ledger SET allocated=resource_used-COALESCE(old.quantity,0)+p_quantity WHERE resource_id=p_resource;
 INSERT INTO f31_ledger.audit VALUES(p_id,next_revision,p_quantity,p_assigned);
 RETURN next_revision;
END $$;
COMMIT;
