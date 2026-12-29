# Architecture Decision Records

Decisiones arquitectónicas relevantes de Aveliza, registradas a partir de evidencia real (migraciones, código, `docs/CLIENT_OBSERVATIONS_DECISIONS.md`) — no se inventan fechas ni razones que no puedan probarse contra el historial real del repositorio.

| ADR | Decisión |
|---|---|
| [0001](0001-route-level-logistics.md) | La logística (farm/carrier/destino/origen) pertenece a la Ruta, no solo al Pedido |
| [0002](0002-catalog-snapshots.md) | Los catálogos se congelan por snapshot en cada uso, nunca se referencian solo por FK |
| [0003](0003-soft-deactivate-catalogs.md) | Los catálogos se desactivan (soft), nunca se borran físicamente |
| [0004](0004-hostinger-frontend-deploy.md) | El frontend productivo se despliega como build estático en Hostinger |
| [0005](0005-rpc-rls-boundary.md) | Toda escritura de negocio pasa por RPC `SECURITY DEFINER`; RLS solo filtra lectura |
| [0006](0006-fleet-reactivation-new-row.md) | Reactivar una asignación de flota crea una fila nueva, nunca reabre la histórica |
| [0007](0007-direct-load-registration.md) | El Chofer registra la carga en un solo paso, no por hitos secuenciales |
| [0008](0008-warehouse-t2-sales-order-integration.md) | Propuesta: Pedido de Venta usado por Pesadas con sync server-side desde SharePoint; Graph no se consume desde el navegador |

No se crean ADRs para detalles triviales — solo para decisiones que cambian cómo se modela o se accede a los datos.
