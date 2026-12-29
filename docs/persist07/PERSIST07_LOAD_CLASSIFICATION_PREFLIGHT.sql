-- P07.3B.1 — classify existing T2 load chain and current permission state.
-- READ ONLY. No identifiers, personal data, stock mutations, or inferred approvals.
BEGIN TRANSACTION READ ONLY;
WITH load_facts AS (
 SELECT l.id,l.previous_load_id,l.created_at,
        (l.previous_load_id IS NOT NULL) AS is_successor,
        (f.id IS NOT NULL AND f.status='active') AS active_fleet,
        (p.id IS NOT NULL AND p.is_active AND p.role::text='driver') AS active_driver,
        (c.id IS NOT NULL) AS has_cloud_shadow,
        (r.load_id IS NOT NULL) AS has_readiness,
        COALESCE(r.physically_empty_certified,false) AS empty_certified,
        COALESCE(r.balance_zero_verified,false) AS zero_balance_certified,
        (r.reviewed_at IS NOT NULL) AS reviewed,
        (r.reviewed_at IS NOT NULL AND EXISTS (
          SELECT 1 FROM public.profiles rp
          WHERE rp.id=r.reviewed_by AND rp.is_active
        )) AS reviewer_active,
        (r.reviewed_at IS NOT NULL AND EXISTS (
          SELECT 1 FROM t2.operational_duties d
          WHERE d.profile_id=r.reviewed_by AND d.duty_code='AUXILIAR'
            AND d.assigned_at<=r.reviewed_at
            AND (d.revoked_at IS NULL OR d.revoked_at>=r.reviewed_at)
            AND (d.valid_until IS NULL OR d.valid_until>r.reviewed_at)
        )) AS reviewer_eligible_at_review,
        (l.previous_load_id IS NOT NULL AND EXISTS (
          SELECT 1 FROM t2.permission_operations o
          WHERE o.operation_type='load.create_next'
            AND o.result_json->>'load_id'=l.id::text
        )) AS has_create_next_receipt
 FROM t2.loads l
 LEFT JOIN public.fleet_units f ON f.id=l.fleet_unit_id
 LEFT JOIN public.profiles p ON p.id=l.assigned_driver_profile_id
 LEFT JOIN persist06_cloud_inventory.loads c ON c.id=l.id
 LEFT JOIN t2.load_readiness r ON r.load_id=l.id
), metrics AS (
 SELECT
  (SELECT count(*) FROM load_facts) AS loads_total,
  (SELECT count(*) FROM load_facts WHERE NOT is_successor) AS initial_loads,
  (SELECT count(*) FROM load_facts WHERE is_successor) AS successor_loads,
  (SELECT count(*) FROM load_facts WHERE active_fleet) AS loads_with_active_fleet,
  (SELECT count(*) FROM load_facts WHERE active_driver) AS loads_with_active_driver,
  (SELECT count(*) FROM load_facts WHERE has_cloud_shadow) AS cloud_shadow_loads,
  (SELECT count(*) FROM load_facts WHERE has_create_next_receipt) AS successors_with_create_next_receipt,
  (SELECT count(*) FROM load_facts WHERE has_readiness) AS loads_with_readiness,
  (SELECT count(*) FROM load_facts WHERE empty_certified AND zero_balance_certified) AS loads_certified_empty_and_zero,
  (SELECT count(*) FROM load_facts WHERE reviewer_eligible_at_review) AS readiness_reviews_with_eligible_auxiliar,
  (SELECT count(*) FROM t2.operational_duties) AS duty_rows,
  (SELECT count(*) FROM t2.operational_duties WHERE revoked_at IS NULL AND (valid_until IS NULL OR valid_until>clock_timestamp())) AS active_duties,
  (SELECT count(*) FROM t2.action_grants) AS grant_rows,
  (SELECT count(*) FROM t2.action_grants WHERE revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())) AS active_grants,
  (SELECT count(*) FROM t2.inventory_buckets) AS stock_rows,
  (SELECT count(*) FROM t2.inventory_demands) AS demand_rows,
  (SELECT count(*) FROM t2.inventory_reservations) AS reservation_rows,
  (SELECT enabled FROM persist06_cloud_gate.control) AS cloud_ro,
  (SELECT enabled FROM persist06_cloud_gate.write_control) AS cloud_rw,
  (SELECT enabled FROM persist06_cloud_gate.evidence_control) AS cloud_evidence
)
SELECT 'loads_total' AS check_name, loads_total::text AS observed, 'Existing T2 load records; classification only' AS interpretation FROM metrics
UNION ALL SELECT 'initial_loads',initial_loads::text,'Loads without predecessor' FROM metrics
UNION ALL SELECT 'successor_loads',successor_loads::text,'Loads linked to a predecessor' FROM metrics
UNION ALL SELECT 'loads_with_active_fleet',loads_with_active_fleet::text,'Current fleet status check' FROM metrics
UNION ALL SELECT 'loads_with_active_driver',loads_with_active_driver::text,'Current driver profile and role check' FROM metrics
UNION ALL SELECT 'cloud_shadow_loads',cloud_shadow_loads::text,'Matching rows in P06 Cloud inventory' FROM metrics
UNION ALL SELECT 'successors_with_create_next_receipt',successors_with_create_next_receipt::text,'Successor creation receipt exists' FROM metrics
UNION ALL SELECT 'loads_with_readiness',loads_with_readiness::text,'Load readiness records present' FROM metrics
UNION ALL SELECT 'loads_certified_empty_and_zero',loads_certified_empty_and_zero::text,'Historical physical-empty and zero-balance certifications' FROM metrics
UNION ALL SELECT 'readiness_reviews_with_eligible_auxiliar',readiness_reviews_with_eligible_auxiliar::text,'Reviewer had active AUXILIAR duty at review time' FROM metrics
UNION ALL SELECT 'duty_rows',duty_rows::text,'Historical duty records' FROM metrics
UNION ALL SELECT 'active_duties',active_duties::text,'Currently effective duties' FROM metrics
UNION ALL SELECT 'grant_rows',grant_rows::text,'Historical per-load action grants' FROM metrics
UNION ALL SELECT 'active_grants',active_grants::text,'Currently effective per-load action grants' FROM metrics
UNION ALL SELECT 'stock_rows',stock_rows::text,'T2 stock rows; zero is not an independent physical audit' FROM metrics
UNION ALL SELECT 'demand_rows',demand_rows::text,'T2 demand rows' FROM metrics
UNION ALL SELECT 'reservation_rows',reservation_rows::text,'T2 reservation rows' FROM metrics
UNION ALL SELECT 'cloud_ro',cloud_ro::text,'Cloud read gate; must remain false before cutover' FROM metrics
UNION ALL SELECT 'cloud_rw',cloud_rw::text,'Cloud write gate; must remain false before cutover' FROM metrics
UNION ALL SELECT 'cloud_evidence',cloud_evidence::text,'Cloud evidence gate; must remain false before cutover' FROM metrics
ORDER BY check_name;
COMMIT;
