-- PERSIST-06A.3: review only, real PostgreSQL in disposable CI.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR to_regclass('persist06_qa.reception_receipts') IS NULL THEN RAISE EXCEPTION 'P06_WRONG_DATABASE'; END IF;
END $$;
CREATE TABLE persist06_qa.route_runs(
 id uuid PRIMARY KEY,load_id uuid NOT NULL UNIQUE REFERENCES persist06_qa.loads(id),driver_id uuid NOT NULL REFERENCES public.profiles(id),
 version bigint NOT NULL DEFAULT 0 CHECK(version>=0)
);
CREATE TABLE persist06_qa.route_stops(
 id uuid PRIMARY KEY,route_id uuid NOT NULL REFERENCES persist06_qa.route_runs(id),order_ref text NOT NULL,customer_ref text NOT NULL,
 planned_sequence bigint NOT NULL CHECK(planned_sequence>0),actual_sequence bigint CHECK(actual_sequence>0),
 observed_at timestamptz,arrival_source text CHECK(arrival_source IN ('AUTO','MANUAL')),
 UNIQUE(route_id,planned_sequence),UNIQUE(route_id,actual_sequence),UNIQUE(route_id,order_ref)
);
CREATE TABLE persist06_qa.route_lines(
 id uuid PRIMARY KEY,stop_id uuid NOT NULL REFERENCES persist06_qa.route_stops(id),assignment_id uuid NOT NULL REFERENCES persist06_qa.assignments(id),
 reservation_id uuid NOT NULL,demand_id uuid NOT NULL,bucket_id uuid NOT NULL,
 version bigint NOT NULL DEFAULT 0 CHECK(version>=0),
 FOREIGN KEY(reservation_id,demand_id,bucket_id) REFERENCES t2.inventory_reservation_lines(reservation_id,demand_id,bucket_id),
 UNIQUE(reservation_id,demand_id,bucket_id)
);
CREATE TABLE persist06_qa.route_grants(
 actor uuid REFERENCES public.profiles(id),route_id uuid REFERENCES persist06_qa.route_runs(id),
 operation text CHECK(operation IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT','READ')),
 PRIMARY KEY(actor,route_id,operation)
);
CREATE TABLE persist06_qa.route_evidence(
 id uuid PRIMARY KEY,route_id uuid NOT NULL REFERENCES persist06_qa.route_runs(id),purpose text NOT NULL CHECK(purpose IN ('DELIVERY','RETURN')),
 sha256 text NOT NULL CHECK(sha256~'^[0-9a-f]{64}$'),fixture_only boolean NOT NULL CHECK(fixture_only)
);
CREATE TABLE persist06_qa.route_recipients(
 id uuid PRIMARY KEY,stop_id uuid NOT NULL REFERENCES persist06_qa.route_stops(id),source_demand_id uuid NOT NULL UNIQUE REFERENCES t2.inventory_demands(id),
 source_revision text NOT NULL CHECK(length(source_revision)>0)
);
CREATE TABLE persist06_qa.route_events(
 request_key uuid PRIMARY KEY,route_id uuid NOT NULL REFERENCES persist06_qa.route_runs(id),stop_id uuid NOT NULL REFERENCES persist06_qa.route_stops(id),
 line_id uuid REFERENCES persist06_qa.route_lines(id),actor uuid NOT NULL REFERENCES public.profiles(id),
 operation text NOT NULL CHECK(operation IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT')),
 quantity bigint NOT NULL CHECK(quantity>=0),delivery_key uuid REFERENCES persist06_qa.route_events(request_key),
 recipient_id uuid REFERENCES persist06_qa.route_recipients(id),evidence_id uuid UNIQUE REFERENCES persist06_qa.route_evidence(id),
 reason text,outcome text CHECK(outcome IN ('ENTREGADO','PARCIAL','RECHAZADO')),
 fingerprint text NOT NULL CHECK(fingerprint~'^[0-9a-f]{64}$'),result jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE UNIQUE INDEX route_one_delivery ON persist06_qa.route_events(line_id) WHERE operation='DELIVER';
CREATE TABLE persist06_qa.route_handoffs(
 id uuid PRIMARY KEY REFERENCES persist06_qa.route_events(request_key),line_id uuid NOT NULL REFERENCES persist06_qa.route_lines(id),
 quantity bigint NOT NULL CHECK(quantity>0),accepted_key uuid UNIQUE REFERENCES persist06_qa.route_events(request_key),
 inventory_return_id uuid UNIQUE REFERENCES t2.inventory_returns(id)
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['route_runs','route_stops','route_lines','route_grants','route_evidence','route_recipients','route_events','route_handoffs'] LOOP
 EXECUTE format('ALTER TABLE persist06_qa.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE persist06_qa.%I FORCE ROW LEVEL SECURITY',t);
 END LOOP;
END $$;
CREATE FUNCTION persist06_qa.route_allowed(a uuid,r uuid,op text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS(SELECT 1 FROM persist06_qa.route_runs x JOIN t2.loads l ON l.id=x.load_id JOIN public.profiles p ON p.id=a
 JOIN persist06_qa.route_grants g ON g.actor=a AND g.route_id=x.id AND g.operation=op
 WHERE x.id=r AND p.is_active AND (CASE WHEN op='ACCEPT' THEN coalesce(t2.private_manager(a),false) WHEN op='READ' THEN (a=x.driver_id AND a=l.assigned_driver_profile_id) OR coalesce(t2.private_manager(a),false) ELSE a=x.driver_id AND a=l.assigned_driver_profile_id END))
$$;
CREATE FUNCTION persist06_qa.route_command(a uuid,op text,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r uuid; sid uuid; lid uuid; ev uuid; delivery uuid; recipient uuid; hk uuid; dest uuid; v bigint; lv bigint; q bigint:=0; loaded bigint; available numeric; n numeric; why text; h text; outcome text; observed timestamptz; src text; expected_stop uuid; seq bigint; ret_id uuid; inner_key uuid; x jsonb; result jsonb;
 run persist06_qa.route_runs%ROWTYPE; stop persist06_qa.route_stops%ROWTYPE; line persist06_qa.route_lines%ROWTYPE; prior persist06_qa.route_events%ROWTYPE; delivered persist06_qa.route_events%ROWTYPE; hold persist06_qa.route_handoffs%ROWTYPE; rec persist06_qa.route_recipients%ROWTYPE; bucket t2.inventory_buckets%ROWTYPE; demand t2.inventory_demands%ROWTYPE; target t2.inventory_demands%ROWTYPE;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR a IS NULL OR k IS NULL OR op IS NULL OR op NOT IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT') OR p IS NULL OR jsonb_typeof(p)<>'object' OR octet_length(p::text)>65536 THEN RAISE EXCEPTION 'P06D_BAD_REQUEST'; END IF;
 r:=(p->>'route_id')::uuid; sid:=(p->>'stop_id')::uuid; v:=(p->>'expected_route_version')::bigint; why:=nullif(btrim(p->>'reason'),'');
 IF r IS NULL OR sid IS NULL OR v IS NULL OR length(why)>500 THEN RAISE EXCEPTION 'P06D_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(262,2207);
 IF NOT persist06_qa.route_allowed(a,r,op) THEN RAISE EXCEPTION 'P06D_FORBIDDEN'; END IF;
 h:=encode(extensions.digest(convert_to(a::text||':'||op||':'||p::text,'UTF8'),'sha256'),'hex');
 SELECT * INTO prior FROM persist06_qa.route_events WHERE request_key=k;
 IF FOUND THEN
  IF prior.actor<>a OR prior.fingerprint<>h THEN RAISE EXCEPTION 'P06D_KEY_CONFLICT'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF EXISTS(SELECT 1 FROM persist06_qa.receipts WHERE request_key=k) OR EXISTS(SELECT 1 FROM persist06_qa.reception_receipts WHERE request_key=k) OR EXISTS(SELECT 1 FROM t2.inventory_operation_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06D_KEY_CONFLICT'; END IF;
 SELECT * INTO run FROM persist06_qa.route_runs WHERE id=r FOR UPDATE;
 IF NOT FOUND OR run.version<>v OR NOT EXISTS(SELECT 1 FROM persist06_qa.loads WHERE id=run.load_id AND state='LOCKED') THEN RAISE EXCEPTION 'P06D_ROUTE_CONFLICT'; END IF;
 SELECT * INTO stop FROM persist06_qa.route_stops WHERE id=sid AND route_id=r FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'P06D_STOP_CONFLICT'; END IF;
 IF op='ARRIVE' THEN
  observed:=(p->>'observed_at')::timestamptz; src:=p->>'source';
  SELECT id INTO expected_stop FROM persist06_qa.route_stops WHERE route_id=r AND actual_sequence IS NULL ORDER BY planned_sequence LIMIT 1;
  IF stop.actual_sequence IS NOT NULL OR observed IS NULL OR NOT isfinite(observed) OR src IS NULL OR src NOT IN ('AUTO','MANUAL') OR ((src='MANUAL' OR expected_stop IS DISTINCT FROM sid) AND why IS NULL) THEN RAISE EXCEPTION 'P06D_ARRIVAL_INVALID'; END IF;
  SELECT coalesce(max(actual_sequence),0)+1 INTO seq FROM persist06_qa.route_stops WHERE route_id=r;
  UPDATE persist06_qa.route_stops SET actual_sequence=seq,observed_at=observed,arrival_source=src WHERE id=sid;
 ELSE
  lid:=(p->>'line_id')::uuid; lv:=(p->>'expected_line_version')::bigint;
  SELECT * INTO line FROM persist06_qa.route_lines WHERE id=lid AND stop_id=sid FOR UPDATE;
  IF NOT FOUND OR lv IS DISTINCT FROM line.version OR stop.actual_sequence IS NULL OR NOT EXISTS(SELECT 1 FROM persist06_qa.assignments aa JOIN t2.inventory_reservations rr ON rr.id=aa.reservation_id WHERE aa.id=line.assignment_id AND aa.load_id=run.load_id AND aa.reservation_id=line.reservation_id AND aa.state='ACTIVE' AND rr.status='DEPARTED') THEN RAISE EXCEPTION 'P06D_LINE_CONFLICT'; END IF;
  SELECT quantity INTO loaded FROM t2.inventory_reservation_lines WHERE reservation_id=line.reservation_id AND demand_id=line.demand_id AND bucket_id=line.bucket_id;
  SELECT * INTO bucket FROM t2.inventory_buckets WHERE id=line.bucket_id;
  SELECT * INTO demand FROM t2.inventory_demands WHERE id=line.demand_id;
  IF loaded IS NULL OR bucket.scope_id<>'SYNTHETIC_QA' OR bucket.unit<>'JABAS' OR demand.external_order_id<>stop.order_ref THEN RAISE EXCEPTION 'P06D_LINE_CONFLICT'; END IF;
  SELECT loaded+coalesce(sum(CASE WHEN operation='RETURN' THEN quantity WHEN operation IN ('DELIVER','RELOCATE','HANDOFF') THEN -quantity ELSE 0 END),0) INTO available FROM persist06_qa.route_events WHERE line_id=lid;
  IF available<0 THEN RAISE EXCEPTION 'P06D_BALANCE'; END IF;
  IF op='ACCEPT' THEN
   hk:=(p->>'handoff_id')::uuid; dest:=(p->>'destination_bucket_id')::uuid;
   SELECT * INTO hold FROM persist06_qa.route_handoffs WHERE id=hk AND line_id=lid FOR UPDATE;
   IF NOT FOUND OR hold.accepted_key IS NOT NULL OR dest IS NULL OR (p->>'expected_destination_version') IS NULL OR why IS NULL THEN RAISE EXCEPTION 'P06D_HANDOFF_INVALID'; END IF;
   -- Trusted manager accepts actual return; both INT04 calls share this transaction.
   ret_id:=gen_random_uuid(); inner_key:=gen_random_uuid();
   x:=t2.private_inventory_command(a,'RETURN_REQUEST',jsonb_build_object('return_id',ret_id,'reservation_id',line.reservation_id,'demand_id',line.demand_id,'source_bucket_id',line.bucket_id,'destination_bucket_id',dest,'quantity',hold.quantity,'reason',why),inner_key);
   IF x->>'ok' IS DISTINCT FROM 'true' OR x->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06D_ENGINE'; END IF;
   x:=t2.private_inventory_command(a,'RETURN_ACCEPT',jsonb_build_object('return_id',ret_id,'expected_destination_version',(p->>'expected_destination_version')::bigint),k);
   IF x->>'ok' IS DISTINCT FROM 'true' OR x->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06D_ENGINE'; END IF;
   q:=hold.quantity;
  ELSE
   q:=(p->>'quantity')::bigint;
   IF q IS NULL OR q<0 OR q>100000 OR p->>'unit' IS DISTINCT FROM bucket.unit THEN RAISE EXCEPTION 'P06D_QUANTITY'; END IF;
   IF op='DELIVER' THEN
    outcome:=p->>'outcome'; ev:=(p->>'evidence_id')::uuid;
    IF EXISTS(SELECT 1 FROM persist06_qa.route_events WHERE line_id=lid AND operation='DELIVER') OR outcome IS NULL OR outcome NOT IN ('ENTREGADO','PARCIAL','RECHAZADO') OR q>available OR (outcome='ENTREGADO' AND (q=0 OR q<>available)) OR (outcome='PARCIAL' AND (q=0 OR q>=available)) OR (outcome='RECHAZADO' AND q<>0) THEN RAISE EXCEPTION 'P06D_DELIVERY_INVALID'; END IF;
    IF (outcome<>'ENTREGADO' AND (why IS NULL OR ev IS NULL)) OR (ev IS NOT NULL AND NOT EXISTS(SELECT 1 FROM persist06_qa.route_evidence WHERE id=ev AND route_id=r AND purpose='DELIVERY' AND fixture_only)) THEN RAISE EXCEPTION 'P06D_EVIDENCE'; END IF;
   ELSIF op='RETURN' THEN
    delivery:=(p->>'delivery_key')::uuid; ev:=(p->>'evidence_id')::uuid;
    SELECT * INTO delivered FROM persist06_qa.route_events WHERE request_key=delivery AND operation='DELIVER' AND line_id=lid AND route_id=r;
    IF NOT FOUND OR q=0 OR q+(SELECT coalesce(sum(quantity),0) FROM persist06_qa.route_events WHERE operation='RETURN' AND delivery_key=delivery)>delivered.quantity THEN RAISE EXCEPTION 'P06D_RETURN_INVALID'; END IF;
    IF why IS NULL OR ev IS NULL OR NOT EXISTS(SELECT 1 FROM persist06_qa.route_evidence WHERE id=ev AND route_id=r AND purpose='RETURN' AND fixture_only) THEN RAISE EXCEPTION 'P06D_EVIDENCE'; END IF;
   ELSIF op='RELOCATE' THEN
    recipient:=(p->>'recipient_id')::uuid;
    SELECT * INTO rec FROM persist06_qa.route_recipients WHERE id=recipient;
    IF NOT FOUND OR q=0 OR q>available OR why IS NULL OR p->>'source_revision' IS DISTINCT FROM rec.source_revision OR NOT EXISTS(SELECT 1 FROM persist06_qa.route_stops s WHERE s.id=rec.stop_id AND s.route_id=r AND s.customer_ref<>stop.customer_ref AND s.actual_sequence IS NOT NULL) THEN RAISE EXCEPTION 'P06D_RELOCATION_INVALID'; END IF;
    SELECT * INTO target FROM t2.inventory_demands WHERE id=rec.source_demand_id FOR UPDATE;
    IF NOT FOUND OR target.version IS DISTINCT FROM (p->>'expected_recipient_version')::bigint OR target.pending_qty<q OR (target.product_ref,target.variant_ref,target.size_ref,target.sex,target.condition_ref,target.unit) IS DISTINCT FROM (demand.product_ref,demand.variant_ref,demand.size_ref,demand.sex,demand.condition_ref,demand.unit) OR NOT EXISTS(SELECT 1 FROM persist06_qa.route_stops WHERE id=rec.stop_id AND order_ref=target.external_order_id) THEN RAISE EXCEPTION 'P06D_RELOCATION_INVALID'; END IF;
    UPDATE t2.inventory_demands SET pending_qty=pending_qty-q,version=version+1 WHERE id=target.id;
   ELSE
    IF q=0 OR q>available OR why IS NULL THEN RAISE EXCEPTION 'P06D_HANDOFF_INVALID'; END IF;
   END IF;
  END IF;
  UPDATE persist06_qa.route_lines SET version=version+1 WHERE id=lid;
 END IF;
 UPDATE persist06_qa.route_runs SET version=version+1 WHERE id=r;
 result:=jsonb_build_object('ok',true,'request_key',k,'operation',op,'route_id',r,'line_id',lid,'replayed',false);
 INSERT INTO persist06_qa.route_events(request_key,route_id,stop_id,line_id,actor,operation,quantity,delivery_key,recipient_id,evidence_id,reason,outcome,fingerprint,result) VALUES(k,r,sid,lid,a,op,q,delivery,recipient,ev,why,outcome,h,result);
 IF op='HANDOFF' THEN INSERT INTO persist06_qa.route_handoffs(id,line_id,quantity) VALUES(k,lid,q);
 ELSIF op='ACCEPT' THEN UPDATE persist06_qa.route_handoffs SET accepted_key=k,inventory_return_id=ret_id WHERE id=hk; END IF;
 RETURN result;
END $$;
CREATE FUNCTION persist06_qa.route_receipt(a uuid,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE e persist06_qa.route_events%ROWTYPE;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR a IS NULL OR k IS NULL THEN RAISE EXCEPTION 'P06D_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(262,2207);
 SELECT * INTO e FROM persist06_qa.route_events WHERE request_key=k AND actor=a;
 IF NOT FOUND OR NOT persist06_qa.route_allowed(a,e.route_id,'READ') THEN RETURN NULL; END IF;
 RETURN e.result;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA persist06_qa FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist06_qa FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
