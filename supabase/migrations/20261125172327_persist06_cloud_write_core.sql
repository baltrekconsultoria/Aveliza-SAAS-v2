-- PERSIST-06C.3.3b | isolated Cloud transactional write core candidate, no callable write gateway.
-- Prerequisites: migrations 80,81,82; install atomically only after CI and preflight.
-- No LOGIN, no secrets, no new production/managed Auth grants, no data or activation.
DO $guard$ BEGIN
 IF to_regprocedure('persist06_cloud_gate.verify_admitted_session(uuid,uuid,text,text,uuid,text,bigint,text)') IS NULL
 OR (SELECT count(*) FROM persist06_cloud_gate.control WHERE singleton AND NOT enabled)<>1
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.signing_key) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings) OR EXISTS(SELECT 1 FROM persist06_cloud_gate.admissions)
 OR (SELECT count(*) FROM pg_roles WHERE rolname IN ('aveliza_p06_cloud_reader','aveliza_p06_cloud_ro') AND NOT rolcanlogin AND NOT rolbypassrls)<>2
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname IN ('aveliza_p06_cloud_writer','aveliza_p06_cloud_rw'))
 OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate') AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity)<>50
 THEN RAISE EXCEPTION 'P06_CLOUD_WRITE_PREFLIGHT_DENIED'; END IF;
