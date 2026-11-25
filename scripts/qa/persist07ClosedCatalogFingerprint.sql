-- Catalog only, no row contents. Compare effective ACLs, RLS, policies and function definitions.
-- An empty ACL is zero grants; never pass a zero-dimensional array to aclexplode.
-- NULL object ACL uses the owner/type default; explicit empty ACL stays empty.
WITH tables AS (
 SELECT c.oid,n.nspname,c.relname,c.relowner,c.relacl,c.relrowsecurity,c.relforcerowsecurity
 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
 WHERE c.relkind='r' AND (n.nspname IN ('public','t2') OR n.nspname LIKE 'persist06_cloud_%')
), fingerprint AS (
 SELECT 'table' AS kind,t.nspname||'.'||t.relname AS object,
 jsonb_build_array(pg_get_userbyid(t.relowner),t.relrowsecurity,t.relforcerowsecurity)::text AS detail FROM tables t
 UNION ALL
 SELECT 'table_acl',t.nspname||'.'||t.relname,jsonb_build_array(x.grantor,x.grantee,x.privilege_type,x.is_grantable)::text
 FROM tables t CROSS JOIN LATERAL aclexplode(CASE WHEN cardinality(coalesce(t.relacl,acldefault('r',t.relowner))) > 0 THEN coalesce(t.relacl,acldefault('r',t.relowner)) ELSE NULL::aclitem[] END) x
 UNION ALL
 SELECT 'column_acl',t.nspname||'.'||t.relname||'.'||a.attname,jsonb_build_array(x.grantor,x.grantee,x.privilege_type,x.is_grantable)::text
 FROM tables t JOIN pg_attribute a ON a.attrelid=t.oid AND a.attnum>0 AND NOT a.attisdropped
 CROSS JOIN LATERAL aclexplode(CASE WHEN cardinality(coalesce(a.attacl,'{}'::aclitem[])) > 0 THEN coalesce(a.attacl,'{}'::aclitem[]) ELSE NULL::aclitem[] END) x
 UNION ALL
 SELECT 'policy',schemaname||'.'||tablename||'.'||policyname,jsonb_build_array(permissive,roles,cmd,qual,with_check)::text
 FROM pg_policies WHERE schemaname IN ('public','t2') OR schemaname LIKE 'persist06_cloud_%'
 UNION ALL
 SELECT 'function',n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
 jsonb_build_array(pg_get_userbyid(p.proowner),md5(pg_get_functiondef(p.oid)))::text
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='t2' OR n.nspname LIKE 'persist06_cloud_%'
 UNION ALL
 SELECT 'function_acl',n.nspname||'.'||p.proname||'('||pg_get_function_identity_arguments(p.oid)||')',
 jsonb_build_array(x.grantor,x.grantee,x.privilege_type,x.is_grantable)::text
 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
 CROSS JOIN LATERAL aclexplode(CASE WHEN cardinality(coalesce(p.proacl,acldefault('f',p.proowner))) > 0 THEN coalesce(p.proacl,acldefault('f',p.proowner)) ELSE NULL::aclitem[] END) x
 WHERE n.nspname='t2' OR n.nspname LIKE 'persist06_cloud_%'
 UNION ALL
 SELECT 'schema_acl',n.nspname,jsonb_build_array(x.grantor,x.grantee,x.privilege_type,x.is_grantable)::text
 FROM pg_namespace n CROSS JOIN LATERAL aclexplode(CASE WHEN cardinality(coalesce(n.nspacl,acldefault('n',n.nspowner))) > 0 THEN coalesce(n.nspacl,acldefault('n',n.nspowner)) ELSE NULL::aclitem[] END) x
 WHERE n.nspname IN ('public','t2','extensions') OR n.nspname LIKE 'persist06_cloud_%'
)
SELECT kind,object,detail FROM fingerprint ORDER BY kind,object,detail;
