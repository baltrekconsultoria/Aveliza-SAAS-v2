-- F2-T2-INT-01: PRE-FLIGHT SOLO LECTURA del proyecto Supabase compartido.
-- Uso: SQL Editor del proyecto autorizado / cuenta TI con lectura de catalogo.
-- No cambia roles, esquemas, RLS, datos, sesiones ni funciones.
-- No exponer registros de usuarios ni JWT al guardar evidencia.
-- Ejecutar al inicio de cada gate de integracion.

SELECT
  current_database() AS database_name,
  current_setting('server_version') AS postgres_version,
  now() AS inspected_at;

SELECT
  n.nspname AS schema_name,
  c.relname AS object_name,
  c.relrowsecurity AS rls_enabled,
  c.relforcerowsecurity AS force_rls,
  (SELECT count(*)::int FROM pg_policies p
   WHERE p.schemaname = n.nspname AND p.tablename = c.relname) AS policy_count
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind = 'r'
  AND n.nspname IN ('t2', 't2_p06_qa')
ORDER BY schema_name, object_name;

SELECT
  nspname AS schema_name,
  has_schema_privilege('anon', oid, 'USAGE') AS anon_usage,
  has_schema_privilege('authenticated', oid, 'USAGE') AS authenticated_usage
FROM pg_namespace
WHERE nspname IN ('t2', 't2_p06_qa')
ORDER BY schema_name;

SELECT
  n.nspname AS schema_name,
  p.proname AS function_name,
  p.prosecdef AS security_definer,
  has_function_privilege('anon', p.oid, 'EXECUTE') AS anon_execute,
  has_function_privilege('authenticated', p.oid, 'EXECUTE') AS authenticated_execute
FROM pg_proc p
JOIN pg_namespace n ON n.oid = p.pronamespace
WHERE n.nspname = 't2'
ORDER BY function_name;

-- Totales agregados: no devuelve IDs, perfiles ni contenido comercial.
SELECT 't2.loads' AS object_name, count(*)::int AS total_rows FROM t2.loads
UNION ALL SELECT 't2.action_grants', count(*)::int FROM t2.action_grants
UNION ALL SELECT 't2.operational_duties', count(*)::int FROM t2.operational_duties
UNION ALL SELECT 't2.permission_operations', count(*)::int FROM t2.permission_operations
UNION ALL SELECT 't2.permission_audit_events', count(*)::int FROM t2.permission_audit_events
ORDER BY object_name;

-- Si cualquiera de los esquemas T2 falta, DETENER y consultar las migraciones
-- del proyecto actual: esta consulta no debe utilizarse para crearlos.
