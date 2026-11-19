# Fase T2 / Supabase — auditoría inicial y plan de fundación (2026-11-19)

**Estado: DISCOVERY completado, diseño preliminar; NO se ha escrito ninguna fila ni aplicado DDL a Supabase.**

> **ACTUALIZACIÓN DB-01 (2026-11-19):** La propuesta preliminar de `warehouse_t2_receptions` como primer agregado **no es el modelo funcional ratificado**. El flujo de T2 se analiza desde `id_carga`, asignaciones, movimiento físico y evidencia de pesada. Las tablas aquí listadas son opciones de discovery, no recomendaciones para migrar. Consultar [WAREHOUSE_T2_DB01_FUNCTIONAL_DATA_MODEL.md](WAREHOUSE_T2_DB01_FUNCTIONAL_DATA_MODEL.md) y [WAREHOUSE_T2_DB01_DECISION_REGISTER.md](WAREHOUSE_T2_DB01_DECISION_REGISTER.md) antes de cualquier DB-02. La revisión funcional continúa pendiente, sin autorización SQL ni cambios productivos.

## Contexto y pausa del hardware
Se pausa temporalmente HW05-C/D para priorizar el contrato de datos de T2. El conector HW03 continúa en QA, solo lectura. HW04 — estabilidad metrológica y conservación de signo/modo bruto-neto — está en backlog y **debe reabrirse antes de registrar pesajes físicos productivos**. Coincidencia numérica de display no demuestra estabilidad ni integridad serial. Mantener `stable=false` y Capturar operativo deshabilitado.

## Proyecto conectado y alcance de auditoría
- Supabase ref: `tvwjtuotawpamkgtiote`; estado `ACTIVE_HEALTHY`; PostgreSQL 17.6.
- 29 tablas del esquema `public` reportadas, todas con `rls_enabled=true`; ninguna tabla de pesadas T2 identificada.
- Tablas de T1 existentes y CON DATOS: `purchase_orders` (312), `purchase_order_items` (534), `routes` (458), `route_lines` (810), `products` (10), `profiles` (42). Los conteos son estimaciones de API, no inventario contractual.
- Existen tres RPC de contexto de solo lectura: `warehouse_t2_qa_list_contexts()`, `warehouse_t2_qa_get_context(p_purchase_order_id uuid)`, `warehouse_t2_qa_get_route_context(p_route_id uuid)`; son SECURITY DEFINER y requieren revisión específica de grants/autorización antes de ampliar su superficie.
- En migraciones se encuentra `20261009184836_warehouse_t2_qa_readonly_rpc`. La base conectada NO tiene ramas de desarrollo Supabase.
- Columnas comprobadas: `purchase_order_items.purchase_order_id` y `.product_id`; `routes.purchase_order_id`; `route_lines.route_id`, `.purchase_order_item_id`, `.product_id`; `profiles.id`, `.role`, `.is_active`.

## Principio de diseño
**T1 es fuente canónica de pedidos, productos, proveedores, granjas y rutas; T2 agregará su propio agregado de recepción/pesadas sin replicar catálogos.** Los snapshots de nombre/código en registros de pesaje deben congelarse en el momento de captura para trazabilidad histórica, con referencias UUID reales a T1.

## Propuesta de agregados (todavía no aprobada ni implementada)
1. `warehouse_t2_receptions`: identidad de recepción, purchase_order_id FK, route_id opcional FK (debe pertenecer al mismo pedido), estado borrador/abierta/cerrada/anulada, fechas, created_by, version; considerar varios camiones/rutas y separación por lotes sin mezclar estados T1.
2. `warehouse_t2_weighings`: id, reception_id, scale_id, source, measured_at/recorded_at, bruto_kg, tara_unidad_kg, numero_envases, tara_total_kg, neto_kg, producto_id FK, modalidad CRATED/UNITS_NO_CRATE, aves_reales, snapshot JSONB tipado, actor_id, status valid/annulled, replaces_weighing_id y correlation/idempotency UUID único. Se debe definir fuente de bruto/neto y consistencia con modo del indicador antes de entrada REAL.
3. `warehouse_t2_weighing_events`: append-only, referencia weighing_id, actor, operación, hora, metadatos no sensibles; ninguna reescritura silenciosa ni borrado físico.
4. `warehouse_t2_operation_requests`: UUID de solicitud única + hash canónico, estado y resultado para reintentos seguros; no reutilizar semántica de idempotencia de rutas sin revisar.
5. Opcional: `warehouse_t2_receipt_lines` si la recepción necesita asignaciones por producto, ruta, javas y lotes y no basta con referencias T1 existentes.

**Decisiones funcionales previas a DDL:** recepción por pedido vs. por ruta/camión; productos y dimensiones editables; javas, densidad, tara/envases; asociación obligatoria de pesada a proveedor/unidad; anulación/reemplazo; límite de peso y redondeos; cero-rearmado; separación de experiencia simulada/QA respecto a producción. No asumir que la tabla propuesta ya es el contrato aprobado.

## Fases y gates
**DB-01**: diagramar y aprobar entidades/cardinalidades, semántica de recepción, estados, permisos, operación multi-balanzas y de camiones. Revisar políticas existentes y SQL de RPC T2 actual. No tocar producción.

**DB-02**: migración de esquema nueva y revisada (CLI `supabase migration new` para generar nombre), constraints FKs, RLS deny-by-default, grants explícitos, tests en local/entorno aislado. No insertar datos productivos; sin escribir tablas de pesajes reales.

**DB-03**: RPC transaccionales con autorización validada, comprobación `auth.uid()` y perfil activo, idempotencia, integridad relacional, bloqueo concurrente, auditoría. No exponer SECURITY DEFINER innecesarios. Nunca fiarse de role/user_metadata ni aceptar IDs de actor suministrados por navegador.

**DB-04**: repositorios frontend T2 separados del simulador; lectores de contexto reutilizados. Prueba QA de persistencia de **datos ficticios claramente segregados**, solo cuando exista ambiente aislado y aprobación.

**DB-05**: habilitar pesadas físicas SOLO tras resolver backlog HW04 y hardening HW05-C/D, revisión de TI, metrología, protocolo y autorización de cliente.

## Hallazgos de seguridad ajenos a T2
Advisor seguridad reportó 3 tablas con RLS sin policy (INFO), 2 funciones SECURITY DEFINER ejecutables por anon (WARN), y múltiples funciones ejecutables por authenticated (incluidas RPC intencionales a revisar caso a caso). No alterar estas funciones fuera de alcance sin evaluación de sus llamadas y permisos. Referencia:
- https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable
- https://supabase.com/docs/guides/api/securing-your-api

## Restricciones de ejecución
- La conexión MCP está sobre el proyecto real con datos: consultas de auditoría únicamente, cero migraciones directas hasta aprobar alcance y ruta de staging.
- Sin ramas Supabase disponibles. Crear branch podría generar costo: obtener costo y aceptación explícita antes.
- No usar `apply_migration` exploratoriamente en base compartida.
- No crear tablas de pesaje ni RLS permisivas sin un contrato acordado.
- No modificar `development`, HW03/HW05 ni sitio Hostinger en este checkpoint.

## Evidencia de cierre de discovery
- Conexión Supabase MCP real comprobada, proyecto activo, tablas/migraciones/branches/advisors revisados.
- Query catálogo de funciones y columnas T1 ejecutada en solo lectura.
- No escrituras de DB.
