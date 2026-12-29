# Aveliza - Fase 2 Almacén / Pesadas / T2
## Estado técnico y punto de reanudación

## Actualización técnica — 2026-10-29

**Alcance de esta actualización:** documental y de checkpoint QA. No modifica código, modelo, pruebas, configuración, datos, permisos ni producción. La fotografía histórica con fecha de corte **2026-10-07** que sigue a esta sección se conserva íntegra como registro anterior; no describe por sí sola el estado técnico de este checkpoint.

### Estado implementado y evidencia verificable

- **F2-R4.2-C.0 — contrato/propuesta técnica de cargas y listas QA:** `docs/WAREHOUSE_T2_R4_2_C_QA_DESIGN_PROPOSAL.md`, commit `c59a451bc002c232ec8c5a809df41d3eea5b747e`. Su estado continúa siendo **PROPUESTA DE DISEÑO**; no es aprobación funcional ni diseño productivo.
- **F2-R4.2-C.1 + C.1a — modelo sintético puro de cargas/asignaciones:** `src/features/warehouseT2/warehouseT2CargaListQaModel.ts` y `src/features/warehouseT2/warehouseT2CargaListQaModel.qa.ts`, commit `41b5f2e285eb9a2351aa1bff983beeb17bb62d09`. Incluye fixtures locales de 0/1/7/9 cargas, ordenamiento, selección solicitada/efectiva, diagnósticos de referencias/identidades y pruebas de aislamiento e inmutabilidad. Sigue sin integración con el HMI, capturas, rutas, fuentes externas o persistencia.
- **F2-UX-QA-01 + 01a — Hoja de Despacho:** `src/features/warehouseT2/WarehouseT2DispatchSheet.tsx`, `src/features/warehouseT2/WarehouseT2PreviewPage.tsx` y `src/features/warehouseT2/warehouseT2DispatchSheet.qa.ts`, commit `fa71560efeb3c8e75c2108ae3dc2079f05deff6b`. Cubre accesibilidad de edición/navegación, contraste frente al tema efectivo y uso del ancho disponible para la Hoja de Despacho. La evidencia manual es **7/7 PASS reportado por el usuario**; se mantiene diferenciada de las pruebas automatizadas ejecutables por herramientas (`qa:warehouse-t2-dispatch-sheet`), que verifican el contrato estático/modelo correspondiente.
- **F2-QA-REG-01 + 01a — regresión transversal estática:** `src/features/warehouseT2/warehouseT2CrossViewRegression.qa.ts`, commit `15552ad937cc9ca650fdf9d34f229adde805c3e6`. La suite TypeScript AST verifica las cuatro pestañas exactas, su aislamiento de montaje y las pruebas negativas de quinta pestaña y montaje cruzado. Es una prueba automatizada ejecutable por herramientas; no sustituye validación funcional ni evidencia manual.

### Límites actuales del preview QA

- Hay cuatro vistas QA: Tablero de despacho, Hoja de despacho QA, Pesaje HMI y Pedidos de Venta QA.
- Hay tres balanzas simuladas; las capturas existen solamente en memoria.
- Las siete regiones HMI son una referencia visual. El fixture de nueve cargas demuestra capacidad del modelo sintético, **no** nueve paneles operativos renderizados actualmente ni un máximo funcional confirmado.
- El modelo C.1 no está integrado con el HMI. No existe enlace captura → carga/asignación, ni persistencia de movimientos, stock o ledger.
- No hay hardware físico integrado, sincronización productiva nueva de SharePoint/Graph ni cambios productivos autorizados.
- El contexto T1 existente es de solo lectura; Pedidos de Venta QA se basan en fixtures locales.

### Dependencias funcionales que se conservan

Los estados **CONFIRMADO**, **DESCRITO POR LA GUÍA**, **PROPUESTA** y **PENDIENTE** conservan el significado literal de `WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md`; esta actualización no los promueve ni resuelve.

