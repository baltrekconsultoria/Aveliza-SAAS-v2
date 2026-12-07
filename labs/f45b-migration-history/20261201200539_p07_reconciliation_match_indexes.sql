-- Support matching active sales headers and lines without changing reconciliation.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM persist07_sales.worker_recovery WHERE expires_at > now())
  THEN RAISE EXCEPTION 'P07_WORKER_ACTIVE'; END IF;
END $$;
CREATE INDEX p07_headers_active_label_cover_idx
 ON persist07_sales.sales_order_headers (scope, display_label)
 INCLUDE (id, customer_name) WHERE source_deleted_at IS NULL;
CREATE INDEX p07_lines_active_label_cover_idx
 ON persist07_sales.sales_order_lines (scope, display_label)
 INCLUDE (id) WHERE source_deleted_at IS NULL;
