-- F5B: diagnóstico adicional de columnas y funciones trigger; solo metadatos.
-- PREPARADO, no ejecutado en esta sesión. Custodiar resultados en canal privado.
SELECT n.nspname,c.relname,a.attname,a.attacl,r.rolname,
 has_table_privilege(r.oid,c.oid,'SELECT') AS table_select,
 has_column_privilege(r.oid,c.oid,a.attnum,'SELECT') AS column_select,
 has_table_privilege(r.oid,c.oid,'INSERT') AS table_insert,
 has_column_privilege(r.oid,c.oid,a.attnum,'INSERT') AS column_insert,
 has_table_privilege(r.oid,c.oid,'UPDATE') AS table_update,
 has_column_privilege(r.oid,c.oid,a.attnum,'UPDATE') AS column_update,
 has_table_privilege(r.oid,c.oid,'REFERENCES') AS table_references,
 has_column_privilege(r.oid,c.oid,a.attnum,'REFERENCES') AS column_references
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
JOIN pg_attribute a ON a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
CROSS JOIN pg_roles r
WHERE n.nspname IN ('public','storage','t2','t2_inventory_qa','persist06_cloud_gate','persist07_identity_review','persist07_rpc_review','persist07_sales','persist07_sales_api')
 AND c.relkind IN ('r','p','v','m') AND r.rolname IN ('anon','authenticated','service_role')
 AND (a.attacl IS NOT NULL
  OR (has_column_privilege(r.oid,c.oid,a.attnum,'SELECT') AND NOT has_table_privilege(r.oid,c.oid,'SELECT'))
  OR (has_column_privilege(r.oid,c.oid,a.attnum,'INSERT') AND NOT has_table_privilege(r.oid,c.oid,'INSERT'))
  OR (has_column_privilege(r.oid,c.oid,a.attnum,'UPDATE') AND NOT has_table_privilege(r.oid,c.oid,'UPDATE'))
  OR (has_column_privilege(r.oid,c.oid,a.attnum,'REFERENCES') AND NOT has_table_privilege(r.oid,c.oid,'REFERENCES')))
ORDER BY n.nspname,c.relname,a.attname,r.rolname;

SELECT p.oid::regprocedure AS signature,pg_get_function_result(p.oid) AS result_type,
 pg_get_userbyid(p.proowner) AS owner,p.prosecdef,p.proconfig,p.proacl,
 md5(pg_get_functiondef(p.oid)) AS definition_md5,r.rolname,
 has_function_privilege(r.oid,p.oid,'EXECUTE') AS execute_effective
FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace CROSS JOIN pg_roles r
WHERE n.nspname='public' AND p.proname IN ('farm_reference_media_prevent_reassignment','vehicle_mileage_fuel_logs_compute_reading')
 AND r.rolname IN ('anon','authenticated','service_role') ORDER BY 1,8;

SELECT n.nspname,c.relname,t.tgname,t.tgenabled,p.oid::regprocedure AS trigger_function,
 pg_get_triggerdef(t.oid,true) AS definition
FROM pg_trigger t JOIN pg_class c ON c.oid=t.tgrelid JOIN pg_namespace n ON n.oid=c.relnamespace JOIN pg_proc p ON p.oid=t.tgfoid
WHERE NOT t.tgisinternal AND p.oid IN (to_regprocedure('public.farm_reference_media_prevent_reassignment()'),to_regprocedure('public.vehicle_mileage_fuel_logs_compute_reading()'))
ORDER BY n.nspname,c.relname,t.tgname;
-- Alcance de creación de triggers y tablas temporales de roles API.
-- La posibilidad de TEMP no demuestra por sí sola acceso SQL arbitrario.
SELECT r.rolname,r.rolcanlogin,has_database_privilege(r.rolname,current_database(),'TEMP') AS database_temp,
       has_table_privilege(r.oid,'public.farm_reference_media'::regclass,'TRIGGER') AS farm_trigger,
       has_table_privilege(r.oid,'public.vehicle_mileage_fuel_logs'::regclass,'TRIGGER') AS mileage_trigger
FROM pg_roles r WHERE r.rolname IN ('anon','authenticated','service_role') ORDER BY r.rolname;
SELECT n.nspname,r.rolname,has_schema_privilege(r.oid,n.oid,'CREATE') AS can_create
FROM pg_namespace n CROSS JOIN pg_roles r
WHERE r.rolname IN ('anon','authenticated','service_role')
 AND n.nspname NOT LIKE 'pg_%' AND n.nspname <> 'information_schema'
 AND has_schema_privilege(r.oid,n.oid,'CREATE') ORDER BY n.nspname,r.rolname;