- **REC-01 — DESCRITO POR LA GUÍA:** Lista=CARGA y fila=ASIGNACIÓN; falta aceptación funcional para integrar esa representación en el HMI. Siete paneles no confirman un máximo funcional de cargas.
- **C.2:** pendiente decisión de presentación para más de siete cargas y aceptación de REC-01.
- **C.3:** pendientes reglas de selección/cambio de contexto activo y advertencias correspondientes.
- **C.4:** pendientes columnas, filas, totales y estructura operativa aceptada.
- **R4.2-D:** pendiente resolver PSD-101 y el vínculo de captura con carga/asignación.
- La contradicción de merma permanece **PENDIENTE**: no se escoge fórmula por interpretación. `Estado_venta=Confirmado` no equivale a autorización logística de salida.

### Próximo checkpoint: paquete QA Hostinger

**Estado:** **PLANIFICADO / NO GENERADO / NO DESPLEGADO** en este incremento. No se genera ZIP todavía.

Precondiciones:

- Rama limpia y commit aprobado.
- Build explícito en modo QA.
- Verificación de variables y aislamiento de rutas.
- Confirmación del destino Hostinger QA.
- ZIP con el contenido de `dist` en la raíz, no una carpeta `dist` contenedora.
- Rutas ZIP con separadores compatibles.
- Validación de assets, `.htaccess` y Service Worker.
- Sin fuentes, `node_modules`, secretos ni `.env`.
- Sin afectar el sitio productivo.
- Revisión y autorización del operador antes de cargar archivos al hosting.

**Alcance y STOP GATE:** este checkpoint es exclusivamente documental. Su revisión y publicación en la rama QA no autorizan implementación funcional, cambios de permisos, SQL, migraciones, integraciones productivas, merge ni despliegue. Las dependencias funcionales y sus respectivos STOP GATES permanecen vigentes.

**Fecha de corte:** 2026-10-07
**Estado:** **4A.5 TECHNICAL / E2E PASS. 4A.3/4A.4/4A.5 siguen read-only. NO ES SEMANTIC PASS Y LA INTEGRACIÓN PRODUCTIVA AÚN NO EXISTE**
**Rama de trabajo actual:** `spike/phase2-warehouse-t2-sharepoint-readonly`
**Checkpoint 3B cerrado:** `9379c27` — `feat: add sales order mapping and diagnostics for warehouse T2`
**Baseline original:** `release/aveliza-2026-09-24` / `28bb927`

El trabajo actual es un **PREVIEW**: no está listo para producción. No existen escrituras nuevas de Fase 2, persistencia de pesadas/lotes/stock ni integración física con balanzas.

## Alcance funcional entendido

Confirmado: pesadas de producto, futura integración con balanzas físicas, contexto T1, almacén temporal, stock, trazabilidad/lotes, procesos posteriores de Peladero/Brasa, despacho T2, repesadas/devoluciones/recolocaciones y jabas como concepto de tara y, posteriormente, activo retornable.

El dominio posterior a la recepción y varias de sus reglas operativas siguen **pendientes de definición funcional**. No se han asumido reglas no acordadas.

## Checkpoints implementados

1. **`8313043` — `feat: add warehouse T2 weighing preview foundation`**
   - `warehouseT2` feature, `ScaleProvider` y `SimulatorScaleProvider`.
   - HMI preview con feature flag, solo administrator.
   - Capturas solo en memoria.
2. **`c585528` — `refactor: extract warehouse T2 weighing calculations`**
   - Funciones puras de tara/neto/aves y `canCaptureWeight`.
   - QA matemático.
3. **`7c4c7f5` — `feat: add read-only T1 reception context to warehouse T2 preview`**
   - Pedido T1 real de solo lectura; mock + Supabase mediante adapter propio.
   - Proveedores, granja, productos, líneas y rutas; sin relación con captura.
4. **`3e54ea2` — `feat: add read-only T1 route detail to warehouse T2 preview`**
   - `RouteDetail` T1 bajo demanda: `orderedCratesSnapshot`, `assignedCrates`, `actualCrates`, chofer/unidad/carreta y status labels.
   - Sin asociación al pesaje.
5. **`b096b91` — `feat: add T1 diagnostics to warehouse T2 preview`**
   - Pedido actual vs. snapshot de Ruta, programadas, reales y delta neutral.
   - Sin elegibilidad ni reglas de recepción.
