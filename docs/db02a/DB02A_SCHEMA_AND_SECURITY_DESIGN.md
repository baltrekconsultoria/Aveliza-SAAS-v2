# DB-02-A | Diseño SQL de T2, relaciones, restricciones y RLS deny-by-default

> **CONTINUIDAD DB-02-B (2026-11-20):** [transacciones QA aisladas](../db02b/DB02B_TRANSACTIONS_RECONCILIATION_IDEMPOTENCY.md) añade pruebas con aperturas y saldos **ficticios**, función transaccional de transferencia, idempotencia por request y conciliación por producto+unidad (grano **solo de QA**). GitHub Actions [run #44784108122](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44784108122) **SUCCESS** en PostgreSQL 17 aislado. No se habilitaron GRANT/policies, roles, RPC productivas o migraciones Supabase. **No** confundir el prototipo con stock real ni autorización del Auxiliar.


**Verificación de CI (2026-11-20):** GitHub Actions PostgreSQL 17 desechable [run #44781606878](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44781606878) concluyó **SUCCESS**: compilación del diseño, 11 tablas con RLS+FORCE, 0 policies/grants a roles de cliente y pruebas FK/CHECK/CONTROL. Esto **no prueba lógica de saldos, autorización ni despliegue Supabase real**.

**Fecha:** 2026-11-20, Perú.  
**Estado:** **DRAFT PROTEGIDO EN GITHUB — NO MIGRACIÓN — NO APLICADO A SUPABASE**.  
**Base funcional:** [DB-01.4-C](../WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md), [DB-01.4-B](../WAREHOUSE_T2_DB014B_BALANCES_STATES_PERMISSIONS.md), [DB-01.3 transferencia directa](../WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md).  
**Fuente técnica:** esquema real de Supabase `tvwjtuotawpamkgtiote` inspeccionado en solo lectura y documentación actual de RLS.

## 1. Entregables

- [**SQL estructural protegido**](T2_SCHEMA_DRAFT_DO_NOT_APPLY.sql): 11 tablas con restricciones, índices, FKs, RLS + FORCE, revocaciones de privilegios y **sin** políticas, GRANT ni rutas de escritura. Contiene una **excepción intencional** dentro de `BEGIN` y termina en `ROLLBACK`; **no es ejecutable tal cual**.
- [Verificador estático](../../tools/db02a/verify-draft.cjs): aserciones de conjunto de tablas, guard, RLS, exclusión de `GRANT`/`CREATE POLICY`/`FUNCTION`/`INSERT`.
- [Smoke de PostgreSQL aislado](../../tools/db02a/isolated-postgres-smoke.sql): FKs, rechazo de cantidades negativas, CONTROL sin generar movimiento. **No usar en base del cliente**.
- [Workflow para PostgreSQL 17 desechable](../../.github/workflows/t2-db02a-isolated.yml): servicio aislado de GitHub Actions con tablas maestras ficticias; únicamente CI prepara una copia temporal **sin** fusible, compila SQL y comprueba RLS y ausencia de grants. No conecta con Supabase ni necesita claves de la base.
- [Plan de pruebas y gates](DB02A_TEST_PLAN.md).

**Política de despliegue:** No colocar `T2_SCHEMA_DRAFT_DO_NOT_APPLY.sql` en `supabase/migrations/`; antes de generar una migración real hay que acordar contratos pendientes, ejecutar `supabase migration new` con CLI revisado, inspeccionar SQL, hacer QA aislada, revisión de TI/datos y recibir aprobación específica.

## 2. Decisiones de SQL tomadas como propuestas (PT) y límites

| Elemento estructural | Modelo PT | Confirmación que respalda / incertidumbre |
|---|---|---|
| Esquema `t2` privado, no expuesto por defecto | Evita interferir con `public` y RPC QA; sin USAGE para cliente | La configuración de exposición API debe revisarse antes de cualquier integración. No se ha aprobado exponérselo al browser. |
| `t2.loads` | Una fila por `id_carga` distinto | **Confirmado:** nueva carga por salida; `previous_load_id` opcional, relación física de C-001 con C-002 condicionada. No existe FK a rutas T1. |
| `t2.locations` | Nodos físicos con tipo y referencia explícita | **Confirmado:** T2 móvil, Fijo, T1, cliente son conceptos distintos. Catálogo real Fijo, clientes y claves de SharePoint siguen pendientes; códigos no validados como reales. |
| `t2.operation_requests` | Envelope de idempotencia con `request_key` único y SHA-256 canónico | **PT:** no implementa replay ni lock; se requiere lógica de servidor de DB-02-B. |
| `t2.movements` | Un movimiento físico origen≠destino | **Confirmado principio:** cross-dock 1 movimiento/1 pesada; retorno, devolución y transferencia son hechos separados. `movement_kind` en texto sin enum final. |
| `t2.movement_lines` | Producto + cantidad `numeric` positiva + unidad | **Confirmado:** traslado directo T2→T2 solo por cantidades; no crear kg medidos falsos. Clasificación, condición, provenance y unidad autorizada aún PV. |
| `t2.load_events` | Registro de hechos de retorno, salida, etc. | **Confirmado separación conceptual**; nombres de estados, transiciones y permisos específicos aún PV. |
| `t2.weighing_evidence` | Pesadas operativas vinculadas a movimiento | **Confirmado:** sede con pesada, cross-dock directa con una; T2→T2 sin pesada nueva. Bruto/tara/neto reales y estabilidad todavía bloqueados por HW04. |
| `t2.control_checks` | Observación de repesada independiente con referencia a movimiento o pesada | **Confirmado:** CONTROL sin efectos en existencias, merma, liquidación, cobranza ni aprobación. Sin triggers a movimientos. |
| `t2.empty_certifications` | Certificación física del vacío por cliente, separada de saldo lógico | **Confirmado:** el propio cliente certifica vacío. No prueba saldo cero SQL ni autoriza salida. |
| `t2.departure_approvals` | Registro separado de aprobación por identidad `profiles.id` | **Confirmado:** Auxiliar aprueba; **NO** se asignó rol técnico ni identidad real. Ninguna fila confiere permiso por sí misma. |
| `t2.audit_events` | Evidencia para historial y corrección futura | **PT:** no equivale a append-only asegurado para propietarios privilegiados; corrección y anulación pos-salida siguen PV. |

**No diseñados todavía:** saldos materializados, ledger, liquidación/merma, pedidos de venta y clientes con FKs a tablas inexistentes, ruta de reparto T2, inventario por lotes mixtos, funciones de escritura, triggers transaccionales, pantalla del chofer, soporte offline y sincronización. No añadir una tabla de `receptions` como raíz T2.

## 3. Integración con esquema REAL: comprobación sin escrituras

Consultas de `information_schema`, `pg_constraint` y `pg_enum` en el proyecto MCP Aveliza verificaron:
- `public.fleet_units(id uuid)`, `public.profiles(id uuid)`, `public.products(id uuid)` con PKs reales. Se utilizan como **FKs candidatas** sin actualizar T1.
- `public.fleet_units.plate` existe, pero **no** reemplaza `id_carga`; cobertura flota T2 pendiente.
- `public.drivers.profile_id` y `driver_fleet_assignments` ya existen: no garantizan asignación a una `id_carga` de T2.
- El enum `public.app_role` contiene `administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer`. **No agregar roles** por decisión del cliente.
- No existen actualmente tablas `public.t2_%` ni `public.warehouse_t2_%`, y `information_schema.schemata` no reportó esquema `t2` al auditar.
- `public.purchase_orders` y `public.routes` corresponden a compra T1 y **no deben reutilizarse como pedido/ruta de ventas T2** sin contrato.

Estas inspecciones **no han ejecutado DDL, migraciones ni inserciones**.

## 4. Seguridad por defecto — alcance y limitaciones

- Los objetos candidatos se crean en el esquema `t2`, no en `public`. Supabase no expone automáticamente un esquema nuevo a PostgREST a menos que se configure la Data API.
- `REVOKE ALL ON SCHEMA t2 FROM PUBLIC, anon, authenticated` y `REVOKE ALL ON ALL TABLES IN SCHEMA t2 ...`. No hay `GRANT` en este borrador.
- `ENABLE ROW LEVEL SECURITY` + `FORCE ROW LEVEL SECURITY` por cada una de las **11 tablas**.
- **Cero políticas RLS**. Esto significa **denegado** para acceso ordinario a filas; es un diseño estructural **inutilizable para escritura o lectura desde clientes** hasta DB-02-B. No llamar esto «RLS funcional de chofer/Auxiliar».
- No usar `service_role` en frontend. Tampoco introducir funciones `SECURITY DEFINER` ni API sin autorización efectiva del actor y pertenencia a carga.
- Postgres superusuario / roles con `BYPASSRLS` pueden sortear RLS; `FORCE RLS` afecta al dueño de la tabla pero **no** a superusuarios/bypass. Así que este esquema no evita escrituras administrativas.
- No se ha creado trigger append-only para auditoría ni FK comercial SharePoint. No declararlos como controles conseguidos.
- Las pruebas aisladas se hacen con roles y maestros ficticios en un servicio de CI; jamás se conecta al proyecto cliente.

Referencia: https://supabase.com/docs/guides/database/postgres/row-level-security ; https://supabase.com/docs/guides/api/securing-your-api

## 5. Restricciones que sí contempla SQL

| Restricción | Cobertura | No cubre |
|---|---|---|
| PK UUID y FKs entre carga, ubicaciones, movimientos, evidencia y perfiles | Integridad referencial estructural | Rol/Auxiliar permitido, traspasos y disponibilidad |
| `source_location_id <> target_location_id` | Un mismo nodo no puede ser origen y destino del movimiento | Validar par de tipos de ubicaciones o naturaleza física verdadera |
| Cantidad `numeric(18,3) > 0` y `quantity_unit` explícita | Evita cantidades 0/negativas y unidad ausente | Unidades válidas, jabas enteras, conversión a kg, stock por producto |
| `operation_requests.request_key UNIQUE` y hash 64 hex | Identidad única de solicitud | Idempotencia transaccional completa, hash servidor, reintentos concurrentes |
| `weighing_evidence` ligado a movimiento y al menos un dato de peso | No se almacena medida sin contexto de movimiento | Validación de bruto/neto/tara, signo, estabilidad metrológica y autorización de captura |
| `control_checks` separado de movimientos | No crea movimiento por defecto | Flujos aprobados de discrepancias o quién puede CONTROL |
| `empty_certifications` separado de aprobación | Certificación del cliente ≠ permiso Auxiliar | Saber si el remanente se agotó; actor real, firma y confirmación digital |
| `previous_load_id <> id` | Una carga no puede ser su propio precedente inmediato | Una ruta cíclica entre 3 cargas, orden real de viajes o mismo vehículo |
| Rechazos por FK ON DELETE RESTRICT | Evita desaparición simple de referencias utilizadas | Inmutabilidad ante usuario privilegiado o correcciones autorizadas |

**Importante:** la regla cliente «el saldo completo de C-001 va a un único destino» NO está aún codificada como CHECK/trigger porque exige conocimiento transaccional de todos los movimientos y saldos. Pretender resolverla con una columna aislada sería una falsa garantía.

## 6. Revisión y estrategia de pruebas

El archivo está **deliberadamente bloqueado**:

```sql
BEGIN;
DO $db02a_no_execute$
BEGIN
  RAISE EXCEPTION 'DB02A DESIGN ONLY: ...';
END;
$db02a_no_execute$;
-- CREATE TABLE ... (borrador)
ROLLBACK;
```

Solo en PostgreSQL 17 **desechable** el workflow crea una copia temporal de la cadena SQL, elimina la excepción, cambia el ROLLBACK por COMMIT y crea 3 tablas maestras **ficticias** para confirmar si el SQL compila. Esta transformación **jamás** se versiona como migración real.

No es una prueba de integración contra Supabase, RLS real por rol aplicado, cliente HMI ni HW03; es únicamente validación sintáctica/estructural y humo aislado. Véase [DB02A_TEST_PLAN.md](DB02A_TEST_PLAN.md).

## 7. Gate para siguientes etapas

**DB-02-A entregable completo** = documentos de diseño + SQL protegido + lint estático + compilación en PostgreSQL aislado sin credenciales reales + revisión de diferencias GitHub.

**DB-02-B solo después de:**
1. Acordar la unidad y dimensiones de saldo (por producto/jabas/aves/kg/condición y procedencia).
2. Asociar Auxiliar y demás responsables a **cuentas existentes** y acciones precisas sin crear nuevos roles, o dejar toda escritura negada.
3. Definir reversión/anulación sin duplicar existencias, eventos del saldo cero y aprobaciones posteriores al retorno.
4. Aprobar entorno de pruebas y recursos sin usar el proyecto productivo (no hay branch Supabase actual).
5. Mantener HW04/HW05 como gates antes de pesadas reales.

**No permitido:** ejecutar `apply_migration`/DDL sobre el Supabase compartido, ampliar funciones QA, abrir policies permisivas ni sincronizar el frontend con nuevas tablas hasta validar la transaccionalidad y el acceso.

## 8. Evidencia de cambios

Esta rama es hija de `docs/phase2-t2-db014c-verification-roles-online`, no integra ni altera `development`. Se verificarán los archivos y resultados del workflow en GitHub antes de declarar PASS aislado. Ningún cambio Supabase real, Hostinger, software Windows o balanzas.
