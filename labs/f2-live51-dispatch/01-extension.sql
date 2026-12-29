-- Synthetic PG fixture only. Neither an installation candidate nor an auth boundary.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^f2_ledger_f31_qa([0-9]+)?$' OR current_setting('port') <> '58491' THEN
  RAISE EXCEPTION 'isolated F51 fixture required';
 END IF;
END $$;
CREATE SCHEMA f51_lab;
CREATE TABLE f51_lab.weighings (
 id uuid PRIMARY KEY, day date NOT NULL, program_id text NOT NULL,
 order_id text NOT NULL, truck_id text NOT NULL, quantity numeric NOT NULL CHECK(quantity>0)
);
CREATE TABLE f51_lab.receipts (
 request_id uuid PRIMARY KEY, operation text NOT NULL, payload jsonb NOT NULL, result jsonb NOT NULL
);

-- Share the F32 day lock for program writes, receipts and weighing observations.
-- References are synthetic; authorization and source scopes are NOT implemented.
CREATE FUNCTION f51_lab.save_program(p_request uuid,p_id text,p_day date,p_demand text,p_resource text,p_source text,p_expected integer,p_quantity numeric,p_assignments jsonb) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE payload jsonb; old f51_lab.receipts%ROWTYPE; rev integer; result jsonb;
BEGIN
 IF p_request IS NULL OR p_day IS NULL THEN RAISE EXCEPTION 'invalid request' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM f31_ledger.day_lock WHERE day=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unknown day' USING ERRCODE='42501'; END IF;
 payload:=jsonb_build_object('id',p_id,'day',p_day,'demand',p_demand,'resource',p_resource,'source',p_source,'expected',p_expected,'quantity',p_quantity,'assignments',p_assignments);
 SELECT * INTO old FROM f51_lab.receipts WHERE request_id=p_request;
 IF FOUND THEN
  IF old.operation<>'save' OR old.payload<>payload THEN RAISE EXCEPTION 'request conflict' USING ERRCODE='22023'; END IF;
  RETURN old.result || jsonb_build_object('replayed',true);
 END IF;
 -- A weighed assignment may not be edited, removed or moved by ordinary programming.
 IF EXISTS (
  SELECT 1 FROM f32_lab.assignments a
  WHERE a.program_id=p_id AND EXISTS (SELECT 1 FROM f51_lab.weighings w WHERE w.program_id=a.program_id AND w.day=p_day AND w.order_id=a.order_id AND w.truck_id=a.truck_id)
  AND NOT EXISTS (SELECT 1 FROM jsonb_array_elements(p_assignments) e WHERE e->>'order'=a.order_id AND e->>'truck'=a.truck_id AND (e->>'quantity')::numeric=a.quantity)
 ) THEN RAISE EXCEPTION 'weighed assignment protected' USING ERRCODE='55000'; END IF;
 rev:=f32_lab.save_program(p_id,p_day,p_demand,p_resource,p_source,p_expected,p_quantity,p_assignments);
 result:=jsonb_build_object('revision',rev,'replayed',false);
 INSERT INTO f51_lab.receipts VALUES(p_request,'save',payload,result);
 RETURN result;
END $$;

CREATE FUNCTION f51_lab.capture(p_request uuid,p_day date,p_program text,p_order text,p_truck text,p_quantity numeric) RETURNS jsonb LANGUAGE plpgsql SET search_path='' AS $$
DECLARE payload jsonb; old f51_lab.receipts%ROWTYPE; limit_qty numeric; already numeric; result jsonb;
BEGIN
 IF p_request IS NULL OR p_day IS NULL OR p_quantity IS NULL OR p_quantity<=0 THEN RAISE EXCEPTION 'invalid capture' USING ERRCODE='22023'; END IF;
 PERFORM 1 FROM f31_ledger.day_lock WHERE day=p_day FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'unknown day' USING ERRCODE='42501'; END IF;
 payload:=jsonb_build_object('day',p_day,'program',p_program,'order',p_order,'truck',p_truck,'quantity',p_quantity);
 SELECT * INTO old FROM f51_lab.receipts WHERE request_id=p_request;
 IF FOUND THEN
  IF old.operation<>'capture' OR old.payload<>payload THEN RAISE EXCEPTION 'request conflict' USING ERRCODE='22023'; END IF;
  RETURN old.result || jsonb_build_object('replayed',true);
 END IF;
 SELECT a.quantity INTO limit_qty FROM f32_lab.assignments a JOIN f31_ledger.program p ON p.id=a.program_id
 WHERE p.day=p_day AND a.program_id=p_program AND a.order_id=p_order AND a.truck_id=p_truck;
 IF NOT FOUND THEN RAISE EXCEPTION 'assignment missing' USING ERRCODE='42501'; END IF;
 SELECT COALESCE(sum(quantity),0) INTO already FROM f51_lab.weighings WHERE day=p_day AND program_id=p_program AND order_id=p_order AND truck_id=p_truck;
 IF already+p_quantity>limit_qty THEN RAISE EXCEPTION 'capture exceeds assignment' USING ERRCODE='22023'; END IF;
 INSERT INTO f51_lab.weighings VALUES(p_request,p_day,p_program,p_order,p_truck,p_quantity);
 result:=jsonb_build_object('capture_id',p_request,'replayed',false);
 INSERT INTO f51_lab.receipts VALUES(p_request,'capture',payload,result);
 RETURN result;
END $$;
-- Read-back fixture only; real implementation must enforce identity and scope.
CREATE FUNCTION f51_lab.read_program(p_day date,p_id text) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT h.snapshot FROM f31_ledger.program p JOIN f32_lab.program_history h ON h.program_id=p.id AND h.revision=p.revision
 WHERE p.day=p_day AND p.id=p_id
$$;
CREATE FUNCTION f51_lab.read_receipt(p_day date,p_request uuid) RETURNS jsonb LANGUAGE sql STABLE SET search_path='' AS $$
 SELECT result FROM f51_lab.receipts WHERE request_id=p_request AND payload->>'day'=p_day::text
$$;
COMMIT;
