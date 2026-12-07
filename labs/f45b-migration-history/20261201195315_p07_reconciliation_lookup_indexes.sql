-- Support existing PERSIST-07 issue reconciliation at productive volume.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM persist07_sales.worker_recovery WHERE expires_at > now())
  THEN RAISE EXCEPTION 'P07_WORKER_ACTIVE'; END IF;
END $$;
CREATE INDEX p07_lines_scope_external_lookup_idx
  ON persist07_sales.sales_order_lines (scope, external_id)
  INCLUDE (source_deleted_at, link_status);
CREATE INDEX p07_issues_open_line_lookup_idx
  ON persist07_sales.sales_order_sync_issues (scope, source_list, external_line_id, issue_code, source_sync_run_id)
  INCLUDE (issue_fingerprint) WHERE status = 'OPEN';
