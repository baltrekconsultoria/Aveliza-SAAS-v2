# 0006 — Reactivar una asignación de flota crea una fila nueva

**Estado:** Aceptada e implementada (`20260824180000_driver_fleet_assignment_reactivation.sql`, commit `6a971e3`).

## Contexto

Un chofer puede volver a asignarse a la misma Unidad/Carreta que tuvo antes. Reabrir la fila histórica (poner `end_date = NULL` de nuevo) perdería la fecha real en que terminó esa asignación anterior y mezclaría dos períodos operativos distintos en una sola fila.

## Decisión

`reactivate_driver_fleet_assignment` crea una fila **nueva** en `driver_fleet_assignments`, con `reactivated_from_assignment_id` apuntando a la fila histórica finalizada. La fila original permanece exactamente como quedó al finalizarse.

## Consecuencias

- El historial de asignaciones de un chofer es una secuencia de filas, nunca una fila editada retroactivamente.
- Reportes de "tiempo total asignado" deben sumar por fila, no asumir una sola fila por chofer/unidad.
- `reactivated_from_assignment_id` permite reconstruir la cadena de reactivaciones si un chofer vuelve a la misma Unidad varias veces.