END $guard$;
CREATE ROLE aveliza_p06_cloud_writer NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;
GRANT USAGE ON SCHEMA persist06_cloud_identity,persist06_cloud_inventory,persist06_cloud_ops,extensions TO aveliza_p06_cloud_writer;
-- Isolated synthetic tables only. Grants and RLS policies are explicit.
GRANT SELECT ON persist06_cloud_identity.profiles TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_identity.profiles FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_identity.drivers TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_identity.drivers FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_identity.driver_fleet_assignments TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_identity.driver_fleet_assignments FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_inventory.loads TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.loads FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_inventory.operational_duties TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.operational_duties FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_buckets TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.inventory_buckets FOR SELECT TO aveliza_p06_cloud_writer USING (scope_id='SYNTHETIC_QA');
GRANT SELECT ON persist06_cloud_inventory.inventory_demands TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.inventory_demands FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_arrivals TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.inventory_arrivals FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_receipts TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.inventory_receipts FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_reservations TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.inventory_reservations FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_reservation_lines TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.inventory_reservation_lines FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_returns TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.inventory_returns FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_operation_receipts TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.inventory_operation_receipts FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_inventory.inventory_audit_events TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_inventory.inventory_audit_events FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.loads TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.loads FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.grants TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.grants FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.demand_sources TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.demand_sources FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.assignments TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.assignments FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.receipts TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.receipts FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.audit TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.audit FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_lots TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_lots FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_grants TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_grants FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_products TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_products FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_tickets TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_tickets FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_evidence TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_evidence FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_corrections TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_corrections FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_weighings TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_weighings FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_intakes TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_intakes FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_receipts TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_receipts FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_audit TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_audit FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.route_runs TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.route_runs FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.route_stops TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.route_stops FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.route_lines TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.route_lines FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.route_grants TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.route_grants FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.route_evidence TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.route_evidence FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.route_recipients TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.route_recipients FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.route_events TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.route_events FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.route_handoffs TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.route_handoffs FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.dispatch_offers TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.dispatch_offers FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.reception_contexts TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.reception_contexts FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT SELECT ON persist06_cloud_ops.route_return_targets TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_select ON persist06_cloud_ops.route_return_targets FOR SELECT TO aveliza_p06_cloud_writer USING (true);
GRANT INSERT ON persist06_cloud_inventory.inventory_arrivals TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_inventory.inventory_arrivals FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_inventory.inventory_receipts TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_inventory.inventory_receipts FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_inventory.inventory_reservations TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_inventory.inventory_reservations FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_inventory.inventory_reservation_lines TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_inventory.inventory_reservation_lines FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_inventory.inventory_returns TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_inventory.inventory_returns FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_inventory.inventory_operation_receipts TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_inventory.inventory_operation_receipts FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_inventory.inventory_audit_events TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_inventory.inventory_audit_events FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_ops.assignments TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_ops.assignments FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_ops.receipts TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_ops.receipts FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_ops.audit TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_ops.audit FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_ops.reception_corrections TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_ops.reception_corrections FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_ops.reception_weighings TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_ops.reception_weighings FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_ops.reception_intakes TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_ops.reception_intakes FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_ops.reception_receipts TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_ops.reception_receipts FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_ops.reception_audit TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_ops.reception_audit FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_ops.route_events TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_ops.route_events FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT INSERT ON persist06_cloud_ops.route_handoffs TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_insert ON persist06_cloud_ops.route_handoffs FOR INSERT TO aveliza_p06_cloud_writer WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_inventory.inventory_buckets TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_inventory.inventory_buckets FOR UPDATE TO aveliza_p06_cloud_writer USING (scope_id='SYNTHETIC_QA') WITH CHECK (scope_id='SYNTHETIC_QA');
GRANT UPDATE ON persist06_cloud_inventory.inventory_demands TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_inventory.inventory_demands FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_inventory.inventory_reservations TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_inventory.inventory_reservations FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_inventory.inventory_returns TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_inventory.inventory_returns FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_ops.loads TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_ops.loads FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_ops.assignments TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_ops.assignments FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_ops.reception_lots TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_ops.reception_lots FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_ops.reception_tickets TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_ops.reception_tickets FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_ops.route_runs TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_ops.route_runs FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_ops.route_stops TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_ops.route_stops FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_ops.route_lines TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_ops.route_lines FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
GRANT UPDATE ON persist06_cloud_ops.route_handoffs TO aveliza_p06_cloud_writer;
CREATE POLICY p06_cloud_writer_update ON persist06_cloud_ops.route_handoffs FOR UPDATE TO aveliza_p06_cloud_writer USING (true) WITH CHECK (true);
CREATE FUNCTION persist06_cloud_inventory.private_inventory_command(
  p_actor uuid, p_operation text, p_payload jsonb, p_request_key uuid
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $command$
DECLARE
  v_hash text;
  v_prior persist06_cloud_inventory.inventory_operation_receipts%ROWTYPE;
  v_bucket persist06_cloud_inventory.inventory_buckets%ROWTYPE;
  v_target persist06_cloud_inventory.inventory_buckets%ROWTYPE;
  v_arr persist06_cloud_inventory.inventory_arrivals%ROWTYPE;
  v_res persist06_cloud_inventory.inventory_reservations%ROWTYPE;
  v_ret persist06_cloud_inventory.inventory_returns%ROWTYPE;
  v_demand persist06_cloud_inventory.inventory_demands%ROWTYPE;
  v_line record;
  v_agg record;
  v_arrival text; v_business text; v_ref text; v_reason text;
  v_bucket_id uuid; v_to_id uuid; v_reservation_id uuid;
  v_return_id uuid; v_demand_id uuid;
  v_quantity bigint; v_expected bigint; v_target_expected bigint;
  v_lines jsonb;
  v_result jsonb;
BEGIN
  IF p_actor IS NULL OR p_request_key IS NULL OR p_operation IS NULL OR
     p_operation NOT IN ('ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE',
                         'DEPART','RETURN_REQUEST','RETURN_ACCEPT') OR
     p_payload IS NULL OR jsonb_typeof(p_payload)<>'object'
  THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;

  -- Safe but deliberately restrictive: this reviewed proposal is not a
  -- substitute for operation-scoped T2 permissions, duties and load checks.
  IF NOT persist06_cloud_inventory.private_manager(p_actor) THEN
    RAISE EXCEPTION 'T2_INV_FORBIDDEN';
  END IF;
  PERFORM pg_advisory_xact_lock(260625,6332);
  v_hash := encode(extensions.digest(convert_to(
     p_actor::text || ':' || p_operation || ':' || p_payload::text,'UTF8'
  ),'sha256'),'hex');

  SELECT * INTO v_prior FROM persist06_cloud_inventory.inventory_operation_receipts
    WHERE request_key=p_request_key;
  IF FOUND THEN
    IF v_prior.payload_sha256<>v_hash OR v_prior.operation_type<>p_operation
       OR v_prior.actor_profile_id<>p_actor THEN
      RAISE EXCEPTION 'T2_INV_IDEMPOTENCY_CONFLICT';
    END IF;
    RETURN v_prior.result_json || jsonb_build_object('replayed',true);
  END IF;

  v_reason := nullif(btrim(p_payload->>'reason'),'');
  IF v_reason IS NOT NULL AND length(v_reason)>500 THEN
    RAISE EXCEPTION 'T2_INV_BAD_REQUEST';
  END IF;

  IF p_operation='ARRIVAL' THEN
    v_arrival := p_payload->>'arrival_ref';
    v_bucket_id := (p_payload->>'bucket_id')::uuid;
    IF v_arrival IS NULL OR length(btrim(v_arrival))=0 OR
       v_bucket_id IS NULL OR nullif(btrim(p_payload->>'lot_ref'),'') IS NULL
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    SELECT * INTO v_bucket FROM persist06_cloud_inventory.inventory_buckets WHERE id=v_bucket_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_bucket.lot_ref<>(p_payload->>'lot_ref') THEN RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    INSERT INTO persist06_cloud_inventory.inventory_arrivals(arrival_ref,bucket_id,lot_ref,created_by)
      VALUES(v_arrival,v_bucket_id,v_bucket.lot_ref,p_actor);
    v_ref:=v_arrival;

  ELSIF p_operation='RECEIVE' THEN
    v_arrival:=p_payload->>'arrival_ref';
    v_business:=p_payload->>'business_key';
    v_bucket_id:=(p_payload->>'bucket_id')::uuid;
    v_quantity:=(p_payload->>'quantity')::bigint;
    v_expected:=(p_payload->>'expected_version')::bigint;
    IF nullif(btrim(v_business),'') IS NULL OR nullif(btrim(v_arrival),'') IS NULL
      OR v_bucket_id IS NULL OR v_quantity IS NULL OR v_quantity<=0 OR v_expected IS NULL
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    IF EXISTS(SELECT 1 FROM persist06_cloud_inventory.inventory_receipts WHERE business_key=v_business) THEN
      RAISE EXCEPTION 'T2_INV_DUPLICATE_BUSINESS_RECEIPT';
    END IF;
    SELECT * INTO v_arr FROM persist06_cloud_inventory.inventory_arrivals WHERE arrival_ref=v_arrival;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    SELECT * INTO v_bucket FROM persist06_cloud_inventory.inventory_buckets WHERE id=v_bucket_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_arr.bucket_id<>v_bucket_id OR v_arr.lot_ref<>v_bucket.lot_ref THEN
      RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    IF v_bucket.version<>v_expected THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
    UPDATE persist06_cloud_inventory.inventory_buckets SET physical_qty=physical_qty+v_quantity,
      version=version+1 WHERE id=v_bucket_id;
    INSERT INTO persist06_cloud_inventory.inventory_receipts
      (business_key,arrival_ref,bucket_id,quantity,received_by,request_key)
      VALUES(v_business,v_arrival,v_bucket_id,v_quantity,p_actor,p_request_key);
    v_ref:=v_business;

  ELSIF p_operation='MOVE' THEN
    v_bucket_id:=(p_payload->>'from_bucket_id')::uuid;
    v_to_id:=(p_payload->>'to_bucket_id')::uuid;
    v_quantity:=(p_payload->>'quantity')::bigint;
    v_expected:=(p_payload->>'expected_from_version')::bigint;
    v_target_expected:=(p_payload->>'expected_to_version')::bigint;
    IF v_bucket_id IS NULL OR v_to_id IS NULL OR v_bucket_id=v_to_id
      OR v_quantity IS NULL OR v_quantity<=0 OR v_expected IS NULL OR v_target_expected IS NULL
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    PERFORM 1 FROM persist06_cloud_inventory.inventory_buckets WHERE id IN (v_bucket_id,v_to_id) ORDER BY id FOR UPDATE;
    SELECT * INTO v_bucket FROM persist06_cloud_inventory.inventory_buckets WHERE id=v_bucket_id;
    SELECT * INTO v_target FROM persist06_cloud_inventory.inventory_buckets WHERE id=v_to_id;
    IF v_bucket.id IS NULL OR v_target.id IS NULL THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_bucket.version<>v_expected OR v_target.version<>v_target_expected
    THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
    IF (v_bucket.scope_id,v_bucket.lot_ref,v_bucket.product_ref,v_bucket.variant_ref,
        v_bucket.size_ref,v_bucket.sex,v_bucket.condition_ref,v_bucket.unit)
       IS DISTINCT FROM
       (v_target.scope_id,v_target.lot_ref,v_target.product_ref,v_target.variant_ref,
        v_target.size_ref,v_target.sex,v_target.condition_ref,v_target.unit)
    THEN RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    IF v_bucket.physical_qty-v_bucket.reserved_qty<v_quantity THEN
      RAISE EXCEPTION 'T2_INV_INSUFFICIENT_AVAILABLE'; END IF;
    UPDATE persist06_cloud_inventory.inventory_buckets SET physical_qty=physical_qty-v_quantity,
      version=version+1 WHERE id=v_bucket_id;
    UPDATE persist06_cloud_inventory.inventory_buckets SET physical_qty=physical_qty+v_quantity,
      version=version+1 WHERE id=v_to_id;
    v_ref:=v_bucket_id::text||':'||v_to_id::text;

  ELSIF p_operation='RESERVE' THEN
    v_reservation_id:=(p_payload->>'reservation_id')::uuid;
    v_lines:=p_payload->'lines';
    IF v_reservation_id IS NULL OR v_lines IS NULL OR jsonb_typeof(v_lines)<>'array'
       OR jsonb_array_length(v_lines)=0 OR jsonb_array_length(v_lines)>100
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    IF EXISTS(SELECT 1 FROM persist06_cloud_inventory.inventory_reservations WHERE id=v_reservation_id)
    THEN RAISE EXCEPTION 'T2_INV_DUPLICATE_ID'; END IF;

    -- Explicitly reject missing, nonpositive, duplicate (demand,bucket) lines.
    IF EXISTS (
      SELECT 1 FROM jsonb_to_recordset(v_lines) AS x(
        demand_id uuid,bucket_id uuid,quantity bigint,
        expected_demand_version bigint,expected_bucket_version bigint)
      WHERE x.demand_id IS NULL OR x.bucket_id IS NULL OR x.quantity IS NULL
        OR x.quantity<=0 OR x.expected_demand_version IS NULL
        OR x.expected_bucket_version IS NULL
    ) THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    IF (
      SELECT count(*)<>count(DISTINCT (x.demand_id,x.bucket_id))
      FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid,bucket_id uuid)
    ) THEN RAISE EXCEPTION 'T2_INV_DUPLICATE_LINE'; END IF;

    PERFORM 1 FROM persist06_cloud_inventory.inventory_demands WHERE id IN (
      SELECT x.demand_id FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid)
    ) ORDER BY id FOR UPDATE;
    PERFORM 1 FROM persist06_cloud_inventory.inventory_buckets WHERE id IN (
      SELECT x.bucket_id FROM jsonb_to_recordset(v_lines) AS x(bucket_id uuid)
    ) ORDER BY id FOR UPDATE;

    FOR v_line IN SELECT * FROM jsonb_to_recordset(v_lines) AS x(
      demand_id uuid,bucket_id uuid,quantity bigint,
      expected_demand_version bigint,expected_bucket_version bigint)
    LOOP
      SELECT * INTO v_demand FROM persist06_cloud_inventory.inventory_demands WHERE id=v_line.demand_id;
      SELECT * INTO v_bucket FROM persist06_cloud_inventory.inventory_buckets WHERE id=v_line.bucket_id;
      IF v_demand.id IS NULL OR v_bucket.id IS NULL THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
      IF v_demand.version<>v_line.expected_demand_version OR
         v_bucket.version<>v_line.expected_bucket_version
      THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
      IF v_bucket.zone<>'STOCK' THEN RAISE EXCEPTION 'T2_INV_TEMPORAL_UNAPPROVED'; END IF;
      IF (v_bucket.product_ref,v_bucket.variant_ref,v_bucket.size_ref,
          v_bucket.sex,v_bucket.condition_ref,v_bucket.unit)
         IS DISTINCT FROM
         (v_demand.product_ref,v_demand.variant_ref,v_demand.size_ref,
          v_demand.sex,v_demand.condition_ref,v_demand.unit)
      THEN RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    END LOOP;
    FOR v_agg IN
      SELECT x.demand_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid,quantity bigint)
      GROUP BY x.demand_id
    LOOP
      IF (SELECT pending_qty FROM persist06_cloud_inventory.inventory_demands WHERE id=v_agg.id)<v_agg.q THEN
        RAISE EXCEPTION 'T2_INV_INSUFFICIENT_DEMAND'; END IF;
    END LOOP;
    FOR v_agg IN
      SELECT x.bucket_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(bucket_id uuid,quantity bigint)
      GROUP BY x.bucket_id
    LOOP
      IF (SELECT physical_qty-reserved_qty FROM persist06_cloud_inventory.inventory_buckets WHERE id=v_agg.id)<v_agg.q THEN
        RAISE EXCEPTION 'T2_INV_INSUFFICIENT_AVAILABLE'; END IF;
    END LOOP;
    INSERT INTO persist06_cloud_inventory.inventory_reservations(id,created_by) VALUES(v_reservation_id,p_actor);
    FOR v_agg IN
      SELECT x.demand_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid,quantity bigint)
      GROUP BY x.demand_id
    LOOP
      UPDATE persist06_cloud_inventory.inventory_demands SET pending_qty=pending_qty-v_agg.q,version=version+1
        WHERE id=v_agg.id;
    END LOOP;
    FOR v_agg IN
      SELECT x.bucket_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(bucket_id uuid,quantity bigint)
      GROUP BY x.bucket_id
    LOOP
      UPDATE persist06_cloud_inventory.inventory_buckets SET reserved_qty=reserved_qty+v_agg.q,version=version+1
        WHERE id=v_agg.id;
    END LOOP;
    INSERT INTO persist06_cloud_inventory.inventory_reservation_lines(reservation_id,demand_id,bucket_id,quantity)
      SELECT v_reservation_id,x.demand_id,x.bucket_id,x.quantity
      FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid,bucket_id uuid,quantity bigint);
    v_ref:=v_reservation_id::text;

  ELSIF p_operation IN ('UNDO','AUTHORIZE','DEPART') THEN
    v_reservation_id:=(p_payload->>'reservation_id')::uuid;
    v_expected:=(p_payload->>'expected_version')::bigint;
    IF v_reservation_id IS NULL OR v_expected IS NULL THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    SELECT * INTO v_res FROM persist06_cloud_inventory.inventory_reservations
       WHERE id=v_reservation_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_res.version<>v_expected THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
    IF (p_operation='UNDO' AND v_res.status<>'RESERVED') OR
       (p_operation='AUTHORIZE' AND v_res.status<>'RESERVED') OR
       (p_operation='DEPART' AND v_res.status<>'AUTHORIZED')
    THEN RAISE EXCEPTION 'T2_INV_STATE'; END IF;

    IF p_operation='UNDO' THEN
      IF v_reason IS NULL THEN RAISE EXCEPTION 'T2_INV_REASON_REQUIRED'; END IF;
      FOR v_agg IN SELECT demand_id AS id, sum(quantity)::bigint AS q
         FROM persist06_cloud_inventory.inventory_reservation_lines WHERE reservation_id=v_reservation_id
         GROUP BY demand_id
      LOOP
        UPDATE persist06_cloud_inventory.inventory_demands SET pending_qty=pending_qty+v_agg.q,version=version+1
          WHERE id=v_agg.id;
      END LOOP;
      FOR v_agg IN SELECT bucket_id AS id,sum(quantity)::bigint AS q
         FROM persist06_cloud_inventory.inventory_reservation_lines WHERE reservation_id=v_reservation_id
         GROUP BY bucket_id
      LOOP
        UPDATE persist06_cloud_inventory.inventory_buckets SET reserved_qty=reserved_qty-v_agg.q,
          version=version+1 WHERE id=v_agg.id;
      END LOOP;
      UPDATE persist06_cloud_inventory.inventory_reservations SET status='RELEASED',version=version+1 WHERE id=v_reservation_id;
    ELSIF p_operation='AUTHORIZE' THEN
      UPDATE persist06_cloud_inventory.inventory_reservations SET status='AUTHORIZED',version=version+1 WHERE id=v_reservation_id;
    ELSE
      -- Uses the same reservation materialization: physical and reserved -qty.
      -- Demand was already decremented at RESERVE and is not decremented twice.
      FOR v_agg IN SELECT bucket_id AS id,sum(quantity)::bigint AS q
        FROM persist06_cloud_inventory.inventory_reservation_lines WHERE reservation_id=v_reservation_id
        GROUP BY bucket_id
      LOOP
        UPDATE persist06_cloud_inventory.inventory_buckets SET physical_qty=physical_qty-v_agg.q,
          reserved_qty=reserved_qty-v_agg.q,version=version+1
          WHERE id=v_agg.id AND reserved_qty>=v_agg.q AND physical_qty>=v_agg.q;
        IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_INSUFFICIENT_PHYSICAL'; END IF;
      END LOOP;
      UPDATE persist06_cloud_inventory.inventory_reservations SET status='DEPARTED',version=version+1 WHERE id=v_reservation_id;
    END IF;
    v_ref:=v_reservation_id::text;

  ELSIF p_operation='RETURN_REQUEST' THEN
    v_return_id:=(p_payload->>'return_id')::uuid;
    v_reservation_id:=(p_payload->>'reservation_id')::uuid;
    v_demand_id:=(p_payload->>'demand_id')::uuid;
    v_bucket_id:=(p_payload->>'source_bucket_id')::uuid;
    v_to_id:=(p_payload->>'destination_bucket_id')::uuid;
    v_quantity:=(p_payload->>'quantity')::bigint;
    IF v_reason IS NULL OR v_return_id IS NULL OR v_reservation_id IS NULL OR
       v_demand_id IS NULL OR v_bucket_id IS NULL OR v_to_id IS NULL OR
       v_quantity IS NULL OR v_quantity<=0
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    SELECT * INTO v_res FROM persist06_cloud_inventory.inventory_reservations WHERE id=v_reservation_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_res.status<>'DEPARTED' THEN RAISE EXCEPTION 'T2_INV_STATE'; END IF;
    SELECT * INTO v_bucket FROM persist06_cloud_inventory.inventory_buckets WHERE id=v_bucket_id;
    SELECT * INTO v_target FROM persist06_cloud_inventory.inventory_buckets WHERE id=v_to_id;
    SELECT * INTO v_demand FROM persist06_cloud_inventory.inventory_demands WHERE id=v_demand_id;
    IF v_bucket.id IS NULL OR v_target.id IS NULL OR v_demand.id IS NULL
    THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF (v_bucket.scope_id,v_bucket.lot_ref,v_bucket.product_ref,v_bucket.variant_ref,
        v_bucket.size_ref,v_bucket.sex,v_bucket.condition_ref,v_bucket.unit)
       IS DISTINCT FROM
       (v_target.scope_id,v_target.lot_ref,v_target.product_ref,v_target.variant_ref,
        v_target.size_ref,v_target.sex,v_target.condition_ref,v_target.unit)
    THEN RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    SELECT quantity INTO v_expected FROM persist06_cloud_inventory.inventory_reservation_lines
      WHERE reservation_id=v_reservation_id AND demand_id=v_demand_id
        AND bucket_id=v_bucket_id;
    IF v_expected IS NULL THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_quantity+(SELECT coalesce(sum(quantity),0) FROM persist06_cloud_inventory.inventory_returns
       WHERE reservation_id=v_reservation_id AND demand_id=v_demand_id
         AND source_bucket_id=v_bucket_id)>v_expected
    THEN RAISE EXCEPTION 'T2_INV_RETURN_EXCEEDS_DEPARTED'; END IF;
    INSERT INTO persist06_cloud_inventory.inventory_returns
      (id,reservation_id,demand_id,source_bucket_id,destination_bucket_id,
       quantity,status,reason,requested_by)
    VALUES(v_return_id,v_reservation_id,v_demand_id,v_bucket_id,v_to_id,
           v_quantity,'REQUESTED',v_reason,p_actor);
    v_ref:=v_return_id::text;

  ELSIF p_operation='RETURN_ACCEPT' THEN
    v_return_id:=(p_payload->>'return_id')::uuid;
    v_expected:=(p_payload->>'expected_destination_version')::bigint;
    IF v_return_id IS NULL OR v_expected IS NULL THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    SELECT * INTO v_ret FROM persist06_cloud_inventory.inventory_returns WHERE id=v_return_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_ret.status<>'REQUESTED' THEN RAISE EXCEPTION 'T2_INV_STATE'; END IF;
    SELECT * INTO v_target FROM persist06_cloud_inventory.inventory_buckets WHERE id=v_ret.destination_bucket_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_target.zone<>'TEMPORAL' THEN RAISE EXCEPTION 'T2_INV_RETURN_STOCK_UNAPPROVED'; END IF;
    IF v_target.version<>v_expected THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
    UPDATE persist06_cloud_inventory.inventory_buckets SET physical_qty=physical_qty+v_ret.quantity,version=version+1
      WHERE id=v_ret.destination_bucket_id;
    UPDATE persist06_cloud_inventory.inventory_returns SET status='ACCEPTED',accepted_at=now() WHERE id=v_return_id;
    v_ref:=v_return_id::text;
  END IF;

  v_result:=jsonb_build_object('ok',true,'operation',p_operation,'business_ref',v_ref,'replayed',false);
  INSERT INTO persist06_cloud_inventory.inventory_operation_receipts
    (request_key,operation_type,payload_sha256,actor_profile_id,result_json)
  VALUES(p_request_key,p_operation,v_hash,p_actor,v_result);
  INSERT INTO persist06_cloud_inventory.inventory_audit_events
    (request_key,event_type,actor_profile_id,business_ref,reason)
  VALUES(p_request_key,p_operation,p_actor,v_ref,v_reason);
  RETURN v_result;
