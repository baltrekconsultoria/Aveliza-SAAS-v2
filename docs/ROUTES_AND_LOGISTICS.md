# Routes & Logistics

Ver también: [BUSINESS_RULES.md](BUSINESS_RULES.md) · [PURCHASE_ORDERS.md](PURCHASE_ORDERS.md) · [DATABASE.md](DATABASE.md) · [docs/ROUTES_CLOUD_CONTRACT.md](ROUTES_CLOUD_CONTRACT.md) (contrato técnico profundo de RPC, con nota de vigencia)

## Pedido de Compra ≠ Ruta

- **Pedido de Compra (`purchase_orders`)**: acuerdo comercial — proveedor, líneas, precios, `commercial_version`.
- **Ruta (`routes`)**: ejecución logística — cuándo, con qué granja, transportista, destino, origen, chofer y unidad se traslada la mercancía.

Un Pedido puede tener **múltiples Rutas** (cobertura parcial en el tiempo); cada Ruta cubre un subconjunto de las líneas del Pedido con `route_lines.assigned_crates` por línea.

## Logística por Ruta, no solo por Pedido

Desde `20260824190000_route_level_logistics.sql`, `routes` tiene sus propios `farm_id`, `carrier_id`, `destination_id`, `origin_id` — cada uno con su snapshot (`farm_name_snapshot`, `carrier_name_snapshot`, `destination_snapshot`, `origin`). Esto reemplazó el modelo anterior donde farm/carrier/destino se leían únicamente del Pedido. Documentación previa a esa fecha (`docs/PURCHASE_ORDERS_FOUNDATION.md`, `docs/PURCHASE_ORDERS_CLOUD_DECISIONS.md`) describe el modelo anterior y está marcada como histórica.

Para compatibilidad, `create_route` acepta un Pedido sin logística propia y hereda la del Pedido solo como *fallback* legacy — el frontend actual siempre envía `farm_id`/`destination_id`/`origin_id` explícitos por Ruta.

## Asignación de recursos