6. **Incremento 3B — Sales Order mapping y diagnóstico source-agnostic**
   - Boundary raw para cabecera/detalle y modelo normalizado con líneas.
   - Join exacto por `displayLabel`/`Title`, sin dedupe ni reparación automática.
   - Diagnóstico explícito de duplicidad, valores vacíos, huérfanos y diferencia de cliente.
   - Sin acceso real a SharePoint, persistencia, UI ni acoplamiento con T1.
7. **Incremento 3C — decisión de arquitectura de integración (en análisis)**
   - Fuente confirmada: SharePoint Lists de Power Apps (`TBR_CLIENTES` cabecera y `TBR_CLIENTES_DETALLE` detalle).
   - ADR 0008 propone sync server-side a Supabase como arquitectura objetivo y descarta Graph directo desde Browser/PWA.
   - La decisión queda propuesta hasta un spike read-only y definiciones de frescura/contingencia; no existe integración productiva.
   - El Supervisor de despacho determina si una inconsistencia es realmente un dato equivocado y puede corregir o autorizar la continuación. Aveliza detecta/presenta; no decide automáticamente el error de negocio.
   - La autorización/corrección requiere auditoría de actor, fecha/hora, motivo, valores originales y valores corregidos. El Pedido original debe conservarse histórico; una corrección local queda solamente en Aveliza y actualmente no se propaga a Power Apps/SharePoint.
   - Data confirma fuente mutable: pedido y detalle se editan sobre la misma fila, `Title` se mantiene estable y producto/cantidad pueden cambiar. El estado comercial transita PRE-VENTA -> CONFIRMADO; eso no implica todavía elegibilidad para Pesadas.
   - Los nombres físicos están confirmados por schema 2026, pero la correspondencia semántica preventa/confirmada sigue pendiente debido a la nomenclatura histórica visible/interna. Pesadas usa cantidad confirmada; preventa es la proyección con que Compras realiza el pedido a granja. Sigue pendiente el campo físico correspondiente y si CONFIRMADO vuelve elegible al Pedido. Data espera frescura casi inmediata; ~2 minutos en tableros no es un SLA definitivo.
8. **Incremento 4A.3 — connectivity spike server-side SharePoint (read-only)**
   - Edge Function `warehouse-t2-sharepoint-spike`, restringida provisionalmente a `administrator` activo con JWT Supabase válido.
   - OAuth 2.0 `client_credentials` server-side y un único GET de Microsoft Graph al Site configurado; no lee items de listas, no llama al mapper y no escribe/persiste datos.
   - Diagnóstico mínimo seguro con `correlation_id`, latencia y categorías `connected`, `configuration_error`, `microsoft_unauthorized`, `microsoft_forbidden`, `rate_limited`, `timeout`, `unreachable` y `unexpected`.
   - **TECHNICAL PASS / E2E PASS (2026-10-07):** desplegada y activa en el proyecto Supabase Aveliza `tvwjtuotawpamkgtiote`, versión 1 y `verify_jwt = true`. Una sesión Supabase real de un usuario con `profiles.role = administrator` y `profiles.is_active = true` obtuvo `HTTP 200`, `ok: true`, `status: connected` y `latency_ms: 447` al recorrer Auth Aveliza -> JWT real -> función -> validación administrator -> OAuth2 Microsoft `client_credentials` -> Microsoft Graph -> GET del Site `AVELIZA_APPS`. La correlación fue validada entre respuesta y log de aplicación. Esto **no equivale a semantic PASS**.
   - Logs remotos confirmados: `OPTIONS` -> 204, `GET` autenticado -> 200 y `GET` sin `Authorization` -> 401. El log propio contiene únicamente `fn`, `correlation_id`, `category`, `http_status` y `latency_ms`; no contiene token Microsoft, client secret, header `Authorization` completo, payload SharePoint ni datos de Pedido de Venta.
   - Credenciales server-side configuradas como secretos: Tenant ID, Client ID, Client Secret y Site ID. El Client Secret de QA tiene vigencia temporal; el PAT temporal usado exclusivamente para desplegar fue revocado después del deploy. No se documentan valores reales.
   - Deuda de hardening: el grant Microsoft vigente puede ser más amplio que `read`; 4A.3 usa exclusivamente GET contra Microsoft Graph. Antes de producción debe reducirse a `read`, salvo requerimiento posterior explícito y aprobado que justifique escritura.
