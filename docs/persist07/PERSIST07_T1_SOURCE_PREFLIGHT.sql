-- Read-only aggregate source integrity checks; no row contents or implicit approval.
-- Scheduled is a source state, NOT approval for T2 import or proof of physical stock.
WITH checks AS (
 SELECT 'purchase_lines_without_order' AS check_name,count(*) AS records FROM public.purchase_order_items i LEFT JOIN public.purchase_orders p ON p.id=i.purchase_order_id WHERE p.id IS NULL
 UNION ALL SELECT 'route_lines_without_route',count(*) FROM public.route_lines l LEFT JOIN public.routes r ON r.id=l.route_id WHERE r.id IS NULL
 UNION ALL SELECT 'route_lines_purchase_mismatch',count(*) FROM public.route_lines l JOIN public.routes r ON r.id=l.route_id LEFT JOIN public.purchase_order_items i ON i.id=l.purchase_order_item_id WHERE i.id IS NULL OR i.purchase_order_id IS DISTINCT FROM r.purchase_order_id
 UNION ALL SELECT 'scheduled_routes_source_version_mismatch',count(*) FROM public.routes r JOIN public.purchase_orders p ON p.id=r.purchase_order_id WHERE r.status='scheduled' AND r.source_commercial_version IS DISTINCT FROM p.commercial_version
 UNION ALL SELECT 'scheduled_routes_missing_active_unit',count(*) FROM public.routes r LEFT JOIN public.fleet_units f ON f.id=r.fleet_unit_id AND f.status='active' WHERE r.status='scheduled' AND f.id IS NULL
 UNION ALL SELECT 'scheduled_routes_missing_positive_effective_capacity',count(*) FROM public.routes WHERE status='scheduled' AND (effective_capacity_crates_snapshot IS NULL OR effective_capacity_crates_snapshot<=0)
 UNION ALL SELECT 'scheduled_purchase_lines',count(*) FROM public.purchase_order_items i JOIN public.purchase_orders p ON p.id=i.purchase_order_id WHERE p.operational_status='scheduled'
 UNION ALL SELECT 'scheduled_route_lines',count(*) FROM public.route_lines l JOIN public.routes r ON r.id=l.route_id WHERE r.status='scheduled'
) SELECT * FROM checks ORDER BY check_name;
