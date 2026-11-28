-- Ejecutar únicamente después de la instalación autorizada, antes de cualquier alta.
-- Es inventario de catálogos; no sustituye una prueba con una sesión sin concesión.
BEGIN READ ONLY;
SELECT count(*) AS unexpected_profiles FROM public.profiles WHERE role::text='net09_viewer';
SELECT count(*) AS unexpected_grants FROM net09_t1_private.route_grants;
SELECT r.rolname, r.rolcanlogin, r.rolsuper, r.rolinherit, r.rolbypassrls,
       pg_has_role('authenticated',r.oid,'MEMBER') AS authenticated_member
FROM pg_roles r WHERE r.rolname='aveliza_net09_reader';
WITH targets(signature) AS (VALUES
 ('public.t1_ro_routes_by_date_v1(date,integer,integer)'),
 ('public.t1_ro_route_detail_v1(uuid,integer)'),
 ('net09_t1_private.list_routes(date,integer,integer)'),
 ('net09_t1_private.route_detail(uuid,integer)'),
 ('net09_t1_private.verified_actor()'))
SELECT signature, to_regprocedure(signature) IS NOT NULL AS object_exists,
       has_function_privilege('anon',to_regprocedure(signature),'EXECUTE') AS anon_execute,
       has_function_privilege('authenticated',to_regprocedure(signature),'EXECUTE') AS authenticated_execute,
       has_function_privilege('service_role',to_regprocedure(signature),'EXECUTE') AS service_role_execute
FROM targets ORDER BY signature;
SELECT has_schema_privilege('authenticated','net09_t1_private','USAGE') AS authenticated_schema_usage,
       has_table_privilege('authenticated','net09_t1_private.route_grants','SELECT') AS authenticated_grant_read,
       has_table_privilege('authenticated','net09_t1_private.route_grants','INSERT') AS authenticated_grant_insert,
       has_table_privilege('authenticated','net09_t1_private.route_grants','UPDATE') AS authenticated_grant_update,
       has_table_privilege('authenticated','net09_t1_private.route_grants','DELETE') AS authenticated_grant_delete;
SELECT relrowsecurity, relforcerowsecurity FROM pg_class
WHERE oid='net09_t1_private.route_grants'::regclass;
ROLLBACK;