9. **Incremento 4A.4 — lectura paginada diagnóstica acotada de SharePoint (TECHNICAL PASS / E2E PASS)**
   - Mantiene el JWT Supabase y gate de administrator activo de 4A.3; no cambia Auth ni permisos.
   - Lee secuencialmente y solo con GET TBR_CLIENTES (aad2d504-bf05-4cef-a14b-17dc69068aa5) y TBR_CLIENTES_DETALLE (35088a16-5626-4254-b71e-39babfbf7281) mediante Graph v1.0 y fields($select=Title).
   - Lee `header -> detail`, con un cap diagnóstico explícito de 3 páginas **por lista**. Sigue `@odata.nextLink` como URL opaca completa, validando HTTPS, origin https://graph.microsoft.com, ciclos, máximo técnico de 500 páginas y presupuesto global técnico de 120 s; no acumula el dataset, solo contadores y hasta tres pares opacos id/Title por lista.
   - La respuesta exitosa usa `status: diagnostic_read`: `complete: false`, `has_more: true` y `stop_reason: diagnostic_page_cap` cuando hay continuación al cap; solo usa `complete: true`, `has_more: false` y `stop_reason: end_of_collection` si la lista termina antes. No expone fields completos, cliente, cantidades, tokens ni headers Microsoft. Los logs no contienen samples ni nextLinks.
   - **CONFIRMADO E2E (versión 3, 2026-10-07):** una sesión Supabase real de `administrator` obtuvo `HTTP 200`, `ok: true`, `status: diagnostic_read` y 3965 ms totales. `TBR_CLIENTES`: 3 páginas, 600 items, `complete: false`, `has_more: true`, `stop_reason: diagnostic_page_cap`, 1178 ms. `TBR_CLIENTES_DETALLE`: 3 páginas, 600 items, `complete: false`, `has_more: true`, `stop_reason: diagnostic_page_cap`, 1350 ms. Los samples acotados confirmaron SharePoint list item `id` y `fields.Title` literal en ambas listas; sus valores no se documentan. Los logs remotos confirmaron únicamente `category: diagnostic_read`, HTTP 200, latencia total y métricas agregadas por lista; no contienen Titles, samples, fields completos, nextLink, skiptoken, token Microsoft, client secret ni `Authorization`. **TECHNICAL PASS / E2E PASS no equivale a semantic PASS:** no hay sincronización productiva, persistencia, mapper Graph -> normalized orders en runtime ni Delta.
   - **Evidencia previa de full scan (versión 2, 2026-10-07):** header completó 269 páginas y procesó al menos 53,800 items; la continuación aún existía y el budget interno de 120 s se agotó en la página 270. Detail no llegó a comenzar. Esto demuestra que un full scan request/response de ambas listas no es viable con esta estrategia; no afirma que 53,800 sea el total de `TBR_CLIENTES`.
   - **CANDIDATO PARA SINCRONIZACIÓN PRODUCTIVA / PENDIENTE DE SPIKE:** evaluar Microsoft Graph v1.0 `GET /sites/{siteId}/lists/{listId}/items/delta` para estado inicial e incrementos mediante `@odata.deltaLink`. No se implementa, no se almacena deltaLink, no se crean tablas y el ADR sigue en Propuesta.
   - Sin mapper, UI, tablas, migraciones, persistencia ni escrituras SharePoint. 4A.5 continúa como Graph payload -> raw boundary existente -> mapper 3B, todavía sin persistencia productiva. 4A.6 (pruebas de mutabilidad) y 4A.7 (auditoría Power Apps y cierre semántico) siguen pendientes.
