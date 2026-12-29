# Matriz CV — Compras, versión y navegación QA

Evidencia ejecutable: ejecutar los comandos indicados desde la raíz. Los resultados registrados abajo corresponden a la prevalidación; CV-01/02/03/15 requieren además la repetición poscommit indicada. Las pruebas montadas usan DOM simulado y no acreditan presentación visual en navegador real.

| CV | Criterio | Procedimiento y evidencia | Resultado / limitación |
|---|---|---|---|
| 01 | Franja muestra versión | `npx tsx src/features/warehouseT2/WarehouseT2PurchasesReleaseMounted.qa.mjs` | PASS montado; repetir con `--artifact` poscommit. |
| 02 | Commit, fecha e ID coinciden con artefacto | `node scripts/qa/verify-compras-version-build.mjs --dirty` y prueba montada anterior | PASS preliminar; poscommit ejecutar sin `--dirty` y prueba montada con `--artifact`. |
| 03 | Estado limpio, cambios, código nuevo y exclusión de generados | `node scripts/qa/build-status.qa.mjs` | PASS en repositorio temporal aislado; verificar build limpio poscommit. |
| 04 | Cuatro secciones previstas | `npx tsx src/features/warehouseT2/WarehouseT2NavigationReleaseMounted.qa.mjs` | PASS DOM montado. |
| 05 | Movimientos y Trazabilidad fuera de navegación principal | Misma suite CV-04 | PASS DOM montado. |
| 06 | Componentes y contratos conservados | `npx tsx src/features/warehouseT2/WarehouseT2QaMovementsView.qa.ts`, `WarehouseT2QaTraceabilityView.qa.ts`, `WarehouseT2SalesOrdersQaView.qa.ts` en el mismo directorio | PASS contratos de las vistas originales; navegación standalone distinta por diseño. |
| 07 | Compras sintéticas y campos disponibles | `npx tsx src/features/warehouseT2/WarehouseT2PurchasesReleaseMounted.qa.mjs` | PASS por cada fila de fixture. |
| 08 | Programación, ingreso, stock y correcciones separados sin duplicar | Misma suite CV-07 y `npx tsx src/features/warehouseT2/warehouseT2BalanceQaModel.qa.ts` | PASS por identidad, cantidad y tipo. |
| 09 | Cero, ausencia, unidad, densidad e inválidos | Misma suite CV-07 | PASS DOM montado; no se realiza conversión ni suma. |
| 10 | Sin asociaciones físicas inventadas | Misma suite CV-07 | PASS: filas se corresponden con registros programados, sin campos de camión, placa o chofer. |
| 11 | Balance y diagnósticos conservados | `npx tsx src/features/warehouseT2/warehouseT2BalanceQaModel.qa.ts` y `WarehouseT2BalanceMounted.qa.mjs` | PASS VB-01–24. |
| 12 | Multijaba independiente | `npx tsx src/features/warehouseT2/warehouseT2MulticrateQaModel.qa.ts`, `WarehouseT2MulticrateMounted.qa.mjs` y suite montada de Balance | PASS MJ-01–12 y separación VB-21/22. |
| 13 | Barreras de red y almacenamiento | `npx tsx src/features/warehouseT2/WarehouseT2StandaloneMounted.qa.mjs` y suite CV-04 | PASS sin intentos en interacciones probadas; no sustituye inspección de red del navegador. |
| 14 | Grafo standalone sin integración operativa | `npx vite build --config vite.qa.config.ts --configLoader runner` | PASS auditoría Rollup del grafo alcanzable, lista de dependencias y operaciones; repetir build poscommit. |
| 15 | Sin SW/PWA; estructura estática | Build CV-14, `node src/qaDemo/artifact.qa.mjs` y `node scripts/qa/verify-compras-version-build.mjs --dirty` | PASS preliminar; repetir artefacto y verificación sin `--dirty` poscommit. |
| 16 | Tablero y asignación parcial conservados | Suite CV-04 y `npx tsx src/features/warehouseT2/WarehouseT2PartialDispatchMounted.qa.mjs` | PASS; secuencia del tablero persiste entre vistas, ledger parcial se reinicia al desmontar como en la implementación existente. |

La configuración usa `.vite-qa` local y `dist-qa-standalone` local. Las dependencias se leen mediante una unión a otro worktree; no deben limpiarse ni modificarse desde este proceso. La evidencia del artefacto definitivo y el smoke visual se registran en el informe de entrega, no en este archivo versionado.


## Correcciones de recepción QA sobre R4

Compras Programadas conserva la compra original. Producto, Dimensión, jabas y
densidad observada se guardan en una corrección QA por ID de compra. Las
correcciones se mantienen al cambiar de pestaña y se reinician al recargar.
La cantidad UND conserva su unidad y queda de solo lectura. Multijaba es una
simulación independiente y queda inmediatamente debajo de Compras Programadas.

Las opciones Pollo Macho y Pollo Hembra están acreditadas por
[PURCHASE_ORDERS_CLOUD_DECISIONS.md](PURCHASE_ORDERS_CLOUD_DECISIONS.md) y
[CATALOG_PRODUCTS.md](CATALOG_PRODUCTS.md). Se conservan las denominaciones
originales del fixture y las opciones Macho, Hembra y No aplica del campo
`sex`. Quedan pendientes el catálogo completo de T1 y la correspondencia
funcional entre Dimensión y `sex`. T1 acredita «aves por jaba» para el pedido
programado. La densidad observada QA empieza sin dato y acepta un valor
numérico positivo y finito. La regla operativa de rango, precisión y
conversión de recepción sigue pendiente.

Balance conserva sus registros y fórmulas. Los valores de recepción se
consultan en Compras. Queda pendiente definir si una recepción observada
participará en una conciliación futura y qué validación se requerirá para
considerarla un ingreso confirmado.
