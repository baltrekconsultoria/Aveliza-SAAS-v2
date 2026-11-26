-- PERSIST-07.3B.3.3C post-install verification, hosted project only.
-- Review-only. Run after authorized install and before any worker or real data.
-- No changes to DB or migration history. Run as postgres; all checks must be true.
BEGIN TRANSACTION READ ONLY;

-- Migration recorded once, complete history retained.
SELECT 'migration_history' AS check_name,
  (count(*)=88 AND count(*) FILTER (WHERE version='20261126205235' AND name='persist07_sales_order_replica')=1) AS pass
FROM supabase_migrations.schema_migrations;

-- All expected tables, RLS + FORCE RLS, no extras.
WITH expected(name) AS (VALUES ('source_sync_runs'),('source_cursors'),('replication_state'),('sales_order_headers'),('sales_order_header_versions'),('sales_order_lines'),('sales_order_line_versions'),('sales_order_sync_issues'),('sync_page_receipts'),('sales_order_overrides'),('sales_order_override_events')),
 actual AS (SELECT c.relname::text AS name,c.relrowsecurity,c.relforcerowsecurity
   FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
   WHERE n.nspname='persist07_sales' AND c.relkind IN ('r','p'))
SELECT 'table:'||coalesce(e.name,a.name) AS check_name,
  coalesce(e.name IS NOT NULL AND a.name IS NOT NULL AND a.relrowsecurity AND a.relforcerowsecurity,false) AS pass
FROM expected e FULL JOIN actual a USING(name) ORDER BY 1;

-- Effective ACL including inherited permissions and column grants.
SELECT 'no_direct_table_acl:'||r.rolname||':'||c.relname AS check_name,
 NOT (has_table_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
      OR has_any_column_privilege(r.oid,c.oid,'SELECT,INSERT,UPDATE,REFERENCES')) AS pass
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
CROSS JOIN pg_roles r
WHERE n.nspname='persist07_sales' AND c.relkind IN ('r','p')
 AND r.rolname IN ('anon','authenticated','service_role') ORDER BY 1;

-- Closed private data schema; API schema usage only for required wrappers.
SELECT 'schema_acl:'||r AS check_name,
 NOT has_schema_privilege(r,'persist07_sales','USAGE,CREATE')
 AND NOT has_schema_privilege(r,'persist07_sales_api','CREATE')
 AND has_schema_privilege(r,'persist07_sales_api','USAGE')=(r<>'anon') AS pass
FROM unnest(ARRAY['anon','authenticated','service_role']) AS roles(r);

-- Internal roles: least privilege; no lingering SET membership for migration or API logins.
WITH expected(name) AS (VALUES ('aveliza_p07_sales_reader'),('aveliza_p07_sales_writer'))
SELECT 'role:'||e.name AS check_name,
 coalesce(NOT r.rolcanlogin AND NOT r.rolsuper AND NOT r.rolinherit
 AND NOT r.rolcreatedb AND NOT r.rolcreaterole AND NOT r.rolbypassrls AND NOT r.rolreplication
 AND NOT has_schema_privilege(r.oid,'persist07_sales_api','CREATE')
 AND NOT pg_has_role('postgres',r.oid,'SET')
 AND NOT pg_has_role('authenticator',r.oid,'MEMBER')
 AND NOT pg_has_role('anon',r.oid,'MEMBER')
 AND NOT pg_has_role('authenticated',r.oid,'MEMBER')
 AND NOT pg_has_role('service_role',r.oid,'MEMBER'),false) AS pass
FROM expected e LEFT JOIN pg_roles r ON r.rolname=e.name;

-- Exact functions, definer/invoker, owner, pinned search path and effective web ACL.
WITH expected(signature,definer,owner_name,allowed) AS (VALUES
 ('public.p07_sales_orders_read(text,integer,integer)',false,'postgres','authenticated'),
 ('public.p07_sales_sync_start(uuid,text,text,text)',false,'postgres','service_role'),
 ('public.p07_sales_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean)',false,'postgres','service_role'),
 ('public.p07_sales_sync_fail(uuid,text)',false,'postgres','service_role'),
 ('persist07_sales_api.sales_orders_read(text,integer,integer)',true,'aveliza_p07_sales_reader','authenticated'),
 ('persist07_sales_api.sync_start(uuid,text,text,text)',true,'aveliza_p07_sales_writer','service_role'),
 ('persist07_sales_api.sync_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean)',true,'aveliza_p07_sales_writer','service_role'),
 ('persist07_sales_api.sync_fail(uuid,text)',true,'aveliza_p07_sales_writer','service_role'),
 ('persist07_sales_api.can_read_orders()',true,'postgres','none'),
 ('persist07_sales_api.audit_override_change()',true,'postgres','none'),
 ('persist07_sales_api.prevent_override_audit_mutation()',false,'postgres','none')
)
SELECT 'function:'||e.signature AS check_name,
 coalesce(p.prosecdef=e.definer AND pg_get_userbyid(p.proowner)=e.owner_name
 AND ('search_path=""'=ANY(p.proconfig) OR 'search_path='=ANY(p.proconfig))
 AND NOT has_function_privilege('anon',p.oid,'EXECUTE')
 AND has_function_privilege('authenticated',p.oid,'EXECUTE')=(e.allowed='authenticated')
 AND has_function_privilege('service_role',p.oid,'EXECUTE')=(e.allowed='service_role'),false) AS pass
