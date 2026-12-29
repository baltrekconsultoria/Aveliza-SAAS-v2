# Warehouse T2 — Discovery de fuente de Pedido de Venta

> **Conciliación 4A.7-A:** la correspondencia semántica de las seis cantidades fue confirmada por las DataCards de Power Apps y se implementó localmente en el adapter Graph -> raw. Esto no verifica `SubmitForm`/`OnSuccess` de extremo a extremo, no completa la integración Graph ni autoriza sincronización productiva. `Estado_venta = Confirmado` sigue siendo una regla funcional de elegibilidad, sin filtro técnico nuevo en este incremento.

## Confirmado

- El pesador parte de un Pedido de Venta externo.
- El datasource es **SharePoint Lists**, alimentado por Power Apps.
- `TBR_CLIENTES` es la cabecera de Pedido de Venta y `TBR_CLIENTES_DETALLE` es el detalle.
- El modelo de Power BI auditado relaciona `TBR_CLIENTES[Título]` 1:* `TBR_CLIENTES_DETALLE[Título]`.
- El Power Query del PBIP auditado aplica `Table.Distinct(..., {"Título"})`. Aveliza no replicará ese dedupe silencioso en el dominio operacional: las duplicidades se diagnosticarán explícitamente.
- `Título` es el nombre visible/modelado utilizado en Power BI; `Title` es el nombre interno de SharePoint observado en el esquema.
- `TBR_CLIENTES.ID` es la identidad técnica externa y se mapea a `externalId`.
- `TBR_CLIENTES.Title` es la referencia funcional que relaciona el detalle y se mapea a `displayLabel`; no es la PK técnica de Aveliza.
- En la muestra moderna de 2026, la cabecera presenta unicidad de `Title` (30,000 registros/IDs/Titles únicos), pero SharePoint no impone ese constraint.
- **Confirmado por Data:** el flujo de Power Apps, conceptualmente, crea primero la cabecera y posteriormente la busca/edita. El patrón general está respaldado por recuerdo de Data; el detalle exacto de implementación no ha sido auditado en Power Apps.
- **Confirmado por Data:** en el histórico existen títulos repetidos e incluso blancos. Data indica que posteriormente modificó la lógica para evitar repeticiones.
- Existen excepciones vigentes de calidad de datos: Titles de detalle vacíos, relaciones en que la cabecera aún usa UUID mientras el detalle usa otra referencia y un huérfano adicional. Aveliza las detectará sin reparación automática.
- `Title` se consume literalmente como dato externo. No se genera, parsea ni repara a partir de ID, vendedor u otro patrón.
- No se usará iframe de Power BI como fuente operativa.
- T1 no es el pedido principal del pesador; permanece como contexto logístico/abastecimiento complementario.
- **Confirmado por Data:** no existe relación directa entre Pedido de Venta y Compras T1; las compras cubren lotes/categorías amplias y los pedidos son menores por cliente. No se inferirá una FK Pedido de Venta -> `purchase_order` T1.
- **Confirmado por Data:** pedidos y detalles se editan sobre la misma fila; una edición no crea una fila de reemplazo. `Title` permanece estable después de crear el pedido, aunque cambien producto o cantidades.
- **Confirmado por Data:** existe transición de Estado de venta PRE-VENTA -> CONFIRMADO.
- El export 2026 de `ListSchema` confirma los siguientes nombres visibles/internos actuales:

  | Lista | DisplayName | Internal Name |
  | --- | --- | --- |
  | `TBR_CLIENTES_DETALLE` | `cantidad` | `cantidad` |
  | `TBR_CLIENTES_DETALLE` | `Cantidad_preventa` | `Cantidad_confirmada` |
  | `TBR_CLIENTES_DETALLE` | `Hembra_preventa` | `Hembra_Confirmado` |
  | `TBR_CLIENTES_DETALLE` | `Macho_preventa` | `Macho_confirmado` |
  | `TBR_CLIENTES` | `Estado_venta` | `Estado_venta` |

