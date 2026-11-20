-- DB02B serial QA acceptance tests; disposable PostgreSQL only.
DO $serial_qa$
DECLARE
  p uuid := '00000000-0000-4000-8000-000000000003';
  q uuid := '00000000-0000-4000-8000-000000000004';
  src uuid := '00000000-0000-4000-8000-000000000101';
  dst uuid := '00000000-0000-4000-8000-000000000202';
  fixed uuid := '00000000-0000-4000-8000-000000000203';
  actor uuid := '00000000-0000-4000-8000-000000000002';
  request1 uuid := '00000000-0000-4000-8000-000000000301';
  request2 uuid := '00000000-0000-4000-8000-000000000302';
  move1 uuid;
  replay uuid;
BEGIN
  IF t2_qa.second_departure_evidence_ready(src,'00000000-0000-4000-8000-000000000102') THEN
    RAISE EXCEPTION 'QA FAIL: departure eligible before transfer';
  END IF;

  -- A negative amount is rejected, no movement and no request persisted.
  BEGIN
    PERFORM t2_qa.transfer_remainder(
      '00000000-0000-4000-8000-000000000399',src,dst,p,-1,'JABAS',actor);
    RAISE EXCEPTION 'QA FAIL: accepted negative quantity';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- Insufficient source balance rolls back the request and ALL postings.
  BEGIN
    PERFORM t2_qa.transfer_remainder(
      '00000000-0000-4000-8000-000000000398',src,dst,p,21,'JABAS',actor);
    RAISE EXCEPTION 'QA FAIL: accepted overdraft';
  EXCEPTION WHEN raise_exception THEN
    IF position('insufficient' in SQLERRM) = 0 THEN RAISE; END IF;
  END;
  IF EXISTS (SELECT 1 FROM t2.operation_requests
      WHERE request_key='00000000-0000-4000-8000-000000000398') THEN
    RAISE EXCEPTION 'QA FAIL: overdraft wrote idempotency request';
  END IF;

  move1 := t2_qa.transfer_remainder(request1,src,dst,p,20,'JABAS',actor);
  replay := t2_qa.transfer_remainder(request1,src,dst,p,20,'JABAS',actor);
  IF move1 IS DISTINCT FROM replay THEN
    RAISE EXCEPTION 'QA FAIL: replay returned a second movement';
  END IF;
  IF (SELECT count(*) FROM t2.movements) <> 1 THEN
    RAISE EXCEPTION 'QA FAIL: replay duplicated movement';
  END IF;

  -- Same key, changed payload must reject even if old request succeeded.
  BEGIN
    PERFORM t2_qa.transfer_remainder(request1,src,dst,p,19,'JABAS',actor);
    RAISE EXCEPTION 'QA FAIL: accepted key reuse with changed payload';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- Remaining Q is eligible to move only to the SAME destination.
  BEGIN
    PERFORM t2_qa.transfer_remainder(
      '00000000-0000-4000-8000-000000000397',src,fixed,q,5,'JABAS',actor);
    RAISE EXCEPTION 'QA FAIL: split remainder between Fijo and C002';
  EXCEPTION WHEN raise_exception THEN
    IF position('another destination' in SQLERRM) = 0 THEN RAISE; END IF;
  END;

  IF (SELECT quantity FROM t2_qa.current_positions
      WHERE location_id='00000000-0000-4000-8000-000000000201' AND product_id=q)
      <> 5 THEN
    RAISE EXCEPTION 'QA FAIL: wrong balance after rejected split';
  END IF;

  PERFORM t2_qa.transfer_remainder(request2,src,dst,q,5,'JABAS',actor);
  IF EXISTS (SELECT 1 FROM t2_qa.reconciliation_differences()) THEN
    RAISE EXCEPTION 'QA FAIL: postings do not reconcile to balances';
  END IF;
  IF (SELECT quantity FROM t2_qa.current_positions
      WHERE location_id='00000000-0000-4000-8000-000000000201' AND product_id=p) <> 0
    OR (SELECT quantity FROM t2_qa.current_positions
      WHERE location_id='00000000-0000-4000-8000-000000000201' AND product_id=q) <> 0 THEN
    RAISE EXCEPTION 'QA FAIL: source not fully empty';
  END IF;

  -- No client physical certification -> not yet eligible.
  IF t2_qa.second_departure_evidence_ready(src,'00000000-0000-4000-8000-000000000102') THEN
    RAISE EXCEPTION 'QA FAIL: eligible without physical certification';
  END IF;
  INSERT INTO t2.empty_certifications(load_id,certifier_label,certified_at)
  VALUES(src,'Cliente QA simulado',now());

  IF NOT t2_qa.second_departure_evidence_ready(src,'00000000-0000-4000-8000-000000000102') THEN
    RAISE EXCEPTION 'QA FAIL: fully transferred and certified load not eligible';
  END IF;

  -- Introduce a deliberate QA-only corruption: reconciler must detect it.
  UPDATE t2_qa.current_positions SET quantity=19
  WHERE location_id=dst AND product_id=p;
  IF NOT EXISTS (SELECT 1 FROM t2_qa.reconciliation_differences()) THEN
    RAISE EXCEPTION 'QA FAIL: reconciliation missed corrupted balance';
  END IF;
  IF t2_qa.second_departure_evidence_ready(src,'00000000-0000-4000-8000-000000000102') THEN
    RAISE EXCEPTION 'QA FAIL: eligible despite reconciliation mismatch';
  END IF;
  UPDATE t2_qa.current_positions SET quantity=20
  WHERE location_id=dst AND product_id=p;
  IF EXISTS (SELECT 1 FROM t2_qa.reconciliation_differences()) THEN
    RAISE EXCEPTION 'QA FAIL: failed to restore reconciliation';
  END IF;

  -- A CONTROL observation must neither add movement nor affect stock.
  INSERT INTO t2.control_checks(compared_movement_id,observed_kg,observed_at)
    VALUES(move1,39,now());
  IF (SELECT count(*) FROM t2.movements) <> 2
     OR EXISTS(SELECT 1 FROM t2_qa.reconciliation_differences()) THEN
    RAISE EXCEPTION 'QA FAIL: CONTROL contaminated operational stock';
  END IF;

  -- A post-certification transfer is blocked, even with different request ID.
  BEGIN
    PERFORM t2_qa.transfer_remainder(
      '00000000-0000-4000-8000-000000000396',src,dst,p,1,'JABAS',actor);
    RAISE EXCEPTION 'QA FAIL: post-certification transfer accepted';
  EXCEPTION WHEN raise_exception THEN
    IF position('certified empty' in SQLERRM) = 0 THEN RAISE; END IF;
  END;

  RAISE NOTICE 'DB02B serial QA PASS: rollback, replay, hash mismatch, destination, reconciliation, certification, CONTROL';
END;
$serial_qa$;
