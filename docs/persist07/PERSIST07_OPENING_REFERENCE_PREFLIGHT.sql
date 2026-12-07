-- Parameterized, read-only manifest-reference preflight for the shared database.
-- Bind $1 as JSONB via trusted TI tooling, after structural validation.
-- Only aggregate findings; no INSERT/UPDATE/DELETE, no approval or stock inference.
WITH input AS (SELECT $1::jsonb AS m),
loads AS (SELECT l.* FROM input CROSS JOIN LATERAL jsonb_to_recordset(m->'loads') l(id uuid,fleet_unit_id uuid,driver_profile_id uuid,capacity_jabas bigint)),
lots AS (SELECT l.* FROM input CROSS JOIN LATERAL jsonb_to_recordset(m->'lots') l(id uuid,purchase_order_id uuid,purchase_order_item_id uuid,commercial_version integer,product_ref text)),
duties AS (SELECT d.* FROM input CROSS JOIN LATERAL jsonb_to_recordset(m->'duties') d(profile_id uuid,duty_code text)),
domain_grants AS (SELECT g.* FROM input CROSS JOIN LATERAL jsonb_to_recordset(m->'grants') g(actor uuid,module text,context_id uuid,operation text)),
load_grants AS (SELECT g.* FROM input CROSS JOIN LATERAL jsonb_to_recordset(m->'load_grants') g(profile_id uuid,load_id uuid,action_code text)),
routes AS (SELECT r.* FROM input CROSS JOIN LATERAL jsonb_to_recordset(m->'routes') r(id uuid,load_id uuid,driver_profile_id uuid)),
checks AS (
 SELECT 'load_inactive_or_missing_unit' AS check_name,count(*) AS records FROM loads l LEFT JOIN public.fleet_units f ON f.id=l.fleet_unit_id AND f.status='active' WHERE f.id IS NULL
 UNION ALL SELECT 'load_missing_active_driver_or_unique_assignment',count(*) FROM loads l WHERE NOT EXISTS(SELECT 1 FROM public.profiles p WHERE p.id=l.driver_profile_id AND p.is_active AND p.role::text='driver') OR (SELECT count(*) FROM public.drivers d JOIN public.driver_fleet_assignments a ON a.driver_id=d.id WHERE d.profile_id=l.driver_profile_id AND d.status='active' AND a.fleet_unit_id=l.fleet_unit_id AND a.start_date<=current_date AND a.end_date IS NULL)<>1
 UNION ALL SELECT 'existing_t2_load_conflict',count(*) FROM loads l JOIN t2.loads t ON t.id=l.id WHERE t.fleet_unit_id IS DISTINCT FROM l.fleet_unit_id OR t.assigned_driver_profile_id IS DISTINCT FROM l.driver_profile_id
 UNION ALL SELECT 'existing_p06_load_requires_classification',count(*) FROM loads l JOIN persist06_cloud_inventory.loads t ON t.id=l.id
 UNION ALL SELECT 'lot_missing_or_mismatched_purchase_line',count(*) FROM lots l LEFT JOIN public.purchase_orders p ON p.id=l.purchase_order_id LEFT JOIN public.purchase_order_items i ON i.id=l.purchase_order_item_id AND i.purchase_order_id=l.purchase_order_id WHERE p.id IS NULL OR i.id IS NULL
 UNION ALL SELECT 'lot_stale_commercial_version',count(*) FROM lots l JOIN public.purchase_orders p ON p.id=l.purchase_order_id WHERE p.commercial_version IS DISTINCT FROM l.commercial_version
 UNION ALL SELECT 'lot_non_scheduled_requires_functional_review',count(*) FROM lots l JOIN public.purchase_orders p ON p.id=l.purchase_order_id WHERE p.operational_status IS DISTINCT FROM 'scheduled'
 UNION ALL SELECT 'duty_inactive_or_missing_profile',count(*) FROM duties d LEFT JOIN public.profiles p ON p.id=d.profile_id AND p.is_active WHERE p.id IS NULL OR p.role::text='qa_viewer' OR (d.duty_code='CHOFER' AND p.role::text<>'driver')
 UNION ALL SELECT 'load_grant_inactive_or_missing_profile',count(*) FROM load_grants g LEFT JOIN public.profiles p ON p.id=g.profile_id AND p.is_active WHERE p.id IS NULL OR p.role::text='qa_viewer'
 UNION ALL SELECT 'domain_grant_role_or_route_mismatch',count(*) FROM domain_grants g LEFT JOIN public.profiles p ON p.id=g.actor AND p.is_active LEFT JOIN routes r ON g.module='REPARTO' AND r.id=g.context_id
 WHERE p.id IS NULL OR (g.module IN ('DISPATCH','RECEPTION') AND p.role::text<>'administrator') OR (g.module='REPARTO' AND NOT ((p.role::text='administrator' AND g.operation IN ('READ','ACCEPT')) OR (p.role::text='driver' AND g.operation<>'ACCEPT' AND r.driver_profile_id=g.actor AND EXISTS(SELECT 1 FROM duties d WHERE d.profile_id=g.actor AND d.duty_code='CHOFER'))))
 UNION ALL SELECT 'existing_stock_or_lot_or_route_id_requires_classification',count(*) FROM input CROSS JOIN LATERAL (
 SELECT 1 FROM jsonb_to_recordset(m->'stock') s(id uuid) JOIN persist06_cloud_inventory.inventory_buckets b ON b.id=s.id
 UNION ALL SELECT 1 FROM lots l JOIN persist06_cloud_ops.reception_lots r ON r.id=l.id
 UNION ALL SELECT 1 FROM routes r JOIN persist06_cloud_ops.route_runs x ON x.id=r.id
 ) x
) SELECT * FROM checks ORDER BY check_name;