FROM expected e LEFT JOIN pg_proc p ON p.oid=to_regprocedure(e.signature) ORDER BY 1;

SELECT 'function_inventory' AS check_name,
 (count(*) FILTER (WHERE n.nspname='persist07_sales_api')=7
 AND count(*) FILTER (WHERE n.nspname='public' AND p.proname LIKE 'p07_sales_%')=4) AS pass
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='persist07_sales_api' OR (n.nspname='public' AND p.proname LIKE 'p07_sales_%');

-- Policies: 12 writer policies, 6 reader policies; inspect exact predicates too.
SELECT 'policy_inventory' AS check_name,
 count(*)=18
 AND count(*) FILTER (WHERE roles=ARRAY['aveliza_p07_sales_reader']::name[] AND cmd='SELECT')=6
 AND count(*) FILTER (WHERE roles=ARRAY['aveliza_p07_sales_writer']::name[])=12 AS pass
FROM pg_policies WHERE schemaname='persist07_sales';
SELECT tablename,policyname,roles,cmd,qual,with_check FROM pg_policies WHERE schemaname='persist07_sales' ORDER BY 1,2;

-- Read/insert/update matrix for private roles, no delete/truncate or other mutation.
WITH expected(name,reader,writer_select,writer_insert,writer_update) AS (VALUES
 ('source_sync_runs',false,true,true,true),
 ('source_cursors',false,true,true,true),
 ('replication_state',true,true,true,true),
 ('sales_order_headers',true,true,true,true),
 ('sales_order_header_versions',false,true,true,false),
 ('sales_order_lines',true,true,true,true),
 ('sales_order_line_versions',false,true,true,false),
 ('sales_order_sync_issues',true,true,true,true),
 ('sync_page_receipts',false,true,true,false),
 ('sales_order_overrides',true,false,false,false),
 ('sales_order_override_events',true,false,false,false)
)
SELECT 'internal_acl:'||e.name AS check_name,
 coalesce(has_table_privilege('aveliza_p07_sales_reader',c.oid,'SELECT')=e.reader
 AND NOT has_table_privilege('aveliza_p07_sales_reader',c.oid,'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN')
 AND has_table_privilege('aveliza_p07_sales_writer',c.oid,'SELECT')=e.writer_select
 AND has_table_privilege('aveliza_p07_sales_writer',c.oid,'INSERT')=e.writer_insert
 AND has_table_privilege('aveliza_p07_sales_writer',c.oid,'UPDATE')=e.writer_update
 AND NOT has_table_privilege('aveliza_p07_sales_writer',c.oid,'DELETE,TRUNCATE,REFERENCES,TRIGGER,MAINTAIN'),false) AS pass
FROM expected e LEFT JOIN pg_class c ON c.oid=to_regclass('persist07_sales.'||e.name) ORDER BY 1;

-- All 11 tables empty before activation. No synthetic or productive inserts.
SELECT 'empty:source_sync_runs' AS check_name, count(*)=0 AS pass FROM persist07_sales.source_sync_runs
UNION ALL
SELECT 'empty:source_cursors' AS check_name, count(*)=0 AS pass FROM persist07_sales.source_cursors
UNION ALL
SELECT 'empty:replication_state' AS check_name, count(*)=0 AS pass FROM persist07_sales.replication_state
UNION ALL
SELECT 'empty:sales_order_headers' AS check_name, count(*)=0 AS pass FROM persist07_sales.sales_order_headers
UNION ALL
SELECT 'empty:sales_order_header_versions' AS check_name, count(*)=0 AS pass FROM persist07_sales.sales_order_header_versions
UNION ALL
SELECT 'empty:sales_order_lines' AS check_name, count(*)=0 AS pass FROM persist07_sales.sales_order_lines
UNION ALL
SELECT 'empty:sales_order_line_versions' AS check_name, count(*)=0 AS pass FROM persist07_sales.sales_order_line_versions
UNION ALL
SELECT 'empty:sales_order_sync_issues' AS check_name, count(*)=0 AS pass FROM persist07_sales.sales_order_sync_issues
UNION ALL
SELECT 'empty:sync_page_receipts' AS check_name, count(*)=0 AS pass FROM persist07_sales.sync_page_receipts
UNION ALL
SELECT 'empty:sales_order_overrides' AS check_name, count(*)=0 AS pass FROM persist07_sales.sales_order_overrides
UNION ALL
SELECT 'empty:sales_order_override_events' AS check_name, count(*)=0 AS pass FROM persist07_sales.sales_order_override_events;

-- Existing T1/Auth objects still present with RLS. Compare to preflight baseline.
SELECT n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity,pg_get_userbyid(c.relowner) AS owner
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE (n.nspname='public' AND c.relname IN ('profiles','purchase_orders','purchase_order_items'))
 OR (n.nspname='auth' AND c.relname='sessions') ORDER BY 1,2;

ROLLBACK;