END;
$command$;

CREATE FUNCTION persist06_cloud_ops.command(a uuid,op text,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l uuid; target uuid; aid uuid; rid uuid; lv bigint; tv bigint; cr text; tc text; av bigint; rv bigint; why text; h text;
 src persist06_cloud_ops.loads%ROWTYPE; dst persist06_cloud_ops.loads%ROWTYPE; ass persist06_cloud_ops.assignments%ROWTYPE;
 res persist06_cloud_inventory.inventory_reservations%ROWTYPE; prior persist06_cloud_ops.receipts%ROWTYPE; q bigint; used numeric; result jsonb; inner_result jsonb;
BEGIN
 IF a IS NULL OR k IS NULL OR op IS NULL OR op NOT IN ('ASSIGN','CANCEL','REASSIGN') OR p IS NULL OR jsonb_typeof(p)<>'object' OR octet_length(p::text)>65536 THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
 l:=(p->>'load_id')::uuid; aid:=(p->>'assignment_id')::uuid; lv:=(p->>'expected_load_version')::bigint; cr:=p->>'capacity_revision';
 target:=CASE WHEN op='REASSIGN' THEN (p->>'target_load_id')::uuid END;
 IF l IS NULL OR aid IS NULL OR lv IS NULL OR cr IS NULL OR (op='REASSIGN' AND (target IS NULL OR target=l)) THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
 -- Same transaction-wide lock as INT04, before any row lock. No live role granted.
 PERFORM pg_advisory_xact_lock(260625,6332);
 IF NOT persist06_cloud_ops.allowed(a,l,op) OR (target IS NOT NULL AND NOT persist06_cloud_ops.allowed(a,target,op)) THEN RAISE EXCEPTION 'P06_FORBIDDEN'; END IF;
 h:=encode(extensions.digest(convert_to(a::text||':'||op||':'||p::text,'UTF8'),'sha256'),'hex');
 SELECT * INTO prior FROM persist06_cloud_ops.receipts WHERE request_key=k;
 IF FOUND THEN
  IF prior.actor<>a OR prior.fingerprint<>h THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF EXISTS(SELECT 1 FROM persist06_cloud_inventory.inventory_operation_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
 IF to_regclass('persist06_cloud_ops.reception_receipts') IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
 END IF;
 IF to_regclass('persist06_cloud_ops.route_events') IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM persist06_cloud_ops.route_events WHERE request_key=k) THEN RAISE EXCEPTION 'P06_KEY_CONFLICT'; END IF;
 END IF;
 PERFORM 1 FROM persist06_cloud_ops.loads WHERE id IN(l,target) ORDER BY id FOR UPDATE;
 SELECT * INTO src FROM persist06_cloud_ops.loads WHERE id=l;
 IF NOT FOUND OR src.state<>'PLANNING' OR src.version<>lv OR src.capacity_revision<>cr THEN RAISE EXCEPTION 'P06_LOAD_CONFLICT'; END IF;
 IF op='ASSIGN' THEN
  rid:=(p->>'reservation_id')::uuid;
  IF rid IS NULL OR jsonb_typeof(p->'lines') IS DISTINCT FROM 'array' OR EXISTS(SELECT 1 FROM persist06_cloud_ops.assignments WHERE id=aid OR reservation_id=rid) THEN RAISE EXCEPTION 'P06_BAD_ASSIGNMENT'; END IF;
  IF jsonb_array_length(p->'lines') NOT BETWEEN 1 AND 100 THEN RAISE EXCEPTION 'P06_BAD_ASSIGNMENT'; END IF;
  -- First integrated slice uses native JABAS only, not inferred density.
  IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p->'lines') x(demand_id uuid,bucket_id uuid,quantity bigint,source_revision text)
    LEFT JOIN persist06_cloud_inventory.inventory_buckets b ON b.id=x.bucket_id LEFT JOIN persist06_cloud_inventory.inventory_demands d ON d.id=x.demand_id
    LEFT JOIN persist06_cloud_ops.demand_sources ds ON ds.demand_id=x.demand_id
    WHERE b.id IS NULL OR d.id IS NULL OR ds.demand_id IS NULL OR b.scope_id<>'SYNTHETIC_QA' OR b.unit<>'JABAS' OR d.unit<>'JABAS'
      OR x.quantity IS NULL OR x.quantity NOT BETWEEN 1 AND 100000 OR x.source_revision IS DISTINCT FROM ds.revision) THEN RAISE EXCEPTION 'P06_SOURCE_OR_UNIT'; END IF;
  IF EXISTS(SELECT 1 FROM jsonb_to_recordset(p->'lines') x(demand_id uuid,bucket_id uuid)
   WHERE NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.dispatch_offers o WHERE o.load_id=l AND o.demand_id=x.demand_id AND o.bucket_id=x.bucket_id)) THEN RAISE EXCEPTION 'P06_CLOUD_OFFER_DENIED'; END IF;
  SELECT sum(x.quantity) INTO q FROM jsonb_to_recordset(p->'lines') x(quantity bigint);
  SELECT coalesce(sum(jabas),0) INTO used FROM persist06_cloud_ops.assignments WHERE load_id=l AND state='ACTIVE';
  IF used+q>src.capacity_jabas THEN RAISE EXCEPTION 'P06_CAPACITY'; END IF;
  SELECT persist06_cloud_inventory.private_inventory_command(a,'RESERVE',jsonb_build_object('reservation_id',rid,'lines',p->'lines'),k) INTO inner_result;
  IF inner_result->>'ok' IS DISTINCT FROM 'true' OR inner_result->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06_ENGINE_RESULT'; END IF;
  INSERT INTO persist06_cloud_ops.assignments(id,load_id,reservation_id,jabas) VALUES(aid,l,rid,q);
 ELSE
  av:=(p->>'expected_assignment_version')::bigint; rv:=(p->>'expected_reservation_version')::bigint; why:=nullif(btrim(p->>'reason'),'');
  IF av IS NULL OR rv IS NULL OR why IS NULL OR length(why)>500 THEN RAISE EXCEPTION 'P06_BAD_REQUEST'; END IF;
  SELECT * INTO ass FROM persist06_cloud_ops.assignments WHERE id=aid FOR UPDATE;
  IF NOT FOUND OR ass.load_id<>l OR ass.state<>'ACTIVE' OR ass.version<>av THEN RAISE EXCEPTION 'P06_ASSIGNMENT_CONFLICT'; END IF;
  SELECT * INTO res FROM persist06_cloud_inventory.inventory_reservations WHERE id=ass.reservation_id FOR UPDATE;
  IF NOT FOUND OR res.status<>'RESERVED' OR res.version<>rv THEN RAISE EXCEPTION 'P06_RESERVATION_LOCKED'; END IF;
  rid:=ass.reservation_id;
  IF op='CANCEL' THEN
   SELECT persist06_cloud_inventory.private_inventory_command(a,'UNDO',jsonb_build_object('reservation_id',rid,'expected_version',rv,'reason',why),k) INTO inner_result;
   IF inner_result->>'ok' IS DISTINCT FROM 'true' OR inner_result->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06_ENGINE_RESULT'; END IF;
   UPDATE persist06_cloud_ops.assignments SET state='CANCELLED',version=version+1 WHERE id=aid;
  ELSE
   tv:=(p->>'expected_target_version')::bigint; tc:=p->>'target_capacity_revision';
   SELECT * INTO dst FROM persist06_cloud_ops.loads WHERE id=target;
   IF NOT FOUND OR tv IS NULL OR tc IS NULL OR dst.state<>'PLANNING' OR dst.version<>tv OR dst.capacity_revision<>tc THEN RAISE EXCEPTION 'P06_TARGET_CONFLICT'; END IF;
   SELECT coalesce(sum(jabas),0) INTO used FROM persist06_cloud_ops.assignments WHERE load_id=target AND state='ACTIVE';
   IF used+ass.jabas>dst.capacity_jabas THEN RAISE EXCEPTION 'P06_CAPACITY'; END IF;
   UPDATE persist06_cloud_ops.assignments SET load_id=target,version=version+1 WHERE id=aid;
   UPDATE persist06_cloud_ops.loads SET version=version+1 WHERE id=target;
  END IF;
 END IF;
 UPDATE persist06_cloud_ops.loads SET version=version+1 WHERE id=l;
 result:=jsonb_build_object('ok',true,'request_key',k,'operation',op,'assignment_id',aid,'reservation_id',rid,'replayed',false);
 INSERT INTO persist06_cloud_ops.receipts(request_key,actor,operation,load_id,target_load_id,fingerprint,result) VALUES(k,a,op,l,target,h,result);
 INSERT INTO persist06_cloud_ops.audit(request_key,assignment_id,reason) VALUES(k,aid,why);
 RETURN result;
