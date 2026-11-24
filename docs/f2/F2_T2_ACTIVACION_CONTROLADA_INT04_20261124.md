# Aveliza Fase 2 · Activación controlada INT-04 — contrato GO/NO-GO

**Fecha:** 24/11/2026  
**Estado:** PREPARACIÓN. NO SE HA ACTIVADO INVENTARIO EN SUPABASE.  
**Proyecto:** mismo Supabase compartido con T1; no crear staging nuevo.  
**Alcance acordado:** integración SharePoint diferida al [backlog #41](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/issues/41).

## 1. Qué significa activar ahora

La autorización del cliente para aplazar SharePoint **NO** acredita ventas, lotes, pedidos o inventario real. Se distingue:

| Fase | Alcance permitido | Qué queda prohibido | Estado |
| --- | --- | --- | --- |
| **A0. Preparación** | Migración G1 generada, hardening dependencias, contratos, checklists, CI y lectura de metadatos del Supabase conectado | DDL/DML remoto, importaciones y despliegue del frontend | En ejecución |
| **A1. SCHEMA_ONLY** | Añadir tablas privadas T2 vacías, RLS forzado, cero grants a clientes, cero triggers T1, endpoint de lectura inhabilitado | Escribir filas, habilitar RPC para web, usar datos reales | NO GO, requiere autorización de cambio |
| **A2. READ_ONLY_CANARY** | Endpoint aislado que requiere JWT real y administrador QA autorizado; confirma solo metadatos técnicos, sin PII | Cualquier escritura, cualquier publicación en Netlify o acceso de Chofer | Preparado como fuente, no desplegado |
| **A3. SYNTHETIC_QA** | Mutaciones limitadas a un ámbito sintético segregado, con actor QA/TTL y permisos de base de datos, evidencia y rollback | Cualquier T1 o SharePoint real, asignaciones comerciales, despacho verdadero | NO GO hasta guard de scope *en PostgreSQL*, backup/recuperación, UAT TI |
| **A4. OPERACIÓN REAL** | Compra/venta/carga/pesada/stock y reparto productivo | Activar sin conciliación de fuentes, responsables y seguridad | FUERA DE ALCANCE mientras #41 siga abierto |

**A2 puede usar la misma base física** sin crear un proyecto Supabase staging; la habilitación requiere aún la aprobación del dueño del proyecto, un control de acceso y pruebas JWT. El uso de otro dominio QA no aísla por sí mismo una base compartida.

## 2. Gates obligatorios antes de A1 (esquema solamente)

| Gate | Evidencia de aceptación | Estado |
| --- | --- | --- |
| **SEC-01** | PR #42: Express 4.22.3, proxy-addr 2.0.8, body-parser 1.20.9, React Router 7.18.6 y Vite 6.4.6; CI con 0 críticas y 0 altas en `npm audit --omit=dev`; QA de rutas, T2 y build aislado | **PASS CI**, PR borrador sin integrar |
| **MIG-01** | PR #43: `supabase migration new` generó nueva versión G1 forward desde árbol DB02-N, old→new y replay NO-OP; comparar `migration list` local/remoto sin huecos | SQL generado/CI local; falta revisión del conjunto integrado y registro remoto |
| **DATA-01** | Estado remoto conserva seis tablas T2 y cero inventario, hashes G1 y permisos existentes | **PASS SELECT** (24/11/2026) |
| **RBAC-01** | No conceder inventory.* a P06, Chofer, Auxiliar o compradores por inferencia. Administrador QA autenticado para preflight. Para A3, permitir solo la operación y el scope definido mediante guard SQL; 401/403 negativos | **Bloqueado para A3**, A2 solo lectura |
| **REC-01** | Plan de retorno probado: copia restaurable / restauración o aceptación específica de riesgo limitada a A1 (nunca para manipular stock), salida de emergencia y evidencias postflight | **Pendiente** |
| **UAT-01** | Responsables TI/funcional aprueban expresamente el alcance A1/A2, ventana, cantidad de personas y criterio de STOP | **Pendiente** |

La autorización de DB02-N para generar/revocar C-002 **no se reutiliza** como autorización de cambio de esquema INT-04 o carga/stock.

## 3. Dependencias y orden de integración

La rama QA **DB02-N** contiene las migraciones verdaderas originales; las ramas INT-02/03/04 son incrementos basados en la cadena INT-01. No mezclar SQL por copia manual ni ejecutar `db push` desde #39/#40.

1. Revisar/aceptar PR #43 contra `qa/db02n-concurrency-revocation-closure-20261124`. Archivo nuevo **CLI-generated** `supabase/migrations/20261124181213_db02n_g1_forward_reconciliation.sql`, sin cambiar originales DB02-M/N.
2. Revisar/aceptar PR #42 y ejecutar auditoría de dependencias sobre la rama de integración final, no únicamente sobre el PR aislado.
3. Crear rama final de integración desde el árbol **completo** de migraciones. Incorporar por merge/cherry-pick supervisado los cambios de INT-02/03/04, G1 y seguridad; resolver conflictos y revisar `git diff --check`, `npm ci`, `npm run lint`, suite T2 y build.
4. En el checkout integrado ejecutar `npx supabase --version`, `npx supabase migration list --help` y `npx supabase migration list` (CLI 2.x enlazado; NO comando mutante). Para CLI v3, `migration list --remote`. Comparar exactamente versiones en SQL local vs `supabase_migrations.schema_migrations` remoto.
5. Hacer una revisión de DDL con diff por objeto: **A1 solo crea objetos privados** de inventario, sin `DROP`, `TRUNCATE`, `ALTER public`, `GRANT` a roles del Data API ni DML T1. Preparar transacción y plan de detección de drift. 
6. Recabar evidencia de recuperación y aprobación de la ventana de A1. **Solo después** ejecutar la migración formal mediante CLI/gestión aprobada; registrar salida y postflight de privilegios.
7. Mantener A1 sin inserciones ni endpoint mutante hasta acordar las normas de scope A3.

## 4. Canary A2: lectura y no escritura

`supabase/functions/t2-inventory-pilot/index.ts` (no desplegada) expone **solo** `POST` con `operation=preflight`:
- `T2_INVENTORY_PILOT_PREFLIGHT_ENABLED` debe valer `true`; default false.
- Autentica JWT contra Supabase Auth `getUser`, resuelve perfil vivo en PostgreSQL (sin `user_metadata` ni identificador de body).
- Restringe a role `administrator` **y** allowlist por UUID administrada en secretos del servidor.
- Orígenes QA explícitos; no CORS comodín. Sin configuración de secretos o JWT legítimo: denegación.
- Ejecuta exclusivamente `SELECT` de metadatos; respuesta booleana `schema_present`, `rls_forced`, `command_present`, `client_grants_denied` y `write_enabled=false`. Ni nombres de clientes ni saldos.
- Se conserva `verify_jwt=true` al desplegarse; sin deploy automático ni acceso desde la app R7.

**Ojo:** un endpoint de lectura PASS no demuestra que un comando de inventario sea seguro ni autoriza un piloto mutante. A3 exige guard SQL adicional de ámbito, permisos por acción y denegación efectiva con JWT revocado.

## 5. Pruebas y métricas de la activación

**Antes:** snapshot estructural, versiones/hash SQL, count por tabla, privilegios, RLS, tiempo de respuesta y CI SHA; no exportar datos personales a GitHub.

**Después de A1:** número de tablas nuevas (9), cero filas en inventario, 0 políticas permisivas en Data API, 0 RPC web, funciones correctas, T1 sin escrituras, 0 errores HTTP en función de permisos antigua.

**Después de A2:** 200 solo para administrador QA autorizado, 401 sin JWT, 403 para Chofer/usuario fuera de allowlist, origen no aprobado bloqueado, ninguna operación de escritura aceptada, cero novedades en `inventory_audit_events`.

**Para A3 futura:** 1 éxito + 1 conflicto en dos reservas concurrentes, idempotencia bajo la misma key, no duplicar físico ni pendientes, reversión consistente, 0 acceso a scope real, 0 actas comerciales reales, trazabilidad de actor y conciliación de registros sintéticos.

**STOP / contingencia:** errores de auth, fuga de datos, permisos erróneos, drift SQL, inconsistencia físico/reservado o tráfico hacia T1 → deshabilitar endpoint/flag primero, rechazar requests, conservar auditoría y reconciliar evidencias antes de volver. **No hacer DROP CASCADE de tablas que puedan contener datos.**

## 6. Decisiones aún sin cerrar

- A1: responsable TI debe aprobar esquema/ventana y respaldo o aceptación específica de riesgo; la exención anterior DB02N no basta.
- A2: responsable TI debe seleccionar whitelist de 1–2 perfiles QA autorizados y orígenes protegidos. Evitar correos en código, usar UUID server-side.
- A3: se necesita guard de `pilot_scope` **dentro de SQL**, no solo frontend/Edge, segregación de solicitud y recepción, TTL de piloto y límites por unidad/actor.
- A4 sigue dependiente del backlog #41 para ventas reales, más UAT funcional de producto, capacidad, densidad, devoluciones y cierre.

## 7. Referencias

- [SharePoint diferido, backlog #41](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/issues/41)
- [Seguridad PR #42](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/42)
- [G1 forward PR #43](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/43)
- [INT-04-A PostgreSQL PR #39](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/39)
- [INT-04-B dependencias PR #40](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/pull/40)
- Supabase CLI v3: https://supabase.com/changelog/supabase-cli-v3