10. **Incremento 4A.5 — Graph payload -> raw boundary -> mapper 3B (TECHNICAL / E2E PASS)**
   - Adapter Graph puro: Header `item.id -> externalId`, `Title -> displayLabel`, `cliente -> customerName`; Detail `item.id -> externalLineId`, `Title -> displayLabel`, `cliente -> customerName`, `Producto0 -> productName`, `Ave -> birdType`, `Proveedor -> supplierName`, `unidades -> unit`. No hace fetch, no conoce Supabase/JWT ni persiste. Los tipos ausentes/inesperados generan diagnóstico técnico separado y no se reparan.
   - `producto` y `granja` son legacy/otro concepto observado predominantemente en histórico: no hay fallback `Producto0 ?? producto` ni `Proveedor ?? granja`. Las seis cantidades raw permanecen explícitamente `null` hasta 4A.7 aunque Graph confirme ambas familias físicas; la coexistencia y los nombres históricos no resuelven su semántica.
   - El spike pide solo los campos actuales evidenciados, adapta y acumula raws reales de las tres páginas máximas por lista y ejecuta el mapper 3B sobre esa muestra. Fixtures sintéticos solo existen en QA, nunca en runtime. La respuesta/log contiene métricas agregadas y `sample_scope`; no implica dataset completo, actualidad ni calidad global. No hay filtro ni eligibility por `Estado_venta`, Delta, persistencia, tablas, UI o escrituras.
   - **E2E v5 definitivo (2026-10-07) — TECHNICAL / E2E PASS:** la Edge Function desplegada `warehouse-t2-sharepoint-spike`, versión 5, fue validada en navegador y en logs remotos de Supabase: `HTTP 200`, `status: mapping_diagnostic`, `latency_ms: 5859`. Graph leyó la muestra diagnóstica acotada de 3 páginas/600 items por lista: header `raw_ok: 600`, `complete: false`, `has_more: true`, 2812 ms; detail `raw_ok: 600`, `complete: false`, `has_more: true`, 1593 ms. El adapter produjo 600/600 raws por lista y cero issues (`missing_graph_item_id: 0`, `invalid_graph_item_id_type: 0`, `invalid_graph_field_type: 0`). El mapper produjo 600 orders y 149 issues; el agregado correcto fue `duplicate_header_title: 14`, `blank_header_title: 0`, `blank_header_customer: 1`, `blank_detail_title: 0`, `orphan_detail_title: 134`, `customer_mismatch: 0`. Las validaciones adicionales confirmaron `issueSum = 149`, `issueSumMatches = true` y `allNumeric = true`. Queda corregido el defecto v4 `undefined + 1 -> NaN -> JSON null`. Los 149 issues pertenecen exclusivamente a estas muestras independientes y acotadas de header/detail; no son tasa global de errores, calidad global del dataset ni total de inconsistencias de SharePoint, y `orphan_detail_title` puede resultar de que ambas muestras no contienen el mismo conjunto de `Title`. La respuesta y los logs agregados no expusieron datos de negocio ni secretos. No hubo persistencia ni escrituras SharePoint.

## Arquitectura actual

```text
T1 repositories existentes
    |
    +-- Purchase Orders read-only
    |
    +-- Routes / RouteDetail read-only
    |
    v
Warehouse T2 adapters
    |
    v
Warehouse T2 Preview
    |-- contexto Pedido T1
    |-- detalle Ruta T1
    |-- diagnóstico
    |
    +-----------------------------+
                                  |
ScaleProvider                     |
    |                             |
    +-- SimulatorScaleProvider ---+
                                  |
                                  v
                         Capturas en memoria
```

El contexto T1 y la captura continúan desacoplados. No hay FK entre pesada y Pedido/Ruta/línea. `ScaleProvider` deja preparado un adapter físico futuro.

## Datos y semántica confirmada

- **Purchase Order:** `requestedCrates` corresponde al Pedido actual.
- **RouteDetail:** `orderedCratesSnapshot` corresponde a `route_lines.ordered_crates_snapshot`.
- **RouteDetail:** `assignedCrates` es la planificación de esa Ruta.
- **RouteDetail:** `actualCrates` es la cantidad real actualmente registrada en esa Ruta.

Estos conceptos **no son equivalentes**.

Caso real de QA: **PED-000001 / REDONDOS**, Pollo Macho:

| Métrica | Cantidad |
| --- | ---: |
| Pedido actual | 1290 |
| Snapshot en RT-000001 | 990 |
| Programadas RT-000001 | 490 |
| Reales registradas | 0 |
| Delta actual vs. snapshot | +300 |

`+300` **no** significa automáticamente faltante, exceso, error ni cantidad a recibir: es exclusivamente diagnóstico.

## Qué está deliberadamente desacoplado

- pesada vs. Pedido T1;
- pesada vs. Ruta T1;
- pesada vs. línea;
- pesada vs. lote;
- captura vs. Supabase;
- simulador vs. hardware;
- contexto T1 vs. Pedido T2;
- `actualCrates` vs. recepción Fase 2.

Esta separación es intencional hasta recibir definición funcional.

## Decisiones funcionales pendientes

| ID | Decisión pendiente | Impacto técnico |
| --- | --- | --- |
| F-01 | **PROVISIONALMENTE RESUELTA POR DATA:** el pesador trabaja desde un Pedido de Venta externo cuya información actualmente se visualiza en Power BI y proviene de Power Apps. No corresponde a `purchase_orders` T1 ni a una Ruta T1. Pendiente ratificación funcional de Roberto. | Identifica el dominio principal, pero faltan schema real y relación con llegada/camión/T1 antes de persistir. |
| F-02 | **PROVISIONALMENTE RESUELTA POR DATA:** la referencia inicial son las jabas reales confirmadas por el chofer. `actualCrates` es evidencia logística. Una futura cantidad confirmada/corregida por recepción debe conservar separada la evidencia original del chofer; no implementar todavía el modelo persistente. | Validaciones y cierre. |
| F-03 | ¿Qué estados de Ruta permiten iniciar recepción/pesaje? | Guards UI/backend. |
| F-04 | **PENDIENTE.** Hipótesis Data: un lote por camión; todavía requiere Roberto. | Modelo de lotes/ledger. |
| F-05 | **PENDIENTE — cierre de recepción.** | Stock/auditoría. |
| F-06 | Si Pedido y Ruta difieren en contexto/logística/cantidad, ¿qué prevalece? | Contexto de recepción. |
| F-07 | Definición exacta de columna del HMI. | Estructura de sesión/pedido. |
| F-08 | **PENDIENTE — transición almacén temporal -> stock.** | Movimientos/ledger. |
| F-09 | Reglas de reclasificación, combinación y transformación de lotes. | Genealogía. |
| F-10 | **PARCIAL:** mortalidad/reducción puede producir merma/subproducto; regla exacta aún pendiente. | Comparaciones y métricas. |
| F-11 | **CONFIRMADA:** fuente real del **Pedido de Venta operativo usado por Pesadas**: SharePoint Lists alimentadas por Power Apps (`TBR_CLIENTES` cabecera, `TBR_CLIENTES_DETALLE` detalle). El Supervisor de despacho decide si una inconsistencia constituye un dato equivocado y puede corregir o autorizar la continuación; Aveliza no lo decide automáticamente. Auditoría requerida: actor, fecha/hora, motivo, valores originales y corregidos. Pendiente mecanismo productivo de acceso, SLA definitivo, permisos técnicos y propagación de correcciones. | Boundary/source adapter para Pesadas; futura capa operativa debe conservar origen, Pedido original histórico y auditoría, sin definir todavía tablas ni política de sincronización de correcciones. |
| F-12 | Efecto de repesada destino. | Liquidación/control/inventario. |
| F-13 | Reglas devolución/recolocación. | T2 + stock. |
| F-14 | Permisos por sede/proceso. | RBAC. |
| F-15 | Contingencia offline/manual ante falla de balanza. | Arquitectura offline/auditoría. |
| F-16 | **RESUELTA (autoridad):** el Supervisor de despacho decide si una inconsistencia de cliente, producto o cantidad realmente constituye un dato equivocado y puede corregir o autorizar la continuación. Aveliza detecta/presenta; no decide automáticamente el error de negocio. | Workflow de continuidad, validaciones y trazabilidad. |
| F-17 | **PARCIAL:** el Pedido original debe conservarse histórico. Pendiente si una corrección efectuada en Aveliza también debe propagarse a Power Apps/SharePoint. | Límite de integración, propagación y auditoría de correcciones. |

