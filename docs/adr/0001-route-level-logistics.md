# 0001 — La logística pertenece a la Ruta, no solo al Pedido

**Estado:** Aceptada e implementada (`20260824190000_route_level_logistics.sql`, commit `567aae7`).

## Contexto

El modelo original (`docs/PURCHASE_ORDERS_FOUNDATION.md`, `docs/PURCHASE_ORDERS_CLOUD_DECISIONS.md`) tenía `farm_id`/`carrier_id`/`destination` a nivel de Pedido. Un Pedido puede ejecutarse en varias Rutas (cobertura parcial), y en la práctica esas Rutas pueden partir de granjas distintas o ir a destinos/transportistas distintos.

## Decisión

`routes` tiene sus propios `farm_id`, `carrier_id`, `destination_id`, `origin_id`, cada uno con snapshot propio (`farm_name_snapshot`, etc.). El Pedido conserva su propio `farm_id`/`carrier_id`/`destination` como valor legacy/fallback, usado solo cuando una Ruta no envía logística propia.

## Consecuencias

- Dos Rutas del mismo Pedido pueden tener logística distinta.
- Documentación anterior a esta fecha que describe farm/carrier/destino como exclusivos del Pedido queda desactualizada (marcada como histórica).
- `create_route`/`update_route` crecieron en complejidad de validación (deben resolver y validar 4 catálogos por Ruta en vez de heredar del Pedido).

Ver [docs/ROUTES_AND_LOGISTICS.md](../ROUTES_AND_LOGISTICS.md).