END $$;

CREATE FUNCTION persist06_cloud_ops.reception_command(a uuid,op text,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE l uuid; tid uuid; wid uuid; eid uuid; cid uuid; container uuid; bid uuid; business uuid; v bigint; bv bigint; crates bigint; birds bigint; kg numeric; density numeric; captured timestamptz; why text; h text; product text; result jsonb; inner_result jsonb;
 lot persist06_cloud_ops.reception_lots%ROWTYPE; ticket persist06_cloud_ops.reception_tickets%ROWTYPE; weighing persist06_cloud_ops.reception_weighings%ROWTYPE; prior persist06_cloud_ops.reception_receipts%ROWTYPE; bucket persist06_cloud_inventory.inventory_buckets%ROWTYPE;
BEGIN
 IF a IS NULL OR k IS NULL OR op IS NULL OR op NOT IN ('CORRECT','RECORD','CLOSE','RECEIVE') OR p IS NULL OR jsonb_typeof(p)<>'object' OR octet_length(p::text)>65536 THEN RAISE EXCEPTION 'P06R_BAD_REQUEST'; END IF;
 l:=(p->>'lot_id')::uuid;
 IF l IS NULL THEN RAISE EXCEPTION 'P06R_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6332);
 IF NOT persist06_cloud_ops.reception_allowed(a,l,op) THEN RAISE EXCEPTION 'P06R_FORBIDDEN'; END IF;
 h:=encode(extensions.digest(convert_to(a::text||':'||op||':'||p::text,'UTF8'),'sha256'),'hex');
 SELECT * INTO prior FROM persist06_cloud_ops.reception_receipts WHERE request_key=k;
 IF FOUND THEN
  IF prior.actor<>a OR prior.fingerprint<>h THEN RAISE EXCEPTION 'P06R_KEY_CONFLICT'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF EXISTS(SELECT 1 FROM persist06_cloud_ops.receipts WHERE request_key=k) OR EXISTS(SELECT 1 FROM persist06_cloud_inventory.inventory_operation_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06R_KEY_CONFLICT'; END IF;
 IF to_regclass('persist06_cloud_ops.route_events') IS NOT NULL THEN
  IF EXISTS(SELECT 1 FROM persist06_cloud_ops.route_events WHERE request_key=k) THEN RAISE EXCEPTION 'P06R_KEY_CONFLICT'; END IF;
 END IF;
 SELECT * INTO lot FROM persist06_cloud_ops.reception_lots WHERE id=l FOR UPDATE;
 IF NOT FOUND OR (p->>'purchase_order_id')::uuid IS DISTINCT FROM lot.purchase_order_id OR (p->>'purchase_order_item_id')::uuid IS DISTINCT FROM lot.purchase_order_item_id OR p->>'source_revision' IS DISTINCT FROM lot.source_revision THEN RAISE EXCEPTION 'P06R_SOURCE_CONFLICT'; END IF;
 IF op='CORRECT' THEN
  v:=(p->>'expected_version')::bigint; product:=p->>'product_ref'; why:=nullif(btrim(p->>'reason'),''); crates:=(p->>'crates')::bigint; density:=(p->>'density')::numeric;
  IF v IS DISTINCT FROM lot.version OR why IS NULL OR length(why)>500 OR product IS NULL OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_products WHERE product_ref=product) OR p->>'dimension' IS NULL OR p->>'dimension' NOT IN ('Macho','Hembra','No aplica') OR (crates IS NOT NULL AND (lot.native_unit<>'JABAS' OR crates<0)) OR (density IS NOT NULL AND (density<=0 OR density>100000)) THEN RAISE EXCEPTION 'P06R_CORRECTION_INVALID'; END IF;
  -- Overlay only; never change T1 or the original product identity of this lot.
  INSERT INTO persist06_cloud_ops.reception_corrections VALUES(k,l,v,product,p->>'dimension',crates,density,why);
  UPDATE persist06_cloud_ops.reception_lots SET version=version+1 WHERE id=l;
  business:=k;
 ELSE
  tid:=(p->>'ticket_id')::uuid; v:=(p->>'expected_ticket_version')::bigint;
  SELECT * INTO ticket FROM persist06_cloud_ops.reception_tickets WHERE id=tid FOR UPDATE;
  IF NOT FOUND OR ticket.lot_id<>l OR v IS DISTINCT FROM ticket.version OR ticket.day_closed THEN RAISE EXCEPTION 'P06R_TICKET_CONFLICT'; END IF;
  IF NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_contexts c WHERE c.lot_id=l AND c.ticket_id=tid) THEN RAISE EXCEPTION 'P06_CLOUD_RECEPTION_CONTEXT'; END IF;
  IF op='RECORD' THEN
   wid:=(p->>'weighing_id')::uuid; cid:=(p->>'capture_id')::uuid; eid:=(p->>'evidence_id')::uuid; container:=(p->>'container_id')::uuid; kg:=(p->>'net_weight_kg')::numeric; birds:=(p->>'actual_birds')::bigint; crates:=(p->>'crates')::bigint; captured:=(p->>'captured_at')::timestamptz;
   IF ticket.status<>'OPEN' OR wid IS NULL OR cid IS NULL OR eid IS NULL OR container IS NULL OR kg IS NULL OR kg<=0 OR kg>1000000 OR scale(kg)>3 OR birds IS NULL OR birds NOT BETWEEN 0 AND 100000 OR crates IS NULL OR crates NOT BETWEEN 1 AND 100000 OR captured IS NULL OR NOT isfinite(captured) OR p->>'weighing_mode' IS DISTINCT FROM 'CRATED' OR p->>'product_ref' IS DISTINCT FROM lot.product_ref OR p->>'source_weighing_id' IS NOT NULL OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_evidence e WHERE e.id=eid AND e.ticket_id=tid AND e.fixture_only) THEN RAISE EXCEPTION 'P06R_CAPTURE_INVALID'; END IF;
   IF NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_contexts c WHERE c.lot_id=l AND c.ticket_id=tid AND c.container_id=container) THEN RAISE EXCEPTION 'P06_CLOUD_RECEPTION_CONTEXT'; END IF;
   INSERT INTO persist06_cloud_ops.reception_weighings(id,ticket_id,capture_id,evidence_id,container_id,net_weight_kg,actual_birds,crates,captured_at,recorded_by) VALUES(wid,tid,cid,eid,container,kg,birds,crates,captured,a);
   business:=wid;
  ELSIF op='CLOSE' THEN
   IF ticket.status<>'OPEN' OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_weighings WHERE ticket_id=tid) THEN RAISE EXCEPTION 'P06R_CLOSE_BLOCKED'; END IF;
   UPDATE persist06_cloud_ops.reception_tickets SET status='CLOSED' WHERE id=tid;
   business:=tid;
  ELSE
   wid:=(p->>'weighing_id')::uuid; bid:=(p->>'bucket_id')::uuid; bv:=(p->>'expected_bucket_version')::bigint;
   SELECT * INTO weighing FROM persist06_cloud_ops.reception_weighings WHERE id=wid;
   IF NOT FOUND OR weighing.ticket_id<>tid OR ticket.status<>'CLOSED' OR lot.native_unit<>'JABAS' OR EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_intakes WHERE weighing_id=wid) THEN RAISE EXCEPTION 'P06R_INTAKE_BLOCKED'; END IF;
   SELECT * INTO bucket FROM persist06_cloud_inventory.inventory_buckets WHERE id=bid FOR UPDATE;
   IF NOT FOUND OR bv IS DISTINCT FROM bucket.version OR bucket.scope_id<>'SYNTHETIC_QA' OR bucket.zone<>'TEMPORAL' OR bucket.unit<>'JABAS' OR bucket.lot_ref<>l::text OR bucket.product_ref<>lot.product_ref THEN RAISE EXCEPTION 'P06R_BUCKET_CONFLICT'; END IF;
   IF NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_contexts c WHERE c.lot_id=l AND c.ticket_id=tid AND c.bucket_id=bid AND c.container_id=weighing.container_id AND c.arrival_ref=p->>'arrival_ref') THEN RAISE EXCEPTION 'P06_CLOUD_RECEPTION_CONTEXT'; END IF;
   -- Only an already established INT04 arrival. Quantity comes from the persisted weighing.
   SELECT persist06_cloud_inventory.private_inventory_command(a,'RECEIVE',jsonb_build_object('arrival_ref',p->>'arrival_ref','business_key','P06R:'||wid::text,'bucket_id',bid,'quantity',weighing.crates,'expected_version',bv),k) INTO inner_result;
   IF inner_result->>'ok' IS DISTINCT FROM 'true' OR inner_result->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06R_ENGINE_RESULT'; END IF;
   INSERT INTO persist06_cloud_ops.reception_intakes VALUES(wid,bid,k,weighing.crates);
   business:=wid;
  END IF;
  UPDATE persist06_cloud_ops.reception_tickets SET version=version+1 WHERE id=tid;
 END IF;
 result:=jsonb_build_object('ok',true,'request_key',k,'operation',op,'lot_id',l,'business_id',business,'replayed',false);
 INSERT INTO persist06_cloud_ops.reception_receipts(request_key,actor,lot_id,operation,fingerprint,result) VALUES(k,a,l,op,h,result);
 INSERT INTO persist06_cloud_ops.reception_audit(request_key,business_id,reason) VALUES(k,business,why);
 RETURN result;
