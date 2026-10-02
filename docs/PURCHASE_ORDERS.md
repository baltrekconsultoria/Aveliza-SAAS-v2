# Purchase Orders (Pedidos de Compra)

Ver también: [BUSINESS_RULES.md](BUSINESS_RULES.md) · [ROUTES_AND_LOGISTICS.md](ROUTES_AND_LOGISTICS.md) · [DATABASE.md](DATABASE.md)

> Documentos históricos relacionados (diseño pre-migración, marcados como tal): [PURCHASE_ORDERS_FOUNDATION.md](PURCHASE_ORDERS_FOUNDATION.md), [PURCHASE_ORDERS_CLOUD_DECISIONS.md](PURCHASE_ORDERS_CLOUD_DECISIONS.md), [PURCHASE_ORDERS_UI_MIGRATION_MAP.md](PURCHASE_ORDERS_UI_MIGRATION_MAP.md). Este documento es la referencia de **estado actual**; describen el modelo tal como se planeó antes de implementarse — en particular, describen farm/carrier/destino como campos del Pedido, lo cual dejó de ser así (ver [ROUTES_AND_LOGISTICS.md](ROUTES_AND_LOGISTICS.md)).

## Qué es un Pedido de Compra

Acuerdo comercial con un proveedor: código de negocio propio, fecha de despacho, líneas de producto con cantidades y precios, estado operacional derivado de cuánto de él ya está cubierto por Rutas.

## Tablas

- `purchase_orders` — cabecera. `supplier_id`+snapshot, `purchasing_company_id`+snapshots de razón social compradora, `farm_id`+snapshot, `carrier_id`+snapshot, `destination` (texto — **nivel Pedido**, legado; no confundir con el catálogo `destinations`/`origins` que usan las Rutas), `currency_code`, `operational_status`, `commercial_version`/`synced_commercial_version` (concurrencia optimista), cancelación con actor/motivo/timestamp.
- `purchase_order_items` — líneas. `product_id`+snapshot, `configured_min/max_weight_snapshot`, `crates`, `birds_per_crate`, `requested_min_weight`/`requested_max_weight`, `price_per_kg`, `reference_amount`, `display_order`.

## Reglas de negocio

- **Buyer no administra logística**: el rol `buyer` puede crear/editar el lado comercial del Pedido (proveedor, líneas, precios) pero no participa en farm/carrier/destino de la Ruta — esa logística es responsabilidad de `administrator`/`t1_programmer` al crear la Ruta.
- **Último precio proveedor/producto**: `purchase_order_latest_supplier_product_price` sugiere el último precio pagado a ese proveedor por ese producto, como ayuda al capturar una línea nueva — no fuerza el valor.
- **Razón social compradora**: todo Pedido nuevo selecciona una razón social activa del catálogo `purchasing_companies`. La creación persiste `purchasing_company_id` y congela `purchasing_company_code_snapshot`/`purchasing_company_name_snapshot`; no se puede editar después de crear el Pedido.
- **Históricos**: Pedidos creados antes de esta mejora pueden tener la terna de razón social en `NULL`. Para esos casos, únicamente `administrator`/`buyer` puede hacer la asignación separada `NULL → razón social activa` mediante `assign_purchase_order_purchasing_company`. El RPC toma los snapshots autoritativos del catálogo y no modifica versión comercial, estado ni logística. Una vez asignada, la razón social queda de solo lectura y no puede cambiarse desde esta opción.
- **Peso solicitado por línea**: `requested_min_weight`/`requested_max_weight` son un rango, no un valor único — cada Ruta que cubre esa línea define su propio `planned_average_weight_kg` dentro de ese rango.
- **Bloqueo/inmutabilidad comercial**: un Pedido con Rutas activas tiene restricciones sobre qué puede seguir editándose comercialmente (ver `tg_purchase_orders_audit_immutable`); el detalle exacto de qué campo se bloquea en qué estado operacional vive en el schema/RPC vigente, no se repite aquí para evitar duplicar y desincronizar dos fuentes.
- **`commercial_version`**: toda edición comercial exige la versión esperada — evita sobrescribir un cambio concurrente sin darse cuenta.
- **Relación con Rutas**: `operational_status` del Pedido se recalcula (`recompute_purchase_order_operational_status`) cada vez que una Ruta se crea, edita o completa, reflejando cuánto de las jabas pedidas ya está cubierto.
- **Prioridad visual de ítems**: los listados, detalles, formularios y resúmenes pueden presentar las líneas por prioridad: Pollo Macho, Pollo Hembra, Gallinas, Pavos y Otros. Se clasifica por nombre normalizado; Gallinas y Pavos usan coincidencia por prefijo y se conserva el orden relativo de líneas que pertenecen al mismo grupo. Es una copia derivada para UI: no persiste, no recompone `display_order`, no hace backfill y no requiere migración SQL. La convención persistida de Pedido sigue siendo base cero.

## Roles

| Acción | administrator | buyer | t1_programmer | driver |
|---|:---:|:---:|:---:|:---:|
| Ver Pedidos | ✅ | ✅ (propio alcance comercial) | ✅ | |
| Crear/editar comercial | ✅ | ✅ | ✅ | |
| Crear/editar logística de Ruta desde el Pedido | ✅ | | ✅ | |
| Ver precios (`price_per_kg`) | ✅ | ✅ | ❌ (redactado en `route_detail`) | ❌ |