- Los valores observados de `Estado_venta` son `Pre-venta` y `Confirmado`.
- **Confirmado por DataCards Power Apps (4A.7-A):** `cantidad`, `cantidadhembra` y `cantidadmacho` son Cantidad/Hembra/Macho Confirmado; `Cantidad_confirmada`, `Hembra_Confirmado` y `Macho_confirmado` son Cantidad/Hembra/Macho Preventa. Los nombres históricos son contraintuitivos y las seis cantidades no se derivan ni usan fallback entre columnas.
- **Confirmado por Data:** Power Apps no ofrece al usuario una eliminación normal, pero SharePoint directo puede eliminar técnicamente una fila. Es una excepción de origen que requerirá reconciliación futura.
- **Confirmado por Data:** la expectativa operativa es latencia mínima/casi inmediata. El lag aproximado actual de dos minutos en tableros es una referencia, no un SLA definitivo.
- **Confirmado funcionalmente:** Pesadas debe usar la **cantidad confirmada**. La preventa es una proyección para que Compras realice el pedido a granja. Esto no identifica todavía qué campo físico de Power Apps/SharePoint representa cada concepto.
- **Confirmado funcionalmente (R2.1):** un Pedido de Venta con `Estado_venta = Confirmado` es elegible para el nuevo flujo T2. Esta decisión no resuelve la correspondencia semántica de los campos físicos de cantidades ni habilita persistencia productiva.
- **Confirmado funcionalmente:** una corrección realizada por el Supervisor en Aveliza queda solamente en Aveliza; actualmente no se propaga a Power Apps/SharePoint. El Pedido original y la auditoría requerida se conservarán en el diseño futuro.
- **Validación técnica 4A.3 — TECHNICAL PASS / E2E PASS (2026-10-07):** la Edge Function desplegada activa, versión 1 y con `verify_jwt = true` respondió `HTTP 200`, `ok: true`, `status: connected` y `latency_ms: 447` a una sesión Supabase real de un `administrator` activo. El flujo probado fue JWT real -> validación administrator -> OAuth 2.0 `client_credentials` -> Microsoft Graph -> GET del Site `AVELIZA_APPS`; la correlación respuesta/log fue validada. No equivale a `semantic PASS`: 4A.3 no lee items de ninguna lista.
- **Incremento 4A.4 — TECHNICAL PASS / E2E PASS y diagnóstico acotado (2026-10-07):** la versión 3 desplegada fue ejecutada con una sesión Supabase real de `administrator` y obtuvo `HTTP 200`, `ok: true`, `status: diagnostic_read` y 3965 ms de latencia total. El diagnóstico `header -> detail`, máximo de 3 páginas por lista, leyó `TBR_CLIENTES` (3 páginas, 600 items, 1178 ms) y `TBR_CLIENTES_DETALLE` (3 páginas, 600 items, 1350 ms); ambas colecciones devolvieron `complete: false`, `has_more: true` y `stop_reason: diagnostic_page_cap`. Los samples acotados verificaron SharePoint list item `id` y `fields.Title` literal en ambas listas, sin documentar sus valores. Los logs remotos registraron solo categoría, HTTP, latencia total y métricas agregadas por lista; no contienen Titles, samples, fields completos, nextLink, skiptoken, token Microsoft, client secret ni `Authorization`. Esto **no es semantic PASS**: sigue sin existir sincronización productiva, persistencia, mapper Graph -> normalized orders en runtime ni Delta. Se mantiene la evidencia previa del full scan: header llegó a 269 páginas completas y al menos 53,800 items, con continuación presente, agotando el budget interno de 120 s en la página 270; detail no comenzó y no se afirma que 53,800 sea el total de `TBR_CLIENTES`. Por tanto, el full scan request/response de ambas listas no es viable con esta estrategia.
- **CANDIDATO PARA SINCRONIZACIÓN PRODUCTIVA / PENDIENTE DE SPIKE:** evaluar Graph v1.0 `GET /sites/{siteId}/lists/{listId}/items/delta` y su `@odata.deltaLink` para lectura incremental. No se implementa, no se persiste deltaLink y no se crean tablas.
- Los logs remotos confirmaron `OPTIONS` 204, GET autenticado 200 y GET sin `Authorization` 401. El log propio se limita a `fn`, `correlation_id`, `category`, `http_status` y `latency_ms`, sin tokens Microsoft, secretos, header `Authorization` completo, payload SharePoint ni datos de Pedido de Venta.
- **Incremento 4A.5 — TECHNICAL / E2E PASS (E2E v5 definitivo, 2026-10-07):** la Edge Function desplegada `warehouse-t2-sharepoint-spike`, versión 5, confirmó en navegador y logs remotos `Graph real -> raw real -> mapper 3B`: `HTTP 200`, `status: mapping_diagnostic`, `latency_ms: 5859`; header 3 páginas/600 items, `raw_ok: 600`, `complete: false`, `has_more: true`, 2812 ms; detail 3 páginas/600 items, `raw_ok: 600`, `complete: false`, `has_more: true`, 1593 ms. El adapter produjo 600/600 raws por lista sin issues (`missing_graph_item_id: 0`, `invalid_graph_item_id_type: 0`, `invalid_graph_field_type: 0`). El mapper produjo 600 orders y 149 issues: `duplicate_header_title: 14`, `blank_header_title: 0`, `blank_header_customer: 1`, `blank_detail_title: 0`, `orphan_detail_title: 134`, `customer_mismatch: 0`; `issueSum = 149`, `issueSumMatches = true` y `allNumeric = true`. Queda corregido el defecto v4 `undefined + 1 -> NaN -> JSON null`. Los 149 issues solo describen esta muestra diagnóstica acotada de tres páginas por lista: no son tasa global de errores, calidad global del dataset ni total de inconsistencias de SharePoint; en particular, `orphan_detail_title` puede deberse a que las muestras independientes de header/detail no contienen el mismo conjunto de `Title`. La respuesta/log siguieron agregados, sin datos de negocio ni secretos; no hubo persistencia ni writes. No hay fixtures en la Edge Function: los sintéticos existen exclusivamente en QA determinista.
- **4A.6 — validación local de mutabilidad:** los IDs técnicos (`TBR_CLIENTES.ID`/Graph `item.id` y el `item.id` de detalle) son la identidad estable; los campos de cabecera/detalle son mutables y el adapter procesa cada payload como un snapshot sin caché. Los sintéticos A/B verifican actualización literal, ausencia de deduplicación/reconstrucción por contenido y que un item ausente en B no queda retenido ni genera tombstone/soft-delete. No existe aún política de delete o reconciliación: corresponde a un sync productivo futuro. Un cambio de `Title` se trata defensivamente como literal y hace visible el impacto de join, sin ser una suposición de negocio ni una reparación automática. Esta validación no implementa sync, persistencia ni escrituras.
- **Schema Graph confirmado y perfil de presencia:** `TBR_CLIENTES` tiene `cliente`, `Estado_venta`, `tipo`, `Title`, `vendedor` como texto/choice confirmados. `TBR_CLIENTES_DETALLE` confirma `Ave`, `Producto0`, `Proveedor`, `cliente`, `unidades`, `producto`, `granja` y las dos familias de cantidades. En las primeras 3 páginas históricas predominaron `producto`, `granja` y `cantidad*`; en una muestra reciente de 200 (sin valores de negocio), predominaron `Producto0`, `Proveedor`, `Ave`, `cliente`, `Estado_venta` y coexistieron ambas familias de cantidades. No se afirma fecha exacta de cambio, obsolescencia global de campos antiguos ni representatividad de la muestra reciente.

