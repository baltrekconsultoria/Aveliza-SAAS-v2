-- INT04 REVIEW-ONLY: transactional private inventory command, DISPOSABLE PG QA.
-- NOT a production migration or deployed Edge integration. Always security invoker.
-- Initially admin-only/deny-by-default; specific T2 operation permissions are OPEN.
-- The trusted future Edge caller MUST derive actor from validated JWT, not payload.
BEGIN;
CREATE FUNCTION t2.private_inventory_command(
  p_actor uuid, p_operation text, p_payload jsonb, p_request_key uuid
) RETURNS jsonb
LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path=''
AS $command$
DECLARE
  v_hash text;
  v_prior t2.inventory_operation_receipts%ROWTYPE;
  v_bucket t2.inventory_buckets%ROWTYPE;
  v_target t2.inventory_buckets%ROWTYPE;
  v_arr t2.inventory_arrivals%ROWTYPE;
  v_res t2.inventory_reservations%ROWTYPE;
  v_ret t2.inventory_returns%ROWTYPE;
  v_demand t2.inventory_demands%ROWTYPE;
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
  IF NOT t2.private_manager(p_actor) THEN
    RAISE EXCEPTION 'T2_INV_FORBIDDEN';
  END IF;
  PERFORM pg_advisory_xact_lock(262,2207);
  v_hash := encode(extensions.digest(convert_to(
     p_actor::text || ':' || p_operation || ':' || p_payload::text,'UTF8'
  ),'sha256'),'hex');

  SELECT * INTO v_prior FROM t2.inventory_operation_receipts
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
    SELECT * INTO v_bucket FROM t2.inventory_buckets WHERE id=v_bucket_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_bucket.lot_ref<>(p_payload->>'lot_ref') THEN RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    INSERT INTO t2.inventory_arrivals(arrival_ref,bucket_id,lot_ref,created_by)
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
    IF EXISTS(SELECT 1 FROM t2.inventory_receipts WHERE business_key=v_business) THEN
      RAISE EXCEPTION 'T2_INV_DUPLICATE_BUSINESS_RECEIPT';
    END IF;
    SELECT * INTO v_arr FROM t2.inventory_arrivals WHERE arrival_ref=v_arrival;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    SELECT * INTO v_bucket FROM t2.inventory_buckets WHERE id=v_bucket_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_arr.bucket_id<>v_bucket_id OR v_arr.lot_ref<>v_bucket.lot_ref THEN
      RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    IF v_bucket.version<>v_expected THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
    UPDATE t2.inventory_buckets SET physical_qty=physical_qty+v_quantity,
      version=version+1 WHERE id=v_bucket_id;
    INSERT INTO t2.inventory_receipts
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
    PERFORM 1 FROM t2.inventory_buckets WHERE id IN (v_bucket_id,v_to_id) ORDER BY id FOR UPDATE;
    SELECT * INTO v_bucket FROM t2.inventory_buckets WHERE id=v_bucket_id;
    SELECT * INTO v_target FROM t2.inventory_buckets WHERE id=v_to_id;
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
    UPDATE t2.inventory_buckets SET physical_qty=physical_qty-v_quantity,
      version=version+1 WHERE id=v_bucket_id;
    UPDATE t2.inventory_buckets SET physical_qty=physical_qty+v_quantity,
      version=version+1 WHERE id=v_to_id;
    v_ref:=v_bucket_id::text||':'||v_to_id::text;

  ELSIF p_operation='RESERVE' THEN
    v_reservation_id:=(p_payload->>'reservation_id')::uuid;
    v_lines:=p_payload->'lines';
    IF v_reservation_id IS NULL OR v_lines IS NULL OR jsonb_typeof(v_lines)<>'array'
       OR jsonb_array_length(v_lines)=0 OR jsonb_array_length(v_lines)>100
    THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    IF EXISTS(SELECT 1 FROM t2.inventory_reservations WHERE id=v_reservation_id)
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

    PERFORM 1 FROM t2.inventory_demands WHERE id IN (
      SELECT x.demand_id FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid)
    ) ORDER BY id FOR UPDATE;
    PERFORM 1 FROM t2.inventory_buckets WHERE id IN (
      SELECT x.bucket_id FROM jsonb_to_recordset(v_lines) AS x(bucket_id uuid)
    ) ORDER BY id FOR UPDATE;

    FOR v_line IN SELECT * FROM jsonb_to_recordset(v_lines) AS x(
      demand_id uuid,bucket_id uuid,quantity bigint,
      expected_demand_version bigint,expected_bucket_version bigint)
    LOOP
      SELECT * INTO v_demand FROM t2.inventory_demands WHERE id=v_line.demand_id;
      SELECT * INTO v_bucket FROM t2.inventory_buckets WHERE id=v_line.bucket_id;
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
      IF (SELECT pending_qty FROM t2.inventory_demands WHERE id=v_agg.id)<v_agg.q THEN
        RAISE EXCEPTION 'T2_INV_INSUFFICIENT_DEMAND'; END IF;
    END LOOP;
    FOR v_agg IN
      SELECT x.bucket_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(bucket_id uuid,quantity bigint)
      GROUP BY x.bucket_id
    LOOP
      IF (SELECT physical_qty-reserved_qty FROM t2.inventory_buckets WHERE id=v_agg.id)<v_agg.q THEN
        RAISE EXCEPTION 'T2_INV_INSUFFICIENT_AVAILABLE'; END IF;
    END LOOP;
    INSERT INTO t2.inventory_reservations(id,created_by) VALUES(v_reservation_id,p_actor);
    FOR v_agg IN
      SELECT x.demand_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid,quantity bigint)
      GROUP BY x.demand_id
    LOOP
      UPDATE t2.inventory_demands SET pending_qty=pending_qty-v_agg.q,version=version+1
        WHERE id=v_agg.id;
    END LOOP;
    FOR v_agg IN
      SELECT x.bucket_id AS id,sum(x.quantity)::bigint AS q
      FROM jsonb_to_recordset(v_lines) AS x(bucket_id uuid,quantity bigint)
      GROUP BY x.bucket_id
    LOOP
      UPDATE t2.inventory_buckets SET reserved_qty=reserved_qty+v_agg.q,version=version+1
        WHERE id=v_agg.id;
    END LOOP;
    INSERT INTO t2.inventory_reservation_lines(reservation_id,demand_id,bucket_id,quantity)
      SELECT v_reservation_id,x.demand_id,x.bucket_id,x.quantity
      FROM jsonb_to_recordset(v_lines) AS x(demand_id uuid,bucket_id uuid,quantity bigint);
    v_ref:=v_reservation_id::text;

  ELSIF p_operation IN ('UNDO','AUTHORIZE','DEPART') THEN
    v_reservation_id:=(p_payload->>'reservation_id')::uuid;
    v_expected:=(p_payload->>'expected_version')::bigint;
    IF v_reservation_id IS NULL OR v_expected IS NULL THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    SELECT * INTO v_res FROM t2.inventory_reservations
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
         FROM t2.inventory_reservation_lines WHERE reservation_id=v_reservation_id
         GROUP BY demand_id
      LOOP
        UPDATE t2.inventory_demands SET pending_qty=pending_qty+v_agg.q,version=version+1
          WHERE id=v_agg.id;
      END LOOP;
      FOR v_agg IN SELECT bucket_id AS id,sum(quantity)::bigint AS q
         FROM t2.inventory_reservation_lines WHERE reservation_id=v_reservation_id
         GROUP BY bucket_id
      LOOP
        UPDATE t2.inventory_buckets SET reserved_qty=reserved_qty-v_agg.q,
          version=version+1 WHERE id=v_agg.id;
      END LOOP;
      UPDATE t2.inventory_reservations SET status='RELEASED',version=version+1 WHERE id=v_reservation_id;
    ELSIF p_operation='AUTHORIZE' THEN
      UPDATE t2.inventory_reservations SET status='AUTHORIZED',version=version+1 WHERE id=v_reservation_id;
    ELSE
      -- Uses the same reservation materialization: physical and reserved -qty.
      -- Demand was already decremented at RESERVE and is not decremented twice.
      FOR v_agg IN SELECT bucket_id AS id,sum(quantity)::bigint AS q
        FROM t2.inventory_reservation_lines WHERE reservation_id=v_reservation_id
        GROUP BY bucket_id
      LOOP
        UPDATE t2.inventory_buckets SET physical_qty=physical_qty-v_agg.q,
          reserved_qty=reserved_qty-v_agg.q,version=version+1
          WHERE id=v_agg.id AND reserved_qty>=v_agg.q AND physical_qty>=v_agg.q;
        IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_INSUFFICIENT_PHYSICAL'; END IF;
      END LOOP;
      UPDATE t2.inventory_reservations SET status='DEPARTED',version=version+1 WHERE id=v_reservation_id;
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
    SELECT * INTO v_res FROM t2.inventory_reservations WHERE id=v_reservation_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_res.status<>'DEPARTED' THEN RAISE EXCEPTION 'T2_INV_STATE'; END IF;
    SELECT * INTO v_bucket FROM t2.inventory_buckets WHERE id=v_bucket_id;
    SELECT * INTO v_target FROM t2.inventory_buckets WHERE id=v_to_id;
    SELECT * INTO v_demand FROM t2.inventory_demands WHERE id=v_demand_id;
    IF v_bucket.id IS NULL OR v_target.id IS NULL OR v_demand.id IS NULL
    THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF (v_bucket.scope_id,v_bucket.lot_ref,v_bucket.product_ref,v_bucket.variant_ref,
        v_bucket.size_ref,v_bucket.sex,v_bucket.condition_ref,v_bucket.unit)
       IS DISTINCT FROM
       (v_target.scope_id,v_target.lot_ref,v_target.product_ref,v_target.variant_ref,
        v_target.size_ref,v_target.sex,v_target.condition_ref,v_target.unit)
    THEN RAISE EXCEPTION 'T2_INV_IDENTITY'; END IF;
    SELECT quantity INTO v_expected FROM t2.inventory_reservation_lines
      WHERE reservation_id=v_reservation_id AND demand_id=v_demand_id
        AND bucket_id=v_bucket_id;
    IF v_expected IS NULL THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_quantity+(SELECT coalesce(sum(quantity),0) FROM t2.inventory_returns
       WHERE reservation_id=v_reservation_id AND demand_id=v_demand_id
         AND source_bucket_id=v_bucket_id)>v_expected
    THEN RAISE EXCEPTION 'T2_INV_RETURN_EXCEEDS_DEPARTED'; END IF;
    INSERT INTO t2.inventory_returns
      (id,reservation_id,demand_id,source_bucket_id,destination_bucket_id,
       quantity,status,reason,requested_by)
    VALUES(v_return_id,v_reservation_id,v_demand_id,v_bucket_id,v_to_id,
           v_quantity,'REQUESTED',v_reason,p_actor);
    v_ref:=v_return_id::text;

  ELSIF p_operation='RETURN_ACCEPT' THEN
    v_return_id:=(p_payload->>'return_id')::uuid;
    v_expected:=(p_payload->>'expected_destination_version')::bigint;
    IF v_return_id IS NULL OR v_expected IS NULL THEN RAISE EXCEPTION 'T2_INV_BAD_REQUEST'; END IF;
    SELECT * INTO v_ret FROM t2.inventory_returns WHERE id=v_return_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_ret.status<>'REQUESTED' THEN RAISE EXCEPTION 'T2_INV_STATE'; END IF;
    SELECT * INTO v_target FROM t2.inventory_buckets WHERE id=v_ret.destination_bucket_id FOR UPDATE;
    IF NOT FOUND THEN RAISE EXCEPTION 'T2_INV_NOT_FOUND'; END IF;
    IF v_target.zone<>'TEMPORAL' THEN RAISE EXCEPTION 'T2_INV_RETURN_STOCK_UNAPPROVED'; END IF;
    IF v_target.version<>v_expected THEN RAISE EXCEPTION 'T2_INV_VERSION_CONFLICT'; END IF;
    UPDATE t2.inventory_buckets SET physical_qty=physical_qty+v_ret.quantity,version=version+1
      WHERE id=v_ret.destination_bucket_id;
    UPDATE t2.inventory_returns SET status='ACCEPTED',accepted_at=now() WHERE id=v_return_id;
    v_ref:=v_return_id::text;
  END IF;

  v_result:=jsonb_build_object('ok',true,'operation',p_operation,'business_ref',v_ref,'replayed',false);
  INSERT INTO t2.inventory_operation_receipts
    (request_key,operation_type,payload_sha256,actor_profile_id,result_json)
  VALUES(p_request_key,p_operation,v_hash,p_actor,v_result);
  INSERT INTO t2.inventory_audit_events
    (request_key,event_type,actor_profile_id,business_ref,reason)
  VALUES(p_request_key,p_operation,p_actor,v_ref,v_reason);
  RETURN v_result;
END;
$command$;

-- PostgreSQL defaults EXECUTE on new functions to PUBLIC. Remove it explicitly.
REVOKE ALL ON FUNCTION t2.private_inventory_command(uuid,text,jsonb,uuid)
  FROM PUBLIC,anon,authenticated,service_role;
COMMIT;
