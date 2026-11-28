-- Inventario para preflight o postflight, no ejecutado en alojamiento.
-- Ejecutar con psql -X -v ON_ERROR_STOP=1 y guardar la salida en canal privado.
BEGIN READ ONLY;
SELECT current_timestamp AS captured_at, current_database(), current_user, session_user,
       current_setting('server_version') AS postgres_version;
SELECT version, name FROM supabase_migrations.schema_migrations ORDER BY version;
SELECT count(*) AS migration_count, md5(string_agg(version, ',' ORDER BY version)) AS versions_md5
FROM supabase_migrations.schema_migrations;
SELECT rolname, rolcanlogin, rolsuper, rolinherit, rolcreaterole, rolcreatedb, rolbypassrls
FROM pg_roles WHERE rolname IN ('postgres','anon','authenticated','service_role','authenticator','aveliza_net09_reader') ORDER BY rolname;
SELECT member.rolname AS member, parent.rolname AS granted_role, m.admin_option, m.inherit_option, m.set_option
FROM pg_auth_members m JOIN pg_roles member ON member.oid=m.member JOIN pg_roles parent ON parent.oid=m.roleid
WHERE member.rolname IN ('postgres','anon','authenticated','service_role','authenticator','aveliza_net09_reader')
   OR parent.rolname='aveliza_net09_reader' ORDER BY 1,2;
SELECT n.nspname, c.relname, c.relkind, pg_get_userbyid(c.relowner) AS owner,
       c.relrowsecurity, c.relforcerowsecurity, c.relacl
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname IN ('public','storage','net09_t1_private') AND c.relkind IN ('r','p','v','m') ORDER BY 1,2;
SELECT schemaname, tablename, policyname, permissive, roles, cmd, qual, with_check
FROM pg_policies WHERE schemaname IN ('public','storage','net09_t1_private') ORDER BY 1,2,3;
SELECT n.nspname, p.oid::regprocedure AS signature, pg_get_userbyid(p.proowner) AS owner,
       p.prosecdef, p.proconfig, p.proacl, md5(pg_get_functiondef(p.oid)) AS definition_md5
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
WHERE n.nspname IN ('public','net09_t1_private','t2','t2_inventory_qa','persist06_cloud_gate','persist07_identity_review','persist07_rpc_review')
  AND p.prokind='f' ORDER BY 1,2;
SELECT nspname, nspacl FROM pg_namespace WHERE nspname IN ('public','storage','net09_t1_private','t2','t2_inventory_qa','persist06_cloud_gate','persist07_identity_review','persist07_rpc_review') ORDER BY 1;
SELECT name, setting FROM pg_settings WHERE name IN ('pgrst.db_schemas','pgrst.db_extra_search_path') ORDER BY name;
SELECT count(*) AS net09_profiles FROM public.profiles WHERE role::text='net09_viewer';
-- La exposición efectiva de PostgREST y Security Advisors se verifican también
-- mediante configuración administrativa: pg_settings puede no contenerlos.
ROLLBACK;
