# 0007 — Registro directo de carga: una sola acción del Chofer, no hitos secuenciales

**Estado:** Aceptada e implementada (`20260819130000_driver_direct_load_registration.sql`, descrito en la propia migración como "HOTFIX / BUSINESS RULE CORRECTION").

## Contexto

El flujo original tenía cuatro acciones separadas del Chofer (`start_route` → `arrive_at_farm` → `start_loading` → `complete_route`), cada una un paso de UI distinto. En la práctica esto era más fricción operativa de la que el negocio necesitaba — el dato que realmente importa es el resultado final (jabas reales, y desde `20260827100000`, Peso Bruto), no cada hito intermedio.

## Decisión

`finish_loading_and_depart` es la única acción real: lleva la Ruta de `scheduled`/`moving`/`at_farm`/`loading` directamente a `completed` en un solo paso, registrando jabas reales por línea. Los timestamps de hitos intermedios que el Chofer no pasó explícitamente por UI quedan `NULL` — nunca se fabrican. Las RPCs de hitos (`start_route`, `arrive_at_farm`, `start_loading`, `complete_route`) **no se eliminaron** — siguen existiendo únicamente para no romper una Ruta que ya estaba en curso bajo el flujo anterior al momento del cambio.

## Consecuencias

- La UI del Chofer (Mi Carga) es más simple: un solo botón de acción por Ruta activa.
- `route_state_shape_is_valid` tiene dos formas válidas para `completed`: la secuencia completa histórica, y la forma directa (con hitos intermedios en `NULL`).
- Documentación previa a esta fecha que describe la máquina de estados con hitos obligatorios queda desactualizada (ver fe de erratas en `docs/ROUTES_CLOUD_CONTRACT.md`).
- Sirvió de base para el mismo patrón "una sola acción, un solo valor por Ruta" usado después en Peso Bruto.

Ver [docs/DRIVER_APP.md](../DRIVER_APP.md).
