# Fleet (Gestión de Flota)

Ver también: [BUSINESS_RULES.md](BUSINESS_RULES.md) · [ROUTES_AND_LOGISTICS.md](ROUTES_AND_LOGISTICS.md) · [DATABASE.md](DATABASE.md)

> Documentos históricos relacionados (diseño pre-migración): [FLEET_CLOUD_DECISIONS.md](FLEET_CLOUD_DECISIONS.md), [FLEET_MASTER_FOUNDATION.md](FLEET_MASTER_FOUNDATION.md). Este documento es la referencia de **estado actual**, incluyendo la reactivación de asignaciones que esos documentos no cubrían.

## Entidades

- **Choferes** (`drivers`) — catálogo `DRV-nnn`. `carrier_id` nullable (chofer "flexible", elegible para cualquier transportista); `status`; `profile_id` nullable (vínculo con `auth`/Mi Carga, ver [AUTH_BOOTSTRAP.md](AUTH_BOOTSTRAP.md#7-driver-profile-linkage)).
- **Unidades** (`fleet_units`) — catálogo `UNT-nnn`. `carrier_id`, `vehicle_type` (`truck`/`tractor`), `capacity_crates`, `max_payload_kg`.
- **Carretas** (`trailers`) — catálogo `TRL-nnn`. `carrier_id`, `capacity_crates`, `max_payload_kg`.
- **Transportistas** (`carriers`) — catálogo `TR-nnn`, ver [CATALOGS.md](CATALOGS.md).

Cada una de estas tres entidades es independiente — no hay un modelo polimórfico "fleet_assets" compartido (decisión explícita, ver `docs/FLEET_CLOUD_DECISIONS.md`).

## Asignación Chofer ↔ Unidad ↔ Carreta

`driver_fleet_assignments`: `driver_id`, `carrier_id`, `fleet_unit_id`, `trailer_id` (nullable — una Unidad puede operar sin Carreta si es Camión, ver reglas de capacidad), `start_date`, `end_date`, `observations`, `end_reason`, `reactivated_from_assignment_id`.

- **Asignación activa** = `end_date IS NULL`. Un constraint de exclusión impide más de una asignación activa por chofer, por unidad, o por carreta simultáneamente.
- **Finalizar** una asignación pone `end_date`/`end_reason`, nunca la borra.
- **Reactivar** una asignación finalizada **crea una fila nueva** con `reactivated_from_assignment_id` apuntando a la histórica — la fila original permanece finalizada e inalterada. Nunca se reabre/edita la fila histórica directamente.

## Elegibilidad para una Ruta

Un chofer es elegible para asignarse a una Ruta cuando: está activo, tiene una asignación de flota activa, la Unidad de esa asignación está activa, y (si es Tracto) tiene una Carreta activa asociada — ver `route_active_resource_conflict`/`route_effective_capacity` en [DATABASE.md](DATABASE.md).

## Transportista mostrado en la asignación vigente

El campo "Transportista" que se muestra junto a una asignación de flota (p. ej. al crear una Ruta) proviene de **`fleet_units.carrier_id`** — el transportista dueño de la Unidad realmente asignada — no del `carrier_id` del chofer (que puede ser `NULL` para un chofer "flexible") ni de la carreta. Esto corrige un bug donde un chofer flexible aparecía como "Sin transportista" aunque la Unidad que tenía asignada sí perteneciera a uno.

## Capacidad vehicular

Ver [BUSINESS_RULES.md](BUSINESS_RULES.md#vehículos--capacidad-efectiva) — Camión (capacidad propia + carreta opcional), Tracto (sin capacidad propia, requiere carreta), Carreta (capacidad propia, no motorizada para conducción). `capacity_crates`/`max_payload_kg` en `NULL` es dato maestro incompleto, nunca se trata como 0.

## Roles

Gestión de Flota (choferes/unidades/carretas/asignaciones) es exclusiva de `administrator` + `t1_programmer` — sin visibilidad para `buyer` ni `driver`.
