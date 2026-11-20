-- DB02C serial acceptance. Disposable PostgreSQL 17 only; no real users.
DO $db02c_acceptance$
DECLARE
  driver uuid := '00000000-0000-4000-8000-000000000002';
  viewer uuid := '00000000-0000-4000-8000-000000000011';
  aux_qa uuid := '00000000-0000-4000-8000-000000000012';
  requester uuid := '00000000-0000-4000-8000-000000000013';
  disabled uuid := '00000000-0000-4000-8000-000000000014';
  orig uuid := '00000000-0000-4000-8000-000000000107';
  new_load uuid := '00000000-0000-4000-8000-000000000108';
  dest uuid := '00000000-0000-4000-8000-000000000209';
  product uuid := '00000000-0000-4000-8000-000000000003';
  original_movement uuid;
  replacement_movement uuid;
  req_id uuid;
  req_repeat uuid;
  departure_id uuid;
  qty numeric;
  movements_before bigint;
BEGIN
  -- Capability scoped to ACTOR and LOAD, not existing app_role label.
  IF t2_qa.mock_can(viewer,orig,'TRANSFER_RECORD')
    OR t2_qa.mock_can(aux_qa,orig,'TRANSFER_RECORD')
    OR t2_qa.mock_can(disabled,'00000000-0000-4000-8000-000000000102','DEPARTURE_APPROVE')
    OR t2_qa.mock_can(driver,'00000000-0000-4000-8000-000000000102','DEPARTURE_APPROVE') THEN
    RAISE EXCEPTION 'DB02C FAIL: mock capability escalation';
  END IF;
  IF NOT t2_qa.mock_can(driver,orig,'TRANSFER_RECORD')
    OR NOT t2_qa.mock_can(aux_qa,'00000000-0000-4000-8000-000000000102','DEPARTURE_APPROVE') THEN
    RAISE EXCEPTION 'DB02C FAIL: missing explicitly scoped permission';
  END IF;

  BEGIN
    PERFORM t2_qa.mock_authorized_transfer(
      '00000000-0000-4000-8000-000000000501',orig,dest,product,10,'JABAS',viewer);
    RAISE EXCEPTION 'DB02C FAIL: viewer transferred';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM t2_qa.mock_approve_departure(
      '00000000-0000-4000-8000-000000000101',
      '00000000-0000-4000-8000-000000000102',driver);
    RAISE EXCEPTION 'DB02C FAIL: driver approved departure';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;
  BEGIN
    PERFORM t2_qa.mock_approve_departure(
      '00000000-0000-4000-8000-000000000101',
      '00000000-0000-4000-8000-000000000102',disabled);
    RAISE EXCEPTION 'DB02C FAIL: inactive actor approved departure';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  -- DB02B fixture: C101 returned, all quantities transferred, physically
  -- certified empty. This next QA approval is a MOCK decision only.
  departure_id := t2_qa.mock_approve_departure(
    '00000000-0000-4000-8000-000000000101',
    '00000000-0000-4000-8000-000000000102',aux_qa);
  IF departure_id IS NULL OR departure_id IS DISTINCT FROM
    t2_qa.mock_approve_departure(
    '00000000-0000-4000-8000-000000000101',
    '00000000-0000-4000-8000-000000000102',aux_qa)
    OR (SELECT count(*) FROM t2.departure_approvals
      WHERE load_id='00000000-0000-4000-8000-000000000102') <> 1 THEN
    RAISE EXCEPTION 'DB02C FAIL: duplicate or missing simulated approval';
  END IF;

  original_movement := t2_qa.mock_authorized_transfer(
    '00000000-0000-4000-8000-000000000502',
    orig,dest,product,10,'JABAS',driver);
  IF (SELECT quantity FROM t2_qa.current_positions
    WHERE location_id='00000000-0000-4000-8000-000000000208'
      AND product_id=product) <> 0
    OR (SELECT quantity FROM t2_qa.current_positions
    WHERE location_id=dest AND product_id=product) <> 10 THEN
    RAISE EXCEPTION 'DB02C FAIL: setup transfer did not apply';
  END IF;

  BEGIN
    PERFORM t2_qa.mock_request_correction(
      '00000000-0000-4000-8000-000000000503',
      original_movement,viewer,'Error de captura QA');
    RAISE EXCEPTION 'DB02C FAIL: viewer requested correction';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  req_id := t2_qa.mock_request_correction(
    '00000000-0000-4000-8000-000000000504',
    original_movement,requester,'Corrección manual por error de cantidad');
  req_repeat := t2_qa.mock_request_correction(
    '00000000-0000-4000-8000-000000000504',
    original_movement,requester,'Corrección manual por error de cantidad');
  IF req_id <> req_repeat THEN
    RAISE EXCEPTION 'DB02C FAIL: duplicate correction request';
  END IF;
  BEGIN
    PERFORM t2_qa.mock_request_correction(
      '00000000-0000-4000-8000-000000000504',
      original_movement,requester,'Otra razón incompatible QA');
    RAISE EXCEPTION 'DB02C FAIL: request-key changed payload';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- Even with CORRECTION_APPROVE permission, requester cannot approve self.
  BEGIN
    PERFORM t2_qa.mock_approve_correction(req_id,requester);
    RAISE EXCEPTION 'DB02C FAIL: self-approval accepted';
  EXCEPTION WHEN insufficient_privilege THEN NULL;
  END;

  SELECT count(*) INTO movements_before FROM t2.movements;
  IF NOT t2_qa.mock_approve_correction(req_id,aux_qa) THEN
    RAISE EXCEPTION 'DB02C FAIL: correction was not applied';
  END IF;
  IF t2_qa.mock_approve_correction(req_id,aux_qa) THEN
    RAISE EXCEPTION 'DB02C FAIL: duplicate correction applied';
  END IF;
  IF (SELECT count(*) FROM t2.movements) <> movements_before THEN
    RAISE EXCEPTION 'DB02C FAIL: compensation created a fake physical movement';
  END IF;
  IF (SELECT count(*) FROM t2_qa.correction_applications) <> 1
    OR (SELECT count(*) FROM t2_qa.correction_requests
        WHERE id=req_id AND original_movement_id=original_movement) <> 1 THEN
    RAISE EXCEPTION 'DB02C FAIL: original movement or correction trace missing';
  END IF;
  IF (SELECT quantity FROM t2_qa.current_positions
      WHERE location_id='00000000-0000-4000-8000-000000000208'
        AND product_id=product) <> 10
    OR (SELECT quantity FROM t2_qa.current_positions
      WHERE location_id=dest AND product_id=product) <> 0 THEN
    RAISE EXCEPTION 'DB02C FAIL: not restored after compensation';
  END IF;
  IF EXISTS (SELECT 1 FROM t2_qa.reconciliation_differences_c()) THEN
    RAISE EXCEPTION 'DB02C FAIL: compensated positions do not reconcile';
  END IF;

  -- Original retained as history, replacement movement has own identity.
  replacement_movement := t2_qa.mock_authorized_transfer(
    '00000000-0000-4000-8000-000000000505',
    orig,dest,product,10,'JABAS',driver);
  IF replacement_movement=original_movement
    OR (SELECT count(*) FROM t2.movements
        WHERE id IN (original_movement,replacement_movement)) <> 2
    OR EXISTS(SELECT 1 FROM t2_qa.reconciliation_differences_c()) THEN
    RAISE EXCEPTION 'DB02C FAIL: corrected transfer replacement inconsistent';
  END IF;

  -- An already physically certified/approved load cannot be compensated.
  DECLARE
    old_movement uuid;
    cert_request uuid;
  BEGIN
    SELECT m.id INTO old_movement
    FROM t2.movements m JOIN t2.locations l ON l.id=m.source_location_id
    WHERE l.load_id='00000000-0000-4000-8000-000000000101'
      AND m.movement_kind='QA_REMAINDER'
    ORDER BY m.recorded_at,m.id LIMIT 1;
    cert_request := t2_qa.mock_request_correction(
      '00000000-0000-4000-8000-000000000506',
      old_movement,requester,'Intento de corrección tras salida autorizada');
    BEGIN
      PERFORM t2_qa.mock_approve_correction(cert_request,aux_qa);
      RAISE EXCEPTION 'DB02C FAIL: correction after certification accepted';
    EXCEPTION WHEN raise_exception THEN
      IF position('blocked' in SQLERRM)=0 THEN RAISE; END IF;
    END;
  END;

  RAISE NOTICE 'DB02C QA PASS: scoped permissions, no role expansion, approval guard, idempotence, correction audit, compensation without fake movements';
END;
$db02c_acceptance$;
