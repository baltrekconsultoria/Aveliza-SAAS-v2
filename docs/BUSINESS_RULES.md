# Business Rules — Aveliza SaaS

Documento canónico de reglas de negocio vigentes. Fuente: schema/RPC/RLS reales en Supabase Cloud (ver [DATABASE.md](DATABASE.md)), código actual (`src/`), y decisiones de negocio confirmadas (`docs/CLIENT_OBSERVATIONS_DECISIONS.md`, `docs/ROUTES_CLOUD_CONTRACT.md`). Donde el código y una regla de negocio aprobada se contradicen, eso queda marcado como discrepancia en [PROJECT_STATUS.md](PROJECT_STATUS.md), no resuelto aquí por inferencia.

## Roles

Cuatro roles (`profiles.role`, enum `app_role`): **administrator**, **buyer**, **t1_programmer**, **driver**.

### Visibilidad de módulos (UI)

| Módulo | administrator | buyer | t1_programmer | driver |
|---|:---:|:---:|:---:|:---:|
| Panel de Control | ✅ | | ✅ | |
| Compras MP | ✅ | ✅ | ✅ | |
| Traslado T1 | ✅ | | ✅ | |
| Programación T1 | ✅ | | ✅ | |
| Gestión de Flota | ✅ | | ✅ | |
| Choferes / Unidades | ✅ | | ✅ | |
| Transportistas | ✅ | solo si `VITE_AUTH_MODE=supabase` | ✅ | |
| Destinos | ✅ | | | |
| Orígenes | ✅ | | | |
| Proveedores/Granjas | ✅ | ✅ | ✅ | |
| Productos | ✅ | ✅ | ✅ | |
| Mi Carga | | | | ✅ |
| Kilometraje y Combustible | ✅ | | | ✅ |
| Power BI | ✅ | | ✅ | |
| Usuarios | ✅ | | | |

Fuente: `src/config/navigation.ts`, enforced por `RoleGuard` (`src/features/routing/guards.tsx`) en cada ruta — la UI nunca es la única barrera.

### Autorización backend (RLS + RPC)

- **Catálogos** (`suppliers`, `purchasing_companies`, `farms`, `products`, `carriers`, `destinations`, `origins`): SELECT para roles autorizados (`destinations`/`origins` excluyen `buyer`); INSERT/UPDATE solo `administrator` (`is_admin()`); sin política de DELETE — borrado físico bloqueado a nivel de base de datos.
- **Flota** (`drivers`, `fleet_units`, `trailers`, `driver_fleet_assignments`): SELECT/INSERT/UPDATE solo `administrator` + `t1_programmer`.
- **Operacionales** (`routes`, `route_lines`, `purchase_orders`, `purchase_order_items`): SELECT para `administrator` + `t1_programmer` (+ `buyer` en `purchase_orders`); **toda escritura pasa por RPC**, nunca INSERT/UPDATE directo.
- **Mi Carga / Chofer**: acceso exclusivamente a través de RPCs que resuelven `auth.uid()` → `drivers.profile_id` → filas propias; sin acceso directo a tablas operacionales de otros choferes.

### Aislamiento financiero (RPC)

`route_detail(jsonb)` — usado por administrator/t1_programmer — **redacta `price_per_kg` a `null` por línea cuando el rol es `t1_programmer`**. `price_category` (selector operativo, no un monto) se mantiene visible para T1. `buyer` no tiene acceso a `route_detail` en absoluto (no participa en logística de Ruta — ver más abajo). Ningún RPC de Mi Carga devuelve datos de precio al Chofer.

## Vehículos / capacidad efectiva

Regla confirmada, implementada en `route_effective_capacity()` y validada en `create_route`/`update_route` (bloqueo duro `route.tractor_requires_trailer`):

