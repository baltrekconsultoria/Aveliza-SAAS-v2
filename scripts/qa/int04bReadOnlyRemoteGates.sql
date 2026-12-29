-- INT04B live READ-ONLY status for shared Aveliza Supabase.
-- SELECT only: never attempts repair, rollout, grants, DML or DDL.
WITH expected_functions(signature,md5_expected) AS (
  VALUES
  ('t2.private_subject_eligible(uuid,uuid,text)','1b2d4753e95df49f72d2311934e4d0f2'),
  ('t2.private_permission_command(uuid,text,jsonb,uuid)','b388a3e7a2ec4fd409988da5780a5b31'),
  ('t2.private_revoke_preview(uuid,uuid,text)','a22845dbe651358221e5cda3ad668f86')
), live_fn AS (
 SELECT e.signature, e.md5_expected, to_regprocedure(e.signature) AS oid
 FROM expected_functions e
)
SELECT
  (SELECT count(*) FROM supabase_migrations.schema_migrations
     WHERE version IN ('20261120234559','20261120234927'))=2
     AS db02_original_versions_recorded,
  NOT EXISTS(SELECT 1 FROM live_fn WHERE oid IS NULL OR
     md5(pg_get_functiondef(oid)) IS DISTINCT FROM md5_expected)
     AS g1_functions_match_reviewed_versions,
  NOT EXISTS(SELECT 1 FROM live_fn WHERE oid IS NULL OR
     has_function_privilege('anon',oid,'EXECUTE') OR
     has_function_privilege('authenticated',oid,'EXECUTE') OR
     has_function_privilege('service_role',oid,'EXECUTE'))
     AS t2_private_functions_denied_to_data_api_roles,
  (SELECT count(*)::int FROM information_schema.tables
     WHERE table_schema='t2' AND table_type='BASE TABLE') AS t2_tables,
  (SELECT count(*)::int FROM information_schema.tables
     WHERE table_schema='t2' AND table_name LIKE 'inventory_%') AS inventory_tables,
  to_regprocedure('t2.private_inventory_command(uuid,text,jsonb,uuid)') IS NULL
     AS inventory_command_not_deployed,
  EXISTS(SELECT 1 FROM pg_constraint
     WHERE conrelid='public.purchase_order_items'::regclass
       AND confrelid='public.purchase_orders'::regclass AND contype='f')
     AS t1_purchase_item_to_order_fk_verified,
  EXISTS(SELECT 1 FROM pg_constraint
     WHERE conrelid='public.routes'::regclass
       AND confrelid='public.purchase_orders'::regclass AND contype='f')
     AS t1_route_to_purchase_fk_verified;
