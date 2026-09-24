# Contrato Cloud de Rutas

## Estado y alcance

Este documento fija el contrato funcional y físico del puente Pedido de compra
→ Traslado T1/Rutas para 7B.1 y 7B.2. No crea ni aplica objetos SQL, RPC,
tipos TypeScript o componentes.

La coexistencia con mock permanece: no se importan datos de `localStorage`, no
se convierten códigos legacy `RT-*` en UUID y no se habilita UI Cloud por este
documento.

**Última actualización:** 7B.2A-0 — 2026-08-07. Frontera 7B.1/7B.2 aclarada: 7B.1
es únicamente fundación física, integridad, seguridad y helpers internos; ninguna
RPC pública de Rutas pertenece a 7B.1. Ver 7A.4 para decisiones de observaciones
del cliente y `docs/CLIENT_OBSERVATIONS_DECISIONS.md` para trazabilidad completa.

---

## ⚠️ Fe de erratas (2026-08-28)

Este documento sigue siendo la referencia técnica más profunda del contrato físico/RPC de Rutas, pero **antecede varios cambios ya aplicados a Cloud**. Para el estado de negocio vigente ver [BUSINESS_RULES.md](BUSINESS_RULES.md) y [ROUTES_AND_LOGISTICS.md](ROUTES_AND_LOGISTICS.md); para el schema/RPC vigente ver [DATABASE.md](DATABASE.md). Cambios posteriores a este documento no reflejados de forma exhaustiva en el resto del texto:

| Este documento dice | Estado real vigente |
|---|---|
| `default_price_category`/`price_category` `CHECK BETWEEN 1 AND 4` | `CHECK` amplía a **0 a 4** (`20260826120000_route_price_category_zero.sql`) |
| `routes.estimated_to_farm_minutes`, `estimated_to_destination_minutes`, `distance_km` como columnas vigentes | **Retiradas** (`20260824200000_remove_legacy_route_eta_distance.sql`); la referencia de viaje vive ahora en `farms` |
| Sin mención de `destination_id`/`origin_id` | `routes.destination_id` (catálogo `destinations`) y `routes.origin_id` (catálogo `origins`, obligatorio al crear) existen y son campos propios de la Ruta (`20260824210000`, `20260826130000`) |
| Sin mención de `gross_weight_kg` | `routes.gross_weight_kg` (Peso Bruto, `numeric(10,3)`, nullable) existe desde `20260827100000_driver_route_gross_weight.sql` — ver [DRIVER_APP.md](DRIVER_APP.md) |
| Máquina de estados del Chofer con hitos `start_route`→`arrive_at_farm`→`start_loading`→`complete_route` como flujo vigente | Desde `20260819130000_driver_direct_load_registration.sql`, la única acción real es `finish_loading_and_depart` (directo a `completed` desde cualquier estado activo); las RPCs de hitos quedan solo por compatibilidad con Rutas ya en curso bajo el flujo anterior |
| `cancel_route`/`annul_route` descritos como parte del contrato (sección 7 y tablas de payload/errores más abajo) | El contrato descrito aquí es el implementado tal cual, en `20260902130000_route_cancel_and_annul.sql` (además notifican al Chofer vía `notifications` — mecanismo que no existía cuando se escribió esta sección; ver [BUSINESS_RULES.md](BUSINESS_RULES.md#rutas)) |

Las tablas de contrato físico de `routes`/`route_lines` y las firmas de `create_route`/`update_route` más abajo fueron corregidas puntualmente para reflejar lo anterior. El resto de la prosa narrativa (ejemplos JSON, secciones de ETA derivada, tokens de proyección) puede seguir mencionando los campos retirados en su forma original — se conserva como contexto histórico de por qué se diseñó así, no como contrato vigente.

---

## 1. Glosario

| Término | Definición contractual |
|---|---|
| Pedido | `purchase_orders` Cloud identificado por UUID y `PED-*`; fuente comercial y logística de la Ruta. |
| Ruta | Traslado UUID/`RT-*` que pertenece a exactamente un Pedido. |
| Origin | Base física de salida. Nunca es proveedor, granja ni un segundo punto de carga. |
| Farm / punto de carga | `farms` del Pedido; lugar físico de recogida. No existe `load_point` textual autónomo. |
| Supplier | Contraparte comercial del Pedido; referencia y snapshot histórico, no ubicación. |
| Destination | Destino textual del Pedido, congelado como snapshot al crear Ruta. |
| Asignación | `assigned_crates`: jabas programadas para un item del Pedido en una Ruta. |
| Cantidad real | `actual_crates`: jabas realmente recogidas. |
| Peso promedio planificado/real | Kilogramos por ave (`numeric(8,3)`). |
| Peso total planificado/real | Cálculo de proyección, no columna: jabas × aves/jaba × peso promedio correspondiente. |
| Exceso | Parte de jabas propuestas por encima de la asignación disponible; warning confirmable. |
| ETA | Estimación temporal derivada en SQL a partir de la salida real y los minutos estimados del tramo; nunca se persiste. |
| Retraso | `(hora actual Lima) > ETA del tramo activo`; proyección SQL; nunca valor de `status`. |
| Jornada | Día civil en `America/Lima` definido por `route_date`. |
| Recurso activo | Chofer, unidad o tráiler asignado a una Ruta con `status IN ('moving','at_farm','loading')`; no disponible para nuevas Rutas iniciadas en paralelo. |

---

## 2. Cardinalidad y autoridad

```text
purchase_orders       1 ─── N routes
routes                1 ─── N route_lines
purchase_order_items  1 ─── N route_lines
products              1 ─── N route_lines
routes                1 ─── N route_events
route_operation_requests  (solicitudes idempotentes, ver sección 12)
```

`routes.purchase_order_id` es `NOT NULL`. No hay tabla many-to-many: una Ruta y
cada una de sus líneas pertenecen al mismo y único Pedido. Las FKs conservan
integridad; los snapshots conservan el hecho histórico. `route_events` es
append-only y se escribe en la misma transacción de cada mutación.

---

## 3. Decisiones físicas generales

- Estados se implementan como `text + CHECK`, no enum. Es coherente con los
  estados `text` ya existentes en `purchase_orders`.
- Todas las tablas nuevas se crean en `public`, con RLS habilitado —sin `FORCE
  ROW LEVEL SECURITY`—, owner `postgres`, grants mínimos explícitos y sin DML
  directo para `authenticated`.
- Todas las FKs usadas para join/filtro reciben índice explícito.
- Los códigos visibles se generan por secuencia no cíclica y trigger `BEFORE
  INSERT`; nunca por frontend, `MAX` o `COUNT`.
- Todas las operaciones públicas usan RPC; los helpers internos no reciben
  `EXECUTE` para `authenticated`.

---

## 4. Contrato físico de `public.routes`

| Columna | Tipo / default | Null | FK / checks / índice | Rol, snapshot y mutabilidad |
|---|---|---:|---|---|
| `id` | `uuid DEFAULT gen_random_uuid()` | No | PK | Identidad técnica; inmutable. |
| `code` | `text DEFAULT ''` | No | unique; `^RT-[0-9]{6,}$`, no todo ceros | Código servidor; inmutable. |
| `purchase_order_id` | `uuid` | No | FK → `purchase_orders.id ON DELETE RESTRICT`; índice | Referencia autoritativa; inmutable. |
| `purchase_order_code_snapshot` | `text` | No | longitud 1..64 | Snapshot `PED-*`; inmutable. |
| `source_commercial_version` | `integer` | No | check `>= 1` | Revisión fuente; inmutable. |
| `supplier_id` | `uuid` | No | FK → `suppliers.id ON DELETE RESTRICT`; índice | Referencia comercial heredada; inmutable. |
| `supplier_code_snapshot` | `text` | No | longitud 1..64 | Snapshot; inmutable. |
| `supplier_name_snapshot` | `text` | No | longitud 1..160 | Snapshot; inmutable. |
| `farm_id` | `uuid` | No | FK → `farms.id ON DELETE RESTRICT`; índice | Punto de carga del Pedido; inmutable. |
| `farm_code_snapshot` | `text` | No | longitud 1..64 | Snapshot; inmutable. |
| `farm_name_snapshot` | `text` | No | longitud 1..160 | Snapshot; inmutable. |
| `farm_zone_snapshot` | `text` | No | longitud 1..120 | Snapshot; inmutable. |
| `carrier_id` | `uuid` | No | FK → `carriers.id ON DELETE RESTRICT`; índice | Carrier del Pedido; inmutable. |
| `carrier_code_snapshot` | `text` | No | longitud 1..64 | Snapshot; inmutable. |
| `carrier_name_snapshot` | `text` | No | longitud 1..160 | Snapshot; inmutable. |
| `destination_snapshot` | `text` | No | trim; longitud 1..240 | Snapshot; inmutable. |
| `origin` | `text` | No | trim; longitud 1..240 | Base de salida recibida en creación; inmutable. |
| `driver_id` | `uuid` | Sí | FK → `drivers.id ON DELETE RESTRICT`; índice | Referencia operativa; editable solo en `scheduled`. |
| `driver_code_snapshot` | `text` | Sí | nulo sii `driver_id` nulo; longitud 1..64 | Snapshot al asignar; editable solo en `scheduled`. |
| `driver_name_snapshot` | `text` | Sí | nulo sii `driver_id` nulo; longitud 1..160 | Snapshot al asignar; editable solo en `scheduled`. |
| `fleet_unit_id` | `uuid` | Sí | FK → `fleet_units.id ON DELETE RESTRICT`; índice | Referencia operativa; editable solo en `scheduled`. |
| `fleet_unit_code_snapshot` | `text` | Sí | nulo sii `fleet_unit_id` nulo; longitud 1..64 | Snapshot al asignar; editable solo en `scheduled`. |
| `fleet_unit_plate_snapshot` | `text` | Sí | nulo sii `fleet_unit_id` nulo; longitud 1..40 | Snapshot al asignar; editable solo en `scheduled`. |
| `trailer_id` | `uuid` | Sí | FK → `trailers.id ON DELETE RESTRICT`; índice | Opcional; editable solo en `scheduled`. |
| `trailer_code_snapshot` | `text` | Sí | nulo sii `trailer_id` nulo; longitud 1..64 | Snapshot de carreta; editable solo en `scheduled`. |
| `trailer_plate_snapshot` | `text` | Sí | nulo sii `trailer_id` nulo; longitud 1..40 si no nulo | Snapshot de placa; editable solo en `scheduled`. |
| `trailer_capacity_crates_snapshot` | `integer` | Sí | check `> 0` cuando no nulo; nulo si tráiler nulo o sin capacidad registrada | Snapshot de `trailers.capacity_crates` al asignar; editable solo en `scheduled`. |
| `route_date` | `date` | No | índice; parte de `UNIQUE(route_date, departure_order)` | Fecha civil del traslado. La UI propone la fecha mínima válida: `greatest(fecha_civil_actual_lima, purchase_orders.dispatch_date)`. El usuario puede seleccionar esa fecha o una fecha futura. La RPC es la autoridad; editable solo en `scheduled` con `expected_route_version`. |
| `departure_order` | `integer` | No | check `>= 1`; parte de `UNIQUE(route_date, departure_order)` | Número ordinal de salida dentro de la jornada; global entre todas las Rutas del día; no se reutiliza tras `cancelled` o `annulled`; editable solo en `scheduled` con `expected_route_version`. |
| ~~`estimated_to_farm_minutes`~~ | ~~`integer`~~ | — | — | **RETIRADA** (`20260824200000`). Ver fe de erratas al inicio del documento; la referencia de viaje vive ahora en `farms`. |
| ~~`estimated_to_destination_minutes`~~ | ~~`integer`~~ | — | — | **RETIRADA** (`20260824200000`). |
| ~~`distance_km`~~ | ~~`numeric(10,2)`~~ | — | — | **RETIRADA** (`20260824200000`). |
| `destination_id` | `uuid` | Sí | FK → `destinations(id)`, `ON UPDATE/DELETE RESTRICT` | Catálogo de Destinos; snapshot en `destination_snapshot`. Añadido `20260824210000`. |
| `origin_id` | `uuid` | Sí | FK → `origins(id)`, `ON UPDATE/DELETE RESTRICT` | Catálogo de Orígenes; snapshot en `origin`. **Obligatorio en `create_route`**. Añadido `20260826130000`. |
| `gross_weight_kg` | `numeric(10,3)` | Sí | check `IS NULL OR > 0` | Peso Bruto de la carga (Chofer, una vez por Ruta). Añadido `20260827100000`. |
| `status` | `text DEFAULT 'scheduled'` | No | check en `('scheduled','moving','at_farm','loading','completed','cancelled','annulled')`; índice `(status, route_date, departure_order)` | Estado de la única máquina; ver sección 7. |
| `default_price_category` | `smallint` | No | check `BETWEEN 0 AND 5` | Categoría por defecto del viaje; 5 se presenta como “Categoría B” (Brasa); editable solo en `scheduled`; cada línea hereda este valor al crearse y puede sobrescribirlo de forma independiente. |
| `version` | `integer DEFAULT 1` | No | check `> 0` | Concurrencia de Ruta; trigger/RPC incrementa exactamente una vez por mutación. |
| `observations` | `text` | Sí | trim; longitud máxima 2000 | Editable solo en `scheduled`. |
| `departed_origin_at` | `timestamptz` | Sí | requerido desde `moving` inicial; no cambia | Salida base. |
| `started_by` | `uuid` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de salida; requerido con `departed_origin_at`. |
| `arrived_farm_at` | `timestamptz` | Sí | requerido desde `at_farm` | Llegada a granja. |
| `arrived_farm_by` | `uuid` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de llegada a granja. |
| `loading_started_at` | `timestamptz` | Sí | requerido desde `loading` | Inicio de carga. |
| `loading_started_by` | `uuid` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de inicio de carga. |
| `loading_completed_at` | `timestamptz` | Sí | requerido desde segundo `moving` | Confirmación de carga. |
| `departed_farm_at` | `timestamptz` | Sí | requerido en segundo `moving` y `completed` | Salida de granja. |
| `departed_farm_by` | `uuid` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de salida de granja. |
| `arrived_destination_at` | `timestamptz` | Sí | requerido solo en `completed` | Llegada al destino. |
| `completed_at` | `timestamptz` | Sí | igual a `arrived_destination_at`; requerido solo en `completed` | Cierre de Ruta. |
| `completed_by` | `uuid` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de cierre. |
| `cancelled_at` | `timestamptz` | Sí | requerido solo en `cancelled` | Auditoría de cancelación. |
| `cancelled_by` | `uuid` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de cancelación. |
| `cancel_reason` | `text` | Sí | trim; longitud 1..500 solo en `cancelled` | Motivo; inmutable tras cancelar. |
| `annulled_at` | `timestamptz` | Sí | requerido solo en `annulled` | Auditoría de anulación. |
| `annulled_by` | `uuid` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de anulación. |
| `annul_reason` | `text` | Sí | trim; longitud 1..500 solo en `annulled` | Motivo obligatorio; inmutable tras anular. |
| `created_at` | `timestamptz DEFAULT now()` | No | — | Auditoría servidor; inmutable. |
| `created_by` | `uuid` | Sí | FK → `profiles.id ON DELETE SET NULL`; índice | Actor de creación. |
| `updated_at` | `timestamptz DEFAULT now()` | No | — | Trigger de auditoría. |
| `updated_by` | `uuid` | Sí | FK → `profiles.id ON DELETE SET NULL`; índice | Último actor. |

### Índices únicos parciales de recursos activos

```sql
CREATE UNIQUE INDEX routes_driver_active_excl
  ON public.routes (driver_id)
  WHERE driver_id IS NOT NULL
    AND status IN ('moving','at_farm','loading');

CREATE UNIQUE INDEX routes_fleet_unit_active_excl
  ON public.routes (fleet_unit_id)
  WHERE fleet_unit_id IS NOT NULL
    AND status IN ('moving','at_farm','loading');

CREATE UNIQUE INDEX routes_trailer_active_excl
  ON public.routes (trailer_id)
  WHERE trailer_id IS NOT NULL
    AND status IN ('moving','at_farm','loading');
```

Estos índices son la defensa final frente a condiciones de carrera concurrentes.
Las RPCs validan la disponibilidad del recurso antes de escribir; los índices
garantizan que dos transacciones simultáneas no asignen el mismo recurso activo.

El trigger de invariantes preserva UUID, código, Pedido y snapshots inmutables.
La tabla usa un CHECK global —complementado por el helper de transición— con
las formas válidas descritas en la sección 7; no basta una comprobación genérica
de que el estado sea conocido.

No existe `percentComplete`, GPS ni `load_point` textual independiente. No
existe `scheduled_departure_at` como campo de input.

---

## 5. Contrato físico de `public.route_lines`

| Columna | Tipo / default | Null | FK / checks / índice | Mutabilidad |
|---|---|---:|---|---|
| `id` | `uuid DEFAULT gen_random_uuid()` | No | PK | Inmutable. |
| `route_id` | `uuid` | No | FK → `routes.id ON DELETE CASCADE`; índice | Pertenencia al agregado; no hay hard delete operativo de Ruta. |
| `purchase_order_item_id` | `uuid` | No | FK → `purchase_order_items.id ON DELETE RESTRICT`; índice | Inmutable. |
| `product_id` | `uuid` | No | FK → `products.id ON DELETE RESTRICT`; índice | Inmutable. |
| `product_code_snapshot` | `text` | No | longitud 1..64 | Inmutable. |
| `product_name_snapshot` | `text` | No | longitud 1..160 | Inmutable. |
| `ordered_crates_snapshot` | `integer` | No | check `>= 0` | Inmutable. |
| `assigned_crates` | `integer` | No | check `>= 0` | Editable solo en Ruta `scheduled`. |
| `actual_crates` | `integer DEFAULT 0` | No | check `>= 0` | Actualizable al cargar; se congela al completar o anular. |
| `birds_per_crate_snapshot` | `numeric(8,3)` | No | check `> 0` | Inmutable. |
| `minimum_weight_kg_snapshot` | `numeric(8,3)` | No | check `>= 0` | Inmutable. |
| `maximum_weight_kg_snapshot` | `numeric(8,3)` | No | check `>= minimum_weight_kg_snapshot` | Inmutable. |
| `price_per_kg_snapshot` | `numeric(14,4)` | No | check `>= 0` | Inmutable; no se entrega en la proyección Driver. |
| `price_category` | `smallint` | No | check `BETWEEN 0 AND 5` | Categoría efectiva de la línea; 5 se presenta como “Categoría B” (Brasa); hereda `default_price_category` al crear; editable en `scheduled`; no se entrega en la proyección Driver. |
| `planned_average_weight_kg` | `numeric(8,3)` | Sí | check `>= 0` y dentro del rango snapshot cuando no nulo | Editable solo en `scheduled`. |
| `actual_average_weight_kg` | `numeric(8,3)` | Sí | check `>= 0` | Actualizable en carga; se congela al completar o anular. |
| `observations` | `text` | Sí | trim; longitud máxima 2000 | Actualizable antes de completar o anular. |
| `display_order` | `integer` | No | check `>= 0`; unique `(route_id, display_order)` | Operativo editable solo mientras la Ruta está `scheduled`; unique dentro de la Ruta. |
| `created_at` | `timestamptz DEFAULT now()` | No | — | Inmutable. |
| `updated_at` | `timestamptz DEFAULT now()` | No | — | Auditoría servidor. |

Además de la PK, existe `unique(route_id, purchase_order_item_id)`. Un
helper/trigger interno, antes de insertar o cambiar una línea, verifica que el
item pertenece al `purchase_order_id` de la Ruta y que su `product_id`
coincide. No acepta snapshots del cliente: los resuelve desde Pedido/Producto.

No se almacena `derived_total_weight_kg`. Las proyecciones/RPC devuelven:

```text
planned_total_weight_kg =
  assigned_crates * birds_per_crate_snapshot * planned_average_weight_kg

actual_total_weight_kg =
  actual_crates * birds_per_crate_snapshot * actual_average_weight_kg
```

Si el promedio correspondiente es nulo, el total respectivo es nulo. Se entrega
como `numeric(16,3)`; el frontend no lo envía ni una RPC lo actualiza.

---

## 6. Contrato físico de `public.route_events`

Tabla append-only de historial de Ruta. Se escribe dentro de la misma
transacción de cada mutación; nunca desde frontend directo.

| Columna | Tipo / contrato |
|---|---|
| `id` | `uuid PRIMARY KEY DEFAULT gen_random_uuid()` |
| `route_id` | `uuid NOT NULL REFERENCES routes(id) ON DELETE RESTRICT`; índice. |
| `event_type` | `text NOT NULL`; check: `created`, `updated`, `started`, `arrived_at_farm`, `loading_started`, `loading_finished_and_departed`, `completed`, `cancelled`, `annulled`; índice. |
| `from_status` | `text NULL`; estado anterior de la Ruta; nulo en `created`. |
| `to_status` | `text NULL`; estado posterior; nulo en `updated` sin transición. |
| `actor_profile_id` | `uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT`; índice. |
| `occurred_at` | `timestamptz NOT NULL`; índice. |
| `route_version` | `integer NOT NULL`; versión de la Ruta después del evento. |
| `payload` | `jsonb NOT NULL DEFAULT '{}'::jsonb`; datos del evento sin redundancia de campos indexados. |
| `created_at` | `timestamptz NOT NULL DEFAULT now()` |

### Reglas

- `route_events` habilita RLS sin `FORCE ROW LEVEL SECURITY`.
- `authenticated` no recibe DML directo (`REVOKE INSERT, UPDATE, DELETE`).
- No existe `UPDATE` ni `DELETE` operativo sobre filas existentes.
- La inserción ocurre solo desde helpers internos autorizados, en la misma
  transacción de la mutación; nunca como operación posterior.
- Índices: por `route_id`, por `(route_id, occurred_at)` y por `event_type`.
- No sustituye los timestamps de `routes`; es el registro secuencial de quién
  hizo qué, cuándo y con qué resultado.
- T1 y Administrator pueden leer el historial de eventos de una Ruta dentro de
  su proyección de detalle.
- Driver accede solo a los eventos relevantes de sus propias Rutas activas en
  Etapa 8 — Mi Carga, no durante 7B.2.
- Buyer no accede a `route_events`.

### Distribución por checkpoint

**En 7B.1** se crea la tabla, se define el helper interno de inserción (no
ejecutable por `authenticated` ni por roles de cliente), y se aplican RLS, ACL
y la restricción append-only. No se producen eventos automáticamente mediante
triggers genéricos en `routes`; un trigger genérico no conoce la semántica de
la operación ni el `request_id`. El helper existe pero ninguna RPC fundacional
lo invoca desde 7B.1.

**En 7B.2** cada RPC pública invoca el helper exactamente una vez dentro de su
transacción. Retries idempotentes no duplican eventos; rechazos no producen
eventos.

### Eventos mínimos que deben registrarse

| Evento | Cuándo se genera |
|---|---|
| `created` | Al crear la Ruta con `create_route`. |
| `updated` | Al editar datos de `scheduled` con `update_route`. |
| `started` | Al ejecutar `start_route` (`scheduled → moving`). |
| `arrived_at_farm` | Al ejecutar `arrive_at_farm`. |
| `loading_started` | Al ejecutar `start_loading`. |
| `loading_finished_and_departed` | Al ejecutar `finish_loading_and_depart`. |
| `completed` | Al ejecutar `complete_route`. |
| `cancelled` | Al ejecutar `cancel_route`. |
| `annulled` | Al ejecutar `annul_route`. |

La finalidad incluye trazabilidad operativa, soporte para pagos del chofer y
auditoría de incidentes.

---

## 7. Máquina de estados definitiva

```text
scheduled
  → moving (to_farm)
  → at_farm
  → loading
  → moving (to_destination)
  → completed

scheduled → cancelled

moving (to_farm) → annulled
at_farm          → annulled
loading          → annulled
```

`moving` se reutiliza sin una segunda columna de fase persistida. Las
proyecciones derivan la fase mediante timestamps:

- `to_farm`: `status = 'moving'`, `departed_origin_at IS NOT NULL`,
  `arrived_farm_at IS NULL`, `loading_started_at IS NULL`,
  `loading_completed_at IS NULL`, `departed_farm_at IS NULL` y
  `completed_at IS NULL`.
- `to_destination`: `status = 'moving'`, `arrived_farm_at IS NOT NULL`,
  `loading_started_at IS NOT NULL`, `loading_completed_at IS NOT NULL`,
  `departed_farm_at IS NOT NULL`, `arrived_destination_at IS NULL` y
  `completed_at IS NULL`.

| RPC / acción | Origen → destino | Precondiciones y efectos autoritativos |
|---|---|---|
| `update_route` | `scheduled → scheduled` | Requiere `expected_route_version`; Administrator/T1; resuelve el Pedido y lo bloquea antes de bloquear/releer la Ruta y verificar versión. Actualiza solo datos permitidos, incrementa versión una vez. |
| `start_route` | `scheduled → moving(to_farm)` | Requiere `expected_route_version`; Administrator/T1; chofer y unidad activos/compatibles; chofer, unidad y tráiler (si asignado) no en otra Ruta activa. Fija `departed_origin_at`, `started_by`; incrementa versión. |
| `arrive_at_farm` | `moving(to_farm) → at_farm` | Requiere `expected_route_version`; Administrator/T1 durante 7B.2, o Driver tras `profile_id` en Etapa 8 — Mi Carga; `departed_farm_at IS NULL`. Fija `arrived_farm_at/by`; incrementa versión. |
| `start_loading` | `at_farm → loading` | Requiere `expected_route_version`; rol operativo. Fija `loading_started_at/by`; incrementa versión. |
| `finish_loading_and_depart` | `loading → moving(to_destination)` | Requiere `expected_route_version`; cantidades reales válidas. Fija `loading_completed_at`, `departed_farm_at/by`; incrementa versión. No completa Ruta ni Pedido. |
| `complete_route` | `moving(to_destination) → completed` | Requiere `expected_route_version` y `departed_farm_at`. Fija `arrived_destination_at`, `completed_at` al mismo instante y `completed_by`; incrementa versión. |
| `cancel_route` | `scheduled → cancelled` | Requiere `expected_route_version`; Administrator/T1; motivo válido. Fija `cancelled_at/by/reason`; incrementa versión. Representa cancelación antes de salir. |
| `annul_route` | `moving(to_farm) \| at_farm \| loading → annulled` | Requiere `expected_route_version`; Administrator/T1; `departed_farm_at IS NULL`; todas las `route_lines.actual_crates = 0`; motivo no vacío. Fija `annulled_at/by/reason`; incrementa versión. Libera chofer, unidad y tráiler inmediatamente. Representa "fue a granja pero no cargó". |

`completed`, `cancelled` y `annulled` son terminales. No hay saltos ni
retornos. `annul_route` no está disponible desde `moving(to_destination)`
porque `departed_farm_at IS NOT NULL` en ese estado.

Cualquier RPC mutante ejecutada sobre una Ruta cuyo `status` ya es `annulled`
devuelve `route.already_annulled` sin modificar la Ruta, sin incrementar
`version` y sin insertar evento en `route_events`.

### Invariantes de timestamps, actores y versiones

Cada timestamp de transición se valida junto con su actor. En cada par, ambos
valores son nulos o ambos no nulos. No existe `loading_completed_by`:
`finish_loading_and_depart` registra el mismo actor en `departed_farm_by` y
fija tanto `loading_completed_at` como `departed_farm_at`.

Las únicas formas persistidas válidas son:

- `scheduled`: todos los timestamps y actores de viaje nulos; cancelación y
  anulación nulas.
- `moving(to_farm)`: `departed_origin_at` y `started_by` no nulos; llegada,
  carga, salida de granja, destino, completado, cancelación y anulación nulos.
- `at_farm`: salida de origen/actor no nulos; `arrived_farm_at/by` no nulos;
  carga, salida de granja, destino, completado, cancelación y anulación nulos.
- `loading`: los pares anteriores más `loading_started_at/loading_started_by`
  no nulos; fin de carga, salida de granja, destino, completado, cancelación
  y anulación nulos.
- `moving(to_destination)`: salida origen, llegada granja, inicio carga,
  `loading_completed_at`, salida de granja y `departed_farm_by` no nulos;
  llegada a destino, completado, cancelación y anulación nulos.
- `completed`: todos los campos del recorrido anteriores más
  `arrived_destination_at`, `completed_at` y `completed_by` no nulos;
  `arrived_destination_at = completed_at`; cancelación y anulación nulas.
- `cancelled`: todos los timestamps y actores de viaje nulos;
  `cancelled_at`, `cancelled_by` y `cancel_reason` no nulos, motivo
  normalizado no vacío; anulación nula.
- `annulled`: `departed_origin_at` y `started_by` no nulos; `departed_farm_at`
  nulo (la Ruta no salió de granja); `completed_at`, `completed_by`,
  `arrived_destination_at` nulos; cancelación nula; `annulled_at`, `annulled_by`
  y `annul_reason` no nulos, motivo normalizado no vacío; `arrived_farm_at`,
  `arrived_farm_by`, `loading_started_at`, `loading_started_by` pueden ser
  nulos o no nulos según el estado origen de la anulación.

Cuando los timestamps de viaje existen, la cronología obligatoria es:
`departed_origin_at ≤ arrived_farm_at ≤ loading_started_at ≤
loading_completed_at ≤ departed_farm_at ≤ arrived_destination_at ≤
completed_at`. En rutas `annulled`, la cronología se aplica sobre los
timestamps presentes, sin incluir los que son nulos por anulación antes de ese
tramo.

Toda mutación sobre una Ruta existente recibe `expected_route_version`. Bajo
lock de la Ruta compara primero esa versión, luego valida la transición y, si
procede, incrementa `version` exactamente una vez antes de devolver la
proyección. Una versión obsoleta falla `route.version_conflict` sin escribir
timestamps ni resultado idempotente.

---

## 8. ETA derivada y retraso

Las ETA no se persisten. Se calculan en PostgreSQL a partir de los timestamps
reales de salida y los minutos estimados del tramo; nunca desde el reloj del
navegador.

```text
ETA a granja      = departed_origin_at
                    + estimated_to_farm_minutes * interval '1 minute'

ETA a destino     = departed_farm_at
                    + estimated_to_destination_minutes * interval '1 minute'
```

Si el número de minutos correspondiente es `NULL`, la ETA de ese tramo es
incalculable y no se entrega.

El retraso se deriva en `moving(to_farm)` comparando la ETA a granja con
`current_timestamp`; en `moving(to_destination)`, comparando la ETA a destino.
No aplica a `scheduled`, `at_farm`, `loading`, `completed`, `cancelled` ni
`annulled`. Si la ETA del tramo activo es nula, el retraso es incalculable
(falso, no error).

La UI puede mostrar distancia (`distance_km`) y tiempo estimado por tramo
(`estimated_to_farm_minutes`, `estimated_to_destination_minutes`) sin derivar
ETA en el navegador. La zona Lima determina solo la presentación civil.

---

## 9. Estado operacional del Pedido

Una función interna recalcula y persiste `purchase_orders.operational_status`
en la misma transacción de cada transición y creación/cancelación/anulación
de Ruta.

Se define como **Ruta vigente** aquella cuyo `status` no es `cancelled` ni
`annulled`. Canceladas y anuladas no aportan cobertura real ni cuentan en
ningún paso de la siguiente lógica.

1. Pedido ya `cancelled` conserva `cancelled`.
2. Sin Rutas vigentes: `unrouted`.
3. Todas las Rutas vigentes en `scheduled`: `scheduled`.
4. Todas las Rutas vigentes en `completed` y la suma de `actual_crates` cubre
   o supera `purchase_order_items.crates` para cada item: `completed`.
5. En cualquier otro caso con al menos una Ruta vigente: `partial`.

El paso 5 (`partial`) abarca expresamente:

- alguna Ruta vigente en `moving` (cualquier tramo), `at_farm` o `loading`;
- mezcla de Rutas vigentes en distintos estados;
- todas las Rutas vigentes `completed` con cobertura real insuficiente.

Un Pedido con Rutas completadas nunca vuelve a `scheduled` por cobertura
insuficiente. Las líneas de una Ruta `annulled` permanecen solo como historial;
sus `actual_crates` (obligatoriamente cero) no se suman a la cobertura real.

### Asignación en `assigned_elsewhere`

```text
assigned_elsewhere = suma de assigned_crates de Rutas vigentes
                     (status NOT IN ('cancelled','annulled')),
                     excluyendo la Ruta que se está editando o creando.
```

Rutas `cancelled` y `annulled` no cuentan en este cálculo; sus jabas
programadas quedan liberadas para nuevas Rutas.

---

## 10. Elegibilidad y edición comercial

Crear Ruta exige, bajo lock:

- `purchase_orders.dispatch_date >= (current_timestamp AT TIME ZONE
  'America/Lima')::date` — Pedido no pasado; error `route.purchase_order_in_past`.
- `route_date >= (current_timestamp AT TIME ZONE 'America/Lima')::date` —
  fecha de Ruta no pasada; error `route.route_date_in_past`.
- `route_date >= purchase_orders.dispatch_date` — Ruta no anterior al despacho
  acordado; error `route.route_date_before_dispatch_date`.
- Pedido `unrouted`, `scheduled` o `partial`;
- granja, carrier y destino no nulos en el Pedido;
- al menos un item en el payload;
- `expectedCommercialVersion` coincidente.

La fecha mínima válida para `route_date` resulta de:

```sql
greatest(
  (current_timestamp at time zone 'America/Lima')::date,
  purchase_orders.dispatch_date
)
```

La RPC calcula este valor bajo lock, leyendo `dispatch_date` de la fila
bloqueada del Pedido. La UI puede proponer la fecha mínima y anticipar la
validación, pero no es autoridad; no usa el reloj del navegador para conceder
o denegar acceso.

`update_route` es full replacement y valida siempre la `route_date` propuesta:
bloquea el Pedido y luego la Ruta (ver orden de locks en la sección 13), y sólo
después de ambos locks —y de resolver la reserva de idempotencia— lee
`dispatch_date` autoritativamente y compara.

Ejemplos de aplicación:

- Hoy Lima = 2026-08-05, `dispatch_date = 2026-08-05`, `route_date = 2026-08-05`:
  permitido.
- Hoy Lima = 2026-08-05, `dispatch_date = 2026-08-10`, `route_date = 2026-08-05`:
  falla `route.route_date_before_dispatch_date`.
- Hoy Lima = 2026-08-05, `dispatch_date = 2026-08-10`, `route_date = 2026-08-09`:
  falla `route.route_date_before_dispatch_date`.
- Hoy Lima = 2026-08-05, `dispatch_date = 2026-08-10`, `route_date = 2026-08-10`:
  permitido.
- Hoy Lima = 2026-08-05, `dispatch_date = 2026-08-04`: Pedido inelegible —
  `route.purchase_order_in_past`; no se evalúa `route_date`.
- `route_date` anterior a hoy Lima con `dispatch_date` válida:
  falla `route.route_date_in_past`.

En estados editables del Pedido se permite ajustar jabas, densidad, pesos,
precio y añadir líneas para futuras Rutas. `update_purchase_order_commercial_
internal` llama, en la misma transacción, a un helper interno que rechaza
borrar un item referenciado o cambiar su `product_id`. Los errores son
`route.line_referenced_delete_forbidden` y `route.item_product_immutable`.
Rutas existentes no se reescriben; nuevas Rutas usan la revisión vigente.

---

## 11. Asignación, exceso y capacidad del tráiler

### `preview_route_allocation`

`public.preview_route_allocation(p_payload jsonb) returns jsonb` es una RPC
estrictamente read-only. No recibe `request_id`,
`expected_commercial_version`, `expected_route_version` ni
`confirm_overallocation`; no escribe ni reserva solicitudes, no genera eventos
y no modifica versiones. Solo los roles `administrator` y `t1_programmer`
pueden ejecutarla; Buyer, Driver, anon y perfiles inactivos no tienen acceso
efectivo.

Su payload completo es:

```json
{
  "purchase_order_id": "<uuid>",
  "route_id": "<uuid|null>",
  "trailer_id": "<uuid|null>",
  "lines": [
    {
      "purchase_order_item_id": "<uuid>",
      "assigned_crates": 0
    }
  ]
}
```

`purchase_order_id` y `lines` son obligatorios. `route_id` es opcional:
omitido y `null` son equivalentes y representan creación; un UUID representa
edición. En edición la Ruta debe existir, pertenecer al Pedido y estar
`scheduled`; en caso contrario se devuelve `route.not_found` o
`route.invalid_transition`, respectivamente. `route_id` solo identifica ese
contexto y excluye esa misma Ruta de `assigned_elsewhere`; no rellena tráiler,
líneas, cantidades ni otro campo omitido.

`trailer_id` forma parte de la propuesta completa y puede ser `null`. Cuando
es UUID, la capacidad se evalúa desde `public.trailers.capacity_crates` del
tráiler propuesto actualmente, incluso al editar. No se usa
`routes.trailer_capacity_crates_snapshot`: ese campo es histórico de una Ruta
persistida. El cliente reenvía el `trailer_id` actual aunque no lo cambie.

Cada elemento de `lines` contiene exclusivamente
`purchase_order_item_id` y `assigned_crates`. Los IDs no se repiten, cada item
debe existir y pertenecer al Pedido, y `assigned_crates` usa el mismo dominio
físico de `route_lines.assigned_crates`: entero mayor o igual a cero. Los
campos derivados, snapshots y warnings nunca llegan desde cliente. El orden
de entrada no tiene significado: cálculo y respuesta se ordenan por
`purchase_order_item_id ASC`.

Por cada línea, la RPC reutiliza
`public.route_assigned_coverage(purchase_order_item_id, route_id)`: en
creación el segundo argumento es `null`, y en edición es el UUID de la Ruta.
La línea devuelta tiene este schema:

```json
{
  "purchase_order_item_id": "<uuid>",
  "ordered_crates": 0,
  "assigned_elsewhere": 0,
  "actual_covered": 0,
  "proposed_assigned_crates": 0,
  "remaining_crates": 0,
  "excess_crates": 0,
  "overallocated": false
}
```

Por línea:

```text
v_total_after_proposal = assigned_elsewhere + proposed_assigned_crates
remaining_crates       = greatest(ordered_crates - v_total_after_proposal, 0)
excess_crates          = greatest(v_total_after_proposal - ordered_crates, 0)
overallocated          = excess_crates > 0
```

`actual_covered` es exclusivamente informativo; no se suma al cálculo de
sobreasignación. Rutas `cancelled` y `annulled` no cuentan, conforme al helper
fundacional. `proposed_total_crates` es la suma segura en `bigint` de las
cantidades propuestas del payload.

La capacidad reutiliza
`public.route_capacity_evaluation(p_trailer_capacity, p_proposed_total)`. Con
`trailer_id = null`, `p_trailer_capacity` es `null`; si hay tráiler, es su
capacidad master actual. El resultado conserva los nombres del helper:

```json
{
  "evaluated": false,
  "capacity_crates": null,
  "proposed_total_crates": 0,
  "exceeded": false
}
```

El envelope público definitivo del preview reemplaza la forma histórica con
`outcome`; no existe un segundo top-level que exprese el mismo resultado:

```json
{
  "status": "ok | requires_confirmation",
  "data": {
    "purchase_order_id": "<uuid>",
    "route_id": "<uuid|null>",
    "trailer_id": "<uuid|null>",
    "proposed_total_crates": 0,
    "capacity": {
      "evaluated": false,
      "capacity_crates": null,
      "proposed_total_crates": 0,
      "exceeded": false
    },
    "lines": []
  },
  "warnings": []
}
```

`warnings` y `data.lines` siempre existen y nunca son `null`. Un warning se
emite por cada línea sobreasignada:

```json
{
  "code": "route.overallocation",
  "purchase_order_item_id": "<uuid>",
  "ordered_crates": 0,
  "assigned_elsewhere": 0,
  "proposed_assigned_crates": 0,
  "excess_crates": 0
}
```

Si el total supera una capacidad no nula, se añade exactamente un warning:

```json
{
  "code": "route.trailer_capacity_exceeded",
  "trailer_id": "<uuid>",
  "capacity_crates": 0,
  "proposed_total_crates": 0,
  "excess_crates": 0
}
```

En este último, `excess_crates = proposed_total_crates - capacity_crates`. No
hay warning de capacidad si la capacidad es `null`. El orden es contractual y
determinista: primero todos los `route.overallocation` por
`purchase_order_item_id ASC`; al final, si aplica, el único
`route.trailer_capacity_exceeded`.

`status` es `requires_confirmation` si existe al menos un
`route.overallocation`; de otro modo es `ok`. El warning de capacidad solo no
cambia el status. Preview no consume confirmación: informa el resultado sin
crear una reserva durable. Las futuras `create_route` y `update_route` deben
reutilizar exactamente estas reglas, schemas de warning y fórmulas bajo sus
locks; pueden extraer helpers privados, pero no adoptar reglas distintas.

---

## 12. Idempotencia persistente

**En 7B.1** se crea la tabla `public.route_operation_requests`, sus constraints,
índices, RLS y ACL. La tabla permanece inaccesible directamente para
`authenticated`. 7B.1 no implementa hash operativo, reserva concurrente,
procesamiento de `payload_hash` ni completado de `result_payload`. No se crea
ningún helper de hash en 7B.1 porque ningún objeto fundacional lo requiere.

**En 7B.2** se implementa la lógica completa: reserva concurrente, validación
de `request_id`, canonicalización y cálculo del hash SHA-256 vía
`extensions.digest`, detección de mismo/diferente payload, serialización de
retries, completado de `result_payload` y expiración/retención.

El contrato físico de la tabla es:

| Columna | Tipo / contrato |
|---|---|
| `request_id` | `uuid PRIMARY KEY`; UUID generado una vez por el cliente por intención de usuario. |
| `actor_profile_id` | `uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT`; índice. |
| `operation` | `text NOT NULL`; check: `create, update, cancel, annul, start, arrive_at_farm, start_loading, finish_loading_and_depart, complete`; índice con actor. |
| `purchase_order_id` | `uuid NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT`; índice. |
| `route_id` | `uuid NULL REFERENCES routes(id) ON DELETE RESTRICT`; índice. |
| `payload_hash` | `text NOT NULL`; check SHA-256 hexadecimal de 64 caracteres. |
| `status` | `text NOT NULL DEFAULT 'pending'`; check `IN ('pending','completed')`. |
| `result_payload` | `jsonb NULL`; nulo si `pending`, no nulo si `completed`. |
| `created_at` | `timestamptz NOT NULL DEFAULT current_timestamp`. |
| `updated_at` | `timestamptz NOT NULL DEFAULT current_timestamp`. |
| `completed_at` | `timestamptz NULL`; nulo si `pending`, no nulo si `completed`. |
| `expires_at` | `timestamptz NOT NULL DEFAULT (current_timestamp + interval '30 days')`; índice; debe ser mayor que `created_at`. |

La PK global de `request_id` es deliberada. Checks adicionales obligan:
`pending` implica `result_payload` y `completed_at` nulos; `completed` implica
ambos no nulos. Existen índices de `actor_profile_id`, `operation`, y parciales
no nulos de `purchase_order_id` y `route_id`.

### Payload canónico y hash

El hash no se calcula sobre HTTP/RPC crudo. El servidor construye un `jsonb`
canónico con nombres físicos `snake_case`, null explícito cuando sea semántico,
UUID convertidos a su texto PostgreSQL, observaciones con `btrim` y cadena
vacía convertida a null, y numéricos convertidos a la escala contractual.
Excluye `request_id`, `actor_profile_id`, timestamps servidor, códigos,
snapshots, pesos totales, warnings, respuestas y versiones resultantes.

Las propiedades JSON no dependen de su orden de transporte. Antes de
serializar, el objeto se convierte a `jsonb`; se usa su texto estable UTF-8 y
se calcula:

```text
payload_hash = encode(
  extensions.digest(
    pg_catalog.convert_to(canonical_payload::text, 'UTF8'),
    'sha256'
  ),
  'hex'
)
```

El contrato usa exclusivamente `extensions.digest`; no existe fallback a
`public.digest` ni una llamada no calificada. Como precondición para las
funciones de 7B.2 que dependen de `extensions.digest`, 7B.1 garantiza:

```sql
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
```

Después verifica que `pgcrypto` existe en el namespace `extensions` y que
`extensions.digest(bytea, text)` es resoluble. Si `pgcrypto` ya existe en otro
esquema, la migración se detiene con un error claro de precondición.

| Operación | Campos exactos del payload canónico |
|---|---|
| `create_route` | *(vigente, ver fe de erratas)* `purchase_order_id`, `expected_commercial_version`, `route_date`, `departure_order`, `farm_id`, `carrier_id`, `destination_id` (o `destination` texto legacy), `origin_id` (**obligatorio**), `default_price_category` (0–5; 5 = Categoría B), `driver_id`, `fleet_unit_id`, `trailer_id`, `observations`, `confirm_overallocation`, `lines`. Ya **no** recibe `estimated_to_farm_minutes`/`estimated_to_destination_minutes`/`distance_km` (retirados) ni `origin` como texto obligatorio (reemplazado por `origin_id`). |
| `update_route` | *(vigente, ver fe de erratas)* `route_id`, `expected_route_version`, `route_date`, `departure_order`, `farm_id`, `carrier_id`, `destination_id`, `origin_id`, `default_price_category` (0–5; 5 = Categoría B), `driver_id`, `fleet_unit_id`, `trailer_id`, `observations`, `confirm_overallocation`, `lines`. Puede recibir también `gross_weight_kg` a través de `finish_loading_and_depart`/`update_completed_route_actuals` (RPCs de Chofer, no de este `update_route` de administrator/t1_programmer). |
| `cancel_route` | `route_id`, `expected_route_version`, `cancel_reason`. |
| `annul_route` | `route_id`, `expected_route_version`, `annul_reason`. |
| `start_route`, `arrive_at_farm`, `start_loading`, `complete_route` | `route_id`, `expected_route_version`. |
| `finish_loading_and_depart` | `route_id`, `expected_route_version`, `lines` reales. |

No hay otros campos semánticos. `create_route` obtiene autoritativamente del
Pedido: `supplier_id`, `farm_id`, `carrier_id`, `destination_snapshot`, los
códigos/nombres de snapshot, `purchase_order_code_snapshot` y
`source_commercial_version`; el frontend no los envía ni el hash incluye esos
valores derivados.

Las líneas de `create_route` y `update_route` se reducen a:
`purchase_order_item_id`, `assigned_crates`, `planned_average_weight_kg`,
`price_category`, `observations` y `display_order`.

Las líneas de `finish_loading_and_depart` se reducen a:
`purchase_order_item_id`, `actual_crates`, `actual_average_weight_kg` y
`observations` cuando se modifica.

Todos los arreglos de líneas se ordenan por `purchase_order_item_id ASC` para
el hash, no por el orden recibido ni por `display_order`.

### Contrato bloqueado de `create_route`

`public.create_route(p_payload jsonb) returns jsonb` recibe exclusivamente
este payload de intención:

```json
{
  "request_id": "<uuid>",
  "purchase_order_id": "<uuid>",
  "expected_commercial_version": 1,
  "origin": "<text>",
  "route_date": "<date>",
  "departure_order": 1,
  "estimated_to_farm_minutes": 0,
  "estimated_to_destination_minutes": 0,
  "distance_km": 0,
  "default_price_category": 1,
  "driver_id": "<uuid|null>",
  "fleet_unit_id": "<uuid|null>",
  "trailer_id": "<uuid|null>",
  "observations": "<text|null>",
  "confirm_overallocation": false,
  "lines": []
}
```

Todos los campos anteriores salvo los recursos opcionales, `observations` y
`confirm_overallocation` son requeridos. `driver_id`, `fleet_unit_id`,
`trailer_id` y `observations` admiten `null`; `confirm_overallocation` es
opcional, omitido equivale a `false`, y `null` o cualquier valor que no sea
booleano son inválidos. Los UUID son strings UUID, `route_date` es una fecha
ISO, `departure_order` es entero `>= 1`, las estimaciones son enteros `>= 0`
o `null`, `distance_km` es `numeric(10,2)` no negativo o `null`, y
`default_price_category` es entero entre 0 y 5; 5 se etiqueta “Categoría B”. `origin` se normaliza con
`btrim` y debe quedar entre 1 y 240 caracteres. `observations` se normaliza
con `btrim`; omitido, `null`, vacío o sólo espacios equivalen a `null`.

### Validación estructural del payload raíz

`route.invalid_payload` es un error de dominio (`SQLSTATE P0001`) para un
payload público estructuralmente inválido antes de poder evaluar la intención
de negocio. No expone `DETAIL` ni `HINT` sensibles. Esta regla es reutilizable
por futuras RPCs de Rutas, sin reabrir contratos ya implementados que tengan
una semántica específica distinta.

Para `create_route`, la matriz raíz es:

| Campo | Entrada | Resultado |
|---|---|---|
| `request_id` | omitido, `null`, tipo distinto de string o UUID malformado | `route.invalid_payload` |
| `request_id` | UUID válido | continúa a idempotencia; sólo una identidad existente distinta usa `route.request_id_reused` |
| `purchase_order_id` | omitido, `null`, tipo distinto de string o UUID malformado | `route.invalid_payload` |
| `purchase_order_id` | UUID válido inexistente | `route.purchase_order_not_found` |
| `expected_commercial_version` | omitido, `null` o tipo inválido | `route.invalid_payload` |
| `expected_commercial_version` | correctamente tipada pero obsoleta | `route.purchase_order_changed` |
| `confirm_overallocation` | omitido | `false` efectivo |
| `confirm_overallocation` | `null` o tipo distinto de boolean | `route.invalid_payload` |
| `lines` | omitido, `null` o tipo distinto de array | `route.invalid_payload` |

La misma distinción aplica a cualquier campo raíz requerido: falta, `null`
no permitido, tipo incorrecto o formato imposible de parsear producen
`route.invalid_payload`, salvo que exista un código contractual más específico.
Por ejemplo, `route_date` malformada es estructural; una fecha bien formada que
viola una regla temporal conserva su código de negocio específico.

`route.request_id_reused` se utiliza exclusivamente cuando un `request_id`
UUID válido ya existe y actor, operación o `payload_hash` no coinciden. No se
usa para input inválido. `route.line_mismatch` permanece limitado a líneas
propuestas e invariantes del conjunto: item inválido, inexistente o ajeno al
Pedido, duplicados, `assigned_crates`, peso, `display_order` o categoría de
línea inválidos. Por tanto, F7/F8/F10/F11/F12 esperan
`P0001 route.invalid_payload`; F13–F17 esperan `route.line_mismatch`; F9 y
F18 continúan válidos según sus reglas ya definidas.

Cada línea de `create_route` tiene este schema público:

```json
{
  "purchase_order_item_id": "<uuid>",
  "assigned_crates": 0,
  "planned_average_weight_kg": 0.000,
  "price_category": 1,
  "observations": "<text|null>",
  "display_order": 1
}
```

`purchase_order_item_id`, `assigned_crates`, `planned_average_weight_kg` y
`display_order` son requeridos y no nulos. El item debe existir, pertenecer al
Pedido y no repetirse. `assigned_crates` es entero `>= 0`.
`planned_average_weight_kg` es número positivo `numeric(8,3)`, dentro de los
rangos snapshot del item. `display_order` es entero `>= 1`, único dentro de
las líneas del payload y expresa el orden funcional/UI; nunca se deriva del
orden del array. Errores estructurales de línea, incluidos campos faltantes,
tipos inválidos, UUID inválidos, pesos inválidos y `display_order` inválido o
duplicado, usan `route.line_mismatch`.

`price_category` es opcional: omitido o `null` heredan
`default_price_category`; un entero explícito entre 0 y 5 es el override de
esa línea. La categoría efectiva es siempre no nula y se persiste en
`route_lines.price_category`; no se persiste una semántica de herencia futura.
Así, un cambio posterior del default de la Ruta no cambia líneas ya creadas.
Las observaciones de línea siguen la misma normalización que las de Ruta.

El array recibido no es identidad. Para el hash se ordena por
`purchase_order_item_id ASC`, conservando `display_order`. Cada línea
canónica contiene explícitamente `purchase_order_item_id`,
`assigned_crates`, `planned_average_weight_kg` a escala `numeric(8,3)`,
`price_category` efectiva, `observations` normalizada o `null`, y
`display_order`. Por ello omitido, `null` o el valor explícito igual al default
producen la misma categoría canónica. `confirm_overallocation` siempre se
incluye canónicamente como `false` o `true`; forma parte del hash, por lo que
la confirmación es una intención idempotente distinta.

Las respuestas de `create_route` reutilizan exactamente el schema de `data`
de `preview_route_allocation` como `data.allocation`. Sin confirmación y con
alguna sobreasignación, responde:

```json
{
  "status": "requires_confirmation",
  "data": { "route": null, "allocation": { "route_id": null } },
  "warnings": []
}
```

`data.allocation` contiene todos los campos contractuales de preview para una
creación: `purchase_order_id`, `route_id`, `trailer_id`,
`proposed_total_crates`, `capacity` y `lines`. No se crea Ruta, código,
evento, línea, reserva durable ni se consume secuencia. La confirmación usa
un `request_id` nuevo con `confirm_overallocation: true`.

En éxito, responde:

```json
{
  "status": "ok",
  "data": {
    "route": { "id": "<uuid>", "code": "<RT-*>", "status": "scheduled" },
    "allocation": { "route_id": "<same uuid>" }
  },
  "warnings": []
}
```

`data.allocation` conserva el schema completo indicado arriba. Si la creación
confirmada tuvo sobreasignación, su warning permanece en `warnings` aunque el
status sea `ok`; el warning de capacidad también permanece informativo. El
envelope completo exitoso se persiste exactamente en `result_payload` y un
replay devuelve ese mismo JSONB sin reconstruirlo.

Una creación exitosa genera exactamente un `route_events` con `event_type =
'created'`, `from_status = null`, `to_status = 'scheduled'`, actor, timestamp
servidor y versión 1. Su `payload` es exactamente `{}`: snapshots, warnings,
asignación, recursos, Pedido, actor y timestamps no se duplican allí.

La logística heredada (`supplier`, `farm`, `carrier` y destino) es inmutable en
Ruta. `update_route` no acepta `supplier_id`, `farm_id`, `carrier_id`,
`destination`, snapshots ni `origin`; los rechaza como
`route.immutable_source_logistics` sin cambiar versión ni resultado idempotente.

### Reserva concurrente y retry

Dentro de la misma transacción de mutación, el wrapper intenta:

```sql
insert into public.route_operation_requests (..., status, result_payload)
values (..., 'pending', null)
on conflict (request_id) do nothing
returning request_id;
```

Si retorna fila, la transacción posee la intención, adquiere los locks de
negocio y, solo al confirmar la mutación, actualiza la misma fila a `completed`
con `result_payload`, `completed_at` y `updated_at`. No hay commit intermedio
de `pending`.

Si no retorna fila, PostgreSQL espera al conflicto no confirmado. Tras commit
del ganador, la segunda transacción lee la fila con `SELECT ... FOR UPDATE`,
compara actor, operación y hash, y devuelve exactamente el resultado si está
`completed`; no ejecuta la mutación. Si el ganador hizo rollback, se reintenta
una sola vez la reserva. Una fila `pending` visible después de esperar es
inconsistencia interna segura.

Mismo request ID con actor, operación o hash distintos falla
`route.request_id_reused`. Preview/list/detail no usan request ID.

Con exceso sin confirmar, `requires_confirmation` no escribe Ruta, líneas ni
resultado idempotente: la reserva `pending` revierte con la transacción. La
confirmación posterior requiere request ID nuevo porque cambia
`confirm_overallocation`.

### Contrato de API pública 7B.2

Las mutaciones públicas `create_route`, `update_route`, `cancel_route`,
`annul_route`, `start_route`, `arrive_at_farm`, `start_loading`,
`finish_loading_and_depart` y `complete_route` usarán de forma uniforme la
firma `public.<rpc_name>(p_payload jsonb) returns jsonb`. Las lecturas usarán
una interfaz JSONB coherente cuando necesiten parámetros, salvo justificación
contractual posterior explícita. No se crean funciones por esta declaración.

El envelope público estable de una mutación es:

```json
{ "status": "ok", "data": {}, "warnings": [] }
```

Los warnings informativos conservan `status: "ok"` y siempre se devuelven como
arreglo. `route.trailer_capacity_exceeded` no exige confirmación. Cuando existe
`route.overallocation` sin `confirm_overallocation`, la respuesta es:

```json
{
  "status": "requires_confirmation",
  "data": {},
  "warnings": [{ "code": "route.overallocation" }]
}
```

`requires_confirmation` no persiste la mutación, no crea `route_events`, no
deja una reserva durable de `request_id` y la confirmación requiere otro
`request_id`. Los errores de dominio se comunican como excepciones controladas
con su código, por ejemplo `route.version_conflict`; no se devuelven mediante
un envelope `status: "error"` ni exponen SQL, `DETAIL` o `HINT` sensibles. La
traducción HTTP/PostgREST queda fuera del contrato SQL actual.

`route_operation_requests.result_payload` almacena el envelope JSONB completo
de toda mutación exitosa. Un retry con el mismo `request_id`, actor, operación
y `payload_hash` de una solicitud `completed` devuelve exactamente ese
`result_payload`: no reejecuta la mutación, no incrementa versión, no crea otro
evento, no recompone el Pedido ni recalcula una respuesta. Si alguno de actor,
operación o hash difiere, falla `route.request_id_reused`. Mientras la fila
exista, el `request_id` no se reutiliza aunque `expires_at` haya vencido.

`expires_at` conserva su default físico de `created_at + interval '30 days'`.
7B.2 no implementa job de limpieza, borrado automático ni reutilización de
`request_id` expirado; la retención queda preparada para una política operativa
posterior que primero deberá definir sus garantías.

La canonicalización excluye `request_id`, actor, timestamps generados por el
servidor, snapshots y campos derivados. Incluye
`expected_commercial_version` o `expected_route_version` cuando corresponda;
las líneas se ordenan por `purchase_order_item_id ASC`, las observaciones usan
`btrim` y vacío equivale a `null`, y el resultado es SHA-256 hexadecimal
minúsculo de 64 caracteres. Esta aclaración no amplía el algoritmo definido
arriba.

Durante 7B.2, Administrator y T1 ejecutan las mutaciones operativas que les
autoriza este contrato. Driver no recibe `EXECUTE` para `arrive_at_farm`,
`start_loading`, `finish_loading_and_depart`, `complete_route` ni otra
mutación de Rutas: 7B.1 no contiene el vínculo seguro `drivers.profile_id` que
demuestre que la identidad autenticada es el chofer asignado. Esa habilitación,
la proyección Driver, la autorización por Ruta y la exclusión de datos
financieros pertenecen a Etapa 8 — Mi Carga. B15 queda cubierto inicialmente
por Administrator/T1 y B16 permanece pendiente hasta esa etapa.

---

## 13. Orden global de locks

Todas las RPC mutantes siguen este orden único:

1. `purchase_orders`.
2. `routes`, si existe.
3. Fila idempotente/request, se reserva.
4. `purchase_order_items` ordenados por UUID.
5. `route_lines` ordenadas por UUID.

Los locks de Pedido y, si aplica, de Ruta preceden siempre a la reserva de
la request: dos contenders sobre el mismo Pedido/Ruta nunca retienen a la
vez la membresía KEY SHARE que la reserva produce por FK antes de que uno
la escale a un lock más fuerte.

Creación: bloquea Pedido, reserva request, valida versión comercial,
bloquea/lee items, recalcula asignación, crea Ruta/líneas, escribe evento
`created`, recalcula Pedido y almacena resultado.

Edición/transición: bloquea Pedido, bloquea Ruta, reserva request, comprueba
versión, bloquea líneas necesarias, muta, escribe evento correspondiente,
recalcula Pedido y almacena resultado.

No se realizan llamadas externas dentro de la transacción.

---

## 14. Seguridad y catálogo

| Rol | Lectura | Escritura |
|---|---|---|
| Administrator | Proyección T1 completa; historial de eventos | Todas las mutaciones válidas. |
| T1 | Proyección T1 completa; historial de eventos | Crear, editar `scheduled`, todas las transiciones y cancelación/anulación programadas. |
| Buyer | Solo resumen limitado dentro del detalle de su Pedido | Ninguna operación de Ruta. |
| Driver | Etapa 8 — Mi Carga: Rutas asignadas (proyección sin precios) y eventos propios de sus Rutas activas. No disponible durante 7B.2. | Etapa 8 — Mi Carga: `arrive_at_farm`, `start_loading`, `finish_loading_and_depart`, `complete_route`; ninguna durante 7B.2. |
| Anon/inactivo | Ninguna | Ninguna. |

Granjas y carriers nuevos deben estar activos y la granja pertenecer al
supplier del Pedido. Chofer, unidad y carreta deben estar activos al
seleccionarse; antes de inicio, chofer y unidad son obligatorios.

**Exclusividad de recursos activos:** Al ejecutar `start_route`, la RPC
verifica que `driver_id`, `fleet_unit_id` (si asignado) y `trailer_id` (si
asignado) no estén en otra Ruta con `status IN ('moving','at_farm','loading')`.
La comprobación ocurre bajo lock, antes de escribir. Los índices únicos
parciales (sección 4) constituyen la defensa final contra condiciones de
carrera. Varias Rutas `scheduled` futuras pueden compartir el mismo recurso;
la exclusividad aplica solo en estados activos. Cambiar recursos solo está
permitido en `scheduled`.

La fase Mi Carga —posterior a 7B.2— añade `drivers.profile_id uuid UNIQUE NULL
REFERENCES profiles(id) ON DELETE RESTRICT`. Administrator asigna o retira el
vínculo solo a perfiles activos con rol `driver`. Un perfil inactivado no
autoriza nuevas acciones; las rutas históricas preservan snapshots.

`routes`, `route_lines` y `route_events` habilitan RLS sin `FORCE ROW LEVEL
SECURITY`; `anon` no accede y `authenticated` no recibe DML directo. Sus
escrituras son exclusivamente RPC y sus lecturas usan proyecciones/RPC
autorizadas.

### ACL de solicitudes idempotentes

`route_operation_requests` habilita RLS y no usa `FORCE ROW LEVEL SECURITY`.
No se crean políticas de acceso directo para `anon` ni `authenticated`. Se
ejecutan `REVOKE ALL` de `PUBLIC`, `anon` y `authenticated`; no se concede
`SELECT`, `INSERT`, `UPDATE` ni `DELETE` directo. RLS permanece como defensa
adicional.

---

## 15. Códigos de dominio

**Errores:**
`route.unauthenticated`, `route.forbidden`, `route.not_found`,
`route.purchase_order_not_found`,
`route.purchase_order_not_eligible`, `route.purchase_order_changed`,
`route.logistics_incomplete`, `route.immutable_source_logistics`,
`route.version_conflict`, `route.invalid_transition`,
`route.already_cancelled`, `route.already_completed`, `route.already_annulled`,
`route.cannot_annul_after_loading`, `route.cannot_annul_with_actual_load`,
`route.departure_order_conflict`,
`route.driver_in_active_route`, `route.fleet_unit_in_active_route`,
`route.trailer_in_active_route`,
`route.invalid_payload`, `route.request_id_reused`, `route.line_mismatch`, `route.catalog_not_found`,
`route.catalog_inactive`, `route.line_referenced_delete_forbidden`,
`route.item_product_immutable`.

Códigos de fecha y elegibilidad — uso exclusivo de cada uno:

| Código | Condición exclusiva |
|---|---|
| `route.purchase_order_in_past` | `purchase_orders.dispatch_date` anterior a la fecha civil actual de Lima. |
| `route.route_date_in_past` | `route_date` anterior a la fecha civil actual de Lima. |
| `route.route_date_before_dispatch_date` | `route_date` es igual o posterior a hoy Lima pero anterior al `dispatch_date` del Pedido. |

No reutilizar `route.purchase_order_in_past` para los tres casos.

Código de estado terminal anulado:

| Código | Condición |
|---|---|
| `route.already_annulled` | Cualquier RPC mutante sobre una Ruta cuyo `status` ya es `annulled`. Sin modificación, sin incremento de versión, sin evento. |

**Resultados/warnings:**
`status = requires_confirmation`;
`route.overallocation`;
`route.trailer_capacity_exceeded`.

Los repositorios futuros nunca exponen `detail`, `hint`, `constraint names`
ni SQL crudo.

---

## 16. Proyecciones

**T1 / Administrator:**
Ruta completa con: código, Pedido/snapshots, versiones, recursos,
`route_date`, `departure_order`, distancia, duraciones estimadas por tramo,
estado/fase derivada, `default_price_category`, líneas (incluyendo
`price_category` y `price_per_kg_snapshot` por línea), cantidades
planificadas/reales, pesos totales calculados, warnings, auditoría completa,
ETA derivada por tramo, retraso derivado e historial de `route_events`.

**Driver:**
Solo la Ruta asignada con: código, origen, granja, destino, unidad/carreta,
estado/fase derivada, jabas asignadas (`assigned_crates`) por línea, nombre del
producto, `birds_per_crate_snapshot`, pesos por línea, distancia, duraciones
estimadas por tramo. Excluye explícitamente: `price_per_kg_snapshot`,
`default_price_category`, `route_lines.price_category`, importes, auditoría
sensible, `supplier_id`, `purchase_order_code_snapshot` y versión comercial.

**Buyer:**
Solo conteo de Rutas y estado operacional agregado dentro del detalle comercial
de su Pedido; nunca un listado operativo completo ni datos de recursos.

---

## 17. Creación de Ruta desde Pedido

- T1 y Administrator pueden abrir el formulario de creación de Ruta desde la
  fila de un Pedido en la lista de Compras o desde el modal de detalle del
  Pedido.
- El modal recibe `purchase_order_id` y precarga automáticamente: nombre del
  proveedor, granja, carrier, destino, líneas del Pedido con sus cantidades
  ordenadas disponibles, y `source_commercial_version`.
- El usuario selecciona `route_date`, `departure_order`, recursos (chofer,
  unidad, tráiler), `default_price_category`, puede ajustar `price_category`
  por línea, asignar jabas y el resto de campos operativos.
- El usuario no vuelve a seleccionar el Pedido dentro del modal.
- No se requiere navegación a una página separada de Rutas para crear.
- Se pueden crear varias Rutas para el mismo Pedido.
- Buyer no tiene acceso a este flujo.

---

## 18. Ordenamiento de listas

| Lista | Orden |
|---|---|
| Pedidos (comercial/operativa) | `dispatch_date DESC, created_at DESC, code DESC` |
| Rutas operativas (T1/Admin) | `route_date DESC, departure_order ASC, created_at DESC` |
| Historial de eventos (`route_events`) | `occurred_at DESC, id DESC` |
| Mi Carga — activas | `moving`, `at_farm`, `loading` primero |
| Mi Carga — futuras | `scheduled`: `route_date ASC, departure_order ASC` |
| Mi Carga — historial | `completed`, `annulled`: `route_date DESC, departure_order ASC` |

---

## 19. Traducción obligatoria

**7B.1 es únicamente fundación física, integridad, seguridad y helpers internos.
7B.1 no crea ninguna RPC pública de Rutas.**

### 7B.1

1. Prechecks de extensiones: `create schema if not exists extensions;
   create extension if not exists pgcrypto with schema extensions;`
   y verificación de que `extensions.digest(bytea, text)` es resoluble; la
   migración se detiene con error claro si `pgcrypto` ya pertenece a otro
   esquema.
2. `ALTER TABLE public.trailers ADD COLUMN capacity_crates integer NULL` con
   check `> 0`, comentario y grants por columna compatibles con el RLS
   existente.
3. Tabla `public.routes` con todos los campos, checks, índices y `UNIQUE
   (route_date, departure_order)` descritos.
4. Índices únicos parciales de recursos activos (`driver_id`, `fleet_unit_id`,
   `trailer_id` donde status activo).
5. Tabla `public.route_lines` con campo `price_category smallint NOT NULL`.
6. Tabla `public.route_events` append-only con índices, RLS y ACL.
7. Tabla `public.route_operation_requests` con todos sus constraints e índices,
   RLS y ACL; la tabla permanece inaccesible directamente para `authenticated`.
8. Triggers de código (`RT-*`), auditoría/inmutabilidad, coherencia de
   snapshots, timestamps de estados, protección de items referenciados y
   snapshot de `trailer_capacity_crates`.
9. Helpers internos:
   - fecha civil de `America/Lima`;
   - integridad Ruta–Pedido–ítem–Producto;
   - cálculo de asignación/exceso con exclusión de `annulled`;
   - evaluación de capacidad del tráiler (helper fundacional para el warning
     `route.trailer_capacity_exceeded` que retornarán `create_route` y
     `update_route` en 7B.2);
   - comprobación de exclusividad de recursos activos y normalización de errores
     de índices parciales (helpers fundacionales para la futura validación de
     `start_route` en 7B.2);
   - recomputación transaccional del Pedido;
   - inserción transaccional de `route_events` (no ejecutable por clientes).
10. Integración con Pedidos: protección de `purchase_order_items` referenciados
    vía `CREATE OR REPLACE` de la función comercial existente; prohibición de
    borrar línea referenciada (`route.line_referenced_delete_forbidden`);
    prohibición de cambiar `product_id` referenciado
    (`route.item_product_immutable`); preservación de firma, grants, seguridad
    y atomicidad.
11. RLS sin `FORCE ROW LEVEL SECURITY`, ACL, owners, revocaciones y privilegios
    mínimos para las cuatro tablas. `authenticated` no recibe DML directo sobre
    ninguna tabla de Rutas. Helpers internos no reciben `EXECUTE` para
    `authenticated`.

**7B.1 no crea RPC públicas de Rutas y no concede `EXECUTE` público sobre
helpers internos.**

#### Objetos expresamente excluidos de 7B.1

7B.1 **no** implementa:

- `create_route`
- `update_route`
- `cancel_route`
- `annul_route`
- `start_route`
- `arrive_at_farm`
- `start_loading`
- `finish_loading_and_depart`
- `complete_route`
- `preview_route_allocation`
- `list_routes_operational`
- `route_detail`
- proyección Buyer de Rutas
- proyección Driver de Rutas
- canonicalización por operación
- `payload_hash` operativo
- reserva/retry de `request_id`
- consumo operativo de `route_operation_requests`
- eventos producidos por mutaciones públicas
- warning retornado al frontend
- mensajes de confirmación al frontend

Las tablas y helpers necesarios existen desde 7B.1, pero no exponen una API
operacional ni parcial.

### 7B.2

7B.2 implementa la API operacional completa de Rutas. No habrá versiones
parciales ni temporalmente no idempotentes de ninguna RPC; la primera versión
pública de cada mutación es la implementación completa.

**Lecturas:**

1. `list_routes_operational` — proyección T1/Administrator.
2. `route_detail` — detalle con historial de `route_events`.
3. `preview_route_allocation` — cálculo de asignación y exceso sin escritura.
4. Proyección Buyer limitada dentro del detalle de su Pedido.
5. Proyección Driver cuando su identidad esté disponible o su contrato lo
   permita.

**Mutaciones públicas:**

6. `create_route`
7. `update_route`
8. `cancel_route`
9. `annul_route`
10. `start_route`
11. `arrive_at_farm`
12. `start_loading`
13. `finish_loading_and_depart`
14. `complete_route`

Cada mutación incluye desde su primera versión: autenticación y autorización,
`expected_version`, locks globales en el orden definido (sección 13),
canonicalización, SHA-256 vía `extensions.digest`, `request_id`, idempotencia
completa, retry, evento en `route_events`, recomputación operacional del
Pedido, códigos de dominio seguros, atomicidad, warnings aplicables y
confirmación de sobreasignación cuando corresponda.

**Canonicalización e idempotencia:**

15. Implementación completa de hash canónico y reserva concurrente de
    `route_operation_requests`.
16. Validación global de `request_id`; serialización de retries.
17. Expiración y retención de filas de `route_operation_requests`.

**Declaraciones explícitas:**

- `annul_route` pertenece íntegramente a 7B.2; no habrá una versión no
  idempotente de `annul_route`.
- La canonicalización, el hash, la reserva idempotente y el retry pertenecen
  íntegramente a 7B.2.
- No habrá RPC parciales creadas en 7B.1.
- La primera versión pública de cada mutación es la implementación completa.

---

## 20. Casos SQL de aceptación

1. Relación 1:N: varias Rutas del mismo Pedido; ninguna Ruta mezcla Pedidos.
2. Pedido con `dispatch_date` hoy Lima y logística completa; `route_date` hoy
   Lima; crea Ruta en `scheduled`.
3. `route_date` anterior a la fecha Lima actual: falla `route.route_date_in_past`.
4. `departure_order` duplicado en la misma `route_date`: falla con
   `route.departure_order_conflict`.
5. Mismo `departure_order` en `route_date` distinta: permitido.
6. Cambio de `route_date` u `departure_order` con `expected_route_version`
   correcto: éxito; versión incrementa.
7. Ciclo completo: `scheduled → moving(to_farm) → at_farm → loading →
   moving(to_destination) → completed`; verifica actores, timestamps,
   una sola versión por transición y evento en `route_events`.
8. Finalizar carga no completa Ruta ni Pedido; llegar al destino sí puede
   completar.
9. `cancel_route` desde `scheduled` con motivo válido: éxito.
10. `cancel_route` desde `moving`, `at_farm` o `loading`: falla
    `route.invalid_transition`.
11. `annul_route` desde `moving(to_farm)` con todas las líneas en
    `actual_crates = 0`: éxito; Ruta queda `annulled`; recursos liberados.
12. `annul_route` desde `at_farm` con todas las líneas en `actual_crates = 0`:
    éxito.
13. `annul_route` desde `loading` con todas las líneas en `actual_crates = 0`:
    éxito.
14. `annul_route` con alguna línea con `actual_crates > 0`: falla
    `route.cannot_annul_with_actual_load`.
15. `annul_route` desde `moving(to_destination)` (post `departed_farm_at`):
    falla `route.cannot_annul_after_loading`.
16. `annul_route` desde `scheduled`, `completed`, `cancelled` o `annulled`:
    falla `route.invalid_transition`.
17. Ruta `annulled` no cuenta en `assigned_elsewhere` ni en cobertura real
    del Pedido; si no quedan Rutas vigentes, el Pedido vuelve a `unrouted`.
18. Ruta `cancelled` no cuenta; comportamiento idéntico al caso anterior.
19. `default_price_category` replicado a todas las líneas al crear Ruta;
    `price_category` por línea hereda el valor.
20. `price_category` de una línea sobrescrito independientemente: el override
    persiste; `default_price_category` de la Ruta no cambia.
21. `price_category = 5`: se acepta como “Categoría B”; `-1` y `6` fallan.
22. Sin chofer/unidad no inicia (`start_route` falla); con ambos activos válidos
    inicia.
23. Recurso (`driver_id`, `fleet_unit_id` o `trailer_id`) ya en Ruta activa
    (`moving`, `at_farm`, `loading`): `start_route` falla con
    `route.driver_in_active_route`, `route.fleet_unit_in_active_route` o
    `route.trailer_in_active_route` según corresponda.
24. Recurso con Ruta en estado `scheduled` futuro: `start_route` permitido
    (no hay exclusividad sobre `scheduled`).
25. Recurso liberado después de `annulled`: puede asignarse en nueva Ruta y
    `start_route` tiene éxito.
26. Dos creaciones concurrentes serializan asignación; la segunda recibe exceso
    actualizado.
27. Exceso sin confirmar devuelve `requires_confirmation` y cero escritura;
    confirmado persiste con warning `route.overallocation`.
28. Tráiler con `capacity_crates = 100` y `proposed_total_crates = 120`:
    devuelve warning `route.trailer_capacity_exceeded`; creación/edición
    procede sin bloquear.
29. Tráiler con `capacity_crates NULL`: no genera warning de capacidad.
30. Exceso de Pedido y exceso de capacidad coexisten: ambos warnings en la
    respuesta; `confirm_overallocation` cubre solo el exceso de Pedido.
31. `expectedCommercialVersion` obsoleto falla `route.purchase_order_changed`,
    sin Ruta/líneas/resultado exitoso.
32. `expectedRouteVersion` obsoleto falla `route.version_conflict` sin
    sobrescribir.
33. Mismo request ID/actor/operación/payload devuelve el resultado original sin
    duplicar; payload distinto falla `route.request_id_reused`.
34. Estado Pedido: `unrouted` sin Rutas vigentes; `scheduled` con todas las
    Rutas vigentes en `scheduled`; `partial` con alguna Ruta vigente en
    tránsito, carga o completada con cobertura insuficiente; `completed` solo
    con todas las Rutas vigentes en `completed` y cobertura real suficiente.
    Un Pedido con Rutas completadas nunca regresa a `scheduled` por cobertura
    insuficiente.
35. Buyer no lee T1 ni muta; Driver sin `profile_id` no lee ni muta; anon no
    accede.
36. ETA derivada: con `departed_origin_at` y `estimated_to_farm_minutes` no
    nulos se calcula la ETA a granja; sin esos datos la ETA es nula.
37. Retraso derivado en SQL por tramo activo; nunca aparece como status.
38. Dos payloads con la misma semántica pero orden de propiedades JSON distinto
    producen el mismo `payload_hash`; cambiar `display_order`, `price_category`,
    una cantidad o cualquier otro valor semántico produce hash distinto.
39. Dos conexiones con el mismo request ID: la perdedora espera el conflicto,
    lee el resultado `completed` del ganador y no ejecuta segunda mutación.
40. Si el ganador revierte, la segunda conexión reintenta una sola vez.
41. `requires_confirmation` revierte la reserva pendiente; confirmación exige
    request ID nuevo.
42. Acceso SQL directo de `authenticated` a `route_operation_requests` falla
    por ACL/RLS.
43. Cada forma temporal inválida —actor sin timestamp, timestamp sin actor,
    fase `moving` ambigua, orden cronológico inverso, cancelación mezclada con
    viaje, anulación con `departed_farm_at` no nulo— falla antes de persistir.
44. Cada transición de Ruta existente acepta `expected_route_version`; versión
    obsoleta falla sin cambio; operación exitosa incrementa una vez.
45. `route_events` es append-only: `authenticated` no puede insertar, actualizar
    ni borrar filas directamente; cada mutación autorizada genera exactamente
    un evento en la misma transacción.
46. Resultado de proyección Driver para Ruta asignada no contiene
    `price_per_kg_snapshot`, `default_price_category` ni `price_category` de
    línea.
47. Con `pgcrypto` en `extensions` y `extensions.digest` resoluble, el hash
    SHA-256 se calcula correctamente. Si `pgcrypto` ya pertenece a otro
    esquema, la precondición falla explícitamente.
48. `update_route` válido cambia `route_date`, `departure_order`, duraciones
    estimadas, recursos operativos, `default_price_category`, observaciones o
    líneas; no acepta logística heredada; aumenta versión una sola vez.
49. Pedido con `dispatch_date = 2026-08-10` (futura) y `route_date =
    2026-08-05` (hoy Lima): falla `route.route_date_before_dispatch_date`; no
    crea Ruta; no almacena resultado idempotente exitoso.
50. Pedido con `dispatch_date = 2026-08-10` y `route_date = 2026-08-10`:
    permitido; Ruta creada en `scheduled`.
51. Pedido con `dispatch_date = 2026-08-10` y `route_date = 2026-08-12`
    (posterior): permitido; Ruta creada en `scheduled`.
52. `update_route` intenta cambiar `route_date` a fecha anterior al
    `dispatch_date` del Pedido: falla `route.route_date_before_dispatch_date`;
    no incrementa versión; no modifica `departure_order`; no crea evento; no
    almacena resultado idempotente exitoso.
53. Pedido con 100 jabas ordenadas; única Ruta vigente en `completed` con
    `actual_crates = 80` (cobertura insuficiente); ninguna Ruta en
    `moving`, `at_farm` ni `loading`: `operational_status = 'partial'`; nunca
    `scheduled`; permite crear nueva Ruta para completar la cobertura.
54. Ruta en `annulled`; se ejecuta cualquier RPC mutante (`update_route`,
    `start_route`, `arrive_at_farm`, `start_loading`,
    `finish_loading_and_depart`, `complete_route`, `cancel_route`,
    `annul_route`): devuelve `route.already_annulled`; versión sin cambio; sin
    evento en `route_events`; Pedido sin cambio de estado.

---

## 21. No alcance

Sin GPS, realtime, hard delete operativo, importación legacy, asignación por
nombre, conversión automática de IDs legacy, edición directa de
farm/carrier/destination desde Ruta, hora exacta de salida editable por
usuario, o detección de solapamientos futuros entre Rutas `scheduled`.

---

## 22. Lock normativo 7B.2B-3B — `update_route`

`public.update_route(p_payload jsonb) returns jsonb` es una mutation RPC sólo
para Administrator/T1 activo. `update_route` es **full replacement** del estado
editable de una Ruta `scheduled`, nunca PATCH: omitted no significa conservar.
El root contiene `request_id`, `route_id`, `expected_route_version`,
`route_date`, `departure_order`, `estimated_to_farm_minutes`,
`estimated_to_destination_minutes`, `distance_km`, `default_price_category`,
`driver_id`, `fleet_unit_id`, `trailer_id`, `observations`,
`confirm_overallocation` y `lines`. Los campos nullable requieren key presente
con JSON null permitido; confirm omitido equivale a false, null/no boolean es
`route.invalid_payload`.

`route_id` es UUID requerido y determina el Pedido, que es inmutable.
`purchase_order_id`, `expected_commercial_version`, `origin`, código, status,
logística/source y snapshots comerciales no son editables; source conocido
suministrado falla `P0001 route.immutable_source_logistics`. Commercial version
es N/A: no está en payload/hash, no se revalida ni se modifica. La versión
esperada es integer requerido `>=1`, se compara bajo lock y stale falla
`route.version_conflict`. Ruta inexistente falla `route.not_found`; no
scheduled, `route.invalid_transition`.

`lines` reemplaza el conjunto completo: ausente elimina, nuevo captura snapshots
actuales una vez, retenido conserva snapshots producto/comerciales y se valida
contra sus min/max persistidos. `assigned_crates=0` conserva la línea.
`display_order` es editable, `>=1`, unique y participa del hash. Categoría
omitida/null hereda el nuevo default antes de persistir; observations aplica
btrim/vacío→null. Snapshots source de Ruta se preservan; recursos operativos
propuestos activos refrescan sus snapshots y trailer capacity snapshot.

Coverage excluye todas las líneas actuales de la propia Ruta: `assigned_elsewhere
+ proposed`. Overalloc no confirmado devuelve `requires_confirmation` con
`data.route=null` y `data.allocation.route_id=<route_id existente>`; no persiste
route/lines/version/event/recompute/request. Create mantiene route_id null en
esa respuesta. Confirmed retry usa request_id nuevo; warning se conserva.

La fecha propuesta debe cumplir primero `>= dispatch_date`
(`route.route_date_before_dispatch_date`) y luego `>= CURRENT_DATE` Lima
(`route.route_date_in_past`). Una Ruta scheduled antigua debe moverse a fecha
válida. `departure_order>=1`, excluye la propia Ruta y conflicto ajeno falla
`route.departure_order_conflict`.

Success incrementa version exactamente una vez, incluso replacement idéntico, y
devuelve `{id,code,status:'scheduled',version:new_version}`. Replay no cambia
version. Inserta exactamente un evento `updated` con from/to null, nueva versión,
actor y `{}`; recomputa el mismo Pedido. Write scope: operation requests,
routes, route_lines, route_events y recompute operacional; nunca code/sequence,
masters, PO items, commercial_version ni snapshots source.

Idempotencia usa operation `update`; request_id se excluye, route_id/version y
replacement normalizado se incluyen; lines se ordenan por item UUID ASC y
display_order sigue siendo dato. Mismo request/identidad replay exacto; distinto
falla `route.request_id_reused`.

Lock order: validar/normalizar/canonicalizar/hash → lookup no bloqueante de
Ruta para resolver Pedido → lock Pedido (`FOR NO KEY UPDATE`) →
lock/relectura Ruta (`FOR NO KEY UPDATE`) → reserve request → replay/pending
→ validar status/version → items UUID ASC → route_lines relevantes UUID ASC
→ coverage/persistencia. El lookup inicial no es validación final. Los locks
de Pedido y Ruta preceden siempre a la reserva: dos contenders sobre el
mismo Pedido/Ruta nunca retienen a la vez la membresía KEY SHARE que la
reserva produce por FK antes de escalarla, lo que evita un deadlock de
upgrade concurrente. Futuras mutaciones Ruta+Pedido no deben invertir este
orden.

---

## 23. Contrato bloqueado — `list_routes_operational`

### Rol de esta RPC

`list_routes_operational` es el modelo de lectura RESUMEN para la pantalla
operativa T1/Administrator de Rutas. No es `route_detail`: no devuelve
`route_lines`, no devuelve `route_events`, no devuelve auditoría extensa ni
proyección Driver. Ver "Límite lista/detalle" más abajo.

### Firma

```
public.list_routes_operational(p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path = ''
```

`stable`, no `volatile`: es lectura pura, sin reserva de idempotencia, sin
`request_id`, sin eventos, sin recomputación de Pedido.

### Autorización

Mismo predicado exacto que `preview_route_allocation`/`create_route`/
`update_route`, sin literales de rol nuevos:

- `auth.uid() IS NULL` → `P0001 route.unauthenticated`.
- `NOT is_active_user() OR current_user_role() NOT IN ('administrator',
  't1_programmer')` → `P0001 route.forbidden`.

Driver y Buyer no tienen acceso por esta RPC; sus proyecciones (sección 16)
permanecen separadas y futuras.

### Payload raíz

`p_payload` debe ser un objeto JSON; `null` o no-objeto →
`route.invalid_payload`. Claves raíz reconocidas (todas opcionales):
`route_date_from`, `route_date_to`, `statuses`, `purchase_order_id`,
`limit`, `offset`. Claves desconocidas se ignoran silenciosamente — mismo
comportamiento permisivo que `create_route`/`update_route`/
`preview_route_allocation`, ninguna de las cuales rechaza claves adicionales
en el payload raíz; esta RPC no introduce una convención nueva más estricta.

### Filtros

- `route_date_from` / `route_date_to`: opcionales; `omitido`/`null` acepta
  todo; de lo contrario string `YYYY-MM-DD` válido, si no
  `route.invalid_payload`. Si ambos no-null y `from > to` →
  `route.invalid_payload`. Semántica: `route_date >= route_date_from` y
  `route_date <= route_date_to`, sobre `routes.route_date` (no
  `created_at`).
- `statuses`: opcional; `omitido`/`null` no filtra — el resultado incluye
  `cancelled`/`annulled`; el historial operativo nunca desaparece
  implícitamente. De lo contrario, array JSON no vacío de strings, cada uno
  perteneciente al dominio exacto de `routes.status` (`scheduled`,
  `moving`, `at_farm`, `loading`, `completed`, `cancelled`, `annulled`);
  cualquier desviación → `route.invalid_payload`.
- `purchase_order_id`: opcional; `omitido`/`null` no filtra; de lo
  contrario UUID string válido, si no `route.invalid_payload`. Es un
  filtro, no una búsqueda: sin coincidencias devuelve `items=[]`, nunca
  `route.not_found`.

No hay búsqueda de texto libre ni filtros por chofer/unidad/tráiler/
proveedor/granja/carrier en v1; ningún requerimiento del cliente los exige
todavía.

### Paginación

`limit`: opcional, default `50`, entero `1..200`. `offset`: opcional,
default `0`, entero `>=0`. `null` explícito en cualquiera de los dos se
trata igual que omitido (usa el default), consistente con el resto de
filtros opcionales. Boolean/decimal/string/negativo/`limit=0`/`limit>200`
→ `route.invalid_payload`. Paginación por `offset`, sin cursor en v1.

Implementación: se leen `limit + 1` filas de la página solicitada;
`returned` es como máximo `limit`; `has_more=true` si y solo si existe esa
fila adicional. No se ejecuta `COUNT(*)` sobre el total de coincidencias;
`pagination` no incluye `total_count`.

### Orden

Exacto y no negociable:

```
route_date DESC, departure_order ASC, created_at DESC, id DESC
```

Los primeros dos provienen de B10/B14; `created_at DESC, id DESC` son
desempates deterministas finales. `UNIQUE(route_date, departure_order)` ya
hace estos dos últimos redundantes en el estado físico actual, pero se
mantienen explícitos para un comportamiento de API determinista
independiente de esa restricción.

### Proyección resumen (un ítem por Ruta)

Cada ítem contiene exactamente estos campos, todos derivados sin cambio de
esquema:

`id`, `code`, `status`, `version`, `route_date`, `departure_order`,
`origin` (columna propia, no snapshot), `destination` (=
`destination_snapshot`), `purchase_order_id`, `purchase_order_code` (=
`purchase_order_code_snapshot`), `supplier_id`, `supplier_code`/
`supplier_name` (snapshots), `farm_id`, `farm_code`/`farm_name`/
`farm_zone` (snapshots), `carrier_id`, `carrier_code`/`carrier_name`
(snapshots), `driver_id`, `driver_code`/`driver_name` (snapshots,
nullable), `fleet_unit_id`, `fleet_unit_plate` (snapshot, nullable),
`trailer_id`, `trailer_plate`/`trailer_capacity_crates` (snapshots,
nullable), `assigned_crates_total`, `capacity_exceeded`, `created_at`,
`updated_at`.

Todos los valores de exhibición (código/nombre de proveedor, granja,
carrier, chofer, unidad, tráiler, destino, código de Pedido) provienen de
los snapshots ya persistidos en `routes` — nunca de un join a la tabla
maestra actual. Los IDs provienen de las columnas FK propias de `routes`.
No se devuelve `route_lines[]` ni `route_events[]`.

`assigned_crates_total = coalesce(sum(route_lines.assigned_crates), 0)`
para la Ruta, calculado por Ruta (nunca multiplica filas del resultado).

### Semántica de capacidad

`capacity_exceeded`:
- `trailer_capacity_crates IS NULL` → `null` (no hay valor de capacidad
  contra el cual evaluar; mismo principio que B5: `NULL` no bloquea nada).
- de lo contrario → `assigned_crates_total > trailer_capacity_crates`
  (boolean).

No se invoca `route_capacity_evaluation` (esa función responde "¿qué
pasaría si esta propuesta se persistiera?"; esta lista representa estado
actual durable, no una propuesta).

### Warnings

`warnings` es siempre `[]`. No se recalculan `route.overallocation` ni
`route.trailer_capacity_exceeded` — son warnings de mutación propuesta, no
entidades durables. El indicador durable de capacidad es el campo
`capacity_exceeded` descrito arriba, no un objeto de warning.

### Límite financiero

No se exponen `price_per_kg`, totales comerciales ni ningún campo
financiero de línea: la lista es resumen, excluye líneas, y
`route_detail` será dueño del detalle financiero. Ningún requerimiento
T1/Admin vigente exige un resumen financiero a nivel de Ruta en esta
lista.

### Límite lista/detalle

`list_routes_operational`: un ítem resumen por Ruta, campos según arriba.
`route_detail` (futura, fuera de alcance aquí): Ruta completa,
`route_lines` con sus snapshots por línea, historial de `route_events`/
auditoría, y cualquier detalle de ciclo de vida más rico necesario para
edición/inspección. Sin ambigüedad de solapamiento entre ambas.

### Resultado vacío

Sin coincidencias es éxito, no error:

```json
{
  "status": "ok",
  "data": {
    "items": [],
    "pagination": { "limit": 50, "offset": 0, "returned": 0, "has_more": false }
  },
  "warnings": []
}
```

### Ejemplo contractual

```json
{
  "status": "ok",
  "data": {
    "items": [
      {
        "id": "11111111-1111-1111-1111-111111111111",
        "code": "RT-000123",
        "status": "scheduled",
        "version": 2,
        "route_date": "2026-08-15",
        "departure_order": 1,
        "origin": "Planta Norte",
        "destination": "Camal Central",
        "purchase_order_id": "22222222-2222-2222-2222-222222222222",
        "purchase_order_code": "PED-000456",
        "supplier_id": "33333333-3333-3333-3333-333333333333",
        "supplier_code": "SUP-001",
        "supplier_name": "Proveedor Ejemplo",
        "farm_id": "44444444-4444-4444-4444-444444444444",
        "farm_code": "FARM-001",
        "farm_name": "Granja Ejemplo",
        "farm_zone": "Zona Norte",
        "carrier_id": "55555555-5555-5555-5555-555555555555",
        "carrier_code": "TR-001",
        "carrier_name": "Transportista Ejemplo",
        "driver_id": null,
        "driver_code": null,
        "driver_name": null,
        "fleet_unit_id": null,
        "fleet_unit_plate": null,
        "trailer_id": "66666666-6666-6666-6666-666666666666",
        "trailer_plate": "ABC-123",
        "trailer_capacity_crates": 500,
        "assigned_crates_total": 320,
        "capacity_exceeded": false,
        "created_at": "2026-08-12T15:00:00+00:00",
        "updated_at": "2026-08-12T15:00:00+00:00"
      }
    ],
    "pagination": { "limit": 50, "offset": 0, "returned": 1, "has_more": false }
  },
  "warnings": []
}
```

### Errores

Únicamente: `route.invalid_payload`, `route.unauthenticated`,
`route.forbidden`, todos vía `SQLSTATE P0001`, sin `DETAIL`/`HINT`. Nunca
`route.not_found` por resultado vacío. Ningún código de mutación/
idempotencia/versión/transición aplica: la lectura no tiene efectos
secundarios.

### Garantía de solo lectura

Cero `INSERT`/`UPDATE`/`DELETE`/`MERGE` sobre tablas de negocio. Cero
llamadas a `route_reserve_operation_request`,
`route_complete_operation_request`, `route_release_operation_request`,
`insert_route_event` o `recompute_purchase_order_operational_status`. Cero
`FOR UPDATE`/`FOR NO KEY UPDATE`/`FOR SHARE`/`FOR KEY SHARE`. Semántica de
snapshot `SELECT` estándar únicamente.

### Seguridad / ACL

`SECURITY DEFINER`, `SET search_path = ''`, todas las referencias
persistentes calificadas por esquema. Owner `postgres`. `REVOKE EXECUTE`
de `public, anon, service_role`; `GRANT EXECUTE` únicamente a
`authenticated`. Misma arquitectura que `preview_route_allocation`.

---

## 24. Contrato bloqueado — `route_detail`

### Rol de esta RPC

`route_detail` es el modelo de lectura de UNA Ruta completa para
Administrator/T1. Complementa a `list_routes_operational` (colección
resumen): `route_detail` es el detalle íntegro de una sola Ruta —
cabecera completa, todas sus `route_lines` y todo su historial de
`route_events`. Sus responsabilidades principales en el frontend son:
inspeccionar una Ruta, precargar el formulario de `update_route`, y
mostrar snapshots históricos y el historial de eventos/auditoría. No es
proyección Driver ni proyección Buyer.

### Firma

```
public.route_detail(p_payload jsonb) returns jsonb
language plpgsql stable security definer set search_path = ''
```

`stable`, sin efectos secundarios, igual que `list_routes_operational`.

### Autorización

Mismo predicado exacto que el resto de RPCs de Rutas:

- `auth.uid() IS NULL` → `P0001 route.unauthenticated`.
- `NOT is_active_user() OR current_user_role() NOT IN ('administrator',
  't1_programmer')` → `P0001 route.forbidden`.

Driver y Buyer no tienen acceso por esta RPC; sus proyecciones futuras
permanecen separadas.

### Payload raíz / `route_id`

`p_payload` debe ser un objeto JSON; `null` o no-objeto →
`route.invalid_payload`. Clave requerida: `route_id` (string UUID
válido); ausente/`null`/tipo incorrecto/UUID malformado →
`route.invalid_payload`. Claves raíz desconocidas se ignoran
silenciosamente — mismo comportamiento permisivo que el resto de RPCs de
Rutas.

### Resultado no encontrado

Un `route_id` sintácticamente válido que no identifica ninguna Ruta
existente → `P0001 route.not_found`, igual que la convención ya
establecida por el lookup inicial de `update_route`. No hay objeto de
éxito vacío para una Ruta inexistente.

### Envelope de respuesta

```json
{
  "status": "ok",
  "data": { "route": { "...": "...", "lines": [], "events": [] } },
  "warnings": []
}
```

`lines` y `events` viven dentro de `data.route`, no como hermanos de
`data`.

### Cabecera — proyección exacta

`id`, `code`, `status`, `version`, `purchase_order_id`,
`purchase_order_code` (= `purchase_order_code_snapshot`),
`source_commercial_version`, `route_date`, `departure_order`, `origin`
(columna propia), `destination` (= `destination_snapshot`),
`supplier_id`, `supplier_code`/`supplier_name` (snapshots), `farm_id`,
`farm_code`/`farm_name`/`farm_zone` (snapshots), `carrier_id`,
`carrier_code`/`carrier_name` (snapshots), `default_price_category`,
`estimated_to_farm_minutes`, `estimated_to_destination_minutes`,
`distance_km`, `driver_id`, `driver_code`/`driver_name` (snapshots,
nullable), `fleet_unit_id`, `fleet_unit_code`/`fleet_unit_plate`
(snapshots, nullable), `trailer_id`,
`trailer_code`/`trailer_plate`/`trailer_capacity_crates` (snapshots,
nullable), `assigned_crates_total`, `capacity_exceeded`, `observations`,
`departed_origin_at`/`started_by`, `arrived_farm_at`/`arrived_farm_by`,
`loading_started_at`/`loading_started_by`, `loading_completed_at`,
`departed_farm_at`/`departed_farm_by`, `arrived_destination_at`,
`completed_at`/`completed_by`,
`cancelled_at`/`cancelled_by`/`cancel_reason`,
`annulled_at`/`annulled_by`/`annul_reason`, `created_at`, `updated_at`,
más `lines` y `events`. Todos los valores de exhibición provienen de los
snapshots ya persistidos en `routes` — nunca de un join a la tabla
maestra actual. Los IDs provienen de las columnas FK propias de
`routes`.

### `lines` — colección y proyección

`route.lines` contiene cada `route_lines` actual de la Ruta exactamente
una vez, sin paginación. Una Ruta durablemente sin líneas devuelve
`lines: []` — invariante confirmada: `update_route` (a diferencia de
`create_route`) no rechaza un array `lines` vacío, por lo que un
reemplazo completo con `lines: []` es un estado durable legítimo.

Cada línea: `id`, `purchase_order_item_id`, `product_id`, `product_code`
(= `product_code_snapshot`), `product_name` (= `product_name_snapshot`),
`ordered_crates` (= `ordered_crates_snapshot`), `assigned_crates`,
`actual_crates`, `birds_per_crate` (= `birds_per_crate_snapshot`),
`minimum_weight_kg` (= `minimum_weight_kg_snapshot`),
`maximum_weight_kg` (= `maximum_weight_kg_snapshot`),
`planned_average_weight_kg`, `actual_average_weight_kg`, `price_per_kg`
(= `price_per_kg_snapshot`), `price_category`, `observations`,
`display_order`, `created_at`, `updated_at`. Nunca se exponen los
nombres crudos `*_snapshot` en el JSON de la API.

Orden: `display_order ASC, id ASC`.

### Límite financiero

Para esta RPC de detalle Administrator/T1 se incluyen `price_category` y
`price_per_kg` por línea — la proyección T1/Admin completa (sección 16)
lo permite, y `update_route` los requiere para precargar el formulario
de edición. No se agregan totales/montos comerciales agregados
(`subtotal`, `total_cost`, etc.). Driver no tiene acceso a esta RPC, por
lo que B16 permanece intacto.

### `events` — colección y proyección

`route.events` contiene todo `route_events` existente de la Ruta, sin
paginación en v1. Invariante confirmada: una Ruta durablemente sin
eventos NO es alcanzable a través de las APIs actuales, porque
`create_route` inserta el evento `created` atómicamente junto con la
Ruta; aun así la implementación mapea defensivamente cero filas a `[]`
sin imponer un nuevo invariante ni lanzar error.

Cada evento: `id`, `event_type`, `from_status`, `to_status`,
`actor_profile_id`, `occurred_at`, `route_version`, `payload` (el JSONB
almacenado, sin reinterpretar ni aplanar), `created_at`. Sin join a
`profiles` para nombres de actor.

Orden: el ya bloqueado contractualmente `occurred_at DESC, id DESC`
(sección 18) — evento más reciente primero.

### Capacidad

Misma semántica durable que `list_routes_operational`:
`assigned_crates_total = coalesce(sum(route_lines.assigned_crates), 0)`.
`capacity_exceeded`: `null` si `trailer_capacity_crates` es `null`; si
no, `assigned_crates_total > trailer_capacity_crates`. Sin llamada a
`route_capacity_evaluation`; sin recomputación de propuesta.

### Warnings

`warnings` es siempre `[]` en una lectura exitosa. No se recalculan
`route.overallocation` ni `route.trailer_capacity_exceeded` — son
semántica de propuesta de mutación, no de este detalle durable.

### Visibilidad por estado

`route_detail` devuelve la Ruta sin importar su estado de ciclo de vida
actual (`scheduled`, `moving`, `at_farm`, `loading`, `completed`,
`cancelled`, `annulled`). Sin filtro oculto de solo-activas; Rutas
históricas canceladas/anuladas permanecen inspeccionables.

### Errores

Únicamente: `route.invalid_payload`, `route.unauthenticated`,
`route.forbidden`, `route.not_found`, todos vía `SQLSTATE P0001`, sin
`DETAIL`/`HINT`. Ningún código de mutación/idempotencia/versión/
transición aplica.

### Garantía de solo lectura

Cero `INSERT`/`UPDATE`/`DELETE`/`MERGE`. Cero llamadas a
`route_reserve_operation_request`, `route_complete_operation_request`,
`route_release_operation_request`, `insert_route_event` o
`recompute_purchase_order_operational_status`. Cero `FOR UPDATE`/`FOR NO
KEY UPDATE`/`FOR SHARE`/`FOR KEY SHARE`. Sin `request_id`, sin mecanismo
de idempotencia.

### Límite lista/detalle

`list_routes_operational`: colección resumen, un ítem por Ruta, campos
mínimos operativos. `route_detail`: una sola Ruta completa —cabecera
íntegra, todas las líneas con sus snapshots, e historial completo de
eventos— para inspección y precarga de edición. Sin ambigüedad de
solapamiento entre ambas.

### Precarga de `update_route`

`route_detail` provee todo el estado durable necesario para construir un
payload válido de `update_route` sin otra lectura: `route.id` →
`route_id`; `route.version` → `expected_route_version`; `route_date`,
`departure_order`, `estimated_to_farm_minutes`,
`estimated_to_destination_minutes`, `distance_km`,
`default_price_category`, `driver_id`, `fleet_unit_id`, `trailer_id`,
`observations` se mapean directamente; cada línea aporta
`purchase_order_item_id`, `assigned_crates`, `planned_average_weight_kg`,
`price_category`, `observations`, `display_order`. `route_detail` nunca
genera `request_id`; el frontend lo genera.

### Seguridad / ACL

`SECURITY DEFINER`, `SET search_path = ''`, todas las referencias
persistentes calificadas por esquema. Owner `postgres`. `REVOKE EXECUTE`
de `public, anon, service_role`; `GRANT EXECUTE` únicamente a
`authenticated`. Misma arquitectura que `list_routes_operational`.

---

## 25. Composición del vehículo y capacidad efectiva (FLEET-CAPACITY-V2)

Esta sección es aditiva: no reemplaza ni reinterpreta la sección 11
(`preview_route_allocation` original) ni las secciones 23–24
(`list_routes_operational`/`route_detail`). Los schemas de warning
`route.overallocation` y `route.trailer_capacity_exceeded` descritos ahí
siguen existiendo tal cual para el caso `trailer_id` sin `fleet_unit_id`.
Lo que sigue es la regla FINAL de capacidad de vehículo, vigente desde este
checkpoint, y las tres RPC mutantes/lectoras la aplican de forma idéntica.

### Tres tipos conceptuales de vehículo

- **Camión** (`fleet_units.vehicle_type = 'truck'`): tiene capacidad propia
  (`capacity_crates`, `max_payload_kg`), puede operar con o sin Carreta.
- **Tracto** (`fleet_units.vehicle_type = 'tractor'`): motorizado pero SIN
  capacidad de carga propia — nunca la tiene, aunque existan datos legacy con
  valores. Requiere una Carreta para transportar cualquier carga.
- **Carreta** (`public.trailers`, entidad existente, sin cambios de
  identidad): capacidad propia (`capacity_crates`, y desde este checkpoint
  también `max_payload_kg`). Nunca se modela como
  `fleet_units.vehicle_type = 'trailer'` — es y sigue siendo una tabla
  separada.

### Schema

`public.fleet_units.vehicle_type text not null check (in ('truck','tractor'))`,
sin default tras el backfill inicial. Constraint
`fleet_units_tractor_has_no_own_capacity_check`: si `vehicle_type = 'tractor'`,
`capacity_crates` y `max_payload_kg` deben ser `null`. Para `'truck'` ambos
campos permanecen independientemente nullable (compatibilidad con unidades
legacy nunca registradas con capacidad; la fórmula de capacidad efectiva ya
trata una capacidad propia ausente como cero mediante `coalesce(...,0)`, así
que no se exige `NOT NULL` a nivel de base de datos — el formulario de
Unidades sí la exige para `truck` a nivel de UI).

`public.trailers.max_payload_kg numeric(10,2)`, nullable, con check de
positivo cuando no es `null`.

`public.routes` gana columnas de snapshot nuevas (todas nullable, congeladas
en `create_route`/`update_route`, nunca recalculadas por lecturas):
`fleet_unit_type_snapshot`, `fleet_unit_capacity_crates_snapshot`,
`fleet_unit_max_payload_kg_snapshot`, `trailer_max_payload_kg_snapshot`
(nueva), `effective_capacity_crates_snapshot`,
`effective_max_payload_kg_snapshot`, `planned_load_weight_kg_snapshot`. La
columna `trailer_capacity_crates_snapshot` ya existente (sección 4) se
reutiliza sin duplicarse.

### Fórmula de capacidad efectiva

Centralizada en un único helper interno (no expuesto a `authenticated`,
mismo patrón de grant que `route_capacity_evaluation`):

```sql
public.route_effective_capacity(
  p_vehicle_type text,
  p_unit_capacity_crates integer,
  p_unit_max_payload_kg numeric,
  p_trailer_capacity_crates integer,
  p_trailer_max_payload_kg numeric
) returns table(effective_capacity_crates integer, effective_max_payload_kg numeric)
```

```text
truck:   effective_crates = unit.capacity_crates + coalesce(trailer.capacity_crates, 0)
         effective_kg     = unit.max_payload_kg + coalesce(trailer.max_payload_kg, 0)
tractor: effective_crates = coalesce(trailer.capacity_crates, 0)
         effective_kg     = coalesce(trailer.max_payload_kg, 0)
```

`preview_route_allocation`, `create_route` y `update_route` llaman
exclusivamente a este helper para capacidad; ninguna reimplementa la fórmula
inline. `route_capacity_evaluation` (sección 11) queda desplegada mas no se
invoca desde estas tres RPC.

### Peso planificado

```text
planned_load_weight_kg = SUM(assigned_crates * birds_per_crate * planned_average_weight_kg) por línea
```

`birds_per_crate` nunca se omite del cálculo. En `preview_route_allocation`
cada línea puede aportar opcionalmente `planned_average_weight_kg` (no
persiste, solo estima el peso antes de que existan líneas reales); en
`create_route`/`update_route` reutiliza el valor de línea ya validado del
payload de mutación existente.

### Validación independiente de dos dimensiones

Jabas y kilogramos se validan por separado; ninguna oculta a la otra. Un
Pedido puede exceder solo jabas, solo peso, ambas o ninguna, y la respuesta
siempre distingue cuál.

### Bloqueo duro: tracto sin carreta

Si `vehicle_type = 'tractor'`, `trailer_id is null` y la propuesta total de
jabas es mayor que cero, la RPC lanza una excepción real —nunca un warning
confirmable, nunca bypasseable con `confirm_overallocation`—:

```text
raise exception using errcode = 'P0001', message = 'route.tractor_requires_trailer';
```

Enforced idénticamente en `preview_route_allocation`, `create_route` y
`update_route`.

### Warnings nuevos

```json
{
  "code": "route.crate_capacity_exceeded",
  "fleet_unit_id": "<uuid>",
  "trailer_id": "<uuid|null>",
  "vehicle_type": "truck|tractor",
  "capacity_crates": 0,
  "proposed_total_crates": 0,
  "excess_crates": 0
}
```

```json
{
  "code": "route.weight_capacity_exceeded",
  "fleet_unit_id": "<uuid>",
  "trailer_id": "<uuid|null>",
  "vehicle_type": "truck|tractor",
  "capacity_kg": 0,
  "planned_load_weight_kg": 0,
  "excess_kg": 0
}
```

Ambos solo se emiten cuando la propuesta incluye `fleet_unit_id` (capacidad
evaluada). Exceder cualquiera de las dos dimensiones ahora pasa `status` a
`requires_confirmation` y exige `confirm_overallocation = true` para mutar —
mismo mecanismo que ya gatillaba `route.overallocation` a nivel de línea. Esto
es un cambio de comportamiento real: antes exceder la capacidad (solo de
tráiler) nunca bloqueaba ni pedía confirmación explícita.

`preview_route_allocation` responde con `data.capacity` (jabas, forma sin
cambios) y un nuevo hermano `data.weight_capacity`:

```json
{
  "evaluated": false,
  "capacity_kg": null,
  "proposed_total_kg": 0,
  "exceeded": false
}
```

más `data.fleet_unit_id`, `data.vehicle_type`, `data.planned_load_weight_kg`.

### `capacity_exceeded` (retrocompatibilidad)

`list_routes_operational`/`route_detail` mantienen `capacity_exceeded` con su
significado histórico ampliado, no removido:
`capacity_exceeded = capacity_crates_exceeded OR capacity_weight_exceeded`
(o `null` si ninguna dimensión fue evaluable). Se añaden explícitamente
`capacity_crates_exceeded` y `capacity_weight_exceeded` como campos nuevos e
independientes para que el frontend nunca tenga que inferir la dimensión.

### Campos nuevos por RPC

`list_routes_operational` y `route_detail` agregan, ambos leídos desde los
snapshots congelados de la Ruta (nunca recalculados desde el catálogo
actual): `fleet_unit_type`, `fleet_unit_capacity_crates`,
`fleet_unit_max_payload_kg`, `trailer_max_payload_kg`,
`effective_capacity_crates`, `effective_max_payload_kg`,
`planned_load_weight_kg`, `capacity_crates_exceeded`,
`capacity_weight_exceeded`, más el ya existente `capacity_exceeded`
ampliado.

`driver_route_detail` (Mi Carga, Chofer) agrega únicamente
`effective_capacity_crates`, `effective_max_payload_kg`,
`planned_load_weight_kg` — deliberadamente sin `vehicle_type`, sin desglose
unidad/tráiler, sin campos financieros; sigue siendo la vista mínima
operativa del Chofer.

### Elegibilidad de Chofer (regla invertida)

Esta sección invierte explícitamente la regla previa de exigir Trailer de
forma global: un **Camión** puede operar con o sin Carreta (Carreta opcional,
debe estar activa si está presente); un **Tracto** exige Carreta activa de
forma obligatoria — sin capacidad propia, nunca es elegible sin ella. No se
vuelve a exigir Trailer de forma global.

### Backfill

`LEGACY_FLEET_UNIT_TYPE_BACKFILL`: todas las `fleet_units` existentes se
backfillearon a `vehicle_type = 'truck'` (preserva el comportamiento previo
del sistema, donde toda unidad tenía capacidad propia potencial). No se
infiere tracto/camión desde nombre o placa.

`HISTORICAL_CAPACITY_BACKFILL`: las columnas de snapshot nuevas de Rutas
existentes se poblaron desde el catálogo ACTUAL (no es una reconstrucción de
historia real) — documentado explícitamente como no autoritativo; sirve solo
para que listas/detalle no muestren `null` en Rutas creadas antes de este
checkpoint. `planned_load_weight_kg_snapshot` es la única columna
backfilleada que sí es una reconstrucción histórica real, calculada desde
`route_lines` ya persistidas de cada Ruta
(`SUM(assigned_crates * birds_per_crate_snapshot * planned_average_weight_kg)`).

### Migraciones

`20260813221907_fleet_vehicle_capacity_schema.sql` (schema: columnas,
constraints, backfill) y `20260813222156_route_effective_capacity_rpcs.sql`
(helper `route_effective_capacity` + `CREATE OR REPLACE` de
`preview_route_allocation`, `create_route`, `update_route`,
`list_routes_operational`, `route_detail`, `driver_route_detail`). Ninguna
migración previamente desplegada fue editada.

---

## 26. Edición de Ruta activa y notificaciones al Chofer (T1-ACTIVE-ROUTE-EDIT + DRIVER-NOTIFICATIONS)

Sección aditiva. No reemplaza el contrato de `update_route` descrito en las
secciones 7, 11, 20 y 22-25; documenta la regla FINAL de qué estados son
editables y añade la infraestructura de notificaciones.

### Estados editables

```text
editable = status NOT IN ('completed', 'cancelled', 'annulled')
```

`administrator` y `t1_programmer` pueden ejecutar `update_route` mientras la
Ruta esté en `scheduled`, `moving`, `at_farm` o `loading` — ambas fases de
`moving` (antes y después de `departed_farm_at`) incluidas. No existe un
nuevo status; la máquina de estados de la sección 7 no cambia.

Un intento de editar una Ruta terminal reutiliza los códigos de dominio ya
existentes en vez de introducir nuevos: `route.already_completed`,
`route.already_cancelled`, `route.already_annulled`.

### Hitos e historial: inmutables siempre

`update_route` nunca ha escrito `departed_origin_at`, `started_by`,
`arrived_farm_at`, `arrived_farm_by`, `loading_started_at`,
`loading_started_by`, `loading_completed_at`, `departed_farm_at`,
`departed_farm_by`, `arrived_destination_at`, `completed_at`,
`completed_by` — su `UPDATE ... SET` nunca menciona esas columnas, con o sin
esta ampliación. `tg_routes_audit_invariants()` amplía únicamente su guardia
de inmutabilidad: de `old.status <> 'scheduled'` a
`old.status in ('completed','cancelled','annulled')`; sigue preservando
`id`, `code`, `purchase_order_id`, snapshots fuente, `created_at`,
`created_by` exactamente igual que antes.

### `route_lines`: planificado vs. real

`tg_route_lines_integrity_audit()` distingue explícitamente dos familias de
columnas en una Ruta no terminal (`scheduled`/`moving`/`at_farm`/`loading`):

- **Planificación** (`assigned_crates`, `planned_average_weight_kg`,
  `price_category`, `display_order`): editable por `update_route` en
  cualquiera de los cuatro estados no terminales.
- **Real** (`actual_crates`, `actual_average_weight_kg`): sólo puede cambiar
  mientras `status = 'loading'` — el único momento en que
  `finish_loading_and_depart` los escribe. `update_route` jamás acepta ni
  envía estos dos campos en su payload; en cualquier otro estado no terminal
  el trigger los congela igual que antes.

En estado terminal, la línea completa permanece inmutable, sin cambios.

Quitar físicamente una línea que ya tiene `actual_crates > 0` o
`actual_average_weight_kg is not null` está prohibido:
`route.actual_line_immutable`. La verificación vive dentro de
`update_route`, justo antes de su único `DELETE` sobre `route_lines` — ningún
otro punto del schema borra filas de esa tabla.

### `route_date` en una Ruta ya iniciada

Para `scheduled` se mantiene la regla exacta de las secciones 11/22:
`route_date >= purchase_orders.dispatch_date` y `route_date >= hoy Lima`. Para
una Ruta que ya inició (`moving`/`at_farm`/`loading`) se retira únicamente la
comparación contra "hoy": una fecha pasada es válida siempre que
`route_date >= purchase_orders.dispatch_date`.

### Elegibilidad de catálogo sólo si el recurso cambia

`update_route` sólo revalida `status = 'active'` de Chofer/Unidad/Carreta
cuando el `driver_id`/`fleet_unit_id`/`trailer_id` propuesto es distinto del
que la Ruta ya tenía (`v_x_id IS DISTINCT FROM v_route.x_id`). Mantener el
recurso actual nunca falla por `route.catalog_inactive` sólo porque ese
catálogo fue suspendido después de crear la Ruta; el recurso siempre se
recarga (para reconstruir snapshots) pero su elegibilidad no se re-exige
salvo que efectivamente cambie.

### Reasignación en Ruta activa y conflicto de recurso

El negocio permite reasignar Chofer/Unidad/Carreta de una Ruta activa (avería,
cambio de turno, etc.). Cuando `v_route.status in ('moving','at_farm',
'loading')`, `update_route` llama a
`route_active_resource_conflict(driver_id, fleet_unit_id, trailer_id,
route_id)` (helper ya existente, sección 14 histórica de creación) con los
valores FINALES propuestos, excluyendo la propia Ruta editada. Se ejecuta
siempre en esos tres estados, cambie o no el recurso — como la propia Ruta se
excluye, mantener sus recursos actuales nunca se autoconflictúa.

### Versionado

Sin cambios de contrato: `expected_route_version` sigue siendo obligatorio y
`route.version_conflict` se lanza igual que siempre si la Ruta avanzó
(incluyendo por un hito ejecutado por el Chofer) desde que se leyó.

### Auditoría de cambios (`route_events`)

El evento `updated` deja de guardar `payload = {}`. Antes de aplicar el
`UPDATE`, `update_route` diffea cada campo de cabecera contra el row
pre-edición (`v_route`, aún no sobrescrito) y cada línea contra su
`route_lines` actual, produciendo:

```json
{
  "changed_fields": ["route_date", "driver", "assigned_crates"],
  "updated_by_role": "t1_programmer"
}
```

Tokens posibles: `route_date`, `departure_order`, `estimated_to_farm_minutes`,
`estimated_to_destination_minutes`, `distance_km`, `default_price_category`,
`driver`, `fleet_unit`, `trailer`, `observations`, `assigned_crates` (alguna
línea cambió `assigned_crates`/`planned_average_weight_kg`, fue agregada o
removida), `price_category` (el `price_category` efectivo de alguna línea
cambió). `display_order` queda deliberadamente fuera de esta comparación: el
CTE que reordena líneas sobrevivientes para evitar colisiones corre antes del
upsert por línea, así que el valor "actual" que se compararía ya podría
reflejar ese reacomodo intermedio y no el valor real pre-edición. No se
incluyen copias `old`/`new` de los valores; el diseño mínimo (sólo nombres de
campo + rol) se consideró suficiente y evita cualquier riesgo de filtrar
datos financieros en un payload que en el futuro pudiera exponerse.

### `public.notifications` — infraestructura

Tabla mínima y reutilizable (no exclusiva de Rutas, aunque hoy sólo se
alimenta desde `update_route`):

```text
id uuid PK
recipient_profile_id uuid NOT NULL references profiles(id)
type text NOT NULL check in ('route_updated','route_assigned','route_unassigned')
title text NOT NULL
body text NOT NULL
route_id uuid NULL references routes(id) on delete set null
payload jsonb NOT NULL DEFAULT '{}'
read_at timestamptz NULL
created_at timestamptz NOT NULL DEFAULT now()
created_by uuid NULL references profiles(id)
```

Índices: `(recipient_profile_id, created_at desc)` y un índice parcial
`(recipient_profile_id) WHERE read_at IS NULL` para el conteo de no leídas.

**Seguridad**: RLS habilitada. Política de `SELECT`:
`recipient_profile_id = (select auth.uid())` — un usuario nunca lee
notificaciones ajenas. Política de `UPDATE`: misma condición de propiedad,
combinada con un `GRANT UPDATE (read_at)` a nivel de columna — el cliente
sólo puede tocar `read_at` de sus propias filas; `title`/`body`/`type`/
`recipient_profile_id`/`route_id`/`payload`/`created_by` nunca son
editables desde el frontend. No hay política de `INSERT`/`DELETE` para
`authenticated`/`anon`: toda inserción ocurre exclusivamente vía el helper
interno `route_notify_driver(...)` (`SECURITY DEFINER`, no otorgado a
`authenticated`, mismo patrón que `route_effective_capacity`), llamado sólo
desde `update_route`.

**Realtime**: la tabla está agregada a la publicación `supabase_realtime`
(sólo `INSERT`). El frontend se suscribe filtrando por
`recipient_profile_id=eq.<uid>` propio. Realtime es sólo entrega inmediata
mientras el Chofer está conectado; la tabla sigue siendo la fuente de verdad
- una notificación no leída persiste si el Chofer cierra sesión y vuelve.

### Cuándo `update_route` notifica al Chofer

Después de un `update_route` exitoso, dentro de la misma transacción y
después de insertar el `route_event`:

- Si `driver_id` **cambió** respecto al valor previo de la Ruta: el Chofer
  saliente (si tenía uno y `drivers.profile_id IS NOT NULL`) recibe
  `route_unassigned` ("Ruta RT-XXXXXX reasignada" / "...ya no está a tu
  cargo."); el Chofer entrante (si `drivers.profile_id IS NOT NULL`) recibe
  `route_assigned` ("Se te asignó la Ruta RT-XXXXXX" / "...Revisa la
  información antes de continuar."). Nunca se envían ambos tipos al mismo
  destinatario por el mismo evento.
- Si `driver_id` **no cambió** y la edición tuvo al menos un cambio
  operacional real (cualquier `changed_fields` distinto de
  `default_price_category`/`price_category`): el Chofer asignado (si
  `drivers.profile_id IS NOT NULL`) recibe `route_updated` ("Ruta RT-XXXXXX
  actualizada" / "Programación T1 realizó cambios en tu Ruta. Revisa la
  información antes de continuar.").
- Si la edición fue puramente financiera (sólo `default_price_category` y/o
  el `price_category` de alguna línea) o no hubo ningún cambio real: no se
  crea ninguna notificación. El `route_event` administrativo sí se crea
  siempre (ver arriba), preservando el aislamiento financiero del Chofer.

El `payload` de la notificación (`route_id`, `route_code`,
`changed_fields` cuando aplica) nunca incluye `default_price_category` ni
`price_category`, incluso cuando esos campos también cambiaron junto con
otros operacionales en la misma edición - se filtran explícitamente antes de
construir el payload de la notificación, aunque sí queden en el
`route_event` (nunca expuesto al Chofer).

**Idempotencia**: las notificaciones se insertan después de que
`route_reserve_operation_request` ya confirmó que la solicitud no es un
replay (línea 980 histórica: `if v_reservation = 'replay' then return
v_replay`). Un reintento con el mismo `request_id` retorna la respuesta
cacheada sin volver a ejecutar el cuerpo de la función, así que nunca puede
duplicar ni el `route_event` ni la notificación.

### Decisión de alcance: no-op real

`update_route` sigue incrementando `version` de forma incondicional en cada
llamada exitosa (no se implementó detección de no-op para omitir el
incremento de versión, para no ampliar el contrato de concurrencia optimista
más allá de lo que este checkpoint pide) — esto se reportó explícitamente
como una simplificación deliberada. Lo que sí se garantiza como mínimo: si
`changed_fields` no contiene ningún campo operacional real, jamás se crea una
notificación falsa al Chofer, sin importar si la versión se incrementó.

### Frontend

`EditRouteModal` (nuevo componente, no una ampliación de `AssignRouteModal`):
`AssignRouteModal` está construido alrededor de un `OperationalPurchaseOrder`
completo (con `items`, `farmId`, `carrierId`, etc.), mientras que editar una
Ruta ya creada sólo dispone de su `RouteDetail` (forma distinta, con
`lines: RouteDetailLine[]` ya trayendo snapshots de rango de peso y
`actualCrates`/`actualAverageWeightKg` por línea). Forzar ambas formas de
datos dentro de un único componente habría sido más riesgoso que reutilizar
los mismos patrones de UI (formularios, vista previa, desglose de capacidad,
accesibilidad/focus-trap) en un componente hermano. `EditRouteModal` reutiliza
`previewRouteAllocation`/`updateRoute`, los mismos formatters de
`routeUiAdapters.ts`, y muestra jabas/peso reales como sólo-lectura,
diferenciados de los campos planificados editables.

"Editar ruta" aparece en `RouteList` (por fila) y dentro de `RouteDetailModal`
(en el header) para `administrator`/`t1_programmer` únicamente cuando el
`status` de la Ruta es editable; para una Ruta terminal se muestra "Ruta
finalizada — solo lectura." en su lugar. Un banner no bloqueante ("Esta Ruta
ya está en ejecución. Los cambios se notificarán al Chofer.") aparece cuando
`status <> 'scheduled'`.

La campana del header (antes puramente decorativa - un punto azul fijo sin
ningún dato real detrás) ahora está conectada a `public.notifications` vía
`useNotifications`, con badge de no-leídas real, panel desplegable, "marcar
todas como leídas" y suscripción Realtime por perfil. Cada notificación con
`route_id` navega a `/mi-carga?route_id=<uuid>`; `MiCargaPage` lee ese query
param una vez cargada su lista y abre el detalle correspondiente si el `id`
está entre sus Rutas, luego limpia el parámetro.