END $$;

CREATE FUNCTION persist06_cloud_ops.route_command(a uuid,op text,p jsonb,k uuid) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE r uuid; sid uuid; lid uuid; ev uuid; delivery uuid; recipient uuid; hk uuid; dest uuid; v bigint; lv bigint; q bigint:=0; loaded bigint; available numeric; n numeric; why text; h text; outcome text; observed timestamptz; src text; expected_stop uuid; seq bigint; ret_id uuid; inner_key uuid; x jsonb; result jsonb;
 run persist06_cloud_ops.route_runs%ROWTYPE; stop persist06_cloud_ops.route_stops%ROWTYPE; line persist06_cloud_ops.route_lines%ROWTYPE; prior persist06_cloud_ops.route_events%ROWTYPE; delivered persist06_cloud_ops.route_events%ROWTYPE; hold persist06_cloud_ops.route_handoffs%ROWTYPE; rec persist06_cloud_ops.route_recipients%ROWTYPE; bucket persist06_cloud_inventory.inventory_buckets%ROWTYPE; demand persist06_cloud_inventory.inventory_demands%ROWTYPE; target persist06_cloud_inventory.inventory_demands%ROWTYPE;
BEGIN
 IF a IS NULL OR k IS NULL OR op IS NULL OR op NOT IN ('ARRIVE','DELIVER','RETURN','RELOCATE','HANDOFF','ACCEPT') OR p IS NULL OR jsonb_typeof(p)<>'object' OR octet_length(p::text)>65536 THEN RAISE EXCEPTION 'P06D_BAD_REQUEST'; END IF;
 r:=(p->>'route_id')::uuid; sid:=(p->>'stop_id')::uuid; v:=(p->>'expected_route_version')::bigint; why:=nullif(btrim(p->>'reason'),'');
 IF r IS NULL OR sid IS NULL OR v IS NULL OR length(why)>500 THEN RAISE EXCEPTION 'P06D_BAD_REQUEST'; END IF;
 PERFORM pg_advisory_xact_lock(260625,6332);
 IF NOT persist06_cloud_ops.route_allowed(a,r,op) THEN RAISE EXCEPTION 'P06D_FORBIDDEN'; END IF;
 h:=encode(extensions.digest(convert_to(a::text||':'||op||':'||p::text,'UTF8'),'sha256'),'hex');
 SELECT * INTO prior FROM persist06_cloud_ops.route_events WHERE request_key=k;
 IF FOUND THEN
  IF prior.actor<>a OR prior.fingerprint<>h THEN RAISE EXCEPTION 'P06D_KEY_CONFLICT'; END IF;
  RETURN prior.result||jsonb_build_object('replayed',true);
 END IF;
 IF EXISTS(SELECT 1 FROM persist06_cloud_ops.receipts WHERE request_key=k) OR EXISTS(SELECT 1 FROM persist06_cloud_ops.reception_receipts WHERE request_key=k) OR EXISTS(SELECT 1 FROM persist06_cloud_inventory.inventory_operation_receipts WHERE request_key=k) THEN RAISE EXCEPTION 'P06D_KEY_CONFLICT'; END IF;
 SELECT * INTO run FROM persist06_cloud_ops.route_runs WHERE id=r FOR UPDATE;
 IF NOT FOUND OR run.version<>v OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.loads WHERE id=run.load_id AND state='LOCKED') THEN RAISE EXCEPTION 'P06D_ROUTE_CONFLICT'; END IF;
 SELECT * INTO stop FROM persist06_cloud_ops.route_stops WHERE id=sid AND route_id=r FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'P06D_STOP_CONFLICT'; END IF;
 IF op='ARRIVE' THEN
  observed:=(p->>'observed_at')::timestamptz; src:=p->>'source';
  SELECT id INTO expected_stop FROM persist06_cloud_ops.route_stops WHERE route_id=r AND actual_sequence IS NULL ORDER BY planned_sequence LIMIT 1;
  IF stop.actual_sequence IS NOT NULL OR observed IS NULL OR NOT isfinite(observed) OR src IS NULL OR src NOT IN ('AUTO','MANUAL') OR ((src='MANUAL' OR expected_stop IS DISTINCT FROM sid) AND why IS NULL) THEN RAISE EXCEPTION 'P06D_ARRIVAL_INVALID'; END IF;
  SELECT coalesce(max(actual_sequence),0)+1 INTO seq FROM persist06_cloud_ops.route_stops WHERE route_id=r;
  UPDATE persist06_cloud_ops.route_stops SET actual_sequence=seq,observed_at=observed,arrival_source=src WHERE id=sid;
 ELSE
  lid:=(p->>'line_id')::uuid; lv:=(p->>'expected_line_version')::bigint;
  SELECT * INTO line FROM persist06_cloud_ops.route_lines WHERE id=lid AND stop_id=sid FOR UPDATE;
  IF NOT FOUND OR lv IS DISTINCT FROM line.version OR stop.actual_sequence IS NULL OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.assignments aa JOIN persist06_cloud_inventory.inventory_reservations rr ON rr.id=aa.reservation_id WHERE aa.id=line.assignment_id AND aa.load_id=run.load_id AND aa.reservation_id=line.reservation_id AND aa.state='ACTIVE' AND rr.status='DEPARTED') THEN RAISE EXCEPTION 'P06D_LINE_CONFLICT'; END IF;
  SELECT quantity INTO loaded FROM persist06_cloud_inventory.inventory_reservation_lines WHERE reservation_id=line.reservation_id AND demand_id=line.demand_id AND bucket_id=line.bucket_id;
  SELECT * INTO bucket FROM persist06_cloud_inventory.inventory_buckets WHERE id=line.bucket_id;
  SELECT * INTO demand FROM persist06_cloud_inventory.inventory_demands WHERE id=line.demand_id;
  IF loaded IS NULL OR bucket.scope_id<>'SYNTHETIC_QA' OR bucket.unit<>'JABAS' OR demand.external_order_id<>stop.order_ref THEN RAISE EXCEPTION 'P06D_LINE_CONFLICT'; END IF;
  SELECT loaded+coalesce(sum(CASE WHEN operation='RETURN' THEN quantity WHEN operation IN ('DELIVER','RELOCATE','HANDOFF') THEN -quantity ELSE 0 END),0) INTO available FROM persist06_cloud_ops.route_events WHERE line_id=lid;
  IF available<0 THEN RAISE EXCEPTION 'P06D_BALANCE'; END IF;
  IF op='ACCEPT' THEN
   hk:=(p->>'handoff_id')::uuid; dest:=(p->>'destination_bucket_id')::uuid;
   SELECT * INTO hold FROM persist06_cloud_ops.route_handoffs WHERE id=hk AND line_id=lid FOR UPDATE;
   IF NOT FOUND OR hold.accepted_key IS NOT NULL OR dest IS NULL OR (p->>'expected_destination_version') IS NULL OR why IS NULL THEN RAISE EXCEPTION 'P06D_HANDOFF_INVALID'; END IF;
   IF NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_return_targets rt WHERE rt.line_id=lid AND rt.destination_bucket_id=dest) THEN RAISE EXCEPTION 'P06_CLOUD_RETURN_TARGET'; END IF;
   -- Trusted manager accepts actual return; both INT04 calls share this transaction.
   ret_id:=gen_random_uuid(); inner_key:=gen_random_uuid();
   x:=persist06_cloud_inventory.private_inventory_command(a,'RETURN_REQUEST',jsonb_build_object('return_id',ret_id,'reservation_id',line.reservation_id,'demand_id',line.demand_id,'source_bucket_id',line.bucket_id,'destination_bucket_id',dest,'quantity',hold.quantity,'reason',why),inner_key);
   IF x->>'ok' IS DISTINCT FROM 'true' OR x->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06D_ENGINE'; END IF;
   x:=persist06_cloud_inventory.private_inventory_command(a,'RETURN_ACCEPT',jsonb_build_object('return_id',ret_id,'expected_destination_version',(p->>'expected_destination_version')::bigint),k);
   IF x->>'ok' IS DISTINCT FROM 'true' OR x->>'replayed' IS DISTINCT FROM 'false' THEN RAISE EXCEPTION 'P06D_ENGINE'; END IF;
   q:=hold.quantity;
  ELSE
   q:=(p->>'quantity')::bigint;
   IF q IS NULL OR q<0 OR q>100000 OR p->>'unit' IS DISTINCT FROM bucket.unit THEN RAISE EXCEPTION 'P06D_QUANTITY'; END IF;
   IF op='DELIVER' THEN
    outcome:=p->>'outcome'; ev:=(p->>'evidence_id')::uuid;
    IF EXISTS(SELECT 1 FROM persist06_cloud_ops.route_events WHERE line_id=lid AND operation='DELIVER') OR outcome IS NULL OR outcome NOT IN ('ENTREGADO','PARCIAL','RECHAZADO') OR q>available OR (outcome='ENTREGADO' AND (q=0 OR q<>available)) OR (outcome='PARCIAL' AND (q=0 OR q>=available)) OR (outcome='RECHAZADO' AND q<>0) THEN RAISE EXCEPTION 'P06D_DELIVERY_INVALID'; END IF;
    IF (outcome<>'ENTREGADO' AND (why IS NULL OR ev IS NULL)) OR (ev IS NOT NULL AND NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_evidence WHERE id=ev AND route_id=r AND purpose='DELIVERY' AND fixture_only)) THEN RAISE EXCEPTION 'P06D_EVIDENCE'; END IF;
   ELSIF op='RETURN' THEN
    delivery:=(p->>'delivery_key')::uuid; ev:=(p->>'evidence_id')::uuid;
    SELECT * INTO delivered FROM persist06_cloud_ops.route_events WHERE request_key=delivery AND operation='DELIVER' AND line_id=lid AND route_id=r;
    IF NOT FOUND OR q=0 OR q+(SELECT coalesce(sum(quantity),0) FROM persist06_cloud_ops.route_events WHERE operation='RETURN' AND delivery_key=delivery)>delivered.quantity THEN RAISE EXCEPTION 'P06D_RETURN_INVALID'; END IF;
    IF why IS NULL OR ev IS NULL OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_evidence WHERE id=ev AND route_id=r AND purpose='RETURN' AND fixture_only) THEN RAISE EXCEPTION 'P06D_EVIDENCE'; END IF;
   ELSIF op='RELOCATE' THEN
    recipient:=(p->>'recipient_id')::uuid;
    SELECT * INTO rec FROM persist06_cloud_ops.route_recipients WHERE id=recipient;
    IF NOT FOUND OR q=0 OR q>available OR why IS NULL OR p->>'source_revision' IS DISTINCT FROM rec.source_revision OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_stops s WHERE s.id=rec.stop_id AND s.route_id=r AND s.customer_ref<>stop.customer_ref AND s.actual_sequence IS NOT NULL) THEN RAISE EXCEPTION 'P06D_RELOCATION_INVALID'; END IF;
    SELECT * INTO target FROM persist06_cloud_inventory.inventory_demands WHERE id=rec.source_demand_id FOR UPDATE;
    IF NOT FOUND OR target.version IS DISTINCT FROM (p->>'expected_recipient_version')::bigint OR target.pending_qty<q OR (target.product_ref,target.variant_ref,target.size_ref,target.sex,target.condition_ref,target.unit) IS DISTINCT FROM (demand.product_ref,demand.variant_ref,demand.size_ref,demand.sex,demand.condition_ref,demand.unit) OR NOT EXISTS(SELECT 1 FROM persist06_cloud_ops.route_stops WHERE id=rec.stop_id AND order_ref=target.external_order_id) THEN RAISE EXCEPTION 'P06D_RELOCATION_INVALID'; END IF;
    UPDATE persist06_cloud_inventory.inventory_demands SET pending_qty=pending_qty-q,version=version+1 WHERE id=target.id;
   ELSE
    IF q=0 OR q>available OR why IS NULL THEN RAISE EXCEPTION 'P06D_HANDOFF_INVALID'; END IF;
   END IF;
  END IF;
  UPDATE persist06_cloud_ops.route_lines SET version=version+1 WHERE id=lid;
 END IF;
 UPDATE persist06_cloud_ops.route_runs SET version=version+1 WHERE id=r;
 result:=jsonb_build_object('ok',true,'request_key',k,'operation',op,'route_id',r,'line_id',lid,'replayed',false);
 INSERT INTO persist06_cloud_ops.route_events(request_key,route_id,stop_id,line_id,actor,operation,quantity,delivery_key,recipient_id,evidence_id,reason,outcome,fingerprint,result) VALUES(k,r,sid,lid,a,op,q,delivery,recipient,ev,why,outcome,h,result);
 IF op='HANDOFF' THEN INSERT INTO persist06_cloud_ops.route_handoffs(id,line_id,quantity) VALUES(k,lid,q);
 ELSIF op='ACCEPT' THEN UPDATE persist06_cloud_ops.route_handoffs SET accepted_key=k,inventory_return_id=ret_id WHERE id=hk; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION persist06_cloud_inventory.private_inventory_command(uuid,text,jsonb,uuid),
 persist06_cloud_ops.command(uuid,text,jsonb,uuid),
 persist06_cloud_ops.reception_command(uuid,text,jsonb,uuid),
 persist06_cloud_ops.route_command(uuid,text,jsonb,uuid) FROM PUBLIC,anon,authenticated,service_role,aveliza_p06_cloud_reader,aveliza_p06_cloud_ro;
GRANT EXECUTE ON FUNCTION persist06_cloud_inventory.private_inventory_command(uuid,text,jsonb,uuid),
 persist06_cloud_ops.command(uuid,text,jsonb,uuid),
 persist06_cloud_ops.reception_command(uuid,text,jsonb,uuid),
 persist06_cloud_ops.route_command(uuid,text,jsonb,uuid),
 persist06_cloud_inventory.private_manager(uuid),
 persist06_cloud_ops.allowed(uuid,uuid,text),
 persist06_cloud_ops.reception_allowed(uuid,uuid,text),
 persist06_cloud_ops.route_allowed(uuid,uuid,text),
 persist06_cloud_ops.receipt(uuid,uuid),
 persist06_cloud_ops.reception_receipt(uuid,uuid),
 persist06_cloud_ops.route_receipt(uuid,uuid) TO aveliza_p06_cloud_writer;
-- No DELETE, TRUNCATE, grant management, Auth or signing key access.
-- The writer is not granted to the existing reader/gateway; no external mutation entry point.