## Correspondencia del raw boundary 4A.5

| Raw field | SharePoint internal field | Estado | Evidencia |
| --- | --- | --- | --- |
| Header `externalId` | Graph `item.id` | CONFIRMADO físico + semántico | Discovery: `TBR_CLIENTES.ID` es identidad técnica externa; 4A.4 E2E observó `item.id`. |
| Header `displayLabel` | `Title` | CONFIRMADO físico + semántico | Discovery/3B: join literal por `Title`; 4A.4 E2E observó `fields.Title`. |
| Header `customerName` | `cliente` | CONFIRMADO físico + uso reciente | Graph `/columns` y 200/200 recientes. |
| Detail `externalLineId` | Graph `item.id` | CONFIRMADO físico + semántico | Discovery: identidad técnica de item; 4A.4 E2E observó `item.id`. |
| Detail `displayLabel` | `Title` | CONFIRMADO físico + semántico | Discovery/3B: join literal; 4A.4 E2E observó `fields.Title`. |
| Detail `customerName`, `productName`, `birdType`, `supplierName`, `unit` | `cliente`, `Producto0`, `Ave`, `Proveedor`, `unidades` | CONFIRMADO físico + uso reciente | Graph `/columns` y muestra reciente; correspondencia semántica directa suficiente para este boundary. |
| Detail `quantity`, `femaleQuantity`, `maleQuantity`, `presaleQuantity`, `presaleFemaleQuantity`, `presaleMaleQuantity` | `cantidad`, `cantidadhembra`, `cantidadmacho`, `Cantidad_confirmada`, `Hembra_Confirmado`, `Macho_confirmado` | CONFIRMADO por DataCards / implementado localmente | Mapping literal e independiente en el adapter Graph -> raw; no hay filtro por `Estado_venta`, persistencia ni sincronización productiva. |

