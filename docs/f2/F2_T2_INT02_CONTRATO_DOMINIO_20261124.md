# AVELIZA F2 · INT-02 — Contrato consolidado de identidad y trazabilidad T2

**Fecha:** 24/11/2026 · **Estado:** CONTRATO DE DOMINIO V1 PARA REVISIÓN / SIN DESPLIEGUE / SIN MIGRACIÓN  
**Base técnica:** rama `feat/f2-t2-operational-integration-foundation-20261124` (INT-01) y evidencia de DB-02-N PR #36.  
**Fuente funcional prevalente:** `docs/F2_MOVEMENTS_01C_FUNCTIONAL_ALIGNMENT.md`, **segunda validación §13**, RF-21 a RF-31. RF-01 a RF-20 se conservan donde no contradigan §13.  
**Fuentes complementarias:** `docs/WAREHOUSE_T2_PHASE2_STATUS.md`, `docs/WAREHOUSE_T2_F2_B3B_SPEC.md` (MOCK), `docs/F2_FB04_IMPLEMENTATION_READINESS.md` (decisiones adicionales), `supabase/migrations/20261120234559_t2_private_permissions_foundation_db02m.sql`.

## 1. Decisiones funcionales ya confirmadas

| Identidad | Contrato funcional | Restricción |
| --- | --- | --- |
| Carga (`loadId`) | Ciclo logístico y permisos por carga; C-001 → C-002 fue probado con DB-02-N | La carga del esquema privado `t2.loads` **no es** una lista, ticket, lote, reserva ni un movimiento de stock. La FK de estos elementos hacia carga permanece por definir. |
| Lote (`lotId`) | Un ingreso T1 por compra o guía de granja, proveedor, producto, placa y fecha (RF-21) | Puede producir muchas pesadas; no equivale a lista. Un lote se puede distribuir en porciones (RF-07) con captura propia por porción. |
| Ticket (`ticketId`) | Un movimiento y documento; abierto antes del pesaje y cerrado al terminar (RF-23) | Contiene **una o varias pesadas**, que pueden venir de lotes diferentes (RF-25). No limitar a siete por el HMI legado. |
| Pesada (`weighingId`) | Pertenece a exactamente **un ticket** y **un lote**; tiene evidencia, origen, destino, kg/aves/jabas/envase, actor y fecha (RF-22/26) | La raíz tiene `sourceWeighingId=null`; una pesada derivada identifica predecesora explícita; no inferir procedencia por fecha, peso, nombre, orden o producto. |
| Lista (`listId`) | Ticket de salida para **un cliente**; relación exactamente a un ticket (RF-24) | Lista cerrada indivisible; un cliente puede tener varias listas. No confundir con porciones de lote. |
| Movimiento (`movementId`) | Origina recorrido, origen, destino, documento y ticket | Cada pesada del movimiento conserva captura propia. Traslado interno y cross-docking directo T1→móvil son **una sola pesada para ambos efectos** (RF-03/04); no duplicar captura. |
| Recorrido (`routeId`) | Catálogo configurable `dim_RECORRIDOS` por origen, destino, tipo, vigente (RF-09/10) | Sin rutas/ubicaciones hardcodeadas de QA; ubicaciones físicas como las cinco cámaras de M7 deben venir de catálogo acreditado. |

**Unidad de trazabilidad:** la pesada, no la carga ni el ticket. `sourceWeighingId` y `replacementOfWeighingId` son enlaces diferentes: el primero describe procedencia física, el segundo sustitución histórica.

## 2. Límites de fuente comercial y permisos

- **Venta/Pesadas:** `TBR_CLIENTES` (cabecera) y `TBR_CLIENTES_DETALLE` (detalle), SharePoint/Power Apps, constituyen la fuente externa confirmada F-11. Identidad externa estable y revisión observada; no usar `Title` ni coincidencia textual como llave global.
- **Compra/guía/lote:** T1 aporta el antecedente de lote. Está expresamente no confirmado que Pedido de Venta ↔ Compra T1 tengan relación directa. No inventar enlace por placa, fecha, cliente ni cantidad.
- **Corrección comercial:** el Supervisor de despacho decide sobre inconsistencias; Aveliza conserva original y cambio local. No propagar automáticamente a SharePoint (F-16/F-17).
- **Permisos T2:** DB-02-N probó `load.create_next`, `transfer.record`, `empty.record` y revocación por grant, **no** autoriza por sí solo una anulación de pesada, una salida de stock o una entrega.
- **Experimentos B3-B:** `t2` no tiene aún tablas de pesada, ticket, lote, lista o ledger. El B3-B MOCK plantea reservas con dimensión nativa, versión y densidad; **no se traslada** su estado a una escritura operativa sin INT-03 e INT-04.

## 3. Propiedades de registro y snapshots

Campos mínimos conceptuales para una **pesada**:
`weighingId`, `lotId`, `ticketId`, `sourceWeighingId` (nulo en raíz), `captureId`, `originId`, `destinationId`, `routeId` (se resuelve por movimiento/ticket), `productId`, `netWeightKg`, `actualBirds`, `crates`, `containerId`, `capturedAt`, `recordedBy`, `evidenceRef`, `status`.

