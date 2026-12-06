-- Disposable local PG17 only. No production installation or JWT certification.
BEGIN;
DO $$ BEGIN
  IF current_database() !~ '^f2_program_f30_qa([0-9]+)?$' OR current_setting('port') = '58474' THEN
    RAISE EXCEPTION 'isolated f2_program_f30_qa required';
  END IF;
END $$;
DO $$ DECLARE r text; BEGIN
 FOREACH r IN ARRAY ARRAY['f30_owner','f30_client','f30_scope_manager'] LOOP
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r) THEN EXECUTE format('CREATE ROLE %I NOLOGIN NOBYPASSRLS',r); END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname=r AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolcanlogin)) THEN RAISE EXCEPTION 'unsafe existing role %',r; END IF;
 END LOOP;
END $$;
CREATE SCHEMA f30_lab;
REVOKE ALL ON SCHEMA f30_lab FROM PUBLIC;
GRANT USAGE ON SCHEMA f30_lab TO f30_owner, f30_client, f30_scope_manager;

-- session_user represents only an isolated test identity, not a Supabase JWT.
CREATE TABLE f30_lab.actors (login name PRIMARY KEY, actor uuid UNIQUE NOT NULL, active boolean NOT NULL);
CREATE TABLE f30_lab.days (day date PRIMARY KEY, revision integer NOT NULL DEFAULT 0 CHECK(revision >= 0));
CREATE TABLE f30_lab.scopes (actor uuid NOT NULL, day date NOT NULL REFERENCES f30_lab.days, kind text NOT NULL CHECK(kind IN ('day','demand','resource')), object_id text NOT NULL, expires_at timestamptz NOT NULL, revoked_at timestamptz, PRIMARY KEY(actor,day,kind,object_id));
CREATE TABLE f30_lab.demand (day date NOT NULL REFERENCES f30_lab.days, id text NOT NULL, source_revision text NOT NULL, order_id text NOT NULL, line_id text NOT NULL, product text NOT NULL, supplier text NOT NULL, component text NOT NULL, unit text NOT NULL, original numeric NOT NULL CHECK(original >= 0), PRIMARY KEY(day,id), UNIQUE(day,order_id,line_id,component));
CREATE TABLE f30_lab.resource (day date NOT NULL REFERENCES f30_lab.days, id text NOT NULL, product text NOT NULL, supplier text NOT NULL, component text NOT NULL, unit text NOT NULL, planned numeric NOT NULL CHECK(planned >= 0), PRIMARY KEY(day,id));
-- Fixture guard only. No weighing API, physical event or real reconciliation.
CREATE TABLE f30_lab.weighing_guard (day date NOT NULL REFERENCES f30_lab.days, assignment_id text NOT NULL, PRIMARY KEY(day,assignment_id));
CREATE TABLE f30_lab.history (day date NOT NULL REFERENCES f30_lab.days, revision integer NOT NULL, actor uuid NOT NULL, reason text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(), snapshot jsonb NOT NULL, PRIMARY KEY(day,revision));
CREATE TABLE f30_lab.receipts (actor uuid NOT NULL, request_id uuid NOT NULL, day date NOT NULL, expected integer NOT NULL, reason text NOT NULL, payload jsonb NOT NULL, revision integer NOT NULL, PRIMARY KEY(actor,request_id));
CREATE TABLE f30_lab.audit (day date NOT NULL, revision integer NOT NULL, actor uuid NOT NULL, request_id uuid NOT NULL, reason text NOT NULL, occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(day,revision));

-- The isolated owner cannot bypass RLS; clients receive no direct table privileges.
DO $$ DECLARE t text; BEGIN
  FOREACH t IN ARRAY ARRAY['actors','days','scopes','demand','resource','weighing_guard','history','receipts','audit'] LOOP
    EXECUTE format('ALTER TABLE f30_lab.%I ENABLE ROW LEVEL SECURITY',t);
    EXECUTE format('ALTER TABLE f30_lab.%I FORCE ROW LEVEL SECURITY',t);
    EXECUTE format('CREATE POLICY f30_owner_fixture ON f30_lab.%I TO f30_owner USING (true) WITH CHECK (true)',t);
  END LOOP;
