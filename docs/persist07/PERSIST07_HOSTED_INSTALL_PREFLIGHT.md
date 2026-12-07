# PERSIST-07.3B.3.3B — Preflight de instalación (sin DDL)
Fecha: 2026-11-26. Proyecto: tvwjtuotawpamkgtiote.
Corte de código certificado: d07f70fdad5efcf4b037ad7cff65cd48b41533c9. Blob candidato: bf24c34c2684e4ac99028b802c5fc86bb3a36279.
## Evidencias
- Push [45911124365](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45911124365), PR [45911129963](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45911129963) y release ZIP [45911129967](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45911129967): SUCCESS. El job de migración PR instaló en PostgreSQL 17 desechable con login NOSUPERUSER y completó la suite.
- MCP: 87 migraciones remotas, 88 en corte, 0 ausentes, única pendiente 20261126205235_persist07_sales_order_replica.sql. Comparación de inventario, NO equivale a ejecutar la CLI dry-run.
- Catálogo MCP: current_user/session_user postgres, PostgreSQL 17.6; LOGIN, NOSUPERUSER, CREATEDB, CREATEROLE, BYPASSRLS, REPLICATION; CREATE en DB y public; USAGE auth, SELECT auth.sessions/public.profiles, REFERENCES public.profiles, EXECUTE auth.uid(); USAGE extensions y EXECUTE extensions.digest(bytea,text) con grant option: todos conformes. Tipos UUID, timestamptz, boolean, enum app_role verificados. Los roles administrator, buyer, t1_programmer, driver, qa_viewer existen. Authenticator puede SET a anon, authenticated y service_role.
- No existen los dos esquemas, los dos roles nuevos ni RPC public.p07_sales_*. Existen dependencias Auth, profiles y pgcrypto.
- ACL por defecto de postgres: public tablas/secuencias con grants a roles API; funciones public sólo postgres. Sin default ACL global observado. Se deben verificar ACL efectivos de nuevos objetos tras instalar.
- Baseline T1/Auth: public.profiles, purchase_orders, purchase_order_items tienen RLS=true, FORCE=false, owner postgres; auth.sessions RLS=true, FORCE=false, owner supabase_auth_admin.
## Security Advisors baseline
0 ERROR, 54 WARN (2 anon SECURITY DEFINER, 51 authenticated SECURITY DEFINER, 1 leaked password protection), 23 INFO (RLS enabled no policy). Las dos funciones anon son triggers existentes (farm_reference_media_prevent_reassignment y vehicle_mileage_fuel_logs_compute_reading); EXECUTE anon constatado, no prueba de exposición RPC explotable. Revisar en backlog T1, no modificar en este corte. No nuevos objetos P07 instalados. Después de instalar comparar findings por objeto y severidad, no sólo totales.
## Dry-run conectado pendiente
No hay Supabase CLI, psql ni credenciales de conexión directa disponibles en el entorno ejecutor. MCP no expone db push dry-run. Desde checkout exacto de este PR y sesión CLI autorizada:
```powershell
supabase --version
supabase migration list --help
supabase db push --help
supabase link --project-ref tvwjtuotawpamkgtiote
supabase migration list --linked
supabase db push --dry-run
```
Debe listar exactamente el candidato indicado; abortar ante cualquier otra migración. No ejecutar db push real, migration repair ni db reset. No compartir tokens ni contraseñas.
## Postflight preparado
Ejecutar scripts/qa/persist07SalesOrderReplicaHostedPostflight.readonly.sql sólo tras instalación autorizada, antes de cualquier carga. Todos los pass deben ser true; revisar predicados de las 18 políticas. Comparar cuatro objetos existentes con baseline. Verificar además configuración de exposición PostgREST: no exponer esquemas persist07_sales ni persist07_sales_api. Repetir Security Advisors. La comprobación de catálogo no sustituye pruebas Auth reales de lectura vacía y denegaciones con sesiones autorizadas; no crear usuarios ni usar datos reales en este preflight. No ejecutar RPC de escritura.
## Decisión
Precondiciones y conciliación de inventario conformes; dry-run CLI y contrato identidad SharePoint pendientes. No GO de instalación hasta dry-run y autorización explícita; sin respaldo por instrucción previa. Worker productivo permanece desactivado: no configurar credenciales Graph/service role, cron ni funciones de ejecución. La migración habilita las RPC de servicio por diseño; esto no constituye un kill switch SQL. No se ejecutó DDL/DML, no se modificó historial remoto, no se desplegó Netlify ni se fusionó el PR. El SQL postflight no ha sido ejecutado porque los objetos no existen todavía. Este commit añade sólo documentación y un script de verificación, no modifica candidato.