**Reglas de validación sin autorización a producción:**
1. Rechazar FK lógicas inexistentes y duplicados de IDs/capturas, incluso entre tickets. Una `captureId` no puede acreditar dos pesadas.
2. Mantener un grafo acíclico de procedencia; una pesada derivada no referencia a sí misma, no enlaza orígenes implícitos ni requiere igualdad universal de cantidades entre tramos.
3. Un ticket cerrado contiene ≥1 pesada; un ticket puede agrupar pesadas de varios lotes. Una lista apunta exactamente a un ticket de salida y un cliente; la misma identidad de ticket no se reaprovecha en otra lista.
4. Cada movimiento usa recorrido activo y coherente con su origen/destino/tipo; una ruta inactiva falla antes de registrar.
5. La corrección de **valores** anula original y crea sustituta con `replacementOfWeighingId`, conserva descendientes originales y resuelve el enlace efectivo para recálculo de merma (RF-28).
6. La corrección de **identidad** requiere vista previa de todos los descendientes y anulación explícita del último hacia la raíz antes de reconstruir (RF-29). Nunca ejecutarla automáticamente por el solo cálculo de un plan.
7. Toda anulación histórica requiere motivo, actor y fecha. Si hay descendientes exige Supervisor Logístico; día cerrado requiere nivel superior (RF-30). No inferir estas autorizaciones desde `t2.action_grants`.
8. Merma: `finalKg - initialKg`, porcentaje sobre peso inicial, conserva signo; valor positivo es **anormalidad**. No genera stock, ubicación, reserva ni aves contabilizadas (RF-31).
9. `UNITS_NO_CRATE` existe en el código QA pero el contrato FB04 advierte que su aceptación operativa y tickets mixtos requieren decisión funcional. La validación pura lo deja **bloqueado por defecto** hasta una política aprobada.

El snapshot de dominio propuesto es un *DTO de análisis* con lotes, tickets, listas, pesadas, movimientos y recorridos. No declara nuevas tablas ni una API de comandos.

## 4. Riesgos de consistencia que INT-03 debe resolver

**Inventario y reserva — dominios distintos.** B3-B MOCK confirma: llegada ≠ recepción; planificación ≠ existencia; `disponible = físico elegible - reservas activas`; salida consume reserva y reduce existencia **una sola vez**; devolución no incrementa existencia hasta recepción aceptada. La transacción integrada, la disponibilidad de temporal y la política exacta de stock quedan para INT-03.

**Tamaño y densidad.** Cantidad de aves/jabas, densidad programada de Compras, real de carga y ajustes acreditados se almacenarán con procedencia/versionado una vez autorizado. No reconvertir unidades nativas ni sumar jabas a KG. El redondeo por grupo B3-B es propuesta MOCK, no una regla universal para pesada.

**Cadena y documentos.** Una captura/histórico puede tener doble efecto origen/destino en traslado interno/cross-dock **sin duplicar filas de pesada**. Transferencia entre sucursales requiere pesada de salida y pesada de llegada con móvil intermedio. No tratar despacho como terminal universal.

**Correcciones.** Nunca sobrescribir capturas. La resolución efectiva de un reemplazo conserva original y descendientes; la corrección de identidad implica autorización y reconstrucción histórica. No habilitar acciones `void` con la mera consulta `permission.check`.

## 5. Matriz de decisión (sin falsos pendientes)

| Decisión | Estado | Gate |
| --- | --- | --- |
| Cardinalidades Lote/Ticket/Pesada/Lista/Cliente | **Confirmado RF-21..RF-26** | Implementar validación pura (INT-02) |
| Distinción corrección de valor vs. identidad | **Confirmado RF-28/29** | Aprobar interfaz/transacción y permisos efectivos (INT-04/05) |
| Autoriza anulación con descendientes / día cerrado | **Regla confirmada RF-30**; identidades/roles técnicos del “nivel superior” **pendientes** | Diseño RBAC |
| Signo y fórmula de merma | **Confirmado RF-31** | Precisión y redondeo de presentación **pendientes** |
| `dim_RECORRIDOS` | Configurabilidad **confirmada**, esquema real y lifecycle **pendientes** | Contrato de fuente |
| Relación Pedido SharePoint ↔ Lote T1 ↔ Ticket/Salida/Carga | No existe enlace establecido; **pendiente** | Integración e identidades externas |
| `UNITS_NO_CRATE`, tickets mixtos, cero tara / aves muertas | Existencia en QA; adopción operativa **pendiente** | Decisiones FB04 |
| Relación Carga ↔ Lista/Ticket/Pesada y traspaso entre C-001/C-002 | **Pendiente**; DB-02-N solo prueba permisos | INT-03/04 |
| Elegibilidad de temporal, stock, devoluciones y salida real | **Pendiente de contrato operativo** | INT-03/04 |
| Clave técnica, tablas, migraciones, RLS y Edge de negocio | **Propuestas técnicas**, no confirmación funcional | INT-04/05 |
| Actualización G1 en historial de migraciones | **Pendiente de reconciliar** (SQL aplicada directamente) | Antes de futuro `db push` |

