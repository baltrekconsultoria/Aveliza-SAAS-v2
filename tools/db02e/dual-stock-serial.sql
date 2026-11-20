-- DB02E: disposable PostgreSQL 17 only, no customer database.
DO $dual_serial$
DECLARE
  src uuid := '00000000-0000-4000-8000-000000000601';
  dst uuid := '00000000-0000-4000-8000-000000000702';
  alternative uuid := '00000000-0000-4000-8000-000000000707';
  p uuid := '00000000-0000-4000-8000-000000000003';
  q uuid := '00000000-0000-4000-8000-000000000004';
  actor uuid := '00000000-0000-4000-8000-000000000002';
  m1 uuid;
  m2 uuid;
BEGIN
  IF t2_qa.dual_origin_empty(src) THEN
    RAISE EXCEPTION 'QA FAIL: origin eligible before physical certification';
  END IF;

  -- 10 crates exist, 180 birds exist: asking for 181 birds fails
  -- without consuming the 10 valid crates.
  BEGIN
    PERFORM t2_qa.dual_transfer(
      '00000000-0000-4000-8000-000000000801',src,dst,p,
      'QA_COND_A','QA_ORIGIN_A',10,181,actor);
    RAISE EXCEPTION 'QA FAIL: birds overdraw accepted';
  EXCEPTION WHEN raise_exception THEN
    IF position('insufficient' in SQLERRM)=0 THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM t2_qa.dual_transfer(
      '00000000-0000-4000-8000-000000000802',src,dst,p,
      'QA_COND_A','QA_ORIGIN_A',11,180,actor);
    RAISE EXCEPTION 'QA FAIL: crates overdraw accepted';
  EXCEPTION WHEN raise_exception THEN
    IF position('insufficient' in SQLERRM)=0 THEN RAISE; END IF;
  END;
  IF (SELECT crates FROM t2_qa.dual_current
    WHERE location_id='00000000-0000-4000-8000-000000000701'
    AND product_id=p AND condition_code='QA_COND_A')<>10
    OR (SELECT birds FROM t2_qa.dual_current
    WHERE location_id='00000000-0000-4000-8000-000000000701'
    AND product_id=p AND condition_code='QA_COND_A')<>180 THEN
    RAISE EXCEPTION 'QA FAIL: partial mutation after rejected transfer';
  END IF;

  -- A transfer uses condition/provenance of a single source line.
  m1 := t2_qa.dual_transfer(
    '00000000-0000-4000-8000-000000000803',src,dst,p,
    'QA_COND_A','QA_ORIGIN_A',10,180,actor);
  m2 := t2_qa.dual_transfer(
    '00000000-0000-4000-8000-000000000803',src,dst,p,
    'QA_COND_A','QA_ORIGIN_A',10,180,actor);
  IF m1 IS DISTINCT FROM m2 OR (SELECT count(*) FROM t2_qa.dual_transfers)<>1 THEN
    RAISE EXCEPTION 'QA FAIL: identical replay duplicated transfer';
  END IF;

  BEGIN
    PERFORM t2_qa.dual_transfer(
      '00000000-0000-4000-8000-000000000803',src,dst,p,
      'QA_COND_A','QA_ORIGIN_A',10,179,actor);
    RAISE EXCEPTION 'QA FAIL: idempotency key reused with changed birds';
  EXCEPTION WHEN invalid_parameter_value THEN NULL;
  END;

  -- Condition B / return provenance must remain untouched after A moved.
  IF (SELECT crates FROM t2_qa.dual_current
    WHERE location_id='00000000-0000-4000-8000-000000000701'
    AND product_id=p AND condition_code='QA_COND_B'
      AND provenance_code='QA_RETURN_B')<>5
    OR (SELECT birds FROM t2_qa.dual_current
    WHERE location_id='00000000-0000-4000-8000-000000000701'
    AND product_id=p AND condition_code='QA_COND_B'
      AND provenance_code='QA_RETURN_B')<>80
    OR t2_qa.dual_origin_empty(src) THEN
    RAISE EXCEPTION 'QA FAIL: condition/provenance lost or false empty';
  END IF;

  -- Even a second legitimate next-load target cannot split the remainder.
  BEGIN
    PERFORM t2_qa.dual_transfer(
      '00000000-0000-4000-8000-000000000804',src,alternative,p,
      'QA_COND_B','QA_RETURN_B',5,80,actor);
    RAISE EXCEPTION 'QA FAIL: split to another load accepted';
  EXCEPTION WHEN raise_exception THEN
    IF position('single destination' in SQLERRM)=0 THEN RAISE; END IF;
  END;

  PERFORM t2_qa.dual_transfer(
    '00000000-0000-4000-8000-000000000805',src,dst,p,
    'QA_COND_B','QA_RETURN_B',5,80,actor);
  -- Q is a DIFFERENT product, still not empty.
  IF (SELECT crates FROM t2_qa.dual_current
    WHERE location_id='00000000-0000-4000-8000-000000000701'
    AND product_id=q)<>2 THEN
    RAISE EXCEPTION 'QA FAIL: another product consumed erroneously';
  END IF;
  PERFORM t2_qa.dual_transfer(
    '00000000-0000-4000-8000-000000000806',src,dst,q,
    'QA_COND_A','QA_ORIGIN_A',2,40,actor);

  IF EXISTS (SELECT 1 FROM t2_qa.dual_reconciliation_differences()) THEN
    RAISE EXCEPTION 'QA FAIL: expected and current dual quantities differ';
  END IF;
  IF t2_qa.dual_origin_empty(src) THEN
    RAISE EXCEPTION 'QA FAIL: missing human physical certificate';
  END IF;
  INSERT INTO t2.empty_certifications(load_id,certifier_label,certified_at)
  VALUES(src,'Cliente QA, ficticio',clock_timestamp());
  IF NOT t2_qa.dual_origin_empty(src) THEN
    RAISE EXCEPTION 'QA FAIL: complete and certified origin should be empty';
  END IF;

  -- A reconciliation mismatch of AVES alone is detectable.
  UPDATE t2_qa.dual_current SET birds=birds-1
   WHERE location_id=dst AND product_id=p
     AND condition_code='QA_COND_A' AND provenance_code='QA_ORIGIN_A';
  IF NOT EXISTS (SELECT 1 FROM t2_qa.dual_reconciliation_differences())
    OR t2_qa.dual_origin_empty(src) THEN
    RAISE EXCEPTION 'QA FAIL: bird-only corruption not detected';
  END IF;
  UPDATE t2_qa.dual_current SET birds=birds+1
   WHERE location_id=dst AND product_id=p
     AND condition_code='QA_COND_A' AND provenance_code='QA_ORIGIN_A';
  IF EXISTS (SELECT 1 FROM t2_qa.dual_reconciliation_differences())
    OR NOT t2_qa.dual_origin_empty(src) THEN
    RAISE EXCEPTION 'QA FAIL: reconciliation not restored';
  END IF;

  -- Direct T2 transfer never created a new weighing or CONTROL.
  IF (SELECT count(*) FROM t2.weighing_evidence)<>0
      OR (SELECT count(*) FROM t2_qa.dual_transfers)<>3 THEN
    RAISE EXCEPTION 'QA FAIL: invented weighing or wrong physical transfer count';
  END IF;
  RAISE NOTICE 'DB02E serial PASS: crates+birds, condition/provenance, single target, replay, empty and reconciliation';
END;
$dual_serial$;
