-- Administrative metadata only; run only after an authorized P07 installation.
BEGIN TRANSACTION READ ONLY;
SET LOCAL statement_timeout='15s';
SELECT c.relrowsecurity AND c.relforcerowsecurity AS grant_table_rls_forced,
 NOT has_table_privilege('anon',c.oid,'SELECT') AS anon_table_denied,
 NOT has_table_privilege('authenticated',c.oid,'SELECT') AS authenticated_table_denied,
 NOT has_table_privilege('service_role',c.oid,'SELECT') AS service_table_denied
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='p07_verified_scope' AND c.relname='order_grants';
SELECT p.proname,p.prosecdef AS security_definer,pg_get_userbyid(p.proowner) AS function_owner,
 NOT has_function_privilege('anon',p.oid,'EXECUTE') AS anon_denied,
 has_function_privilege('authenticated',p.oid,'EXECUTE') AS authenticated_allowed,
 NOT has_function_privilege('service_role',p.oid,'EXECUTE') AS service_denied
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname='public' AND p.proname IN ('p07_verified_order_scope_v1','p07_verified_order_granted_ids_v1')
ORDER BY p.proname;
SELECT count(*) AS object_grants_total FROM p07_verified_scope.order_grants;
SELECT enabled AS sales_worker_enabled FROM persist07_sales.worker_control;
COMMIT;