- **Chofer / Unidad / Carreta**: se seleccionan por Ruta desde las asignaciones de flota activas y elegibles (ver [FLEET.md](FLEET.md)); la Ruta congela código/placa/capacidad en el momento de asignar.
- **Capacidad efectiva**: calculada por `route_effective_capacity()` según las reglas de Camión/Tracto/Carreta (ver [BUSINESS_RULES.md](BUSINESS_RULES.md#vehículos--capacidad-efectiva)). Un Tracto sin Carreta con jabas asignadas bloquea la creación/edición (`route.tractor_requires_trailer`).
- **Sobreasignación**: `route_assigned_coverage`/`preview_route_allocation` calculan cobertura contra lo ya asignado en otras Rutas del mismo Pedido antes de confirmar; exceder capacidad o cobertura pedida genera advertencias que requieren confirmación explícita (`confirm_overallocation`), nunca un bloqueo silencioso ni una corrección automática.

## Orden de salida

`departure_order` es único por `route_date`. Modo automático: se asigna como `MAX(departure_order) + 1` para esa fecha bajo un lock por fecha (nunca un lock global). Modo manual: el operador indica el número y el sistema valida que no esté en conflicto.

## Prioridad visual de líneas

Las vistas y resúmenes de Ruta presentan una copia derivada de sus líneas por esta prioridad: Pollo Macho, Pollo Hembra, Gallinas, Pavos y Otros. La clasificación usa el nombre normalizado; Gallinas y Pavos se identifican por prefijo y el orden relativo dentro de cada grupo se mantiene estable. Esta prioridad es sólo de renderizado: no modifica ni recompone `route_lines.display_order`, no actualiza relaciones con líneas de Pedido, no hace backfill y no tiene migración SQL. El helper central compartido es puro y no muta su entrada; también se usa en las vistas de Pedido. La convención persistida de Ruta sigue siendo base uno.

## Categoría de precio

0 a 4, default 1 al crear. Ver [BUSINESS_RULES.md](BUSINESS_RULES.md#categoría-de-precio).

## Editabilidad

La mayoría de campos operativos de la Ruta son editables solo mientras `status = 'scheduled'`; el detalle exacto de qué campo es editable en qué estado (chofer/unidad/carreta, horario, categoría, Peso Bruto en corrección post-completado, etc.) está en la máquina de estados de `docs/ROUTES_CLOUD_CONTRACT.md` — ese documento sigue siendo la referencia física/RPC más profunda, aunque su fecha de última actualización (2026-08-07) antecede a varios cambios recientes marcados en su propia nota de vigencia.

En particular, `administrator` y `t1_programmer` pueden corregir la planificación de las líneas mientras la Ruta está en `scheduled`: `assigned_crates`, `planned_average_weight_kg`, `price_category` y `display_order`. Después de `scheduled`, esos campos de planificación son inmutables. Esta regla no altera el flujo del Chofer: puede seguir registrando los campos `actual_*` desde `scheduled` mediante el registro directo de carga.

La corrección de esta regla resuelve una regresión en `tg_route_lines_integrity_audit()`. Cuando una corrección de planificación ya no está permitida, el error `route.line_immutable` se presenta en frontend como: “La planificación de esta Ruta ya no puede modificarse en su estado actual.”

## Lifecycle real de la Ruta

Estados: `scheduled` → (`moving` → `at_farm` → `loading`, opcional según cuánto haya avanzado la Ruta) → `completed` | `cancelled` | `annulled`.

**Flujo vigente del Chofer:** una sola acción, "Registrar carga" (`finish_loading_and_depart`), lleva la Ruta directamente a `completed` desde cualquiera de `scheduled`/`moving`/`at_farm`/`loading`, registrando jabas reales por línea y el Peso Bruto de toda la carga. Las RPCs de hitos intermedios (`start_route`, `arrive_at_farm`, `start_loading`, `complete_route`) siguen existiendo únicamente por compatibilidad con Rutas que ya estaban en curso bajo el flujo de hitos anterior a `20260819130000_driver_direct_load_registration.sql` — no son parte del flujo que la UI actual invoca para una Ruta nueva. Ningún timestamp intermedio se fabrica: si el Chofer registra la carga directamente desde `scheduled`, los timestamps de tramos intermedios quedan `NULL`.

Una Ruta `completed` puede corregirse (`update_completed_route_actuals`) sin reabrir su lifecycle.

## Cancelación y anulación (Programador T1 / Administrador)

No existe `DELETE` de Rutas — está bloqueado por diseño (FKs `ON DELETE RESTRICT` de `route_events`/`route_operation_requests` hacia `routes`, además de que borrar destruiría trazabilidad). Dos transiciones terminales distintas, cada una con su propio verbo en la UI:

- **`cancel_route`**: `scheduled → cancelled`. Solo para una Ruta que nunca salió de origen. Requiere `cancel_reason`.
- **`annul_route`**: `moving`/`at_farm`/`loading` → `annulled`. Solo para una Ruta que ya salió de origen (`departed_farm_at` nulo) y sin carga real registrada (ninguna `route_lines.actual_crates > 0`); si existe carga real, rechaza — no hay mecanismo para descartarla. Requiere `annul_reason`.

Ambas preservan `routes`, `route_lines`, `route_events`, `driver_id` y todos los snapshots sin cambios; solo el `status` y las columnas `cancelled_*`/`annulled_*` cambian. Ambas exigen `expected_route_version` (mismo optimistic locking que `update_route`), están restringidas server-side a `administrator`/`t1_programmer`, y notifican al Chofer asignado (`route_cancelled`/`route_annulled`) solo si la Ruta tenía uno. Detalle completo del contrato en `docs/ROUTES_CLOUD_CONTRACT.md` (sección 7 y tabla de payloads) — implementado en `supabase/migrations/20260902130000_route_cancel_and_annul.sql`.

## Snapshots y por qué importan

Cada Ruta congela en el momento relevante: código/nombre de proveedor, granja, transportista, destino, origen; código/nombre de chofer; código/placa/capacidad de unidad y carreta. Esto preserva la historia exacta de cómo se ejecutó la Ruta incluso si el catálogo cambia después (transportista renombrado, chofer con nueva unidad, destino desactivado). Ver ADR [0002](adr/0002-catalog-snapshots.md).

## Notificaciones

Cambios operativos relevantes (reasignación de chofer, cambios de horario/recursos) generan una fila en `notifications` para el Chofer afectado. Cambios puramente financieros (categoría de precio) **nunca** notifican al Chofer — aislamiento financiero por diseño.

## Mensajes a proveedores

El modal conserva el detalle inline de validaciones y la vista previa persistente. Además, el resultado inmediato de vista previa, copiado o error se muestra como feedback flotante visible sin desplazarse; el feedback no abre WhatsApp ni sustituye el flujo manual.

## Contradicciones históricas ya corregidas en este documento

- Campos manuales `estimated_to_farm_minutes`, `estimated_to_destination_minutes`, `distance_km` de la Ruta **fueron retirados** (`20260824200000_remove_legacy_route_eta_distance.sql`); la referencia de viaje ahora vive en `farms` (`estimated_outbound/return_minutes`, `outbound/return_distance_km`).
- Origen y Destino **ya no son texto libre** — son catálogos con FK (`origin_id`, `destination_id`) y snapshot.