## Decisiones de hardware pendientes

| ID | Pendiente | Impacto |
| --- | --- | --- |
| H-01 | Puerto físico exacto de cada E.Accura/7510. | Conectividad del adapter. |
| H-02 | Protocolo real: RS-232 / RS-485 / USB / otro; baud rate, data bits, parity, stop bits y framing. | Implementación y configuración de comunicación. |
| H-03 | Definición real de lectura estable. | Regla de captura. |
| H-04 | Uso de pesa patrón, tolerancia y frecuencia. | Calibración y QA. |
| H-05 | Comportamiento ante desconexión/reconexión. | Resiliencia y auditoría. |
| H-06 | Confirmar cómo Aldo lee actualmente las balanzas. | Compatibilidad e integración. |

No implementar un adapter 7510 real hasta realizar un hardware spike y confirmar el protocolo.

## Decisiones técnicas ya tomadas

- No fusionar prototype AI Studio con SaaS.
- Aveliza-SAAS-v2 es la base productiva; Prototype AI Studio es referencia funcional/UX.
- `ScaleProvider` abstrae hardware; `SimulatorScaleProvider` se usa para QA.
- Datos T1 actuales solo read-only; adapters `warehouseT2` aíslan el dominio T1.
- Capturas actuales solo React memory; no nuevo `localStorage`.
- No nuevas llamadas directas a Supabase desde HMI.
- No crear roles Fase 2, lotes/ledger/stock todavía.
- No usar `actualAverageWeightKg` como fundamento de Fase 2.
- Diferencias T1 son diagnóstico neutral.
- El Pedido de Venta externo es el dominio principal provisional del pesador; T1 sigue como contexto/diagnóstico read-only.
- El contrato `WarehouseT2SalesOrderSource` es source-agnostic y solo tiene mock en memoria; `getSalesOrder` incluye líneas normalizadas.
- SharePoint Lists es el origen confirmado. El mapping une títulos exactamente, preserva unidades/cantidades nulas y expone incidencias; no genera, parsea ni repara `Title`.
- **Confirmado por Data:** Power Apps conceptualmente crea la cabecera y después la busca/edita; Data reconoce títulos históricos repetidos e incluso blancos, y señala un cambio posterior para evitar repeticiones. El patrón general proviene de su recuerdo: no se ha auditado la implementación Power Fx ni la fecha exacta del cambio.
- No está confirmado que cada UUID de la muestra reciente sea una actualización incompleta ni que la forma ID-vendedor sea una regla contractual permanente. Las anomalías se diagnostican y no se corrigen automáticamente; Aveliza no replica `Table.Distinct` como reparación operativa.
- Una incidencia no implica por sí sola descartar el Pedido: el Supervisor de despacho decide si realmente constituye un dato equivocado y puede corregir o autorizar la continuación. Debe auditarse actor, fecha/hora, motivo, valores originales y corregidos. F-16 está resuelta respecto de autoridad; F-17 sigue parcial.
- Cliente, producto o cantidad diferentes son riesgos operativos que Aveliza debe detectar/presentar; no se decide automáticamente el error de negocio ni se corrigen en el mapper/transporte.
- **Confirmado por Data:** no existe relación directa Pedido de Venta <-> Compra T1. T1 continúa como contexto logístico independiente; una futura asociación con pesada/lote/operación T2 sería un vínculo nuevo del dominio T2 y sigue pendiente funcionalmente.
- **Confirmado por Data:** los Pedidos de Venta y sus detalles son mutables sobre la misma fila; producto y cantidades pueden cambiar después de creados y `Title` permanece estable. La futura sincronización deberá actualizar/reconciliar por identidad externa estable, no tratar cada edición como un pedido o línea nueva.
- **Confirmado por Data:** el estado comercial transita PRE-VENTA -> CONFIRMADO. Los nombres físicos están confirmados por schema 2026, pero la correspondencia semántica preventa/confirmada sigue pendiente debido a la nomenclatura histórica visible/interna. **Confirmado funcionalmente:** Pesadas usa cantidad confirmada; preventa es la proyección que Compras usa para pedir a granja. Sigue pendiente si CONFIRMADO vuelve elegible al Pedido.
- **Confirmado funcionalmente:** una corrección del Supervisor en Aveliza queda solo en Aveliza y actualmente no se propaga a Power Apps/SharePoint. Se conserva como requisito futuro el Pedido original histórico y la auditoría de actor, fecha/hora, motivo y valores originales/corregidos.
- **Pendiente:** el Excel adicional con que el jefe de despacho organiza pedidos requiere discovery/reunión; no es parte del modelo ni de la integración actual.
- **Confirmado por Data:** Power Apps no permite eliminación normal al usuario, pero SharePoint directo puede borrar filas técnicamente; una solución productiva requerirá reconciliación futura.
- **Confirmado por Data:** se espera frescura casi inmediata/mínima latencia. ~2 minutos es referencia actual de tableros, no SLA definitivo; el SLA queda pendiente con Roberto.

