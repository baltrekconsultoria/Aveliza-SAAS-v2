# Current State — Specs

Snapshot al 2026-08-28. Ver [../PROJECT_STATUS.md](../PROJECT_STATUS.md) para el estado general del proyecto (no solo specs).

| Dominio | Spec | Estado real |
|---|---|---|
| Pedidos de Compra | [purchase-orders.md](purchase-orders.md) | Implementado, en producción |
| Logística a nivel de Ruta | [route-level-logistics.md](route-level-logistics.md) | Implementado, en producción |
| Asignaciones de Flota | [fleet-assignments.md](fleet-assignments.md) | Implementado, en producción (incluye reactivación) |
| Mi Carga del Chofer | [driver-my-load.md](driver-my-load.md) | Implementado, en producción (flujo de registro directo + Peso Bruto) |
| Kilometraje / Combustible | [mileage-fuel.md](mileage-fuel.md) | Implementado, en producción |
| Catálogo de Destinos | [destinations-catalog.md](destinations-catalog.md) | Implementado, en producción |
| Catálogo de Orígenes | [origins-catalog.md](origins-catalog.md) | Implementado, en producción |
| Auth / RBAC | [auth-rbac.md](auth-rbac.md) | Implementado, en producción |

Ninguno de estos dominios está "en diseño" — todos tienen migración aplicada a Cloud y UI conectada. Las specs describen el estado ya construido, para servir de base a la próxima extensión de cada área.
