# AVELIZA FASE 2 — Inicio de integracion operativa persistente (24-11-2026)

**Control de cambios:** F2-T2-INT-01 · DRAFT / NO GO para escrituras, despliegue Supabase o reemplazo de simulador.
**Fuentes:** codigo del checkpoint R7 `bb097dfa842845604ee62786cfb3dc1cf90bae23`, plan DB-02-L, QA R7 y metadatos consultados en modo lectura del proyecto **existente** `tvwjtuotawpamkgtiote` el 24-11-2026. No crear otro proyecto Cloud ni Supabase branch.

## 1. Foto REAL del entorno conectado

| Evidencia consultada en Supabase | Estado verificado |
| --- | --- |
| Proyecto `tvwjtuotawpamkgtiote` | ACTIVE_HEALTHY, PostgreSQL 17 |
| `t2` (NO confundir con `t2_p06_qa`) | YA EXISTE: 6 tablas privadas |
| RLS de las 6 tablas `t2` | ENABLE + FORCE; 0 policies |
| USAGE de esquema `t2` para `anon` y `authenticated` | Denegado |
| `t2.loads` | 1 fila; solo carga de pruebas previa |
| `t2.action_grants` | 3 filas; no prueban herencia C-002 |
| `t2.operational_duties` | 2 filas |
| `t2.permission_operations` / `t2.permission_audit_events` | 5 / 5 filas |
| `t2_p06_qa.loads` y `t2_p06_qa.action_grants` | 0 / 0 |
| Edge `t2-permissions` | v2 ACTIVE, `verify_jwt=true` |
| Deploy F2 Netlify | SIMULADOR aislado en `avelizafase2.netlify.app`; **no conectado** |
| R7 estándar `QA_DISPATCH_EXPERIMENT=0` | Excluye B3-B MOCK |

**Correccion documental importante:** el plan DB-02-L del 20/11 dice que `t2` no existe, pero esta afirmacion ya no es vigente. Antes de cualquier nueva migracion, cotejar las migraciones aplicadas y el esquema real; nunca ejecutar nuevamente borradores previos de creacion de `t2`. Esta revision no certifica que todos los requisitos de P06 esten cumplidos.

## 2. Primer incremento implementado en el repositorio (INT-01)

- `src/features/warehouseT2/operational/t2PermissionsBoundary.ts`: contrato de solicitud `permission.check` compatible con la Edge Function actual. Verifica UUID y accion permitida; no recibe/serializa `actorId`, `profileId` ni secretos.
- `src/features/warehouseT2/operational/t2PermissionsBoundary.qa.ts`: pruebas negativas de formato, lista blanca de acciones, falsificacion de identidad y respuestas malformadas.
- `scripts/qa/f2T2OperationalReadiness.readonly.sql`: inspeccion reutilizable de esquema y permisos sin cambiar registros.
- El modulo es **puro**: no ejecuta `fetch` ni escribe en bases de datos. **NO** se importa en el simulador independiente ni cambia el despliegue Netlify.

**Regla de seguridad:** una respuesta `permission.check: permitted=true` solo puede ayudar a habilitar o deshabilitar controles visuales. Nunca autoriza por si sola una escritura. La funcion privada debe verificar **de nuevo** JWT/sesion, perfil activo, duty, grant no revocado, carga y estado actual dentro de la operacion transaccional. Evitar confiar en `raw_user_meta_data` y en un `actor_id` enviado por el frontend.

## 3. Arquitectura incremental elegida provisionalmente

```text
T2 operativo autenticado (dominio QA restringido)
  -> JWT autentico + comando con request_key/expected_version
  -> Edge/backend con identidad verificada y comprobaciones actuales
  -> transaccion privada t2.* (RLS adicional como defensa)
  -> evento de auditoria inmutable + resultado idempotente
  -> proyecciones filtradas para el usuario autorizado

Standalone Netlify publico
  -> NO Supabase / NO Graph / NO escrituras (permanece igual)
```

El gateway actual `t2-permissions` **solo** implementa gestion y consulta de permisos, incluida creacion de carga siguiente. No es una API para registrar stock, pesajes, entregas, recepciones, devoluciones ni movimientos de produccion. Se requieren operaciones nuevas con sus respectivos contratos y autorizaciones; prohibido reutilizar `permission.check` como sustituto de comando de negocio.

## 4. Orden de implementacion y gates

