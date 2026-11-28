-- REVIEW ONLY; execute in one transaction as managed postgres.
-- Emergency stop; preserves cursors, journal and committed records.
SELECT pg_catalog.pg_advisory_xact_lock(260625,7347);
DO $gate$
BEGIN
 IF current_user NOT IN ('postgres','postgres_managed') OR to_regclass('persist07_sales.worker_control') IS NULL THEN RAISE EXCEPTION 'P07_CONTROL_PRECONDITION'; END IF;
 UPDATE persist07_sales.worker_control SET enabled=false,changed_at=clock_timestamp() WHERE singleton;
 IF NOT FOUND THEN RAISE EXCEPTION 'P07_CONTROL_MISSING'; END IF;
END
$gate$;
GRANT aveliza_p07_sales_writer TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;
SET LOCAL ROLE aveliza_p07_sales_writer;
REVOKE ALL ON FUNCTION persist07_sales_api.worker_step(text,text,uuid,text,jsonb) FROM service_role;
RESET ROLE;
REVOKE aveliza_p07_sales_writer FROM CURRENT_USER;
REVOKE ALL ON FUNCTION public.p07_sales_worker_step(text,text,uuid,text,jsonb) FROM service_role;
