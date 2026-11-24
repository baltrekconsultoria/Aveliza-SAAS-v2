-- REVIEW ONLY. Never run without a distinct, explicit rollback authorization.
-- A1 rollback requires ALL nine newly created tables to exist, be empty,
-- and have no external dependency. No CASCADE and no changes to old T1/T2.
BEGIN;
SET LOCAL lock_timeout='5s';
SET LOCAL statement_timeout='30s';
DO $guard$
DECLARE
  v_name text;
  v_count bigint;
BEGIN
  FOREACH v_name IN ARRAY ARRAY[
    'inventory_buckets','inventory_demands','inventory_arrivals',
    'inventory_receipts','inventory_reservations','inventory_reservation_lines',
    'inventory_returns','inventory_operation_receipts','inventory_audit_events'
  ]
  LOOP
    IF to_regclass(format('t2.%I',v_name)) IS NULL THEN
      RAISE EXCEPTION 'A1_ROLLBACK_STOP_MISSING %',v_name;
    END IF;
    EXECUTE format('SELECT count(*) FROM t2.%I',v_name) INTO v_count;
    IF v_count<>0 THEN
      RAISE EXCEPTION 'A1_ROLLBACK_STOP_NOT_EMPTY % count=%',v_name,v_count;
    END IF;
  END LOOP;
END $guard$;
DROP TABLE
  t2.inventory_audit_events,
  t2.inventory_operation_receipts,
  t2.inventory_returns,
  t2.inventory_reservation_lines,
  t2.inventory_reservations,
  t2.inventory_receipts,
  t2.inventory_arrivals,
  t2.inventory_demands,
  t2.inventory_buckets
  RESTRICT;
COMMIT;