END $$;
GRANT SELECT ON ALL TABLES IN SCHEMA f30_lab TO f30_owner;
GRANT UPDATE(revision) ON f30_lab.days TO f30_owner;
GRANT UPDATE(revoked_at) ON f30_lab.scopes TO f30_owner;
GRANT INSERT ON f30_lab.history,f30_lab.receipts,f30_lab.audit TO f30_owner;
GRANT CREATE ON SCHEMA f30_lab TO f30_owner;
SET LOCAL ROLE f30_owner;

CREATE FUNCTION f30_lab.actor() RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid;
BEGIN
 SELECT actor INTO a FROM f30_lab.actors WHERE login=session_user AND active;
 IF a IS NULL THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 RETURN a;
END $$;

CREATE FUNCTION f30_lab.check_scope(a uuid, d date, k text, obj text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM f30_lab.scopes WHERE actor=a AND day=d AND kind=k AND object_id=obj AND revoked_at IS NULL AND expires_at>clock_timestamp()) THEN
   RAISE EXCEPTION 'scope denied' USING ERRCODE='42501';
 END IF;
END $$;

-- Synthetic administration only: no JWT, no delegated authorization semantics.
-- Every future source/scope writer must follow the same day-lock protocol.
CREATE FUNCTION f30_lab.revoke_scope(p_day date,p_actor uuid,p_kind text,p_object text) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE affected integer;
BEGIN
 IF session_user <> 'f30_scope_admin' THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 IF p_day IS NULL OR p_actor IS NULL OR p_kind IS NULL OR p_kind NOT IN ('day','demand','resource') OR coalesce(p_object,'')='' THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM f30_lab.days WHERE day=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 UPDATE f30_lab.scopes SET revoked_at=clock_timestamp() WHERE actor=p_actor AND day=p_day AND kind=p_kind AND object_id=p_object AND revoked_at IS NULL;
 GET DIAGNOSTICS affected = ROW_COUNT;
 RETURN affected=1;
END $$;

