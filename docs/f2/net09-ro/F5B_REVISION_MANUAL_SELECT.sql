-- F5B: PREPARADO, no ejecutado en alojamiento. Solo metadatos y catálogos.
-- Ejecutar en conexión autorizada y custodiar salida privada; NULL o falta de acceso no es PASS.
\set ON_ERROR_STOP on
BEGIN READ ONLY;

-- Rol de conexión y propiedades/membresías. Usar también pg_has_role para membresía efectiva.
SELECT current_database(),current_user,session_user,current_setting('server_version');
SELECT rolname,rolcanlogin,rolsuper,rolinherit,rolcreaterole,rolcreatedb,rolbypassrls
FROM pg_roles WHERE rolname IN ('postgres','anon','authenticated','service_role','authenticator','aveliza_p07_sales_reader','aveliza_p07_sales_writer','aveliza_net09_reader') ORDER BY rolname;
SELECT m.rolname AS member,p.rolname AS parent,a.admin_option,a.inherit_option,a.set_option
FROM pg_auth_members a JOIN pg_roles m ON m.oid=a.member JOIN pg_roles p ON p.oid=a.roleid
WHERE m.rolname IN ('postgres','anon','authenticated','service_role','authenticator','aveliza_p07_sales_reader','aveliza_p07_sales_writer','aveliza_net09_reader') OR p.rolname IN ('aveliza_p07_sales_reader','aveliza_p07_sales_writer','aveliza_net09_reader') ORDER BY 1,2;
SELECT m.rolname AS member,p.rolname AS target,pg_has_role(m.oid,p.oid,'MEMBER') AS member_effective,pg_has_role(m.oid,p.oid,'USAGE') AS privileges_inherited
FROM pg_roles m CROSS JOIN pg_roles p
WHERE m.rolname IN ('anon','authenticated','service_role','authenticator') AND p.rolname IN ('aveliza_p07_sales_reader','aveliza_p07_sales_writer','aveliza_net09_reader') ORDER BY 1,2;

-- La exposición efectiva de Data API se obtiene además del Dashboard, no solo de pg_settings.
SELECT n.nspname,n.nspacl,r.rolname,has_schema_privilege(r.oid,n.oid,'USAGE') AS usage_effective,has_schema_privilege(r.oid,n.oid,'CREATE') AS create_effective
FROM pg_namespace n CROSS JOIN pg_roles r WHERE n.nspname IN ('public','storage','t2','t2_inventory_qa','persist06_cloud_gate','persist07_identity_review','persist07_rpc_review','persist07_sales','persist07_sales_api','net09_t1_private') AND r.rolname IN ('anon','authenticated','service_role') ORDER BY 1,3;
SELECT name,setting FROM pg_settings WHERE name IN ('pgrst.db_schemas','pgrst.db_extra_search_path') ORDER BY name;

-- Tablas, vistas y particiones. Los privilegios efectivos incluyen PUBLIC y membresías.
SELECT n.nspname,c.relname,c.relkind,pg_get_userbyid(c.relowner) AS owner,c.relrowsecurity,c.relforcerowsecurity,c.reloptions,c.relacl,r.rolname,
 has_table_privilege(r.oid,c.oid,'SELECT') AS can_select,has_table_privilege(r.oid,c.oid,'INSERT') AS can_insert,
 has_table_privilege(r.oid,c.oid,'UPDATE') AS can_update,has_table_privilege(r.oid,c.oid,'DELETE') AS can_delete,
 CASE WHEN c.relkind IN ('v','m') THEN md5(pg_get_viewdef(c.oid,true)) END AS view_definition_md5
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN pg_roles r
WHERE n.nspname IN ('public','storage','t2','t2_inventory_qa','persist06_cloud_gate','persist07_identity_review','persist07_rpc_review','persist07_sales','persist07_sales_api','net09_t1_private') AND c.relkind IN ('r','p','v','m') AND r.rolname IN ('anon','authenticated','service_role') ORDER BY 1,2,9;
SELECT schemaname,tablename,policyname,permissive,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname IN ('public','storage','t2','t2_inventory_qa','persist06_cloud_gate','persist07_identity_review','persist07_rpc_review','persist07_sales','persist07_sales_api','net09_t1_private') ORDER BY 1,2,3;

-- Secuencias y privilegios Auth mínimos del instalador.
SELECT n.nspname,c.relname,pg_get_userbyid(c.relowner) AS owner,c.relacl,r.rolname,
 has_sequence_privilege(r.oid,c.oid,'USAGE') AS can_use,has_sequence_privilege(r.oid,c.oid,'SELECT') AS can_select,has_sequence_privilege(r.oid,c.oid,'UPDATE') AS can_update
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace CROSS JOIN pg_roles r
WHERE n.nspname IN ('public','storage','t2','t2_inventory_qa','persist06_cloud_gate','persist07_identity_review','persist07_rpc_review','persist07_sales','persist07_sales_api','net09_t1_private') AND c.relkind='S' AND r.rolname IN ('anon','authenticated','service_role') ORDER BY 1,2,5;
SELECT has_schema_privilege('postgres','auth','USAGE') AS auth_schema_usage,
 has_function_privilege('postgres','auth.uid()','EXECUTE') AS uid_execute,
 has_function_privilege('postgres','auth.jwt()','EXECUTE') AS jwt_execute,
 has_table_privilege('postgres','auth.sessions','SELECT') AS sessions_select;

-- Funciones/procedimientos, propietarios y EXECUTE efectivo; no se recuperan sus cuerpos.
SELECT n.nspname,p.oid::regprocedure AS signature,p.prokind,pg_get_userbyid(p.proowner) AS owner,p.prosecdef,p.proconfig,p.proacl,
 md5(pg_get_functiondef(p.oid)) AS definition_md5,r.rolname,has_function_privilege(r.oid,p.oid,'EXECUTE') AS execute_effective
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN pg_roles r
WHERE n.nspname IN ('public','storage','t2','t2_inventory_qa','persist06_cloud_gate','persist07_identity_review','persist07_rpc_review','persist07_sales','persist07_sales_api','net09_t1_private') AND p.prokind IN ('f','p') AND r.rolname IN ('anon','authenticated','service_role') ORDER BY 1,2,9;
SELECT pg_get_userbyid(d.defaclrole) AS owner,n.nspname,d.defaclobjtype,d.defaclacl
FROM pg_default_acl d LEFT JOIN pg_namespace n ON n.oid=d.defaclnamespace
WHERE n.nspname IN ('public','storage','t2','t2_inventory_qa','persist06_cloud_gate','persist07_identity_review','persist07_rpc_review','persist07_sales','persist07_sales_api','net09_t1_private') OR d.defaclnamespace=0 ORDER BY 1,2,3;
ROLLBACK;
