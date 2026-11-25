-- PERSIST-06A.2: actual PostgreSQL, synthetic fixture only. NOT a migration.
BEGIN;
DO $$ BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR to_regclass('persist06_qa.receipts') IS NULL THEN RAISE EXCEPTION 'P06_WRONG_DATABASE'; END IF;
END $$;
CREATE TABLE persist06_qa.reception_lots(
 id uuid PRIMARY KEY, purchase_order_id uuid NOT NULL,purchase_order_item_id uuid NOT NULL UNIQUE,
 source_revision text NOT NULL CHECK(length(source_revision)>0),product_ref text NOT NULL,
 native_unit text NOT NULL CHECK(native_unit IN ('UND','JABAS')),version bigint NOT NULL DEFAULT 0 CHECK(version>=0),
 scope text NOT NULL DEFAULT 'SYNTHETIC_QA' CHECK(scope='SYNTHETIC_QA')
);
CREATE TABLE persist06_qa.reception_grants(
 actor uuid REFERENCES public.profiles(id),lot_id uuid REFERENCES persist06_qa.reception_lots(id),
 operation text CHECK(operation IN ('CORRECT','RECORD','CLOSE','RECEIVE','READ')),
 PRIMARY KEY(actor,lot_id,operation)
);
CREATE TABLE persist06_qa.reception_products(product_ref text PRIMARY KEY);
CREATE TABLE persist06_qa.reception_tickets(
 id uuid PRIMARY KEY,lot_id uuid NOT NULL REFERENCES persist06_qa.reception_lots(id),
 version bigint NOT NULL DEFAULT 0 CHECK(version>=0),status text NOT NULL DEFAULT 'OPEN' CHECK(status IN ('OPEN','CLOSED')),
 day_closed boolean NOT NULL DEFAULT false
);
-- Fixture registry, not actual R2/Storage attestation.
CREATE TABLE persist06_qa.reception_evidence(
 id uuid PRIMARY KEY,ticket_id uuid NOT NULL REFERENCES persist06_qa.reception_tickets(id),
 sha256 text NOT NULL CHECK(sha256~'^[0-9a-f]{64}$'),fixture_only boolean NOT NULL CHECK(fixture_only)
);
CREATE TABLE persist06_qa.reception_corrections(
 id uuid PRIMARY KEY,lot_id uuid NOT NULL REFERENCES persist06_qa.reception_lots(id),
 source_version bigint NOT NULL,product_ref text NOT NULL REFERENCES persist06_qa.reception_products(product_ref),
 dimension text NOT NULL CHECK(dimension IN ('Macho','Hembra','No aplica')),
 crates bigint CHECK(crates>=0),density numeric CHECK(density>0 AND density<=100000),
 reason text NOT NULL CHECK(length(btrim(reason)) BETWEEN 1 AND 500),
 UNIQUE(lot_id,source_version)
);
CREATE TABLE persist06_qa.reception_weighings(
 id uuid PRIMARY KEY,ticket_id uuid NOT NULL REFERENCES persist06_qa.reception_tickets(id),
 capture_id uuid NOT NULL UNIQUE,evidence_id uuid NOT NULL UNIQUE REFERENCES persist06_qa.reception_evidence(id),
 container_id uuid NOT NULL,net_weight_kg numeric NOT NULL CHECK(net_weight_kg>0 AND net_weight_kg<=1000000 AND scale(net_weight_kg)<=3),
 actual_birds bigint NOT NULL CHECK(actual_birds BETWEEN 0 AND 100000),crates bigint NOT NULL CHECK(crates BETWEEN 1 AND 100000),
 captured_at timestamptz NOT NULL CHECK(isfinite(captured_at)),recorded_by uuid NOT NULL REFERENCES public.profiles(id),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE persist06_qa.reception_intakes(
 weighing_id uuid PRIMARY KEY REFERENCES persist06_qa.reception_weighings(id),
 bucket_id uuid NOT NULL REFERENCES t2.inventory_buckets(id),
 inventory_request_key uuid NOT NULL UNIQUE REFERENCES t2.inventory_operation_receipts(request_key),
 quantity bigint NOT NULL CHECK(quantity>0)
);
CREATE TABLE persist06_qa.reception_receipts(
 request_key uuid PRIMARY KEY,actor uuid NOT NULL REFERENCES public.profiles(id),lot_id uuid NOT NULL REFERENCES persist06_qa.reception_lots(id),
 operation text NOT NULL,fingerprint text NOT NULL CHECK(fingerprint~'^[0-9a-f]{64}$'),result jsonb NOT NULL,
 committed_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE persist06_qa.reception_audit(
 request_key uuid PRIMARY KEY REFERENCES persist06_qa.reception_receipts(request_key),
 business_id uuid NOT NULL,reason text,occurred_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['reception_lots','reception_grants','reception_products','reception_tickets','reception_evidence','reception_corrections','reception_weighings','reception_intakes','reception_receipts','reception_audit'] LOOP
 EXECUTE format('ALTER TABLE persist06_qa.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE persist06_qa.%I FORCE ROW LEVEL SECURITY',t);
 END LOOP;
END $$;
CREATE FUNCTION persist06_qa.reception_allowed(a uuid,l uuid,op text) RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT coalesce(t2.private_manager(a),false) AND EXISTS(SELECT 1 FROM persist06_qa.reception_grants g WHERE g.actor=a AND g.lot_id=l AND g.operation=op)
$$;
CREATE FUNCTION persist06_qa.reception_command(a uuid,op text,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l uuid; tid uuid; wid uuid; eid uuid; cid uuid; container uuid; bid uuid; business uuid; v bigint; bv bigint; crates bigint; birds bigint; kg numeric; density numeric; captured timestamptz; why text; h text; product text; result jsonb; inner_result jsonb;
 lot persist06_qa.reception_lots%ROWTYPE; ticket persist06_qa.reception_tickets%ROWTYPE; weighing persist06_qa.reception_weighings%ROWTYPE; prior persist06_qa.reception_receipts%ROWTYPE; bucket t2.inventory_buckets%ROWTYPE;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR a IS NULL OR k IS NULL OR op IS NULL OR op NOT IN ('CORRECT','RECORD','CLOSE','RECEIVE') OR p IS NULL OR jsonb_typeof(p)<>'object' OR octet_length(p::text)>65536 THEN RAISE EXCEPTION 'P06R_BAD_REQUEST'; END IF;
 l:=(p->>'lot_id')::uuid;
 IF l IS NULL THEN RAISE EXCEPTION 'P06R_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(262,2207);
 IF NOT persist06_qa.reception_allowed(a,l,op) THEN RAISE EXCEPTION 'P06R_FORBIDDEN'; END IF;
 h:=encode(extensions.digest(convert_to(a::text||':'||op||':'||p::text,'UTF8'),'sha256'),'hex');
 SELECT * INTO prior FROM persist06_qa.reception_receipts WHERE request_key=k;
 IF FOUND THEN
  IF prior.actor<>a OR prior.fingerprint<>h THEN RAISE EXCEPTION 'P06R_KEY_CONFLICT'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF EXISTS(SELECT 1 FROM persist06_qa.receipts WHERE request_key=k) OR EXISTS(SELECT 1 FROM t2.inventory_operation_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06R_KEY_CONFLICT'; END IF;
 IF to_regclass('persist06_qa.route_events') IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM persist06_qa.route_events WHERE request_key=k) THEN RAISE EXCEPTION 'P06R_KEY_CONFLICT'; END IF;
 END IF;
 SELECT * INTO lot FROM persist06_qa.reception_lots WHERE id=l FOR UPDATE;
 IF NOT FOUND OR (p->>'purchase_order_id')::uuid IS DISTINCT FROM lot.purchase_order_id OR (p->>'purchase_order_item_id')::uuid IS DISTINCT FROM lot.purchase_order_item_id OR p->>'source_revision' IS DISTINCT FROM lot.source_revision THEN RAISE EXCEPTION 'P06R_SOURCE_CONFLICT'; END IF;
 IF op='CORRECT' THEN
  v:=(p->>'expected_version')::bigint; product:=p->>'product_ref'; why:=nullif(btrim(p->>'reason'),''); crates:=(p->>'crates')::bigint; density:=(p->>'density')::numeric;
  IF v IS DISTINCT FROM lot.version OR why IS NULL OR length(why)>500 OR product IS NULL OR NOT EXISTS(SELECT 1 FROM persist06_qa.reception_products WHERE product_ref=product) OR p->>'dimension' IS NULL OR p->>'dimension' NOT IN ('Macho','Hembra','No aplica') OR (crates IS NOT NULL AND (lot.native_unit<>'JABAS' OR crates<0)) OR (density IS NOT NULL AND (density<=0 OR density>100000)) THEN RAISE EXCEPTION 'P06R_CORRECTION_INVALID'; END IF;
  -- Overlay only; never change T1 or the original product identity of this lot.
  INSERT INTO persist06_qa.reception_corrections VALUES(k,l,v,product,p->>'dimension',crates,density,why);
  UPDATE persist06_qa.reception_lots SET version=version+1 WHERE id=l;
  business:=k;
 ELSE
  tid:=(p->>'ticket_id')::uuid; v:=(p->>'expected_ticket_version')::bigint;
  SELECT * INTO ticket FROM persist06_qa.reception_tickets WHERE id=tid FOR UPDATE;
  IF NOT FOUND OR ticket.lot_id<>l OR v IS DISTINCT FROM ticket.version OR ticket.day_closed THEN RAISE EXCEPTION 'P06R_TICKET_CONFLICT'; END IF;
  IF op='RECORD' THEN
   wid:=(p->>'weighing_id')::uuid; cid:=(p->>'capture_id')::uuid; eid:=(p->>'evidence_id')::uuid; container:=(p->>'container_id')::uuid; kg:=(p->>'net_weight_kg')::numeric; birds:=(p->>'actual_birds')::bigint; crates:=(p->>'crates')::bigint; captured:=(p->>'captured_at')::timestamptz;
   IF ticket.status<>'OPEN' OR wid IS NULL OR cid IS NULL OR eid IS NULL OR container IS NULL OR kg IS NULL OR kg<=0 OR kg>1000000 OR scale(kg)>3 OR birds IS NULL OR birds NOT BETWEEN 0 AND 100000 OR crates IS NULL OR crates NOT BETWEEN 1 AND 100000 OR captured IS NULL OR NOT isfinite(captured) OR p->>'weighing_mode' IS DISTINCT FROM 'CRATED' OR p->>'product_ref' IS DISTINCT FROM lot.product_ref OR p->>'source_weighing_id' IS NOT NULL OR NOT EXISTS(SELECT 1 FROM persist06_qa.reception_evidence e WHERE e.id=eid AND e.ticket_id=tid AND e.fixture_only) THEN RAISE EXCEPTION 'P06R_CAPTURE_INVALID'; END IF;
   INSERT INTO persist06_qa.reception_weighings(id,ticket_id,capture_id,evidence_id,container_id,net_weight_kg,actual_birds,crates,captured_at,recorded_by) VALUES(wid,tid,cid,eid,container,kg,birds,crates,captured,a);
   business:=wid;
  ELSIF op='CLOSE' THEN
   IF ticket.status<>'OPEN' OR NOT EXISTS(SELECT 1 FROM persist06_qa.reception_weighings WHERE ticket_id=tid) THEN RAISE EXCEPTION 'P06R_CLOSE_BLOCKED'; END IF;
   UPDATE persist06_qa.reception_tickets SET status='CLOSED' WHERE id=tid;
   business:=tid;
  ELSE
   wid:=(p->>'weighing_id')::uuid; bid:=(p->>'bucket_id')::uuid; bv:=(p->>'expected_bucket_version')::bigint;
   SELECT * INTO weighing FROM persist06_qa.reception_weighings WHERE id=wid;
   IF NOT FOUND OR weighing.ticket_id<>tid OR ticket.status<>'CLOSED' OR lot.native_unit<>'JABAS' OR EXISTS(SELECT 1 FROM persist06_qa.reception_intakes WHERE weighing_id=wid) THEN RAISE EXCEPTION 'P06R_INTAKE_BLOCKED'; END IF;
   SELECT * INTO bucket FROM t2.inventory_buckets WHERE id=bid FOR UPDATE;
   IF NOT FOUND OR bv IS DISTINCT FROM bucket.version OR bucket.scope_id<>'SYNTHETIC_QA' OR bucket.zone<>'TEMPORAL' OR bucket.unit<>'JABAS' OR bucket.lot_ref<>l::text OR bucket.product_ref<>lot.product_ref THEN RAISE EXCEPTION 'P06R_BUCKET_CONFLICT'; END IF;
   -- Only an already established INT04 arrival. Quantity comes from the persisted weighing.
   SELECT t2.private_inventory_command(a,'RECEIVE',jsonb_build_object('arrival_ref',p->>'arrival_ref','business_key','P06R:'||wid::text,'bucket_id',bid,'quantity',weighing.crates,'expected_version',bv),k) INTO inner_result;
   IF inner_result->>'ok' IS DISTINCT FROM 'true' OR inner_result->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06R_ENGINE_RESULT'; END IF;
   INSERT INTO persist06_qa.reception_intakes VALUES(wid,bid,k,weighing.crates);
   business:=wid;
  END IF;
  UPDATE persist06_qa.reception_tickets SET version=version+1 WHERE id=tid;
 END IF;
 result:=jsonb_build_object('ok',true,'request_key',k,'operation',op,'lot_id',l,'business_id',business,'replayed',false);
 INSERT INTO persist06_qa.reception_receipts(request_key,actor,lot_id,operation,fingerprint,result) VALUES(k,a,l,op,h,result);
 INSERT INTO persist06_qa.reception_audit(request_key,business_id,reason) VALUES(k,business,why);
 RETURN result;
END $$;
CREATE FUNCTION persist06_qa.reception_receipt(a uuid,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r persist06_qa.reception_receipts%ROWTYPE;
BEGIN
 IF current_database()<>'aveliza_persist06_disposable' OR a IS NULL OR k IS NULL THEN RAISE EXCEPTION 'P06R_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(262,2207);
 SELECT * INTO r FROM persist06_qa.reception_receipts WHERE request_key=k AND actor=a;
 IF NOT FOUND OR NOT persist06_qa.reception_allowed(a,r.lot_id,'READ') THEN RETURN NULL; END IF;
 RETURN r.result;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA persist06_qa FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist06_qa FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