- **Camión**: vehículo motorizado, tiene capacidad propia (`capacity_crates`, `max_payload_kg`). Puede llevar una carreta. Si lleva carreta: **capacidad efectiva = capacidad del camión + capacidad de la carreta**.
- **Tracto**: vehículo motorizado, **sin capacidad propia de carga**. Requiere una carreta activa para tener capacidad — sin carreta, no es elegible para una Ruta con jabas asignadas (`route.tractor_requires_trailer`). Con carreta: **capacidad efectiva = capacidad de la carreta**.
- **Carreta**: no es una unidad motorizada independiente para conducción; tiene su propia capacidad (`capacity_crates`, `max_payload_kg`); se asocia a un Camión o a un Tracto según la Ruta.

`capacity_crates`/`max_payload_kg` son **nullable** en `fleet_units`/`trailers` — un valor `NULL` significa dato maestro incompleto, **nunca se interpreta como 0** en la lógica de negocio. Cuando faltan, la UI muestra "No definida"/"0 jabas · 0 kg" honestamente en vez de inventar un valor — esto es un problema de datos maestros a corregir en el catálogo, no un bug de cálculo (ver caso conocido en [PROJECT_STATUS.md](PROJECT_STATUS.md)).

## Pedidos de Compra (Purchase Orders)

Ver detalle en [PURCHASE_ORDERS.md](PURCHASE_ORDERS.md). Resumen:

- El Pedido es el **acuerdo comercial** (proveedor, líneas, precios) — la ejecución logística vive en la Ruta, no en el Pedido (ver más abajo).
- Un Pedido nuevo selecciona una razón social compradora activa (`purchasing_companies`); se guardan su FK y snapshots de código/nombre. Esta elección no es editable después de crear el Pedido.
- Pedidos históricos previos a la mejora pueden tener `purchasing_company_id` y ambos snapshots en `NULL`; se muestran como **“Pendiente de asignación histórica”**. Su backfill será manual cuando negocio determine la razón social correcta.
- Cada línea (`purchase_order_items`) referencia un producto con snapshot de código/nombre, rango de peso solicitado, `birds_per_crate`, `price_per_kg`, `reference_amount`.
- `commercial_version` es control de concurrencia optimista: toda edición comercial exige la versión esperada.
- `buyer` no participa de la logística del Pedido/Ruta (farm/carrier/destino quedan fuera de su alcance comercial).
- Relación con Rutas: **un Pedido puede tener múltiples Rutas** (cobertura parcial); cada línea de Ruta (`route_lines`) referencia una línea del Pedido (`purchase_order_item_id`) y lleva su propia asignación (`assigned_crates`) y recojo real (`actual_crates`).
- **Prioridad visual de líneas (Pedido y Ruta)**: las vistas y resúmenes muestran una copia derivada de las líneas en este orden: 1) Pollo Macho, 2) Pollo Hembra, 3) Gallinas, 4) Pavos, 5) Otros. La clasificación normaliza el nombre (trim, minúsculas, sin diacríticos y espacios compactados); Gallinas y Pavos se reconocen por prefijo. El orden relativo dentro de cada grupo permanece estable. Es una regla exclusiva de presentación: no modifica ni recompone `purchase_order_items.display_order` o `route_lines.display_order`, no hace backfill y no tiene migración SQL asociada. El helper central es puro y no muta la colección recibida.

## Rutas

Ver detalle en [ROUTES_AND_LOGISTICS.md](ROUTES_AND_LOGISTICS.md). Resumen de reglas confirmadas:

- **La logística es propia de la Ruta**, no heredada únicamente del Pedido: `routes.farm_id`, `carrier_id`, `destination_id`, `origin_id` son campos propios de cada Ruta (migración `20260824190000_route_level_logistics.sql` y posteriores). Cualquier documento que afirme que farm/carrier/destino "pertenecen solo al Pedido" describe un estado anterior ya superado.
- `route_lines` conecta cada línea de Ruta a su línea de Pedido; `assigned_crates` es lo planificado, `actual_crates` lo realmente recogido (capturado por el Chofer al "Registrar carga").
- `departure_order` es el orden de salida diario, único por `route_date` (auto-asignado o manual, con detección de conflicto).
- **Mensajes a proveedores:** Programación de Rutas permite generar, por fecha y manualmente, un resumen separado por proveedor para las Rutas `scheduled`, `moving`, `at_farm` y `loading`; excluye `completed`, `cancelled` y `annulled`. Antes de cualquier selección se deriva en memoria el `supplierOrdinal` por proveedor, ordenado por `departure_order`; ese es el “Ruta N” visible. Una selección parcial conserva dicho ordinal. Si se cancela/anula una Ruta, deja el conjunto vigente y el siguiente mensaje renumera las restantes; el ordinal no se persiste ni requiere migración. Cada mensaje valida todos los datos requeridos y bloquea la generación completa si una Ruta seleccionada está incompleta. Las líneas se presentan con la prioridad visual vigente y calculan `jabas * aves por jaba`; `ARRIBO APROX` está fuera de alcance. No se guarda teléfono en Proveedor ni se usa API/Cloud API/Edge Function de WhatsApp: se copia el texto, se abre WhatsApp Web y el usuario busca, pega y confirma manualmente el destinatario.
- Editabilidad: la mayoría de campos operativos de una Ruta solo son editables mientras `status = 'scheduled'`; algunos campos siguen editables hasta `loading` (asignación de Chofer/Unidad/Carreta) — el detalle exacto vive en la máquina de estados de `docs/ROUTES_CLOUD_CONTRACT.md` (contrato técnico, ver nota de vigencia al inicio de ese archivo).
- **Corrección de planificación en `scheduled`**: `administrator` y `t1_programmer` pueden modificar `route_lines.assigned_crates`, `planned_average_weight_kg`, `price_category` y `display_order` mientras la Ruta esté en `scheduled`. Después de ese estado, estos cuatro campos son inmutables; el Chofer conserva su flujo para registrar `actual_*` desde `scheduled`. La regla fue restaurada al corregir una regresión en `tg_route_lines_integrity_audit()`. Si una edición llega fuera del estado permitido, `route.line_immutable` se muestra como “La planificación de esta Ruta ya no puede modificarse en su estado actual.”
- Snapshots: cada Ruta congela código/nombre de proveedor, granja, transportista, destino, origen, chofer y unidad en el momento en que se fijan — renombrar el catálogo después no reescribe rutas históricas.
- Notificaciones: cambios operativos relevantes (reasignación de chofer, cambios de horario) generan filas en `notifications` para el Chofer afectado.
- **Reasignación de Chofer** (`update_route`, Programador T1/Administrador): permitida mientras la Ruta no esté en estado terminal (`completed`/`cancelled`/`annulled`). Comparación server-side `driver_id` nuevo vs anterior — si no cambia, nunca se genera notificación de reasignación aunque se editen otros campos. Si cambia: notificación `route_unassigned` al chofer saliente y `route_assigned` al entrante (nunca ambas al mismo destinatario). El chofer saliente deja de ver la Ruta en Mi Carga de inmediato (`driver_my_routes` filtra por `driver_id` actual, sin vista histórica para el chofer removido). Reasignar durante `moving`/`at_farm`/`loading` sigue permitido hoy sin restricción adicional de negocio — ver `BUSINESS_RULE_REVIEW_PENDING` en `PROJECT_STATUS.md`.
- **Cancelar Ruta** (`cancel_route`, Programador T1/Administrador): únicamente `scheduled → cancelled`, para una Ruta que **nunca salió de origen**. Requiere `cancel_reason` (motivo obligatorio, 1-500 caracteres). No es un `DELETE`: la fila de `routes`, sus `route_lines`, `route_events` y snapshots se conservan íntegros; solo cambia `status` y se fijan `cancelled_at/cancelled_by/cancel_reason`. Si tenía Chofer asignado, genera una notificación `route_cancelled`; si no tenía, no genera ninguna. Cualquier otro estado (`moving`/`at_farm`/`loading`/terminal) rechaza con `route.invalid_transition` o `route.already_*`.
- **Anular Ruta** (`annul_route`, Programador T1/Administrador): para una Ruta que **ya salió de origen** (`moving`/`at_farm`/`loading`) pero debe cerrarse sin completar el traslado. Requiere que `departed_farm_at` sea nulo (no aplica una vez que ya salió de granja) y que **ninguna** línea tenga `actual_crates > 0` — si existe carga real registrada, rechaza con `route.cannot_annul_with_actual_load` y no se implementó (ni se debe implementar sin una decisión de negocio explícita) una forma de descartar esa carga. Requiere `annul_reason`. Mismo modelo de preservación que `cancel_route` (sin DELETE) y misma notificación (`route_annulled`) solo si había Chofer asignado.
- **Cancelar vs Anular no son sinónimos**: "Cancelar" = la Ruta nunca inició operación física. "Anular" = la Ruta inició operación pero se cerró sin completar carga/traslado. La UI usa el verbo correcto según el estado — nunca "Eliminar", porque la operación jamás borra el registro.
- Seguridad de ambos RPC: `SECURITY DEFINER` con verificación de rol server-side (`administrator`/`t1_programmer` únicamente) — un Chofer que invoque el RPC directo recibe `route.forbidden`, independientemente de lo que muestre el frontend. Ambos exigen `expected_route_version` (mismo optimistic locking que `update_route`) y reutilizan `route_operation_requests` para idempotencia por `request_id`.

