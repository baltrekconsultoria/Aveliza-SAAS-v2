# Catalogs (Catálogos maestros)

Ver también: [BUSINESS_RULES.md](BUSINESS_RULES.md) · [DATABASE.md](DATABASE.md) · [FLEET.md](FLEET.md) (choferes/unidades/carretas)

> Documentos históricos relacionados (diseño pre-migración): [CATALOG_PRODUCTS.md](CATALOG_PRODUCTS.md), [CATALOG_SUPPLIERS_FARMS.md](CATALOG_SUPPLIERS_FARMS.md), [CATALOG_CARRIERS.md](CATALOG_CARRIERS.md). Este documento es la referencia de **estado actual**, y además cubre Destinos/Orígenes, que no tenían documento propio.

Todos los catálogos siguen el mismo patrón: código de negocio inmutable generado por trigger + secuencia (`PROD-nnn`, `PROV-nnn`, `GRAN-nnn`, `TR-nnn`, `DEST-nnn`, `ORG-nnn`, `DRV-nnn`, `UNT-nnn`, `TRL-nnn`), `is_active`/`status` para soft-deactivate, **sin DELETE físico** (bloqueado a nivel de RLS — ninguna política de `delete`).

| Catálogo | Código | Quién administra | Quién consume | Snapshot en |
|---|---|---|---|---|
| Proveedores (`suppliers`) | `PROV-nnn` | administrator | administrator, buyer, t1_programmer | `purchase_orders.supplier_*_snapshot` |
| Razones sociales compradoras (`purchasing_companies`) | `PCO-nnn` | administrator | administrator, buyer, t1_programmer | `purchase_orders.purchasing_company_*_snapshot` |
| Granjas (`farms`) | `GRAN-nnn` | administrator | administrator, buyer, t1_programmer | `purchase_orders`/`routes` `farm_*_snapshot` |
| Productos (`products`) | `PROD-nnn` | administrator | administrator, t1_programmer, buyer | `purchase_order_items.product_*_snapshot` |
| Transportistas (`carriers`) | `TR-nnn` | administrator | administrator, t1_programmer (+ buyer si `VITE_AUTH_MODE=supabase`) | `routes`/`purchase_orders` `carrier_*_snapshot`, `fleet_units.carrier_id`, `drivers.carrier_id` |
| Destinos (`destinations`) | `DEST-nnn` | administrator | administrator, t1_programmer (selección en Ruta) | `routes.destination_snapshot` |
| Orígenes (`origins`) | `ORG-nnn` | administrator | administrator, t1_programmer (selección en Ruta) | `routes.origin` |

Choferes/Unidades/Carretas son catálogos de Flota, administrados por `administrator` + `t1_programmer` — ver [FLEET.md](FLEET.md), no repetidos aquí.

## Particularidades

- **Razones sociales compradoras**: se seleccionan al crear un Pedido nuevo y se guardan como FK más snapshots de código/nombre. No se reasignan mediante edición comercial; los Pedidos históricos sin valor se presentan como “Pendiente de asignación histórica” hasta un backfill manual definido por negocio. Catálogo inicial: `PCO-001 DIST. EKA`, `PCO-002 Carlos Andres Pareces Merino`, `PCO-003 R&R Corporación`, `PCO-004 E&K Transporta SAC`, `PCO-005 Avícola Oasis`, `PCO-006 Sagrada Atalaya`.
- **Granjas** dependen de un Proveedor activo (`tg_farms_require_active_supplier`); un Proveedor con granjas activas no puede desactivarse (`tg_suppliers_prevent_deactivation_with_active_farms`).
- **Granjas** también son la fuente de referencia de viaje (`estimated_outbound/return_minutes`, `outbound/return_distance_km`) desde que se retiraron los campos manuales de ETA/distancia de la Ruta.
- **Destinos/Orígenes** excluyen a `buyer` de su política de SELECT (no participan en logística de Ruta) — a diferencia de Proveedores/Granjas/Productos, que sí son visibles para `buyer` por su rol comercial.
- **Orígenes**: seed inicial tomado de los valores reales y distintos que ya existían en `routes.origin` al crear el catálogo (`Bambues`, `CIELO 7`, `Ica`, `PECUARIA`, `TOSHI 6`) — no es una lista de negocio cerrada, es un punto de partida de datos históricos.
- **Origen obligatorio en Ruta nueva**: `origin_id` es requerido por `create_route`; `destination_id` sigue el mismo patrón de catálogo pero con una ruta de compatibilidad legacy adicional en el RPC para Rutas/llamadas que aún envían texto libre.

## RLS resumida

SELECT: `is_active_user()` + rol permitido (varía por catálogo, ver tabla arriba). INSERT/UPDATE: `is_admin()` únicamente. DELETE: sin política — bloqueado.