CREATE FUNCTION f30_lab.validate(a uuid, d date, payload jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE x jsonb; item f30_lab.demand%ROWTYPE; res f30_lab.resource%ROWTYPE; kind text; row_value jsonb; identity_value text; scope_value text; sequence_key text; position_value numeric; seen_id text[]; seen_position text[];
BEGIN
 IF jsonb_typeof(payload)<>'object' OR payload->>'day' IS DISTINCT FROM d::text OR jsonb_typeof(payload->'distributions') IS DISTINCT FROM 'array' OR jsonb_typeof(payload->'assignments') IS DISTINCT FROM 'array' OR jsonb_typeof(payload->'sequences') IS DISTINCT FROM 'object' THEN RAISE EXCEPTION 'invalid snapshot' USING ERRCODE='22023'; END IF;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(payload->'distributions') t GROUP BY t->>'id' HAVING count(*)>1 OR coalesce(t->>'id','')='') OR EXISTS (SELECT 1 FROM jsonb_array_elements(payload->'assignments') t GROUP BY t->>'id' HAVING count(*)>1 OR coalesce(t->>'id','')='') THEN RAISE EXCEPTION 'duplicate or missing id' USING ERRCODE='22023'; END IF;
 FOR x IN SELECT * FROM jsonb_array_elements(payload->'distributions') LOOP
   SELECT * INTO item FROM f30_lab.demand WHERE day=d AND id=x->>'demandId';
   SELECT * INTO res FROM f30_lab.resource WHERE day=d AND id=x->>'resourceId';
   IF item.id IS NULL OR res.id IS NULL THEN RAISE EXCEPTION 'unknown source' USING ERRCODE='42501'; END IF;
   PERFORM f30_lab.check_scope(a,d,'demand',item.id); PERFORM f30_lab.check_scope(a,d,'resource',res.id);
   IF item.source_revision IS DISTINCT FROM x->>'sourceRevision' OR item.product<>res.product OR item.supplier<>res.supplier OR item.component<>res.component OR item.unit<>res.unit THEN RAISE EXCEPTION 'source or dimensions differ' USING ERRCODE='22023'; END IF;
   IF jsonb_typeof(x->'quantity') IS DISTINCT FROM 'number' OR (x->>'quantity')::numeric<=0 THEN RAISE EXCEPTION 'invalid quantity' USING ERRCODE='22023'; END IF;
 END LOOP;
 FOR x IN SELECT * FROM jsonb_array_elements(payload->'assignments') LOOP
   IF NOT EXISTS(SELECT 1 FROM jsonb_array_elements(payload->'distributions') t WHERE t->>'id'=x->>'distributionId') OR coalesce(x->>'truck','')='' OR jsonb_typeof(x->'quantity') IS DISTINCT FROM 'number' OR (x->>'quantity')::numeric<=0 THEN RAISE EXCEPTION 'invalid assignment' USING ERRCODE='22023'; END IF;
 END LOOP;
 IF EXISTS (SELECT 1 FROM jsonb_array_elements(payload->'distributions') t JOIN f30_lab.demand q ON q.day=d AND q.id=t->>'demandId' GROUP BY q.id,q.original HAVING sum((t->>'quantity')::numeric)>q.original) OR EXISTS (SELECT 1 FROM jsonb_array_elements(payload->'distributions') t JOIN f30_lab.resource r ON r.day=d AND r.id=t->>'resourceId' GROUP BY r.id,r.planned HAVING sum((t->>'quantity')::numeric)>r.planned) OR EXISTS (SELECT 1 FROM jsonb_array_elements(payload->'assignments') ass JOIN jsonb_array_elements(payload->'distributions') t ON t->>'id'=ass->>'distributionId' GROUP BY t->>'id',t->>'quantity' HAVING sum((ass->>'quantity')::numeric)>(t->>'quantity')::numeric) THEN RAISE EXCEPTION 'planning limit exceeded' USING ERRCODE='22023'; END IF;
 IF jsonb_typeof(payload->'sequences'->'zones') IS DISTINCT FROM 'array' OR jsonb_typeof(payload->'sequences'->'trucks') IS DISTINCT FROM 'array' OR jsonb_typeof(payload->'sequences'->'orders') IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'invalid sequences' USING ERRCODE='22023'; END IF;
 -- Same uniqueness convention as evaluation-model.mjs: orders are scoped by truck.
 FOREACH kind IN ARRAY ARRAY['zones','trucks','orders'] LOOP
   seen_id:=ARRAY[]::text[]; seen_position:=ARRAY[]::text[];
   FOR row_value IN SELECT * FROM jsonb_array_elements(payload->'sequences'->kind) LOOP
     identity_value:=CASE kind WHEN 'zones' THEN row_value->>'zoneId' WHEN 'trucks' THEN row_value->>'truckId' ELSE row_value->>'orderId' END;
     scope_value:=CASE WHEN kind='orders' THEN row_value->>'truckId' ELSE 'global' END;
     IF coalesce(identity_value,'')='' OR coalesce(scope_value,'')='' OR jsonb_typeof(row_value->'position') IS DISTINCT FROM 'number' THEN RAISE EXCEPTION 'invalid sequence entry' USING ERRCODE='22023'; END IF;
     position_value:=(row_value->>'position')::numeric;
     IF position_value<1 OR position_value<>trunc(position_value) OR position_value>9007199254740991 THEN RAISE EXCEPTION 'invalid sequence position' USING ERRCODE='22023'; END IF;
     sequence_key:=jsonb_build_array(scope_value,identity_value)::text;
     IF sequence_key=ANY(seen_id) OR jsonb_build_array(scope_value,position_value)::text=ANY(seen_position) THEN RAISE EXCEPTION 'duplicate sequence' USING ERRCODE='22023'; END IF;
     seen_id:=array_append(seen_id,sequence_key); seen_position:=array_append(seen_position,jsonb_build_array(scope_value,position_value)::text);
   END LOOP;
 END LOOP;
END $$;

