# 0005 — Frontera RPC/RLS: RLS solo filtra lectura, toda escritura de negocio pasa por RPC

**Estado:** Aceptada e implementada (patrón consistente en las 25 tablas de `public`).

## Contexto

Exponer INSERT/UPDATE directo sobre tablas operacionales (Pedidos, Rutas) vía RLS obligaría a replicar toda regla de negocio (validación de payload, idempotencia, snapshots, notificaciones) como policies SQL — frágil y difícil de razonar.

## Decisión

Las tablas de catálogo permiten INSERT/UPDATE directo solo para `administrator` (`is_admin()`), sin lógica de negocio compleja. Las tablas operacionales (`routes`, `route_lines`, `purchase_orders`, `purchase_order_items`) tienen políticas RLS **de solo SELECT** — toda escritura pasa por una función `SECURITY DEFINER` (`create_route`, `update_route`, `finish_loading_and_depart`, etc.) que valida el payload completo, aplica reglas de negocio, y gestiona idempotencia vía `route_operation_requests`.

## Consecuencias

- Ninguna herramienta externa (Table Editor, cliente REST directo) puede escribir en tablas operacionales sin pasar por la lógica de negocio.
- Cada regla de negocio nueva sobre un dominio operacional implica una migración con una función `CREATE OR REPLACE`, no solo una policy.
- `route_operation_requests` existe exclusivamente para este propósito — tiene RLS activo con cero políticas, es inaccesible salvo desde dentro de una RPC.

Ver [docs/DATABASE.md](../DATABASE.md#rls--patrón-por-grupo).