## 6. Plan y aceptación del incremento

**Entregable INT-02-A:** contrato puro `src/features/warehouseT2/operational/t2DomainContract.ts` y pruebas FQA-21..40 sobre fixtures sintéticas; no llamadas a red, no SQL, no roles reales, no UI.

**Entregable INT-02-B:** documento de mapeo campo-a-campo desde SharePoint/T1 a identidades T2 **solo cuando** se obtengan claves/catálogos autorizados; no inventar FKs ni hacer reconciliaciones por texto.

**Gate INT-02:** `npm run lint`, suite `t2DomainContract.qa.ts`, regresiones del tablero y compilación QA aislada, todo en GitHub Actions; revisión funcional de esta matriz. El código puede estar probado sin que esté aprobado el despliegue.

## 7. Fuentes auditadas (orden de precedencia)

- `docs/F2_MOVEMENTS_01C_FUNCTIONAL_ALIGNMENT.md` §13 RF-21..31, §3 RF-01..20. §13 **prevalece**.
- `docs/WAREHOUSE_T2_PHASE2_STATUS.md` §§Datos/Semántica, F-11/F-16/F-17, STOP GATE y fuente SharePoint.
- `docs/WAREHOUSE_T2_F2_B3B_SPEC.md` (MOCK de disponibilidad y reserva, no contrato productivo).
- `docs/F2_FB04_IMPLEMENTATION_READINESS.md` (diagnóstico y pendientes del pesaje sin jabas).
- `supabase/migrations/20261120234559_t2_private_permissions_foundation_db02m.sql` (única carga persistente y grants, no lotes).
- DB-02-N PR #36 G1-G4 PG: permisos y revocación probados, G4 HTTP/JWT tres generaciones no probado.


## 8. INT-02-B — Contrato de lectura de pedidos comerciales (mapeo existente, sin persistencia)

**Evidencia adicional inspeccionada:** `docs/WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md` (4A.7-A), `src/features/warehouseT2/warehouseT2SalesRecordAdapter.ts`, `warehouseT2SalesOrderMapping.ts`, `warehouseT2SalesOrderSource.ts`. El adaptador **es puro**; no equivale a una lectura productiva autorizada.

| Fuente SharePoint/Graph | Campo interno leído | Boundary actual | Uso permitido |
| --- | --- | --- | --- |
| `TBR_CLIENTES` | `item.id` | `externalId` | Identidad externa estable de **cabecera**; conservar el ID original y la revisión observada. |
| `TBR_CLIENTES` | `Title` | `displayLabel` | Etiqueta comercial; NO PK global y NO inferir id por patrón de texto. |
| `TBR_CLIENTES` | `cliente` | `customerName` | Dato comercial, no FK a `T2CustomerListIdentity.customerId` hasta mapping acreditado. |
| `TBR_CLIENTES_DETALLE` | `item.id` | `externalLineId` | Identidad técnica estable de **línea**, diferente del ID de cabecera. |
| `TBR_CLIENTES_DETALLE` | `Title` | `displayLabel` | Asociación exacta diagnóstica con cabecera únicamente cuando es única; duplicados y blancos se reportan, NO se deduplican silenciosamente. |
| `TBR_CLIENTES_DETALLE` | `Producto0`, `Ave`, `Proveedor`, `unidades` | `productName`, `birdType`, `supplierName`, `unit` | Observaciones originales; no crear IDs maestros de producto/lote por similitud de nombres. |
| `TBR_CLIENTES_DETALLE` | `cantidad`, `cantidadhembra`, `cantidadmacho` | `quantity`, `femaleQuantity`, `maleQuantity` | **Cantidades CONFIRMADAS** según DataCards de Power Apps 4A.7-A. |
| `TBR_CLIENTES_DETALLE` | `Cantidad_confirmada`, `Hembra_Confirmado`, `Macho_confirmado` | `presaleQuantity`, `presaleFemaleQuantity`, `presaleMaleQuantity` | **Cantidades PREVENTA** pese a los nombres internos contraintuitivos; sin fallback entre columnas. |
| `TBR_CLIENTES` | `Estado_venta` | **No leído por el adaptador puro actual** | R2.1 confirma `Confirmado` como elegibilidad funcional. El filtro efectivo todavía debe implementarse en la fuente autenticada; no asumir que ya ocurre. |

**Consecuencia para INT-02:** `T2ExternalSourceRef` preserva sistema e ID técnico, pero el DTO del Pedido externo todavía no proporciona un vínculo acreditado a `lotId`, `ticketId`, `listId` ni `loadId`. No generar esos enlaces desde `Title`, cliente, producto o cantidades. Los incidentes de título huérfano/duplicado y discrepancias comerciales los revisa el Supervisor de despacho con auditoría; no son correcciones automáticas del mapper.

**Operación posterior:** la sincronización por cambios de fila SharePoint, ETag o revisión, SLA y conciliación de eliminaciones aún requieren un contrato de integración y permisos Graph. La distinción Confirmado/Preventa quedó documentada y no debe invertirse por el nombre histórico de una columna.