CREATE FUNCTION f30_lab.save(d date, expected integer, request_id uuid, reason text, payload jsonb) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=f30_lab.actor(); current_rev integer; old f30_lab.receipts%ROWTYPE; result jsonb; previous jsonb; sources jsonb;
BEGIN
 IF d IS NULL OR expected IS NULL OR expected<0 OR request_id IS NULL OR coalesce(trim(reason),'')='' THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 SELECT revision INTO current_rev FROM f30_lab.days WHERE day=d FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 PERFORM f30_lab.check_scope(a,d,'day','program');
 -- A replacement cannot discard rows whose scope was revoked or never held.
 SELECT snapshot INTO previous FROM f30_lab.history WHERE day=d AND revision=current_rev;
 IF previous IS NOT NULL THEN PERFORM f30_lab.validate(a,d,previous); END IF;
 PERFORM f30_lab.validate(a,d,payload);
 SELECT * INTO old FROM f30_lab.receipts r WHERE r.actor=a AND r.request_id=save.request_id;
 IF FOUND THEN
   IF old.day<>d OR old.expected<>expected OR old.reason<>reason OR old.payload<>payload THEN RAISE EXCEPTION 'idempotency conflict' USING ERRCODE='22023'; END IF;
   RETURN jsonb_build_object('revision',old.revision,'replay',true);
 END IF;
 -- Conservatively freeze the entire day after any fixture weighing; never model correction here.
 IF EXISTS (SELECT 1 FROM f30_lab.weighing_guard WHERE day=d) THEN RAISE EXCEPTION 'weighing requires reconciliation' USING ERRCODE='55000'; END IF;
 IF current_rev<>expected THEN RAISE EXCEPTION 'stale revision' USING ERRCODE='40001'; END IF;
 current_rev:=current_rev+1;
 SELECT coalesce(jsonb_agg(to_jsonb(q) ORDER BY q.id),'[]'::jsonb) INTO sources FROM f30_lab.demand q WHERE q.day=d AND q.id IN (SELECT t->>'demandId' FROM jsonb_array_elements(payload->'distributions') t);
 result:=payload || jsonb_build_object('demand',sources,'source_revisions',sources,'revision',current_rev,'previous_revision',CASE WHEN current_rev=1 THEN NULL ELSE current_rev-1 END,'actor',a,'reason',reason,'occurred_at',clock_timestamp());
 UPDATE f30_lab.days SET revision=current_rev WHERE day=d;
 INSERT INTO f30_lab.history(day,revision,actor,reason,snapshot) VALUES(d,current_rev,a,reason,result);
 INSERT INTO f30_lab.receipts VALUES(a,request_id,d,expected,reason,payload,current_rev);
 INSERT INTO f30_lab.audit(day,revision,actor,request_id,reason) VALUES(d,current_rev,a,request_id,reason);
 RETURN jsonb_build_object('revision',current_rev,'replay',false);
END $$;

CREATE FUNCTION f30_lab.read(d date, requested_revision integer DEFAULT NULL) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE a uuid:=f30_lab.actor(); r integer; result jsonb;
BEGIN
 SELECT revision INTO r FROM f30_lab.days WHERE day=d FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'denied' USING ERRCODE='42501'; END IF;
 PERFORM f30_lab.check_scope(a,d,'day','program');
 SELECT snapshot INTO result FROM f30_lab.history WHERE day=d AND revision=coalesce(requested_revision,r);
 IF result IS NULL THEN RETURN NULL; END IF;
 PERFORM f30_lab.validate(a,d,result);
 RETURN result;
END $$;
RESET ROLE;
REVOKE CREATE ON SCHEMA f30_lab FROM f30_owner;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA f30_lab FROM PUBLIC;
GRANT EXECUTE ON FUNCTION f30_lab.save(date,integer,uuid,text,jsonb),f30_lab.read(date,integer) TO f30_client;
GRANT EXECUTE ON FUNCTION f30_lab.revoke_scope(date,uuid,text,text) TO f30_scope_manager;
REVOKE ALL ON ALL TABLES IN SCHEMA f30_lab FROM PUBLIC,f30_client;
COMMIT;
