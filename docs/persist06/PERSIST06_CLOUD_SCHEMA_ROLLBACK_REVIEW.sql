-- Pre-activation reversal ONLY: no CASCADE, no data deletion if QA has been populated.
-- Execute atomically. Refuse if any table contains data except the one OFF control row.
DO $guard$ DECLARE r record; n bigint; BEGIN
 IF (SELECT count(*) FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate') AND c.relkind='r')<>50
 OR (SELECT count(*) FROM persist06_cloud_gate.control WHERE singleton AND NOT enabled)<>1
 THEN RAISE EXCEPTION 'P06_CLOUD_ROLLBACK_DENIED'; END IF;
 FOR r IN SELECT nspname,relname FROM pg_class c JOIN pg_namespace s ON s.oid=c.relnamespace WHERE s.nspname IN ('persist06_cloud_identity','persist06_cloud_inventory','persist06_cloud_ops','persist06_cloud_gate') AND c.relkind='r' AND NOT(s.nspname='persist06_cloud_gate' AND c.relname='control') LOOP
  EXECUTE format('SELECT count(*) FROM %I.%I',r.nspname,r.relname) INTO n;
  IF n<>0 THEN RAISE EXCEPTION 'P06_CLOUD_ROLLBACK_DENIED'; END IF;
 END LOOP;
END $guard$;
DROP TABLE persist06_cloud_gate.admissions RESTRICT;
DROP TABLE persist06_cloud_gate.actor_bindings RESTRICT;
DROP TABLE persist06_cloud_gate.signing_key RESTRICT;
DROP TABLE persist06_cloud_gate.control RESTRICT;
DROP TABLE persist06_cloud_ops.route_return_targets RESTRICT;
DROP TABLE persist06_cloud_ops.reception_contexts RESTRICT;
DROP TABLE persist06_cloud_ops.dispatch_offers RESTRICT;
DROP TABLE persist06_cloud_ops.route_handoffs RESTRICT;
DROP TABLE persist06_cloud_ops.route_events RESTRICT;
DROP TABLE persist06_cloud_ops.route_recipients RESTRICT;
DROP TABLE persist06_cloud_ops.route_evidence RESTRICT;
DROP TABLE persist06_cloud_ops.route_grants RESTRICT;
DROP TABLE persist06_cloud_ops.route_lines RESTRICT;
DROP TABLE persist06_cloud_ops.route_stops RESTRICT;
DROP TABLE persist06_cloud_ops.route_runs RESTRICT;
DROP TABLE persist06_cloud_ops.reception_audit RESTRICT;
DROP TABLE persist06_cloud_ops.reception_receipts RESTRICT;
DROP TABLE persist06_cloud_ops.reception_intakes RESTRICT;
DROP TABLE persist06_cloud_ops.reception_weighings RESTRICT;
DROP TABLE persist06_cloud_ops.reception_corrections RESTRICT;
DROP TABLE persist06_cloud_ops.reception_evidence RESTRICT;
DROP TABLE persist06_cloud_ops.reception_tickets RESTRICT;
DROP TABLE persist06_cloud_ops.reception_products RESTRICT;
DROP TABLE persist06_cloud_ops.reception_grants RESTRICT;
DROP TABLE persist06_cloud_ops.reception_lots RESTRICT;
DROP TABLE persist06_cloud_ops.audit RESTRICT;
DROP TABLE persist06_cloud_ops.receipts RESTRICT;
DROP TABLE persist06_cloud_ops.assignments RESTRICT;
DROP TABLE persist06_cloud_ops.demand_sources RESTRICT;
DROP TABLE persist06_cloud_ops.grants RESTRICT;
DROP TABLE persist06_cloud_ops.loads RESTRICT;
DROP TABLE persist06_cloud_inventory.inventory_audit_events RESTRICT;
DROP TABLE persist06_cloud_inventory.inventory_operation_receipts RESTRICT;
DROP TABLE persist06_cloud_inventory.inventory_returns RESTRICT;
DROP TABLE persist06_cloud_inventory.inventory_reservation_lines RESTRICT;
DROP TABLE persist06_cloud_inventory.inventory_reservations RESTRICT;
DROP TABLE persist06_cloud_inventory.inventory_receipts RESTRICT;
DROP TABLE persist06_cloud_inventory.inventory_arrivals RESTRICT;
DROP TABLE persist06_cloud_inventory.inventory_demands RESTRICT;
DROP TABLE persist06_cloud_inventory.inventory_buckets RESTRICT;
DROP TABLE persist06_cloud_inventory.load_readiness RESTRICT;
DROP TABLE persist06_cloud_inventory.permission_audit_events RESTRICT;
DROP TABLE persist06_cloud_inventory.permission_operations RESTRICT;
DROP TABLE persist06_cloud_inventory.action_grants RESTRICT;
DROP TABLE persist06_cloud_inventory.operational_duties RESTRICT;
DROP TABLE persist06_cloud_inventory.loads RESTRICT;
DROP TABLE persist06_cloud_identity.driver_fleet_assignments RESTRICT;
DROP TABLE persist06_cloud_identity.drivers RESTRICT;
DROP TABLE persist06_cloud_identity.fleet_units RESTRICT;
DROP TABLE persist06_cloud_identity.profiles RESTRICT;
DROP SCHEMA persist06_cloud_gate RESTRICT;
DROP SCHEMA persist06_cloud_ops RESTRICT;
DROP SCHEMA persist06_cloud_inventory RESTRICT;
DROP SCHEMA persist06_cloud_identity RESTRICT;
