-- Review only. Never apply to a hosted database or generate a migration from this file.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR to_regprocedure('t2.private_inventory_command(uuid,text,jsonb,uuid)') IS NULL THEN RAISE EXCEPTION 'P06_WRONG_DATABASE'; END IF;
END $$;
CREATE SCHEMA persist06_qa;
REVOKE ALL ON SCHEMA persist06_qa FROM PUBLIC,anon,authenticated,service_role;
CREATE TABLE persist06_qa.loads(
 id uuid PRIMARY KEY REFERENCES t2.loads(id), capacity_jabas bigint NOT NULL CHECK(capacity_jabas>0),
 capacity_revision text NOT NULL CHECK(length(capacity_revision)>0), version bigint NOT NULL DEFAULT 0 CHECK(version>=0),
 state text NOT NULL DEFAULT 'PLANNING' CHECK(state IN ('PLANNING','LOCKED'))
);
CREATE TABLE persist06_qa.grants(
 actor uuid REFERENCES public.profiles(id),load_id uuid REFERENCES persist06_qa.loads(id),
 operation text CHECK(operation IN ('ASSIGN','CANCEL','REASSIGN','READ')),
 PRIMARY KEY(actor,load_id,operation)
);
CREATE TABLE persist06_qa.demand_sources(
 demand_id uuid PRIMARY KEY REFERENCES t2.inventory_demands(id),revision text NOT NULL CHECK(length(revision)>0)
);
CREATE TABLE persist06_qa.assignments(
 id uuid PRIMARY KEY,load_id uuid NOT NULL REFERENCES persist06_qa.loads(id),
 reservation_id uuid NOT NULL UNIQUE REFERENCES t2.inventory_reservations(id),
 jabas bigint NOT NULL CHECK(jabas>0),version bigint NOT NULL DEFAULT 1 CHECK(version>0),
 state text NOT NULL DEFAULT 'ACTIVE' CHECK(state IN ('ACTIVE','CANCELLED'))
);
CREATE TABLE persist06_qa.receipts(
 request_key uuid PRIMARY KEY,actor uuid NOT NULL REFERENCES public.profiles(id),operation text NOT NULL,
 load_id uuid NOT NULL REFERENCES persist06_qa.loads(id),target_load_id uuid REFERENCES persist06_qa.loads(id),
 fingerprint text NOT NULL CHECK(fingerprint~'^[0-9a-f]{64}$'),result jsonb NOT NULL,committed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE persist06_qa.audit(
 request_key uuid PRIMARY KEY REFERENCES persist06_qa.receipts(request_key),
 assignment_id uuid NOT NULL REFERENCES persist06_qa.assignments(id),reason text,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['loads','grants','demand_sources','assignments','receipts','audit'] LOOP
 EXECUTE format('ALTER TABLE persist06_qa.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE persist06_qa.%I FORCE ROW LEVEL SECURITY',t);
 END LOOP;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA persist06_qa FROM PUBLIC,anon,authenticated,service_role;

CREATE FUNCTION persist06_qa.allowed(a uuid,l uuid,op text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(t2.private_manager(a),false) AND EXISTS(SELECT 1 FROM persist06_qa.grants g WHERE g.actor=a AND g.load_id=l AND g.operation=op)
$$;
CREATE FUNCTION persist06_qa.command(a uuid,op text,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l uuid; target uuid; aid uuid; rid uuid; lv bigint; tv bigint; cr text; tc text; av bigint; rv bigint; why text; h text;
 src persist06_qa.loads%ROWTYPE; dst persist06_qa.loads%ROWTYPE; ass persist06_qa.assignments%ROWTYPE;
 res t2.inventory_reservations%ROWTYPE; prior persist06_qa.receipts%ROWTYPE; q bigint; used numeric; result jsonb; inner_result jsonb;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR a IS NULL OR k IS NULL OR op IS NULL OR op NOT IN ('ASSIGN','CANCEL','REASSIGN') OR p IS NULL OR jsonb_typeof(p)<>'object' OR octet_length(p::text)>65536 THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
 l:=(p->>'load_id')::uuid; aid:=(p->>'assignment_id')::uuid; lv:=(p->>'expected_load_version')::bigint; cr:=p->>'capacity_revision';
 target:=CASE WHEN op='REASSIGN' THEN (p->>'target_load_id')::uuid END;
 IF l IS NULL OR aid IS NULL OR lv IS NULL OR cr IS NULL OR (op='REASSIGN' AND (target IS NULL OR target=l)) THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
 -- Same transaction-wide lock as INT04, before any row lock. No live role granted.
 PERFORM pg_advisory_xact_lock(262,2207);
 IF NOT persist06_qa.allowed(a,l,op) OR (target IS NOT NULL AND NOT persist06_qa.allowed(a,target,op)) THEN RAISE EXCEPTION 'P06_FORBIDDEN'; END IF;
 h:=encode(extensions.digest(convert_to(a::text||':'||op||':'||p::text,'UTF8'),'sha256'),'hex');
 SELECT * INTO prior FROM persist06_qa.receipts WHERE request_key=k;
 IF FOUND THEN
  IF prior.actor<>a OR prior.fingerprint<>h THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF EXISTS(SELECT 1 FROM t2.inventory_operation_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
 IF to_regclass('persist06_qa.reception_receipts') IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM persist06_qa.reception_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
 END IF;
 IF to_regclass('persist06_qa.route_events') IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM persist06_qa.route_events WHERE request_key=k) THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
 END IF;
 PERFORM 1 FROM persist06_qa.loads WHERE id IN(l,target) ORDER BY id FOR UPDATE;
 SELECT * INTO src FROM persist06_qa.loads WHERE id=l;
 IF NOT FOUND OR src.state<>'PLANNING' OR src.version<>lv OR src.capacity_revision<>cr THEN RAISE EXCEPTION 'P06_LOAD_CONFLICT'; END IF;
 IF op='ASSIGN' THEN
  rid:=(p->>'reservation_id')::uuid;
  IF rid IS NULL OR jsonb_typeof(p->'lines') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM persist06_qa.assignments WHERE id=aid OR reservation_id=rid) THEN RAISE EXCEPTION 'P06_BAD_ASSIGNMENT'; END IF;
  IF jsonb_array_length(p->'lines') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'P06_BAD_ASSIGNMENT'; END IF;
  -- First integrated slice uses native JABAS only, not inferred density.
  IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p->'lines') x(demand_id uuid,bucket_id uuid,quantity bigint,source_revision text)
    LEFT JOIN t2.inventory_buckets b ON b.id=x.bucket_id LEFT JOIN t2.inventory_demands d ON d.id=x.demand_id
    LEFT JOIN persist06_qa.demand_sources ds ON ds.demand_id=x.demand_id
    WHERE b.id IS NULL OR d.id IS NULL OR ds.demand_id IS NULL OR b.scope_id<>'SYNTHETIC_QA' OR b.unit<>'JABAS' OR d.unit<>'JABAS'
      OR x.quantity IS NULL OR x.quantity NOT BETWEEN 1 AND 100000 OR x.source_revision IS DISTINCT FROM ds.revision) THEN RAISE EXCEPTION 'P06_SOURCE_OR_UNIT'; END IF;
  SELECT sum(x.quantity) INTO q FROM jsonb_to_recordset(p->'lines') x(quantity bigint);
  SELECT coalesce(sum(jabas),0) INTO used FROM persist06_qa.assignments WHERE load_id=l AND state='ACTIVE';
  IF used+q>src.capacity_jabas THEN RAISE EXCEPTION 'P06_CAPACITY'; END IF;
  SELECT t2.private_inventory_command(a,'RESERVE',jsonb_build_object('reservation_id',rid,'lines',p->'lines'),k) INTO inner_result;
  IF inner_result->>'ok' IS DISTINCT FROM 'true' OR inner_result->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06_ENGINE_RESULT'; END IF;
  INSERT INTO persist06_qa.assignments(id,load_id,reservation_id,jabas) VALUES(aid,l,rid,q);
 ELSE
  av:=(p->>'expected_assignment_version')::bigint; rv:=(p->>'expected_reservation_version')::bigint; why:=nullif(btrim(p->>'reason'),'');
  IF av IS NULL OR rv IS NULL OR why IS NULL OR length(why)>500 THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
  SELECT * INTO ass FROM persist06_qa.assignments WHERE id=aid FOR UPDATE;
  IF NOT FOUND OR ass.load_id<>l OR ass.state<>'ACTIVE' OR ass.version<>av THEN RAISE EXCEPTION 'P06_ASSIGNMENT_CONFLICT'; END IF;
  SELECT * INTO res FROM t2.inventory_reservations WHERE id=ass.reservation_id FOR UPDATE;
  IF NOT FOUND OR res.status<>'RESERVED' OR res.version<>rv THEN RAISE EXCEPTION 'P06_RESERVATION_LOCKED'; END IF;
  rid:=ass.reservation_id;
  IF op='CANCEL' THEN
   SELECT t2.private_inventory_command(a,'UNDO',jsonb_build_object('reservation_id',rid,'expected_version',rv,'reason',why),k) INTO inner_result;
   IF inner_result->>'ok' IS DISTINCT FROM 'true' OR inner_result->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06_ENGINE_RESULT'; END IF;
   UPDATE persist06_qa.assignments SET state='CANCELLED',version=version+1 WHERE id=aid;
  ELSE
   tv:=(p->>'expected_target_version')::bigint; tc:=p->>'target_capacity_revision';
   SELECT * INTO dst FROM persist06_qa.loads WHERE id=target;
   IF NOT FOUND OR tv IS NULL OR tc IS NULL OR dst.state<>'PLANNING' OR dst.version<>tv OR dst.capacity_revision<>tc THEN RAISE EXCEPTION 'P06_TARGET_CONFLICT'; END IF;
   SELECT coalesce(sum(jabas),0) INTO used FROM persist06_qa.assignments WHERE load_id=target AND state='ACTIVE';
   IF used+ass.jabas>dst.capacity_jabas THEN RAISE EXCEPTION 'P06_CAPACITY'; END IF;
   UPDATE persist06_qa.assignments SET load_id=target,version=version+1 WHERE id=aid;
   UPDATE persist06_qa.loads SET version=version+1 WHERE id=target;
  END IF;
 END IF;
 UPDATE persist06_qa.loads SET version=version+1 WHERE id=l;
 result:=jsonb_build_object('ok',true,'request_key',k,'operation',op,'assignment_id',aid,'reservation_id',rid,'replayed',false);
 INSERT INTO persist06_qa.receipts(request_key,actor,operation,load_id,target_load_id,fingerprint,result) VALUES(k,a,op,l,target,h,result);
 INSERT INTO persist06_qa.audit(request_key,assignment_id,reason) VALUES(k,aid,why);
 RETURN result;
END $$;
CREATE FUNCTION persist06_qa.receipt(a uuid,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r persist06_qa.receipts%ROWTYPE;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR a IS NULL OR k IS NULL THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(262,2207);
 SELECT * INTO r FROM persist06_qa.receipts WHERE request_key=k AND actor=a;
 IF NOT FOUND OR NOT persist06_qa.allowed(a,r.load_id,'READ') OR (r.target_load_id IS NOT NULL AND NOT persist06_qa.allowed(a,r.target_load_id,'READ')) THEN RETURN NULL; END IF;
 RETURN r.result;
END $$;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist06_qa FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