## Destinos

- Catalog-backed (`public.destinations`, código `DEST-nnn`).
- `administrator` administra (crear/editar/desactivar/reactivar); `t1_programmer` solo selecciona al crear/editar Ruta.
- Soft-deactivate únicamente — sin DELETE físico.
- `routes.destination_snapshot` congela el nombre en el momento de crear/editar la Ruta; Rutas históricas anteriores al catálogo tienen `destination_id = NULL` pero conservan su snapshot de texto.

## Orígenes

- Catalog-backed (`public.origins`, código `ORG-nnn`), mismo patrón que Destinos.
- `origin_id` es **obligatorio** al crear una Ruta nueva desde la UI actual (`create_route` lo exige y lo valida activo); es editable en `update_route` mientras la Ruta lo permita.
- `routes.origin` es el snapshot de texto (histórico); Rutas anteriores al catálogo tienen `origin_id = NULL`.
- `administrator` administra el catálogo; `t1_programmer` solo selecciona orígenes activos.
- Seed histórico real (no lista de negocio inventada — son los valores distintos que ya existían en `routes.origin` al momento de crear el catálogo): `Bambues`, `CIELO 7`, `Ica`, `PECUARIA`, `TOSHI 6`. Esto es un punto de partida de datos, **no** una lista cerrada ni definitiva de orígenes de negocio — el catálogo admite altas nuevas por `administrator`.

## Categoría de precio

Valores admitidos: **0, 1, 2, 3, 4 y 5**. El valor técnico persistido **5** se muestra siempre como **“Categoría B”** y representa **Brasa**; es una categoría adicional, no reemplaza ni reinterpreta las categorías 0–4. Default al crear una Ruta: **1**. Categoría 0 es un valor operativo válido más, no un caso especial ni un default automático — el operador debe elegirlo explícitamente.

Cada línea de Ruta puede heredar `default_price_category` de la Ruta o sobrescribirla individualmente (`route_lines.price_category`). La categoría no cambia el destino ni altera automáticamente `price_per_kg_snapshot`. La proyección del Chofer no recibe categorías financieras. Power BI queda pendiente externo: actualizar el modelo para representar `price_category = 5` como “Categoría B” cuando se confirme su fuente/dataset; no está probado aquí.

## Flota

Ver detalle en [FLEET.md](FLEET.md). Resumen:

- Asignación activa = `driver_fleet_assignments.end_date IS NULL`. Un chofer solo puede tener una asignación activa a la vez (constraint de exclusión).
- Reactivar una asignación histórica **crea una fila nueva** enlazada vía `reactivated_from_assignment_id` — nunca reabre/edita la fila finalizada original.
- `end_reason` es un enum acotado por el schema vigente (ver `DATABASE.md`/migraciones de flota para los valores exactos actuales).
- El "Transportista" mostrado para una Unidad/asignación proviene de **`fleet_units.carrier_id`**, no del chofer ni de la carreta — corregido tras un bug donde se mostraba el carrier del chofer (que puede ser `NULL` para un chofer "flexible") en vez del de la Unidad realmente asignada.

## Chofer (Mi Carga)

Ver detalle en [DRIVER_APP.md](DRIVER_APP.md). Resumen:

- El login de un usuario `driver` **no garantiza** que pueda operar Mi Carga: se requiere una fila en `drivers` con `profile_id` apuntando a ese `auth.uid()`. Un perfil `driver` sin ese vínculo recibe el error de dominio `driver.profile_not_linked`, mapeado a un mensaje amigable — esto es un problema de vínculo de datos, no un bug de RPC.
- El flujo operativo actual tiene **una sola acción**: "Registrar carga" (`finish_loading_and_depart`), que lleva la Ruta de `scheduled`/`moving`/`at_farm`/`loading` a `completed` en un paso, registrando jabas reales por línea y el Peso Bruto de la Ruta. Las RPCs de hitos intermedios (`start_route`, `arrive_at_farm`, `start_loading`, `complete_route`) siguen existiendo solo por compatibilidad con Rutas que ya estaban en curso bajo el flujo anterior — la UI actual no las invoca para una Ruta nueva.
- Una Ruta ya `completed` puede corregirse vía `update_completed_route_actuals` (jabas reales y/o Peso Bruto), sin reabrir su lifecycle ni tocar sus timestamps.
- Financial isolation: el Chofer nunca recibe `price_per_kg` ni montos comerciales en ninguna RPC de Mi Carga.
- Offline: toda acción del Chofer pasa primero por un intento online; si falla por red, se encola en IndexedDB y se reintenta al reconectar — ver [PWA_OFFLINE.md](PWA_OFFLINE.md).

### Peso Bruto

Reemplaza al antiguo "Peso promedio real (kg)" por línea/producto:

- Corresponde al **peso total del camión cargado según la guía** — no es promedio de ave, ni peso por jaba, ni peso por producto.
- Es una propiedad de la **Ruta/carga**, no de la línea: columna `routes.gross_weight_kg` (`numeric(10,3)`, nullable).
- **Obligatorio > 0** al registrar/finalizar una carga nueva o al corregir el Peso Bruto de una Ruta completada; nunca se acepta 0, negativo o vacío.
- Rutas históricas (anteriores a la migración `20260827100000`) tienen `gross_weight_kg = NULL` — eso es válido y debe seguir permitiendo abrir su detalle normalmente (se muestra `—` en UI, nunca un error).
- `route_lines.actual_average_weight_kg` se conserva en el schema únicamente por compatibilidad histórica — ya no se captura desde la UI actual del Chofer, que siempre envía `null` en ese campo por línea.

## Kilometraje / Combustible

Ver detalle en [MILEAGE_FUEL.md](MILEAGE_FUEL.md). Resumen:

- `vehicle_mileage_fuel_logs.distance_km` se calcula por trigger a partir de lecturas consecutivas de odómetro de la misma Unidad — **no tiene relación** con el extinto `routes.distance_km` (campo manual de Ruta, retirado del schema).
- Cada registro puede vincularse a una o más Rutas cubiertas (`vehicle_mileage_fuel_log_routes`), como referencia, no como cálculo derivado de la Ruta.
- El reporte mensual administrativo (`admin_monthly_mileage_fuel_report`) es de solo lectura para `administrator`.
