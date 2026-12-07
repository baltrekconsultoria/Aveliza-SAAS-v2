-- Metadatos y estados operativos únicamente. Confirmar proyecto antes de ejecutar.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout = '15s';
SELECT rolname, rolcanlogin, rolbypassrls, rolsuper
FROM pg_roles
WHERE rolname LIKE 'aveliza%p06%' OR rolname LIKE 'aveliza%net09%'
ORDER BY rolname;
SELECT count(*) AS total,
 count(*) FILTER (WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at > statement_timestamp())) AS active,
 count(*) FILTER (WHERE revoked_at IS NOT NULL) AS revoked
FROM net09_t1_private.route_grants;
SELECT count(*) AS total, count(*) FILTER (WHERE revoked_at IS NULL) AS active
FROM persist07_sales_api.individual_read_grants;
SELECT scope, header_baseline_completed_at, detail_baseline_completed_at, baseline_ready_at,
 last_header_sync_at, last_detail_sync_at FROM persist07_sales.replication_state;
SELECT enabled, changed_at FROM persist07_sales.worker_control;
COMMIT;