## QA disponible

```bash
npm run qa:warehouse-t2-scale-simulator
npm run qa:warehouse-t2-weighing
npm run qa:warehouse-t2-reception-context
npm run qa:warehouse-t2-route-context
npm run qa:warehouse-t2-t1-diagnostics
npm run qa:warehouse-t2-sales-order-source
npm run qa:warehouse-t2-sales-order-mapping
npm run qa:warehouse-t2-sharepoint-spike
npm run lint
npm run build
```

Todos los QA listados, `npm run lint`, `npm run build` y `git diff --check` estuvieron **PASS** en la validación local pre-commit del Incremento 3B del 2026-10-02. El build conserva únicamente warnings preexistentes de chunk grande/import dinámico.

QA manual validado: feature flag OFF; administrator ON; usuario no admin bloqueado; capturas desaparecen al reload; mock context; Supabase real read-only; Route detail real; diagnóstico real `1290 vs 990 = +300`.

## STOP GATE - No implementar sin definición

- persistencia de pesadas;
- `weighing_sessions` productivas;
- lotes;
- ledger/movimientos;
- stock;
- almacén temporal persistente;
- roles Pesador/Cámara/T2;
- FK pesada -> Pedido de Venta/Ruta/línea;
- integración física 7510;
- acceso productivo a SharePoint/Pedido T2;
- devoluciones/recolocaciones productivas;
- mermas productivas.

F-01/F-11 ya permiten identificar el dominio principal y su fuente. El spike 4A.3 solo valida conectividad y no levanta estos STOP gates: la persistencia sigue bloqueada por el acceso productivo, la relación funcional de Pedido de Venta con pesada/lote/camión si aplica, el gate de elegibilidad, F-04/F-05 y el hardware correspondiente. La cantidad confirmada gobierna Pesadas, pero falta validar qué campo físico la representa. No se inventa vínculo con T1. Implementar antes de resolver esos puntos puede fijar un modelo incorrecto.

## Cómo retomar el desarrollo

1. Obtener respuesta funcional.
2. Clasificar cada respuesta contra F-xx.
3. Actualizar este documento.
4. Actualizar documento funcional-técnico externo.
5. Diseñar modelo conceptual revisado.
6. Solo después definir SQL/migraciones.
7. Crear incremento pequeño con QA.
8. Mantener feature flag mientras sea preview.

Siguientes decisiones: acceso productivo, SLA definitivo, campo físico de cantidad confirmada, elegibilidad/listo del Pedido y relación Pedido de Venta <-> pesada/lote/camión si aplica, además de **F-04/F-05**. Antes de modelar el Excel de despacho debe realizarse su discovery. Hardware puede avanzar en paralelo cuando H-01/H-02 estén disponibles.

## Referencias internas

- [Arquitectura](ARCHITECTURE.md)
- [Base de datos](DATABASE.md)
- [Reglas de negocio](BUSINESS_RULES.md)
- [Rutas y logística](ROUTES_AND_LOGISTICS.md)
- Código relevante: `src/features/warehouseT2/`
- [Discovery de Pedido de Venta](WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md)

No incluir secretos, URLs privadas, passwords ni variables sensibles en este documento.
