-- Only for disposable PostgreSQL service created by GitHub Actions.
-- NEVER execute on a customer database.
DO $db02a_smoke$
DECLARE
  fleet_id uuid;
  actor_id uuid;
  product_id uuid;
  load_id uuid;
  fixed_id uuid;
  mobile_id uuid;
  op_id uuid;
  move_id uuid;
BEGIN
  INSERT INTO public.fleet_units (id) VALUES (gen_random_uuid()) RETURNING id INTO fleet_id;
  INSERT INTO public.profiles (id) VALUES (gen_random_uuid()) RETURNING id INTO actor_id;
  INSERT INTO public.products (id) VALUES (gen_random_uuid()) RETURNING id INTO product_id;
  INSERT INTO t2.loads (fleet_unit_id, created_by)
    VALUES (fleet_id, actor_id) RETURNING id INTO load_id;
  INSERT INTO t2.locations (kind, external_system, external_key, label)
    VALUES ('FIXED', 'QA_DUMMY', 'F-1', 'Fijo simulado')
    RETURNING id INTO fixed_id;
  INSERT INTO t2.locations (kind, load_id, label)
    VALUES ('MOBILE_LOAD', load_id, 'Carga simulada')
    RETURNING id INTO mobile_id;
  INSERT INTO t2.operation_requests (request_key, request_kind, canonical_sha256, requested_by)
    VALUES (gen_random_uuid(),'TRANSFER',
            repeat('a',64),actor_id) RETURNING id INTO op_id;
  INSERT INTO t2.movements
    (operation_request_id, source_location_id, target_location_id,
     movement_kind, happened_at, recorded_by)
    VALUES(op_id, fixed_id, mobile_id, 'FIXED_TO_MOBILE',now(),actor_id)
    RETURNING id INTO move_id;
  INSERT INTO t2.movement_lines
    (movement_id,line_no,product_id,quantity,quantity_unit)
    VALUES(move_id,1,product_id,20,'JABAS');
  INSERT INTO t2.empty_certifications
    (load_id,certifier_label,certified_at,recorded_by)
    VALUES(load_id,'Cliente QA',now(),actor_id);
  INSERT INTO t2.departure_approvals
    (load_id,approved_by,approved_at)
    VALUES(load_id,actor_id,now());

  -- Reject zero/negative quantities.
  BEGIN
    INSERT INTO t2.movement_lines
      (movement_id,line_no,product_id,quantity,quantity_unit)
      VALUES(move_id,2,product_id,-1,'JABAS');
    RAISE EXCEPTION 'DB02A smoke failed: negative quantity accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- Reject CONTROL without reference.
  BEGIN
    INSERT INTO t2.control_checks (observed_kg, observed_at)
      VALUES(42,now());
    RAISE EXCEPTION 'DB02A smoke failed: orphan CONTROL accepted';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  -- Valid CONTROL remains just an observation, not a new movement.
  INSERT INTO t2.control_checks
    (compared_movement_id, observed_kg, observed_at, checked_by)
    VALUES(move_id,42,now(),actor_id);

  IF (SELECT count(*) FROM t2.movements) <> 1 THEN
    RAISE EXCEPTION 'DB02A smoke failed: CONTROL created a movement';
  END IF;
  RAISE NOTICE 'DB02A isolated PostgreSQL smoke PASS';
END;
$db02a_smoke$;
