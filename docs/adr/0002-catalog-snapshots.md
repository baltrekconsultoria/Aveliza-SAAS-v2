# 0002 — Snapshots de catálogo para integridad histórica

**Estado:** Aceptada e implementada (patrón consistente desde la fundación de Pedidos/Rutas, `20260805201711_routes_cloud_foundation.sql` en adelante).

## Contexto

Los catálogos (proveedores, granjas, transportistas, destinos, orígenes, productos, choferes, unidades, carretas) pueden editarse después de que un Pedido/Ruta ya los usó — renombrar un transportista, por ejemplo. Una Ruta histórica debe seguir mostrando el nombre que tenía en el momento en que se ejecutó, no el nombre actual del catálogo.

## Decisión

Cada tabla operacional (`purchase_orders`, `routes`, `route_lines`) congela una copia de código/nombre (y a veces más campos, como capacidad de flota) en columnas `*_snapshot` en el momento en que el FK se fija o cambia. Un trigger (`tg_routes_audit_invariants` y equivalentes) resuelve el snapshot desde el catálogo cada vez que el FK cambia — nunca se lee el catálogo en tiempo real para mostrar una Ruta histórica.

## Consecuencias

- Renombrar/desactivar un catálogo nunca reescribe el historial.
- Cada tabla operacional es más ancha (más columnas) de lo que sería con solo FKs.
- Reportes deben decidir explícitamente si quieren el valor histórico (snapshot) o el valor actual del catálogo (join) — no son intercambiables.

Ver [docs/DATABASE.md](../DATABASE.md#convenciones-del-schema).
