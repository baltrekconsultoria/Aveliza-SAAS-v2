-- DB02N G4: execute REAL t2.private_revoke_preview / private_permission_command
-- in a LOCAL PostgreSQL 17 service, against PRIVATE SYNTHETIC fixtures.
-- This is neither a client JWT test nor a production Supabase action.
-- All inserts and revocations are rolled back; CI destroys its postgres service.
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO public.profiles (id, role, is_active) VALUES
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'administrator', true),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'driver', true);
INSERT INTO public.fleet_units (id,status) VALUES
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc','active');
INSERT INTO public.drivers (id,profile_id,status) VALUES
 ('dddddddd-dddd-4ddd-8ddd-dddddddddddd','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','active');
INSERT INTO public.driver_fleet_assignments (id,driver_id,fleet_unit_id,start_date,end_date) VALUES
 ('eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','dddddddd-dddd-4ddd-8ddd-dddddddddddd',
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',current_date-1,NULL);
INSERT INTO t2.operational_duties (profile_id,duty_code,assigned_by) VALUES
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','CHOFER','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

-- Two SEPARATE chains of 3 loads each. A exercises entire-subtree revoke,
-- B exercises LOAD_ONLY followed by SUBTREE of a middle node.
INSERT INTO t2.loads (id,fleet_unit_id,previous_load_id,assigned_driver_profile_id,created_by) VALUES
 ('11111111-1111-4111-8111-111111111101','cccccccc-cccc-4ccc-8ccc-cccccccccccc',NULL,
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('11111111-1111-4111-8111-111111111102','cccccccc-cccc-4ccc-8ccc-cccccccccccc','11111111-1111-4111-8111-111111111101',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('11111111-1111-4111-8111-111111111103','cccccccc-cccc-4ccc-8ccc-cccccccccccc','11111111-1111-4111-8111-111111111102',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('22222222-2222-4222-8222-222222222201','cccccccc-cccc-4ccc-8ccc-cccccccccccc',NULL,
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('22222222-2222-4222-8222-222222222202','cccccccc-cccc-4ccc-8ccc-cccccccccccc','22222222-2222-4222-8222-222222222201',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('22222222-2222-4222-8222-222222222203','cccccccc-cccc-4ccc-8ccc-cccccccccccc','22222222-2222-4222-8222-222222222202',
  'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

-- A: transfer.record 3 generations.
INSERT INTO t2.action_grants
 (id,profile_id,load_id,action_code,grant_mode,inherited_from_grant_id,granted_by) VALUES
 ('31111111-1111-4111-8111-111111111101','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111101','transfer.record','MANUAL',NULL,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('31111111-1111-4111-8111-111111111102','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111102','transfer.record','INHERITED','31111111-1111-4111-8111-111111111101','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('31111111-1111-4111-8111-111111111103','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111103','transfer.record','INHERITED','31111111-1111-4111-8111-111111111102','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

-- A: independent empty.record chain, should NOT be revoked with transfer.record.
INSERT INTO t2.action_grants
 (id,profile_id,load_id,action_code,grant_mode,inherited_from_grant_id,granted_by) VALUES
 ('41111111-1111-4111-8111-111111111101','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111101','empty.record','MANUAL',NULL,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('41111111-1111-4111-8111-111111111102','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111102','empty.record','INHERITED','41111111-1111-4111-8111-111111111101','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('41111111-1111-4111-8111-111111111103','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','11111111-1111-4111-8111-111111111103','empty.record','INHERITED','41111111-1111-4111-8111-111111111102','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

-- B: separate transfer.record chain for LOAD_ONLY semantics.
INSERT INTO t2.action_grants
 (id,profile_id,load_id,action_code,grant_mode,inherited_from_grant_id,granted_by) VALUES
 ('52222222-2222-4222-8222-222222222201','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222201','transfer.record','MANUAL',NULL,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('52222222-2222-4222-8222-222222222202','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222202','transfer.record','INHERITED','52222222-2222-4222-8222-222222222201','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('52222222-2222-4222-8222-222222222203','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','22222222-2222-4222-8222-222222222203','transfer.record','INHERITED','52222222-2222-4222-8222-222222222202','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa');

DO $g4$
DECLARE
  admin_id CONSTANT uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
  driver_id CONSTANT uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
  a_root CONSTANT uuid := '31111111-1111-4111-8111-111111111101';
  b_root CONSTANT uuid := '52222222-2222-4222-8222-222222222201';
  b_middle CONSTANT uuid := '52222222-2222-4222-8222-222222222202';
  k_a CONSTANT uuid := '60000000-0000-4000-8000-000000000001';
  k_b CONSTANT uuid := '60000000-0000-4000-8000-000000000002';
  k_c CONSTANT uuid := '60000000-0000-4000-8000-000000000003';
  result_json jsonb;
  preview jsonb;
  test_payload jsonb;
  l uuid;
  threw boolean;
  n integer;
BEGIN
  IF (SELECT count(*) FROM t2.loads) <> 6 OR
     (SELECT count(*) FROM t2.action_grants) <> 9 THEN
    RAISE EXCEPTION 'G4 fixture rows invalid'; END IF;
  FOR l IN SELECT id FROM t2.loads LOOP
    IF NOT t2.private_permission_allowed(driver_id,l,'transfer.record') THEN
      RAISE EXCEPTION 'G4 precondition missing transfer permission on %',l;
    END IF;
  END LOOP;
  FOR l IN SELECT id FROM t2.loads WHERE id::text LIKE '11111111-%' LOOP
    IF NOT t2.private_permission_allowed(driver_id,l,'empty.record') THEN
      RAISE EXCEPTION 'G4 precondition missing independent empty permission on %',l;
    END IF;
  END LOOP;

  preview := t2.private_revoke_preview(admin_id,a_root,'SUBTREE');
  IF (preview->>'affected_count')::int<>3 OR jsonb_array_length(preview->'grants')<>3 THEN
     RAISE EXCEPTION 'G4 preview expected 3, got %',preview; END IF;
  test_payload := jsonb_build_object('grant_id',a_root,'mode','SUBTREE',
      'expected_count',3,'reason','G4 disposable database cascade');
  result_json := t2.private_permission_command(admin_id,'revoke',test_payload,k_a);
  IF (result_json->>'revoked_count')::int<>3 OR result_json->>'mode'<>'SUBTREE' THEN
    RAISE EXCEPTION 'G4 real subtree command failed: %',result_json; END IF;
  IF (SELECT count(*) FROM t2.action_grants WHERE action_code='transfer.record'
      AND load_id::text LIKE '11111111-%' AND revoked_at IS NOT NULL)<>3 THEN
    RAISE EXCEPTION 'G4 not all 3 descendants revoked'; END IF;
  IF (SELECT count(*) FROM t2.permission_audit_events
      WHERE request_key=k_a AND event_type='REVOKED_SUBTREE')<>3 THEN
    RAISE EXCEPTION 'G4 missing 3 audit events'; END IF;
  FOR l IN SELECT id FROM t2.loads WHERE id::text LIKE '11111111-%' LOOP
    IF t2.private_permission_allowed(driver_id,l,'transfer.record') OR
       NOT t2.private_permission_allowed(driver_id,l,'empty.record') THEN
       RAISE EXCEPTION 'G4 effective rights/sibling isolation failed %',l;
    END IF;
  END LOOP;

  result_json := t2.private_permission_command(admin_id,'revoke',test_payload,k_a);
  IF result_json->>'replayed'<>'true' OR (result_json->>'revoked_count')::int<>3 THEN
    RAISE EXCEPTION 'G4 replay invalid'; END IF;
  IF (SELECT count(*) FROM t2.permission_audit_events WHERE request_key=k_a)<>3 OR
     (SELECT count(*) FROM t2.permission_operations WHERE request_key=k_a)<>1 THEN
    RAISE EXCEPTION 'G4 replay duplicated events or receipt'; END IF;

  threw:=false;
  BEGIN
    PERFORM t2.private_permission_command(admin_id,'revoke',test_payload,
      '60000000-0000-4000-8000-000000000004');
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM='T2_SCOPE_CHANGED' THEN threw:=true; ELSE RAISE; END IF;
  END;
  IF NOT threw THEN RAISE EXCEPTION 'G4 stale expected_count accepted'; END IF;

  preview := t2.private_revoke_preview(admin_id,b_root,'LOAD_ONLY');
  IF (preview->>'affected_count')::int<>1 OR jsonb_array_length(preview->'grants')<>1 THEN
    RAISE EXCEPTION 'G4 LOAD_ONLY preview wrong: %',preview; END IF;
  result_json := t2.private_permission_command(admin_id,'revoke',
    jsonb_build_object('grant_id',b_root,'mode','LOAD_ONLY','expected_count',1,'reason','G4 local only'),
    k_b);
  IF (result_json->>'revoked_count')::int<>1 THEN RAISE EXCEPTION 'G4 LOAD_ONLY wrong count'; END IF;
  IF t2.private_permission_allowed(driver_id,'22222222-2222-4222-8222-222222222201','transfer.record') OR
     NOT t2.private_permission_allowed(driver_id,'22222222-2222-4222-8222-222222222202','transfer.record') OR
     NOT t2.private_permission_allowed(driver_id,'22222222-2222-4222-8222-222222222203','transfer.record')
  THEN RAISE EXCEPTION 'G4 LOAD_ONLY did not preserve descendants'; END IF;

  preview := t2.private_revoke_preview(admin_id,b_middle,'SUBTREE');
  IF (preview->>'affected_count')::int<>2 THEN
    RAISE EXCEPTION 'G4 middle SUBTREE preview wrong'; END IF;
  result_json := t2.private_permission_command(admin_id,'revoke',
    jsonb_build_object('grant_id',b_middle,'mode','SUBTREE','expected_count',2,'reason','G4 middle subtree'),
    k_c);
  IF (result_json->>'revoked_count')::int<>2 THEN RAISE EXCEPTION 'G4 middle subtree wrong count'; END IF;
  IF t2.private_permission_allowed(driver_id,'22222222-2222-4222-8222-222222222202','transfer.record') OR
     t2.private_permission_allowed(driver_id,'22222222-2222-4222-8222-222222222203','transfer.record') THEN
    RAISE EXCEPTION 'G4 middle subtree leaves driver authorized'; END IF;

  SELECT count(*) INTO n FROM t2.permission_audit_events WHERE event_type='REVOKED_SUBTREE';
  IF n<>5 OR (SELECT count(*) FROM t2.permission_audit_events WHERE event_type='REVOKED_LOAD')<>1 THEN
    RAISE EXCEPTION 'G4 wrong total audit counts'; END IF;
  IF (SELECT count(*) FROM t2.permission_operations WHERE operation_type='revoke')<>3 THEN
    RAISE EXCEPTION 'G4 wrong idempotency receipt count'; END IF;

  threw:=false;
  BEGIN
    PERFORM t2.private_revoke_preview(admin_id,b_root,NULL);
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM='T2_INVALID_MODE' THEN threw:=true; ELSE RAISE; END IF;
  END;
  IF NOT threw THEN RAISE EXCEPTION 'G4 NULL revoke scope accepted'; END IF;

  threw:=false;
  BEGIN
    PERFORM t2.private_revoke_preview(driver_id,b_root,'SUBTREE');
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM='T2_FORBIDDEN' THEN threw:=true; ELSE RAISE; END IF;
  END;
  IF NOT threw THEN RAISE EXCEPTION 'G4 unauthorized driver preview accepted'; END IF;

  RAISE NOTICE 'DB02N_G4_ACTUAL_POSTGRESQL_FUNCTIONS_PASS: 3-gen cascades, LOAD_ONLY, rights, audit, replay, stale scope, mode validation, manager denial';
END $g4$;
ROLLBACK;