`producto` y `granja` se registran como campos legacy/otro concepto predominantes en el histórico observado. No se implementa `Producto0 ?? producto` ni `Proveedor ?? granja`, y no se repara automáticamente el histórico. `Estado_venta` puede observarse técnicamente como metadata de origen, pero no entra al raw contract 3B ni filtra `Confirmado`. R2.1 aprueba la elegibilidad funcional de `Confirmado` para el nuevo T2; aplicar ese filtro al raw contract, mapper o runtime sigue fuera de alcance y requiere diseño posterior.

## Pendiente

1. Mecanismo productivo de acceso: Microsoft Graph/backend, Edge Function o sincronización SharePoint -> Supabase.
2. SLA definitivo de frescura y frecuencia de sincronización/lectura; Data validará el ticket con Roberto.
3. Hardening productivo de acceso y operación: el grant Microsoft actual puede ser más amplio que `read`, aunque el código 4A.3 usa exclusivamente GET contra Microsoft Graph. Antes de producción debe reducirse a `read`, salvo requerimiento posterior explícito y aprobado que justifique escritura; además debe definirse la credencial o mecanismo productivo definitivo, su política de rotación y el ownership operativo. Tenant ID, Client ID, Client Secret y Site ID están como secretos server-side; el Client Secret de QA tiene vigencia temporal y el PAT temporal usado solo para el deploy fue revocado después. No se incluyen valores reales.
4. Cómo Pesadas asocia Pedido de Venta con pesada, lote o camión, si aplica; no se infiere relación con T1.
5. El flujo `SubmitForm`/`OnSuccess` y la persistencia end-to-end de las DataCards; el mapping semántico ya fue confirmado, pero ese recorrido sigue sin verificarse.
6. Cómo aplicar y auditar técnicamente la elegibilidad funcional ya aprobada de `Estado_venta = Confirmado`, sin alterar aún el raw contract, mapper ni runtime.
7. Fecha exacta del cambio de lógica de Power Apps y su implementación Power Fx exacta.
8. Que cada caso UUID observado en la muestra reciente corresponda necesariamente a una actualización incompleta.
9. Que la forma ID-vendedor sea una regla contractual permanente.
10. 4A.5: E2E v5 cerró con **TECHNICAL / E2E PASS** el runtime `Graph -> raw -> mapper` y la agregación numérica correcta de issues; 4A.7-A implementa localmente el mapping semántico, pero todavía no existe persistencia ni sincronización productiva.
11. 4A.7: verificar `SubmitForm`/`OnSuccess` y persistencia end-to-end de Power Apps.

## No recomendado

Usar scraping del iframe de Power BI como fuente operativa.

## STOP gates vigentes

- No reinterpretar preventa o confirmada desde `DisplayName`/`Internal Name`: el mapping confirmado por DataCards debe aplicarse literalmente y no habilita todavía verificación de guardado end-to-end ni sincronización productiva.
- No modelar ni inferir el Excel adicional que usa el jefe de despacho para organizar pedidos; requiere discovery/reunión aparte.
- No asociar todavía Pedido de Venta con pesada, lote o camión.

## Reconciliación documental 2026-10-27

La guía v1 (pp. 13, 16-17; P38-P48) usa la condición "pedidos aprobados" para programar un despacho y describe autorización logística de salida. Es **DESCRITO POR LA GUÍA**, no una correspondencia confirmada con `TBR_CLIENTES.Estado_venta = Confirmado` ni una ampliación de la fuente SharePoint.

Se preserva la trazabilidad de este discovery: `Confirmado` mantiene solo elegibilidad funcional por estado y no se incorporan filtros, asociaciones Pedido-pesada/carga, ni interpretaciones de congelamiento o modificaciones comerciales. La definición de esos controles sigue pendiente de confirmación funcional.
