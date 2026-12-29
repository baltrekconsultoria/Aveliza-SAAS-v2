# F2-LIVE.32 — conciliación y frontend

Fecha: 06/12/2026. Rama candidata `integration/f2-net09-persist07-candidate-20261130`, base `06a3fb8b50586668bcc66c16ae99de88f4bcb96a`. Versión publicada comunicada: `4b32538`. Sin instalación ni publicación.

## Resultado

`labs/f2-live32-planning` propone en un solo laboratorio la relación entre demanda, capacidad de planificación, programación, asignaciones, secuencias anticipadas e historial. La reducción operativa por debajo de compromisos se rechaza; una caída externa conserva la programación y registra conflicto. Las pruebas sintéticas QA33 y carreras QA34/QA35 pasaron en el clúster propio 58491, con bloqueos observados. El ajuste no acredita recepción ni stock.

La propuesta sigue bloqueada para conexión: no hay JWT, RLS, ámbitos, permisos ni correspondencias reales certificados; llamar directamente a la función F31 puede eludir el control F32. Bajo conflicto todavía no existe comando autorizado de conciliación parcial. Faltan control tras pesada, pruebas de integración de ledger y fuentes reales, y decisión sobre recuperación de capacidad. Detalles y hashes en `labs/f2-live32-planning/README.md`.

En la vista conectada, Compras agrupa líneas por identidad de compra, preservando el proveedor de cada línea y sin sumar cantidades; la Grilla filtra solo pedidos ya cargados y muestra el tipo de ave informado. Las zonas, distribución y faltantes siguen pendientes de fuente acreditada. No se cambian autorizaciones, simulación ni HMI.

## Verificación

- `f2PurchaseDraftContract.qa.mjs` y `f2SalesDemandGrid.qa.mjs`: pasaron pruebas focalizadas, incluso proveedores con nombres discrepantes.
- `f2LiveOperationalProgramStore.qa.mjs`, `f2LiveOperationalServices.qa.mjs`, `f2Live22Model.qa.mjs` y `f2LiveContinuity.qa.mjs`: pasaron. El recorrido completo es sintético y no valida conexión productiva.
- Compilación de `vite.f2-live.config.ts` en `dist/f2-live32-check`: pasó, con la barrera que excluye la demo del bundle conectado. Es artefacto de comprobación, no certificado para publicar.

Data mantiene Compras v2 sin instalar, sin equivalencia de ventas con T1 y sin conversión de cantidades. El gestor de programación no está montado sobre un servicio certificado. Se debe obtener revisión del modelo de conflictos y la frontera de privilegios, incorporar el contrato real cuando exista y probar autorización, revocación, reconciliación y recorrido conectado con identidad autorizada. No publicar ni instalar sin autorización expresa.