| Corte | Entrega tecnica | Gate de salida |
| --- | --- | --- |
| INT-01 (esta rama) | Contrato transportable y fail-closed, preflight lectura, tests | CI TypeScript y pruebas puras PASS |
| INT-02 | Consolidar modelo de identidades T2: carga, lista cliente indivisible, lote divisible, tramo pesado, captura/evidencia por movimiento y fuentes comerciales | Aceptacion funcional de RF-01 a RF-20; no inferir reglas desde demo |
| INT-03 | Contratos de inventario y reserva: existencia fisica, disponible, unidad nativa, densidad con version y proveniencia, temporal/stock, merma y devoluciones | Invariantes y pruebas de conservacion/idempotencia con datos sinteticos |
| INT-04 | Migraciones versionadas **revisadas** en Postgres local descartable, tablas privadas y comando de negocio atomicamente auditable | Prueba de concurrencia, rollback, perfil/rol negativo y respaldo restaurable |
| INT-05 | Edge/backend para operaciones T2; JWT validado y autenticacion por actor/carga/accion; sin exponer `service_role` | E2E autenticado y 401/403, revocacion con JWT anterior, auditoria |
| INT-06 | Frontend T2 autenticado de QA distinto al standalone publico; consulta, actualizacion de estado, control de conflictos y fallos | QA funcional por rol + flujos de punta a punta |
| INT-07 | Aprobaciones TI/funcional, trazabilidad, observabilidad, controles de despliegue y contingencia | GO separado para piloto operativo y publicacion |

**Cortes funcionales para INT-02:** recepcion/Compras y Balance; traslado HMI y pesadas; hoja/lista de despacho y asignacion; salida/autorizacion C-002; Mi reparto, entrega parcial, devolucion y recolocacion; tramos, anulación y reemplazo de evidencia. `QA-PED-005` en hoja de despacho presenta referencia 20, distribuido 18, delta -2 y etiqueta «Diferencia QA · no bloqueante»; es escenario de QA, NO autorizacion implicita para despachar un pedido comercial real inconsistente.

## 5. Decisiones y bloqueos no cerrados

- **DB-02-N:** una sola carga con 3 grants no demuestra herencia de C-001 a C-002, revocacion y dos creaciones concurrentes; probar autenticado en contexto autorizado, sin exponer JWT ni duplicar cargas reales.
- **P06:** el documento `docs/db02l/DB02L_TI_DECISION_QUESTIONNAIRE.md` conserva Q1–Q8 para TI. No inventar duty Auxiliar, alcance de revocacion, gestor de permisos, cambio de Chofer, vigencia o autor de C-002.
- **RF-01..RF-20:** `docs/F2_MOVEMENTS_01C_FUNCTIONAL_ALIGNMENT.md` registra contradicciones de trazabilidad y transformaciones. No trasladar el reducer MOCK a una tabla operativa antes de resolverlas.
- **Origen de datos:** la lectura SharePoint/Graph real depende de identidad Entra, consentimientos y correspondencias de cabecera/detalle acreditadas. No exponerla en el standalone.
- **Hardware:** pruebas de balanza real y modo OFFLINE pendientes.
- **Backups:** no se verifico en esta revision un backup restaurable ni una ventana de cambio de la BD compartida. **NO ejecutar DDL ni operaciones irreversibles sobre ella**.
- **Security advisor:** dos funciones `SECURITY DEFINER` de `public` aparecen ejecutables por anon (`farm_reference_media_prevent_reassignment`, `vehicle_mileage_fuel_logs_compute_reading`). Examinar si son triggers internos y cerrar privilegios si procede; fuera del cambio F2, no revocar automaticamente.
  Ver: https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
- **Aislamiento:** mismo Supabase fisico aunque distinto dominio; una bandera de frontend o CORS no reemplaza RLS/permiso backend. No añadir claves secretas en variables `VITE_`.

## 6. Evidencia de verificacion exigida

1. GitHub Actions `lint`, test de `t2PermissionsBoundary`, build QA aislado sin importarlo; para cada regresion adjuntar SHA.
2. Snapshot en modo lectura de catalogo PostgreSQL, permisos de esquema, funciones privadas y filas agregadas, antes y despues de cada cambio autorizado.
3. Pruebas de denegacion con `anon`, `qa_viewer`, cuentas inactivas, actores falsificados, chofer sin asignacion, Auxiliar sin grant, carga ajena y JWT revocado.
4. Pruebas de `request_key` repetido con igual/distinto payload, bloqueo de doble C-002, reintentos de eventos, integridad stock/reservas, audit trail y reversión autorizada.
5. Solo tras aprobar gates y respaldo, piloto en proyecto existente con cuentas QA verdaderamente autorizadas. Nunca confundir pruebas de servidor con QA de interfaz.
