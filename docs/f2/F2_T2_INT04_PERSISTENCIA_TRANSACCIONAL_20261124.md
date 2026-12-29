# Aveliza Fase 2 — INT-04: persistencia privada y transacciones T2

**Fecha:** 24/11/2026 · **Estado:** PROPUESTA SQL + PRUEBAS POSTGRESQL DESCARTABLES; **NO DESPLEGADO**.  
**Branch:** \`feat/f2-t2-int04-postgres-transactional-contract-20261124\`.  
**Base:** INT-03 en \`feat/f2-t2-int03-inventory-reservations-contract-20261124\`; pruebas locales del responsable TI PASS (lint, INT02, INT03, B2:9/9, B3:6/6).  
**Supabase existente:** \`tvwjtuotawpamkgtiote\`; base compartida con T1, no se crea proyecto nuevo ni se toca Netlify.

## 1. Objetivo

Persistir el ciclo físico \`ARRIVAL → RECEIVE → MOVE → RESERVE → AUTHORIZE → DEPART → RETURN_REQUEST → RETURN_ACCEPT\`, con \`UNDO\` antes de autorizar y trazabilidad de lote/bucket, sin duplicar conteos.

**INT-04-A (este PR):** SQL de revisión y test de funciones reales contra Postgres 17 descartable, **incluidas dos sesiones compitiendo por el mismo bucket**. **INT-04-B (pendiente):** migración formal versionada, permisos por operación/ámbito, Edge autenticada, QA HTTP/JWT y aceptación funcional. El hecho de que se ejecuten funciones SQL en CI no prueba un sistema operativo conectado.

## 2. Objetos propuestos; no existen en producción

| Propuesta \`t2.inventory_*\` | Alcance |
| --- | --- |
| \`buckets\` | Física y reservada en el mismo ámbito, lote, ubicación, zona TEMPORAL/STOCK, identidad completa y unidad; versiones y CHECK \`reserved <= physical\` |
| \`demands\` | Pedido/línea externo acreditado, identidad del producto, pendiente y versión; UNIQUE por pedido/línea |
| \`arrivals\` | Evento de llegada único, sin sumar stock |
| \`receipts\` | Recepción con \`business_key\` único, referenciada a llegada y bucket |
| \`reservations\` / \`reservation_lines\` | Encabezado versionado y detalle por demanda × bucket; varios lotes por demanda |
| \`returns\` | Devolución por línea y bucket fuente, ubicación de recepción y estado REQUESTED/ACCEPTED |
| \`operation_receipts\` | Solicitud \`request_key\` única + SHA-256 del contenido y actor, resultado de comando, fecha de commit |
| \`audit_events\` | Un evento por comando confirmado, FK al recibo idempotente, actor, operación, referencia de negocio y motivo |

Todas las nueve tablas propuestas tienen **RLS ENABLE + FORCE**, sin políticas de acceso, sin grants a \`anon\`, \`authenticated\` o \`service_role\`; están en el esquema privado existente \`t2\` (que no se expone en el Data API). El modelo inicial sólo admite cantidades **enteras no negativas** para \`UND\`, \`JABAS\` y \`KG_MILLI\` (milésimas de kilogramo, precisión técnica provisional). No usa sumas entre unidades. Las referencias a catálogos externos se mantienen **texto explícito**, sin inventar FK T1/SharePoint o usar \`Title\` como identidad.

## 3. Motor SQL privado, atómico y reversible en QA

\`t2.private_inventory_command(p_actor,p_operation,p_payload,p_request_key)\`: función PostgreSQL **SECURITY INVOKER**, \`search_path=''\`, no ejecutable por los roles web. Versión propuesta **solo Admin activo** (\`t2.private_manager\`) hasta cerrar el RBAC; esto NO sustituye autorización por acciones y cargas.

- Usa \`pg_advisory_xact_lock(262,2207)\` para serializar todos los comandos T2 de inventario en la fase inicial; es deliberadamente conservador y puede limitar el throughput. Evolución: locks por bucket/demand ordenados, con pruebas de deadlock bajo carga.
- Una misma \`request_key\` con payload y actor idénticos devuelve recibo \`replayed=true\` sin crear evento nuevo. Con contenido distinto falla \`T2_INV_IDEMPOTENCY_CONFLICT\`. Recibo/auditoría se confirman en la **misma transacción** de cambios físicos.
- \`RECEIVE\` no puede usar otro \`request_key\` para el mismo \`business_key\`; llegada no suma físico; recepción sí. El plan de origen requiere clave/versión del sistema T1 acreditada.
- \`MOVE\`: mismo lote, identidad, unidad y ámbito, resta/suma física una sola vez y no mueve volumen reservado.
- \`RESERVE\`: valida líneas completas y versiones actuales; permite una demanda repartida en varias ubicaciones/lotes, agrega la misma demanda **una sola vez** y conserva bucket por origen; falta de físico disponible y temporal no habilitado fallan antes de escribir.
- \`UNDO\`: solo \`RESERVED\`, con motivo; restaura pendiente y libera reserva sin variar físico; \`AUTHORIZE\` bloquea \`UNDO\`.
- \`DEPART\`: solo \`AUTHORIZED\`; \`physical -= qty\` y \`reserved -= qty\` juntos; el pendiente no se descuenta otra vez. Los controles de capacidad/camión/contrato del chofer quedan por integrar.
- \`RETURN_REQUEST\`: solo \`DEPARTED\`, exige motivo y \`source_bucket_id\`; cantidad acumulada por línea no excede lo despachado; no suma físico.
- \`RETURN_ACCEPT\`: aumenta físico una sola vez y **solo** en TEMPORAL, sujeto a versión. No reabre automáticamente un pedido; STOCK directo está denegado hasta aceptación funcional.

Los tests de Postgres ejecutan estas funciones **reales**, no mocks, sobre fixtures sintéticas dentro de \`BEGIN/ROLLBACK\` y después comprueban 0 registros persistidos. No se importa este SQL al frontend ni se crea una Edge Function.

## 4. Límites del piloto, acceso y decisiones funcionales

| Tema | Estado |
| --- | --- |
| \`t2.loads\` / P06 / DB-02-N | Ya existente; se mantiene aislado. Sus grants **no autorizan** manipulación de inventario |
| Perfil Auxiliar, Chofer, Jefe de despacho y Supervisor | Matriz de operaciones/ámbitos **no aprobada**; el prototipo SQL no habilita esos roles |
| SharePoint Pedido Venta ↔ lote Compra T1 ↔ ticket/carga | Asociación real no acreditada; **no crear FK ficticia** |
| TEMPORAL reservable / retorno directo a STOCK | NO GO / bloqueados por defecto |
| Ajustes y descuentos de merma de existencia | NO implementados; merma calculada de INT02 no se materializa en stock |
| Carga al camión, orden de lista, certificación y sobrecapacidad | Requieren vínculo carga↔reserva y decisión operacional posterior |
| Tolerancia, tara y precisión de peso | \`KG_MILLI\` provisional, no habilitar lectura HMI operativa sin revisión |
| Fuente de stock inicial | Falta reconciliación/corte con recepción y existencias reales, sin saldos inventados |
| Respaldo del proyecto compartido | No hay copia restaurable documentada; autorización de riesgo anterior no equivale a recuperación |
| G1 DB-02-N aplicado directamente | **Migración/historial pendiente de reconciliar** antes de \`db push\` |
| Seguridad de dependencias | El operador reportó 17 avisos de \`npm audit\`; seguimiento separado, no \`npm audit fix --force\` automático |

## 5. Files y gates

- \`docs/int04/INT04_RELATIONAL_SCHEMA_REVIEW.sql\`: DDL **NO MIGRACIÓN** con checks/uniques/RLS.
- \`docs/int04/INT04_PRIVATE_COMMANDS_REVIEW.sql\`: implementación SQL **NO DESPLEGADA** de comando privado.
- \`scripts/qa/int04Bootstrap.disposable.sql\`: rol/supuestos mínimos en PG 17 temporal.
- \`scripts/qa/int04ReferenceDb02M.disposable.sql\` y \`int04ReferenceDb02N.disposable.sql\`: copias estáticas de los dos archivos originales DB02-M/DB02-N recuperados de la rama QA #36. **No son migraciones nuevas**; se encuentran fuera de \`supabase/migrations\` porque INT-03 no contiene todavía los cambios no fusionados de DB-02-N.
- \`scripts/qa/int04ConcurrentFixture.disposable.sql\`, \`int04ConcurrentA.disposable.sql\`, \`int04ConcurrentB.disposable.sql\`, \`int04ConcurrentRace.disposable.sh\`: prueba real de dos conexiones, lock y conflicto de versión con un único recibo, evento y reserva.
- \`scripts/qa/int04TransactionalCommands.disposable.sql\`: transacciones reales, negativos, auditoría, rollback y guardas de privilegio.
- \`.github/workflows/f2-t2-int04-disposable-postgres.yml\`: Postgres 17 solo en GitHub Actions (127.0.0.1) + TypeScript/INT03.

**Gates INT-04:**

1. **G0 - Estático y drift:** confirmar que \`t2\` sigue con 6 tablas y funciones DB02-N instaladas, sin inventario previo; revisar privilegios y migraciones G1. PASS read-only es evidencia, no despliegue.
2. **G1 - PostgreSQL aislado:** pruebas SQL de schema, funciones reales, rollback, idempotencia y auditoría **PASS** en CI del 24/11/2026. No confundir con una prueba HTTP/JWT.
3. **G2 - Concurrencia real con dos conexiones PG:** **PASS en CI del 24/11/2026**, dos comandos sobre un mismo saldo usando versiones y claves distintas; un éxito y un \`T2_INV_VERSION_CONFLICT\`, físico=10, reservado=8, una reserva y un evento. Test de dos procesos con subtransacciones independientes; no mide todavía P95 de espera bajo carga.
4. **G3 - Autorización:** cerrar políticas por actor/duty/grant/ámbito; identificar \`loadId\`, empresa y ubicación del acto; identificar al actor desde JWT en Edge (jamás del payload cliente); mantener cero grants web directos.
5. **G4 - Migración versionada y QA HTTP:** **antes de generar migración, reconciliar G1 DB02-N con su historial**; elegir versión CLI (v3 es local por defecto y requiere \`--remote\` explícito), crear migración mediante \`supabase migration new\` con flags verificadas por \`--help\`; aprobar cambio y rollback; después, bajo autorización, migrar a base compartida y ejecutar API autenticada. **Este PR no realiza G4**.

**Evidencia CI:** [GitHub Actions #45447809108](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45447809108) verificó los pasos PostgreSQL y carrera en el entorno temporal. El resto de la suite TypeScript debe consultarse en el job antes de afirmar PASS total.

**No ejecutar \`docs/int04/*.sql\` en Supabase remoto ni \`db push\` desde una rama sin reconciliar.** El Netlify Fase 2 continúa siendo simulador R7.

## 6. Fuentes

- \`docs/f2/F2_T2_INT03_INVENTARIO_RESERVAS_20261124.md\`.
- \`docs/f2/F2_T2_INT02_CONTRATO_DOMINIO_20261124.md\` RF-21…31.
- \`docs/WAREHOUSE_T2_F2_B3B_SPEC.md\` (MOCK; no stock real).
- \`supabase/migrations/20261120234559_t2_private_permissions_foundation_db02m.sql\`.
- \`supabase/migrations/20261120234927_t2_p06_private_commands_inheritance_revocation_db02n.sql\`.
- \`docs/db02n/DB02N_G1_APLICADO_20261124.md\` (otra rama; SQL aplicado, historia aún no conciliada).
- Supabase changelog 04/11/2026 CLI v3 local default: https://supabase.com/changelog/supabase-cli-v3
- Supabase Row Level Security: https://supabase.com/docs/guides/database/postgres/row-level-security
