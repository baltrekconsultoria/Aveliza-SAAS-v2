# Aveliza - Fase 2 Almacén / Pesadas / T2
## Estado técnico y punto de reanudación

**Fecha de corte:** 2026-09-29
**Estado:** **EN ESPERA DE DEFINICIONES FUNCIONALES Y DE HARDWARE**
**Última rama funcional:** `feat/phase2-warehouse-t2-sales-order-foundation`
**Último commit validado:** `b929973`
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
| F-11 | Fuente real de Pedido T2. | Dominio comercial T2. |
| F-12 | Efecto de repesada destino. | Liquidación/control/inventario. |
| F-13 | Reglas devolución/recolocación. | T2 + stock. |
| F-14 | Permisos por sede/proceso. | RBAC. |
| F-15 | Contingencia offline/manual ante falla de balanza. | Arquitectura offline/auditoría. |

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
- El contrato `WarehouseT2SalesOrderSource` es source-agnostic y solo tiene mock en memoria. `RealWarehouseT2SalesOrderSource` queda pendiente de descubrir el origen real de Power Apps.

## QA disponible

```bash
npm run qa:warehouse-t2-scale-simulator
npm run qa:warehouse-t2-weighing
npm run qa:warehouse-t2-reception-context
npm run qa:warehouse-t2-route-context
npm run qa:warehouse-t2-t1-diagnostics
npm run qa:warehouse-t2-sales-order-source
npm run lint
npm run build
```

Todos estaban **PASS** en el checkpoint `b096b91`.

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
- Pedido T2;
- devoluciones/recolocaciones productivas;
- mermas productivas.

F-01 ya no bloquea identificar el dominio principal, pero la persistencia sigue bloqueada mientras no conozcamos el schema real del Pedido de Venta, F-04/F-05 y la relación exacta Pedido de Venta <-> llegada/camión/T1. Implementar antes de resolver esos puntos y el hardware correspondiente puede fijar un modelo incorrecto.

## Cómo retomar el desarrollo

1. Obtener respuesta funcional.
2. Clasificar cada respuesta contra F-xx.
3. Actualizar este documento.
4. Actualizar documento funcional-técnico externo.
5. Diseñar modelo conceptual revisado.
6. Solo después definir SQL/migraciones.
7. Crear incremento pequeño con QA.
8. Mantener feature flag mientras sea preview.

Siguientes decisiones: schema y acceso del Pedido de Venta, relación Pedido de Venta <-> llegada/camión/T1 y **F-04/F-05**. Hardware puede avanzar en paralelo cuando H-01/H-02 estén disponibles.

## Referencias internas

- [Arquitectura](ARCHITECTURE.md)
- [Base de datos](DATABASE.md)
- [Reglas de negocio](BUSINESS_RULES.md)
- [Rutas y logística](ROUTES_AND_LOGISTICS.md)
- Código relevante: `src/features/warehouseT2/`
- [Discovery de Pedido de Venta](WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md)

No incluir secretos, URLs privadas, passwords ni variables sensibles en este documento.
