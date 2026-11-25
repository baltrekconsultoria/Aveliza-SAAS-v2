-- INT04 actual PostgreSQL function tests; run ONLY in ephemeral CI database.
-- Commands transact against real tables, and all fixtures/operations ROLLBACK.
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO t2_inventory_qa.pilot_actors VALUES ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true),('dddddddd-dddd-4ddd-8ddd-dddddddddddd',true),('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
INSERT INTO t2_inventory_qa.pilot_grants SELECT a,op,clock_timestamp()+interval '1 hour' FROM unnest(ARRAY['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid,'dddddddd-dddd-4ddd-8ddd-dddddddddddd'::uuid]) a CROSS JOIN unnest(ARRAY['ARRIVAL','RECEIVE','MOVE','RESERVE','UNDO','AUTHORIZE','DEPART','RETURN_REQUEST','RETURN_ACCEPT']) op;
UPDATE t2_inventory_qa.pilot_control SET enabled=true,expires_at=clock_timestamp()+interval '1 hour';
INSERT INTO t2_inventory_qa.inventory_buckets
 (id,scope_id,location_id,zone,lot_ref,product_ref,variant_ref,size_ref,sex,condition_ref,unit,physical_qty,version)
 VALUES
 ('10000000-0000-4000-8000-000000000001','SYNTHETIC_QA','TEMP-A','TEMPORAL','LOT1','POLLO','MED','M','HEMBRA','VIVO','UND',0,0),
 ('10000000-0000-4000-8000-000000000002','SYNTHETIC_QA','STOCK-A','STOCK','LOT1','POLLO','MED','M','HEMBRA','VIVO','UND',0,0),
 ('10000000-0000-4000-8000-000000000003','SYNTHETIC_QA','STOCK-B','STOCK','LOT2','POLLO','MED','M','HEMBRA','VIVO','UND',50,0),
 ('10000000-0000-4000-8000-000000000004','SYNTHETIC_QA','STOCK-C','STOCK','LOT2','GALLINA','MED','M','HEMBRA','VIVO','UND',20,0);
INSERT INTO t2_inventory_qa.inventory_demands
 (id,external_order_id,external_line_id,product_ref,variant_ref,size_ref,sex,condition_ref,unit,pending_qty,version)
 VALUES
 ('20000000-0000-4000-8000-000000000001','ORDER1','LINE1','POLLO','MED','M','HEMBRA','VIVO','UND',80,0),
 ('20000000-0000-4000-8000-000000000002','ORDER2','LINE1','POLLO','MED','M','HEMBRA','VIVO','UND',70,0);

DO $qa$
DECLARE
 admin uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
 driver uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
 temp_id uuid := '10000000-0000-4000-8000-000000000001';
 stock_id uuid := '10000000-0000-4000-8000-000000000002';
 lot2_id uuid := '10000000-0000-4000-8000-000000000003';
 other_id uuid := '10000000-0000-4000-8000-000000000004';
 demand1 uuid := '20000000-0000-4000-8000-000000000001';
 demand2 uuid := '20000000-0000-4000-8000-000000000002';
 reserve1 uuid := '30000000-0000-4000-8000-000000000001';
 reserve2 uuid := '30000000-0000-4000-8000-000000000002';
 reserve_split uuid := '30000000-0000-4000-8000-000000000003';
 return1 uuid := '40000000-0000-4000-8000-000000000001';
 return2 uuid := '40000000-0000-4000-8000-000000000002';
 receive_key uuid := '50000000-0000-4000-8000-000000000002';
 depart_key uuid := '50000000-0000-4000-8000-000000000008';
 payload jsonb;
 result jsonb;
 n integer;
BEGIN
  -- Deny non-manager even when a client supplies a valid actor UUID.
  BEGIN
    PERFORM t2_inventory_qa.private_inventory_command(driver,'ARRIVAL',
      jsonb_build_object('arrival_ref','AR1','bucket_id',temp_id,'lot_ref','LOT1'),
      gen_random_uuid());
    RAISE EXCEPTION 'FAIL unauthorized driver accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'T2_INV_FORBIDDEN' THEN RAISE; END IF;
  END;

  result := t2_inventory_qa.private_inventory_command(admin,'ARRIVAL',
    jsonb_build_object('arrival_ref','AR1','bucket_id',temp_id,'lot_ref','LOT1'),
    '50000000-0000-4000-8000-000000000001');
  IF result->>'ok'<>'true' OR (SELECT physical_qty FROM t2_inventory_qa.inventory_buckets WHERE id=temp_id)<>0
    THEN RAISE EXCEPTION 'FAIL arrival added physical'; END IF;

  payload:=jsonb_build_object('arrival_ref','AR1','business_key','BUSINESS-RECEIPT-1',
    'bucket_id',temp_id,'quantity',100,'expected_version',0);
  result:=t2_inventory_qa.private_inventory_command(admin,'RECEIVE',payload,receive_key);
  IF (SELECT physical_qty FROM t2_inventory_qa.inventory_buckets WHERE id=temp_id)<>100 OR
     (SELECT version FROM t2_inventory_qa.inventory_buckets WHERE id=temp_id)<>1
  THEN RAISE EXCEPTION 'FAIL receive physical'; END IF;
  result:=t2_inventory_qa.private_inventory_command(admin,'RECEIVE',payload,receive_key);
  IF result->>'replayed'<>'true' OR
     (SELECT physical_qty FROM t2_inventory_qa.inventory_buckets WHERE id=temp_id)<>100
  THEN RAISE EXCEPTION 'FAIL idempotent receipt'; END IF;
  BEGIN
    PERFORM t2_inventory_qa.private_inventory_command(admin,'RECEIVE',payload||jsonb_build_object('quantity',101),receive_key);
    RAISE EXCEPTION 'FAIL same key different payload accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'T2_INV_IDEMPOTENCY_CONFLICT' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM t2_inventory_qa.private_inventory_command(admin,'RECEIVE',payload||jsonb_build_object('expected_version',1),gen_random_uuid());
    RAISE EXCEPTION 'FAIL duplicate business receipt accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'T2_INV_DUPLICATE_BUSINESS_RECEIPT' THEN RAISE; END IF;
  END;

  PERFORM t2_inventory_qa.private_inventory_command(admin,'MOVE',
    jsonb_build_object('from_bucket_id',temp_id,'to_bucket_id',stock_id,
      'quantity',90,'expected_from_version',1,'expected_to_version',0),
    '50000000-0000-4000-8000-000000000003');
  IF (SELECT physical_qty FROM t2_inventory_qa.inventory_buckets WHERE id=temp_id)<>10 OR
     (SELECT physical_qty FROM t2_inventory_qa.inventory_buckets WHERE id=stock_id)<>90
  THEN RAISE EXCEPTION 'FAIL move conservation'; END IF;
  BEGIN
    PERFORM t2_inventory_qa.private_inventory_command(admin,'MOVE',
      jsonb_build_object('from_bucket_id',temp_id,'to_bucket_id',other_id,'quantity',1,
       'expected_from_version',2,'expected_to_version',0),gen_random_uuid());
    RAISE EXCEPTION 'FAIL cross-product move accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'T2_INV_IDENTITY' THEN RAISE; END IF;
  END;

  PERFORM t2_inventory_qa.private_inventory_command(admin,'RESERVE',
    jsonb_build_object('reservation_id',reserve1,'lines',jsonb_build_array(
       jsonb_build_object('demand_id',demand1,'bucket_id',stock_id,'quantity',60,
         'expected_demand_version',0,'expected_bucket_version',1)
    )), '50000000-0000-4000-8000-000000000004');
  IF (SELECT physical_qty FROM t2_inventory_qa.inventory_buckets WHERE id=stock_id)<>90 OR
     (SELECT reserved_qty FROM t2_inventory_qa.inventory_buckets WHERE id=stock_id)<>60 OR
     (SELECT pending_qty FROM t2_inventory_qa.inventory_demands WHERE id=demand1)<>20
  THEN RAISE EXCEPTION 'FAIL reserve altered physical/demand'; END IF;
  BEGIN
    PERFORM t2_inventory_qa.private_inventory_command(admin,'RESERVE',
      jsonb_build_object('reservation_id',gen_random_uuid(),'lines',jsonb_build_array(
        jsonb_build_object('demand_id',demand2,'bucket_id',stock_id,'quantity',35,
         'expected_demand_version',0,'expected_bucket_version',1))),gen_random_uuid());
    RAISE EXCEPTION 'FAIL optimistic stale version accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'T2_INV_VERSION_CONFLICT' THEN RAISE; END IF;
  END;
  BEGIN
    PERFORM t2_inventory_qa.private_inventory_command(admin,'RESERVE',
      jsonb_build_object('reservation_id',gen_random_uuid(),'lines',jsonb_build_array(
        jsonb_build_object('demand_id',demand2,'bucket_id',stock_id,'quantity',35,
         'expected_demand_version',0,'expected_bucket_version',2))),gen_random_uuid());
    RAISE EXCEPTION 'FAIL over-reservation accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'T2_INV_INSUFFICIENT_AVAILABLE' THEN RAISE; END IF;
  END;

  PERFORM t2_inventory_qa.private_inventory_command(admin,'UNDO',
    jsonb_build_object('reservation_id',reserve1,'expected_version',1,
      'reason','Cancelar borrador sintético'),
    '50000000-0000-4000-8000-000000000005');
  IF (SELECT reserved_qty FROM t2_inventory_qa.inventory_buckets WHERE id=stock_id)<>0 OR
     (SELECT pending_qty FROM t2_inventory_qa.inventory_demands WHERE id=demand1)<>80
  THEN RAISE EXCEPTION 'FAIL undo'; END IF;

  PERFORM t2_inventory_qa.private_inventory_command(admin,'RESERVE',
    jsonb_build_object('reservation_id',reserve2,'lines',jsonb_build_array(
       jsonb_build_object('demand_id',demand1,'bucket_id',stock_id,'quantity',60,
         'expected_demand_version',2,'expected_bucket_version',3)
    )), '50000000-0000-4000-8000-000000000006');
  PERFORM t2_inventory_qa.private_inventory_command('dddddddd-dddd-4ddd-8ddd-dddddddddddd','AUTHORIZE',
    jsonb_build_object('reservation_id',reserve2,'expected_version',1),
    '50000000-0000-4000-8000-000000000007');
  BEGIN
    PERFORM t2_inventory_qa.private_inventory_command(admin,'UNDO',
      jsonb_build_object('reservation_id',reserve2,'expected_version',2,
       'reason','No se debe permitir después de autorización'),gen_random_uuid());
    RAISE EXCEPTION 'FAIL undo after authorize accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'T2_INV_STATE' THEN RAISE; END IF;
  END;
  payload:=jsonb_build_object('reservation_id',reserve2,'expected_version',2);
  PERFORM t2_inventory_qa.private_inventory_command(admin,'DEPART',payload,depart_key);
  IF (SELECT physical_qty FROM t2_inventory_qa.inventory_buckets WHERE id=stock_id)<>30 OR
     (SELECT reserved_qty FROM t2_inventory_qa.inventory_buckets WHERE id=stock_id)<>0 OR
     (SELECT pending_qty FROM t2_inventory_qa.inventory_demands WHERE id=demand1)<>20
  THEN RAISE EXCEPTION 'FAIL one physical departure'; END IF;
  result:=t2_inventory_qa.private_inventory_command(admin,'DEPART',payload,depart_key);
  IF result->>'replayed'<>'true' OR
     (SELECT physical_qty FROM t2_inventory_qa.inventory_buckets WHERE id=stock_id)<>30
  THEN RAISE EXCEPTION 'FAIL idempotent depart'; END IF;

  PERFORM t2_inventory_qa.private_inventory_command(admin,'RETURN_REQUEST',
    jsonb_build_object('return_id',return1,'reservation_id',reserve2,
      'demand_id',demand1,'source_bucket_id',stock_id,
      'destination_bucket_id',temp_id,'quantity',20,'reason','Regreso sin entregar'),
    '50000000-0000-4000-8000-000000000009');
  IF (SELECT physical_qty FROM t2_inventory_qa.inventory_buckets WHERE id=temp_id)<>10
  THEN RAISE EXCEPTION 'FAIL return request changes stock'; END IF;
  PERFORM t2_inventory_qa.private_inventory_command('dddddddd-dddd-4ddd-8ddd-dddddddddddd','RETURN_ACCEPT',
    jsonb_build_object('return_id',return1,'expected_destination_version',2),
    '50000000-0000-4000-8000-00000000000a');
  IF (SELECT physical_qty FROM t2_inventory_qa.inventory_buckets WHERE id=temp_id)<>30 OR
     (SELECT pending_qty FROM t2_inventory_qa.inventory_demands WHERE id=demand1)<>20
  THEN RAISE EXCEPTION 'FAIL return accept / auto-reopen'; END IF;
  PERFORM t2_inventory_qa.private_inventory_command(admin,'RETURN_REQUEST',
    jsonb_build_object('return_id',return2,'reservation_id',reserve2,
      'demand_id',demand1,'source_bucket_id',stock_id,
      'destination_bucket_id',stock_id,'quantity',10,'reason','Vuelve directo'),
    '50000000-0000-4000-8000-00000000000b');
  BEGIN
    PERFORM t2_inventory_qa.private_inventory_command('dddddddd-dddd-4ddd-8ddd-dddddddddddd','RETURN_ACCEPT',
      jsonb_build_object('return_id',return2,'expected_destination_version',5),gen_random_uuid());
    RAISE EXCEPTION 'FAIL return to stock accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'T2_INV_RETURN_STOCK_UNAPPROVED' THEN RAISE; END IF;
  END;

  -- Same confirmed demand can draw physical qty from multiple lot buckets.
  PERFORM t2_inventory_qa.private_inventory_command(admin,'RESERVE',
    jsonb_build_object('reservation_id',reserve_split,'lines',jsonb_build_array(
       jsonb_build_object('demand_id',demand2,'bucket_id',stock_id,'quantity',20,
         'expected_demand_version',0,'expected_bucket_version',5),
       jsonb_build_object('demand_id',demand2,'bucket_id',lot2_id,'quantity',50,
         'expected_demand_version',0,'expected_bucket_version',0)
    )), '50000000-0000-4000-8000-00000000000c');
  IF (SELECT pending_qty FROM t2_inventory_qa.inventory_demands WHERE id=demand2)<>0 OR
     (SELECT reserved_qty FROM t2_inventory_qa.inventory_buckets WHERE id=stock_id)<>20 OR
     (SELECT reserved_qty FROM t2_inventory_qa.inventory_buckets WHERE id=lot2_id)<>50 OR
     (SELECT version FROM t2_inventory_qa.inventory_demands WHERE id=demand2)<>1
  THEN RAISE EXCEPTION 'FAIL split lot reservation'; END IF;

  IF (SELECT count(*) FROM t2_inventory_qa.inventory_operation_receipts)<>12 OR
     (SELECT count(*) FROM t2_inventory_qa.inventory_audit_events)<>12 OR
     (SELECT count(DISTINCT request_key) FROM t2_inventory_qa.inventory_audit_events)<>12 OR
     (SELECT count(*) FROM t2_inventory_qa.inventory_reservation_lines WHERE reservation_id=reserve_split)<>2
  THEN RAISE EXCEPTION 'FAIL audit/receipt count'; END IF;

  IF has_schema_privilege('authenticated','t2_inventory_qa','USAGE') OR
     has_function_privilege('authenticated',
       't2_inventory_qa.private_inventory_command(uuid,text,jsonb,uuid)'::regprocedure,'EXECUTE') OR
     has_function_privilege('service_role',
       't2_inventory_qa.private_inventory_command(uuid,text,jsonb,uuid)'::regprocedure,'EXECUTE')
  THEN RAISE EXCEPTION 'FAIL private access'; END IF;
  IF (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
      WHERE n.nspname='t2_inventory_qa' AND c.relname LIKE 'inventory_%' AND c.relkind='r'
        AND c.relrowsecurity AND c.relforcerowsecurity)<>9
  THEN RAISE EXCEPTION 'FAIL FORCE RLS tables'; END IF;
  UPDATE t2_inventory_qa.pilot_control SET enabled=false;
  BEGIN
    PERFORM t2_inventory_qa.private_inventory_command(admin,'ARRIVAL', '{}'::jsonb,gen_random_uuid());
    RAISE EXCEPTION 'FAIL disabled pilot accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'A3_PILOT_DISABLED' THEN RAISE; END IF;
  END;
  UPDATE t2_inventory_qa.pilot_control SET enabled=true,expires_at=clock_timestamp()-interval '1 second';
  BEGIN
    PERFORM t2_inventory_qa.private_inventory_command(admin,'ARRIVAL', '{}'::jsonb,gen_random_uuid());
    RAISE EXCEPTION 'FAIL expired pilot accepted';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM<>'A3_PILOT_DISABLED' THEN RAISE; END IF;
  END;
  RAISE NOTICE 'A3_ISOLATED_SQL_PASS: atomic receipt reserve move departure return split-lot idempotency audit deny';
END $qa$;
ROLLBACK;
