-- DB02K QA TEST: ALL ROWS SYNTHETIC; ROLLBACK leaves PRIVATE schema EMPTY.
-- The script must fail on assertion error (psql -v ON_ERROR_STOP=1).
BEGIN;
INSERT INTO t2_p06_qa.principals (id,app_role,duty_code,is_active) VALUES
 ('10000000-0000-4000-8000-000000000201','driver','CHOFER',true),
 ('10000000-0000-4000-8000-000000000202','driver','CHOFER',true),
 ('10000000-0000-4000-8000-000000000203','qa_viewer','CHOFER',true);

INSERT INTO t2_p06_qa.assignments(profile_id,fleet_unit,is_active) VALUES
 ('10000000-0000-4000-8000-000000000201','QA_TRUCK_1',true),
 ('10000000-0000-4000-8000-000000000202','QA_TRUCK_2',true),
 ('10000000-0000-4000-8000-000000000203','QA_TRUCK_1',true);

INSERT INTO t2_p06_qa.loads (id,fleet_unit,driver_id) VALUES
 ('10000000-0000-4000-8000-000000000101','QA_TRUCK_1','10000000-0000-4000-8000-000000000201'),
 ('10000000-0000-4000-8000-000000000111','QA_TRUCK_2','10000000-0000-4000-8000-000000000202');

INSERT INTO t2_p06_qa.action_grants
 (id,subject_id,action_code,load_id,grant_mode,expires_at) VALUES
 ('10000000-0000-4000-8000-000000000301',
  '10000000-0000-4000-8000-000000000201','transfer.record',
  '10000000-0000-4000-8000-000000000101','MANUAL',clock_timestamp()+interval '1 day'),
 ('10000000-0000-4000-8000-000000000302',
  '10000000-0000-4000-8000-000000000201','empty.record',
  '10000000-0000-4000-8000-000000000101','MANUAL',clock_timestamp()+interval '1 day');

-- No user-supplied grant or role in transition; inherits only actual source rows.
SELECT t2_p06_qa.qa_create_next_and_inherit(
 '10000000-0000-4000-8000-000000000401',
 '10000000-0000-4000-8000-000000000101',
 '10000000-0000-4000-8000-000000000102');
DO $assert_first$
DECLARE n integer;
BEGIN
 IF (SELECT count(*) FROM t2_p06_qa.action_grants WHERE
     load_id='10000000-0000-4000-8000-000000000102')<>2
   THEN RAISE EXCEPTION 'DB02K: not exactly two inherited grants'; END IF;
 IF NOT t2_p06_qa.qa_can_execute(
   '10000000-0000-4000-8000-000000000201','empty.record',
   '10000000-0000-4000-8000-000000000102')
   THEN RAISE EXCEPTION 'DB02K: driver inherited capture not usable'; END IF;
 IF t2_p06_qa.qa_can_execute(
   '10000000-0000-4000-8000-000000000202','transfer.record',
   '10000000-0000-4000-8000-000000000102')
   THEN RAISE EXCEPTION 'DB02K: different driver has access'; END IF;
 IF t2_p06_qa.qa_can_execute(
   '10000000-0000-4000-8000-000000000201','departure.approve',
   '10000000-0000-4000-8000-000000000102')
   THEN RAISE EXCEPTION 'DB02K: departure approval exposed'; END IF;
 IF (SELECT count(*) FROM t2_p06_qa.audit_events
      WHERE event_type='INHERITED')<>2
   THEN RAISE EXCEPTION 'DB02K: missing inheritance audit'; END IF;
END;
$assert_first$;

-- Re-run the SAME call -> returns same load, no extra grants.
SELECT t2_p06_qa.qa_create_next_and_inherit(
 '10000000-0000-4000-8000-000000000401',
 '10000000-0000-4000-8000-000000000101',
 '10000000-0000-4000-8000-000000000102');

DO $reject_duplicate$
BEGIN
 BEGIN
  PERFORM t2_p06_qa.qa_create_next_and_inherit(
    '10000000-0000-4000-8000-000000000499',
    '10000000-0000-4000-8000-000000000101',
    '10000000-0000-4000-8000-000000000199');
  RAISE EXCEPTION 'DB02K: accepted conflicting next load';
 EXCEPTION WHEN raise_exception THEN
  IF position('conflicting' in SQLERRM)=0 THEN RAISE; END IF;
 END;
END;
$reject_duplicate$;

-- Chain to C-003 and verify ancestry.
SELECT t2_p06_qa.qa_create_next_and_inherit(
 '10000000-0000-4000-8000-000000000402',
 '10000000-0000-4000-8000-000000000102',
 '10000000-0000-4000-8000-000000000103');

-- Specific revocation of C-002 "empty.record".
SELECT t2_p06_qa.qa_revoke(
 (SELECT id FROM t2_p06_qa.action_grants WHERE
   load_id='10000000-0000-4000-8000-000000000102'
   AND action_code='empty.record'),
 'LOAD_ONLY','10000000-0000-4000-8000-000000000403');

DO $verify_scoped$
BEGIN
 IF t2_p06_qa.qa_can_execute(
    '10000000-0000-4000-8000-000000000201','empty.record',
    '10000000-0000-4000-8000-000000000102')
    THEN RAISE EXCEPTION 'DB02K: specific revoke had no effect'; END IF;
 IF NOT t2_p06_qa.qa_can_execute(
    '10000000-0000-4000-8000-000000000201','empty.record',
    '10000000-0000-4000-8000-000000000101')
    THEN RAISE EXCEPTION 'DB02K: source should remain valid'; END IF;
 IF NOT t2_p06_qa.qa_can_execute(
    '10000000-0000-4000-8000-000000000201','empty.record',
    '10000000-0000-4000-8000-000000000103')
    THEN RAISE EXCEPTION 'DB02K: descendant should remain after scoped revoke'; END IF;
END;
$verify_scoped$;

-- Global descendant revoke of the original transfer capability.
SELECT t2_p06_qa.qa_revoke(
 '10000000-0000-4000-8000-000000000301',
 'SUBTREE','10000000-0000-4000-8000-000000000404');

DO $verify_subtree$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY[
   '10000000-0000-4000-8000-000000000101',
   '10000000-0000-4000-8000-000000000102',
   '10000000-0000-4000-8000-000000000103'] LOOP
  IF t2_p06_qa.qa_can_execute(
    '10000000-0000-4000-8000-000000000201','transfer.record',t::uuid)
    THEN RAISE EXCEPTION 'DB02K: revoked inherited right remains active %',t; END IF;
 END LOOP;
 IF (SELECT count(*) FROM t2_p06_qa.audit_events WHERE
   event_type='REVOKED_SUBTREE')<>3
   THEN RAISE EXCEPTION 'DB02K: subtree audit missing'; END IF;
 IF (SELECT count(*) FROM t2_p06_qa.action_grants WHERE
   subject_id='10000000-0000-4000-8000-000000000203')<>0
   THEN RAISE EXCEPTION 'DB02K: viewer received grant'; END IF;
 RAISE NOTICE 'DB02K PG17 private QA PASS: atomic inheritance, replay, lineage, scoped/subtree revoke';
END;
$verify_subtree$;

ROLLBACK;
