-- P07.3 live cutover readiness snapshot. SELECT-only; run with a read-only database role.
-- No identifiers, customer rows, JWTs or secrets are returned.
BEGIN TRANSACTION READ ONLY;
WITH metrics AS (
 SELECT
  (SELECT enabled FROM persist06_cloud_gate.control) AS cloud_ro,
  (SELECT enabled FROM persist06_cloud_gate.write_control) AS cloud_rw,
  (SELECT enabled FROM persist06_cloud_gate.evidence_control) AS cloud_evidence,
  (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
   WHERE n.nspname='public' AND p.proname LIKE 'p07_review_%'
   AND has_function_privilege('authenticated',p.oid,'EXECUTE')) AS p07_authenticated_exec,
  (SELECT count(*) FROM t2.operational_duties
   WHERE revoked_at IS NULL AND (valid_until IS NULL OR valid_until>clock_timestamp())) AS active_duties,
  (SELECT count(*) FROM t2.action_grants
   WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())) AS active_action_grants,
  (SELECT count(*) FROM t2.loads) AS t2_loads,
  (SELECT count(*) FROM t2.inventory_buckets) AS t2_stock_rows,
  (SELECT count(*) FROM t2.inventory_demands) AS t2_demand_rows,
  (SELECT count(*) FROM t2.inventory_reservations) AS t2_reservation_rows,
  (SELECT count(*) FROM persist06_cloud_inventory.inventory_buckets) AS p06_stock_rows,
  (SELECT count(*) FROM persist06_cloud_ops.reception_lots) AS p06_lots,
  (SELECT count(*) FROM persist06_cloud_ops.route_runs) AS p06_routes,
  (SELECT count(*) FROM public.purchase_orders) AS t1_purchase_orders,
  (SELECT count(*) FROM public.routes WHERE status='scheduled') AS t1_scheduled_routes,
  (SELECT count(*) FROM public.routes r JOIN public.purchase_orders p ON p.id=r.purchase_order_id
   WHERE r.status='scheduled' AND r.source_commercial_version IS DISTINCT FROM p.commercial_version) AS t1_route_revision_mismatch,
  (SELECT count(*) FROM public.routes
   WHERE status='scheduled' AND (effective_capacity_crates_snapshot IS NULL OR effective_capacity_crates_snapshot<=0)) AS t1_route_capacity_missing
)
SELECT 'cloud_ro_disabled' AS check_name, NOT cloud_ro AS passed, cloud_ro::text AS observed FROM metrics
UNION ALL SELECT 'cloud_rw_disabled',NOT cloud_rw,cloud_rw::text FROM metrics
UNION ALL SELECT 'cloud_evidence_disabled',NOT cloud_evidence,cloud_evidence::text FROM metrics
UNION ALL SELECT 'p07_rpc_not_exposed',p07_authenticated_exec=0,p07_authenticated_exec::text FROM metrics
UNION ALL SELECT 'no_active_t2_duties',active_duties=0,active_duties::text FROM metrics
UNION ALL SELECT 'no_active_t2_action_grants',active_action_grants=0,active_action_grants::text FROM metrics
UNION ALL SELECT 't2_loads_classification_required',t2_loads=0,t2_loads::text FROM metrics
UNION ALL SELECT 'no_t2_opening_stock',t2_stock_rows=0,t2_stock_rows::text FROM metrics
UNION ALL SELECT 'no_t2_demand_imported',t2_demand_rows=0,t2_demand_rows::text FROM metrics
UNION ALL SELECT 'no_t2_reservations',t2_reservation_rows=0,t2_reservation_rows::text FROM metrics
UNION ALL SELECT 'no_p06_stock_imported',p06_stock_rows=0,p06_stock_rows::text FROM metrics
UNION ALL SELECT 'no_p06_reception_lots',p06_lots=0,p06_lots::text FROM metrics
UNION ALL SELECT 'no_p06_route_runs',p06_routes=0,p06_routes::text FROM metrics
UNION ALL SELECT 't1_scheduled_routes_reviewed',true,t1_scheduled_routes::text FROM metrics
UNION ALL SELECT 't1_route_revision_mismatch_review',t1_route_revision_mismatch=0,t1_route_revision_mismatch::text FROM metrics
UNION ALL SELECT 't1_route_capacity_review',t1_route_capacity_missing=0,t1_route_capacity_missing::text FROM metrics
UNION ALL SELECT 't1_purchase_orders_reference_only',true,t1_purchase_orders::text FROM metrics
ORDER BY check_name;
COMMIT;
