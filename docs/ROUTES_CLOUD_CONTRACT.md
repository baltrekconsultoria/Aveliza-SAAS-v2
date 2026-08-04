# Contrato Cloud de Rutas

## Estado y alcance

Este documento fija el contrato funcional y físico del puente Pedido de compra → Traslado T1/Rutas para 7B.1 y 7B.2. No crea ni aplica objetos SQL, RPC, tipos TypeScript o componentes.

La coexistencia con mock permanece: no se importan datos de `localStorage`, no se convierten códigos legacy `RT-*` en UUID y no se habilita UI Cloud por este documento.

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
| Retraso | Proyección temporal SQL; nunca valor de `status`. |

## 2. Cardinalidad y autoridad

```text
purchase_orders       1 ─── N routes
routes                1 ─── N route_lines
purchase_order_items  1 ─── N route_lines
products              1 ─── N route_lines
```

`routes.purchase_order_id` es `NOT NULL`. No hay tabla many-to-many: una Ruta y cada una de sus líneas pertenecen al mismo y único Pedido. Las FKs conservan integridad; los snapshots conservan el hecho histórico.

## 3. Decisiones físicas generales

- Estados se implementan como `text + CHECK`, no enum. Es coherente con los estados `text` ya existentes en `purchase_orders` y evita acoplar un enum nuevo al despliegue de funciones.
- Todas las tablas nuevas se crean en `public`, con RLS habilitado —sin `FORCE ROW LEVEL SECURITY` durante esta primera fundación—, owner `postgres`, grants mínimos explícitos y sin DML directo para `authenticated`.
- Todas las FKs usadas para join/filtro reciben índice explícito.
- Los códigos visibles se generan por secuencia no cíclica y trigger `BEFORE INSERT`; nunca por frontend, `MAX` o `COUNT`.
- Todas las operaciones públicas usan RPC; los helpers internos no reciben `EXECUTE` para `authenticated`.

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
| `trailer_code_snapshot` | `text` | Sí | nulo sii `trailer_id` nulo; longitud 1..64 | Snapshot de carreta. |
| `trailer_plate_snapshot` | `text` | Sí | nulo sii `trailer_id` nulo; longitud 1..40 si no nulo | Snapshot de placa, compatible con trailer sin placa. |
| `scheduled_departure_at` | `timestamptz DEFAULT NULL` | Sí | — | Programación civil convertida a UTC; editable en `scheduled`. |
| `estimated_farm_arrival_at` | `timestamptz DEFAULT NULL` | Sí | — | Estimación de primer tramo; editable en `scheduled`. |
| `estimated_destination_arrival_at` | `timestamptz DEFAULT NULL` | Sí | — | Estimación de segundo tramo; editable en `scheduled`. |
| `distance_km` | `numeric(10,2) DEFAULT NULL` | Sí | check `>= 0` | Estimación manual; sin GPS. |
| `status` | `text DEFAULT 'scheduled'` | No | check en `scheduled,moving,at_farm,loading,completed,cancelled`; índice compuesto operativo `(status, scheduled_departure_at)` | Estado de la única máquina. |
| `price_category` | `smallint DEFAULT NULL` | Sí | check `BETWEEN 1 AND 4` | Categoría opcional; editable hasta iniciar. |
| `version` | `integer DEFAULT 1` | No | check `> 0` | Concurrencia de Ruta; trigger/RPC incrementa exactamente una vez por mutación. |
| `observations` | `text DEFAULT NULL` | Sí | longitud máxima 2000 | Editable solo en `scheduled`. |
| `departed_origin_at` | `timestamptz DEFAULT NULL` | Sí | requerido desde `moving` inicial; no cambia | Salida base. |
| `started_by` | `uuid DEFAULT NULL` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de salida; requerido con `departed_origin_at`. |
| `arrived_farm_at` | `timestamptz DEFAULT NULL` | Sí | requerido desde `at_farm` | Llegada a granja. |
| `arrived_farm_by` | `uuid DEFAULT NULL` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de llegada. |
| `loading_started_at` | `timestamptz DEFAULT NULL` | Sí | requerido desde `loading` | Inicio de carga. |
| `loading_started_by` | `uuid DEFAULT NULL` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de inicio de carga. |
| `loading_completed_at` | `timestamptz DEFAULT NULL` | Sí | requerido desde segundo `moving` | Confirmación de carga. |
| `departed_farm_at` | `timestamptz DEFAULT NULL` | Sí | requerido en segundo `moving` y `completed` | Salida de granja. |
| `departed_farm_by` | `uuid DEFAULT NULL` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de salida de granja. |
| `arrived_destination_at` | `timestamptz DEFAULT NULL` | Sí | requerido solo en `completed` | Llegada al destino. |
| `completed_at` | `timestamptz DEFAULT NULL` | Sí | igual a `arrived_destination_at`; requerido solo en `completed` | Cierre de Ruta. |
| `completed_by` | `uuid DEFAULT NULL` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de cierre. |
| `cancelled_at` | `timestamptz DEFAULT NULL` | Sí | requerido solo en `cancelled` | Auditoría de cancelación. |
| `cancelled_by` | `uuid DEFAULT NULL` | Sí | FK → `profiles.id ON DELETE RESTRICT`; índice | Actor de cancelación. |
| `cancel_reason` | `text DEFAULT NULL` | Sí | trim; longitud 1..500 solo en `cancelled` | Motivo; inmutable tras cancelar. |
| `created_at` | `timestamptz DEFAULT now()` | No | — | Auditoría servidor; inmutable. |
| `created_by` | `uuid DEFAULT NULL` | Sí | FK → `profiles.id ON DELETE SET NULL`; índice | Actor de creación. |
| `updated_at` | `timestamptz DEFAULT now()` | No | — | Trigger de auditoría. |
| `updated_by` | `uuid DEFAULT NULL` | Sí | FK → `profiles.id ON DELETE SET NULL`; índice | Último actor. |

El trigger de invariantes preserva UUID, código, Pedido y snapshots inmutables. La tabla usa una CHECK global —complementada por el helper de transición— con las formas válidas descritas en la sección 6; no basta una comprobación genérica de que el estado sea conocido.

No existe `percentComplete`, GPS ni `load_point` textual independiente.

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
| `actual_crates` | `integer DEFAULT 0` | No | check `>= 0` | Actualizable al cargar; se congela al completar. |
| `birds_per_crate_snapshot` | `numeric(8,3)` | No | check `> 0` | Inmutable. |
| `minimum_weight_kg_snapshot` | `numeric(8,3)` | No | check `>= 0` | Inmutable. |
| `maximum_weight_kg_snapshot` | `numeric(8,3)` | No | check `>= minimum_weight_kg_snapshot` | Inmutable. |
| `planned_average_weight_kg` | `numeric(8,3) DEFAULT NULL` | Sí | check `>= 0` y dentro del rango snapshot cuando no nulo | Editable solo en `scheduled`. |
| `actual_average_weight_kg` | `numeric(8,3) DEFAULT NULL` | Sí | check `>= 0` | Actualizable en carga; se congela al completar. |
| `price_per_kg_snapshot` | `numeric(14,4)` | No | check `>= 0` | Inmutable. |
| `observations` | `text DEFAULT NULL` | Sí | longitud máxima 2000 | Actualizable antes de completar. |
| `display_order` | `integer` | No | check `>= 0`; unique `(route_id, display_order)` | Inmutable. |
| `created_at` | `timestamptz DEFAULT now()` | No | — | Inmutable. |
| `updated_at` | `timestamptz DEFAULT now()` | No | — | Auditoría servidor. |

Además de la PK, existe `unique(route_id, purchase_order_item_id)`. Un helper/trigger interno, antes de insertar o cambiar una línea, verifica que el item pertenece al `purchase_order_id` de la Ruta y que su `product_id` coincide. No acepta snapshots del cliente: los resuelve desde Pedido/Producto.

No se almacena `derived_total_weight_kg`. Las proyecciones/RPC devuelven:

```text
planned_total_weight_kg =
  assigned_crates * birds_per_crate_snapshot * planned_average_weight_kg

actual_total_weight_kg =
  actual_crates * birds_per_crate_snapshot * actual_average_weight_kg
```

Si el promedio correspondiente es nulo, el total respectivo es nulo. Se entrega como `numeric(16,3)`; frontend no lo envía ni una RPC lo actualiza.

## 6. Máquina de estados definitiva

```text
scheduled
  → moving (to_farm)
  → at_farm
  → loading
  → moving (to_destination)
  → completed

scheduled → cancelled
```

`moving` se reutiliza sin una segunda máquina persistida. Las proyecciones derivan fase:

- `to_farm`: `status = 'moving'`, `departed_origin_at IS NOT NULL`, `arrived_farm_at IS NULL`, `loading_started_at IS NULL`, `loading_completed_at IS NULL`, `departed_farm_at IS NULL` y `completed_at IS NULL`.
- `to_destination`: `status = 'moving'`, `arrived_farm_at IS NOT NULL`, `loading_started_at IS NOT NULL`, `loading_completed_at IS NOT NULL`, `departed_farm_at IS NOT NULL`, `arrived_destination_at IS NULL` y `completed_at IS NULL`.

| RPC / acción | Origen → destino | Precondiciones y efectos autoritativos |
|---|---|---|
| `update_route` | `scheduled → scheduled` | Requiere `expected_route_version`; Administrator/T1; bloquea Ruta, verifica versión y conserva la fase. Actualiza solo datos permitidos, incrementa versión una vez. |
| `start_route` | `scheduled → moving(to_farm)` | Requiere `expected_route_version`; Administrator/T1; chofer y unidad activos/compatibles. Fija `departed_origin_at`, `started_by`; incrementa versión. |
| `arrive_at_farm` | `moving(to_farm) → at_farm` | Requiere `expected_route_version`; Administrator/T1, o Driver tras `profile_id`; `departed_farm_at IS NULL`. Fija `arrived_farm_at/by`; incrementa versión. |
| `start_loading` | `at_farm → loading` | Requiere `expected_route_version`; rol operativo. Fija `loading_started_at/by`; incrementa versión. |
| `finish_loading_and_depart` | `loading → moving(to_destination)` | Requiere `expected_route_version`; cantidades reales válidas. Fija `loading_completed_at`, `departed_farm_at/by`; incrementa versión. No completa Ruta ni Pedido. |
| `complete_route` | `moving(to_destination) → completed` | Requiere `expected_route_version` y `departed_farm_at`. Fija `arrived_destination_at`, `completed_at` al mismo instante y `completed_by`; incrementa versión. Significa llegada/finalización en destino. |
| `cancel_route` | `scheduled → cancelled` | Requiere `expected_route_version`; Administrator/T1; motivo válido. Fija `cancelled_at/by/reason`; incrementa versión. |

No hay saltos, retornos ni cancelación tras iniciar. `completed` y `cancelled` son terminales. Una transición repetida con un nuevo request ID falla con `route.invalid_transition`; no sobrescribe timestamps.

### Invariantes de timestamps, actores y versiones

Cada timestamp de transición se valida junto con su actor: `departed_origin_at` con `started_by`, `arrived_farm_at` con `arrived_farm_by`, `loading_started_at` con `loading_started_by`, `departed_farm_at` con `departed_farm_by`, `completed_at` con `completed_by` y `cancelled_at` con `cancelled_by`. En cada par, ambos valores son nulos o ambos no nulos. No existe `loading_completed_by`: `finish_loading_and_depart` registra el mismo actor de salida en `departed_farm_by` y fija tanto `loading_completed_at` como `departed_farm_at`.

Las únicas formas persistidas válidas son:

- `scheduled`: todos los timestamps y actores de viaje, y los tres campos de cancelación, son nulos.
- `moving(to_farm)`: `departed_origin_at` y `started_by` no nulos; llegada, carga, salida de granja, destino, completado y cancelación nulos.
- `at_farm`: salida de origen/inicio y llegada a granja/con su actor no nulos; carga, salida de granja, destino, completado y cancelación nulos.
- `loading`: los pares anteriores más `loading_started_at/loading_started_by` no nulos; final de carga, salida de granja, destino, completado y cancelación nulos.
- `moving(to_destination)`: salida origen, llegada granja, inicio carga, `loading_completed_at`, salida de granja y `departed_farm_by` no nulos; llegada a destino, completado y cancelación nulos.
- `completed`: todos los campos del recorrido anteriores más `arrived_destination_at`, `completed_at` y `completed_by` no nulos; `arrived_destination_at = completed_at`; cancelación nula.
- `cancelled`: todos los timestamps y actores de viaje nulos; `cancelled_at`, `cancelled_by` y `cancel_reason` no nulos, con motivo normalizado no vacío.

Cuando ambos extremos existen, la cronología obligatoria es `departed_origin_at <= arrived_farm_at <= loading_started_at <= loading_completed_at <= departed_farm_at <= arrived_destination_at <= completed_at`. Un check global y el helper de transición rechazan cualquier combinación fuera de estas formas; nunca la corrigen silenciosamente.

Toda mutación sobre una Ruta existente (`update_route`, `cancel_route`, `start_route`, `arrive_at_farm`, `start_loading`, `finish_loading_and_depart`, `complete_route`) recibe `expected_route_version`. Bajo lock de la Ruta compara primero esa versión, luego valida la transición y, si procede, incrementa `route_version` exactamente una vez antes de devolver la proyección. Una versión obsoleta falla `route.version_conflict` sin escribir timestamps ni resultado idempotente.

## 7. Retraso derivado

Retraso se calcula en PostgreSQL, nunca desde `Date` del navegador y nunca se persiste como status.

- En `scheduled`, se compara `scheduled_departure_at` con el reloj actual de `America/Lima`.
- En `moving(to_farm)`, se compara `estimated_farm_arrival_at`.
- En `moving(to_destination)`, se compara `estimated_destination_arrival_at`.
- No aplica a `at_farm`, `loading`, `completed` ni `cancelled`.
- Si la estimación aplicable es nula, el retraso es falso.

Los instantes se guardan como `timestamptz`; la comparación usa `current_timestamp` del servidor. La zona Lima solo determina su presentación y la fecha civil de elegibilidad.

## 8. Estado operacional del Pedido

Una función interna recalcula y persiste `purchase_orders.operational_status` en la misma transacción de cada transición y creación/cancelación de Ruta:

1. Pedido ya `cancelled` conserva `cancelled`.
2. Cero Rutas no canceladas: `unrouted`.
3. Todas las Rutas no canceladas `completed` y la suma de `actual_crates` cubre o supera `purchase_order_items.crates` para cada item: `completed`.
4. Existe alguna Ruta no cancelada fuera de `scheduled`: `partial`.
5. En cualquier otro caso: `scheduled`.

Rutas canceladas no cuentan. `loading` y ambos tramos `moving` dejan el Pedido `partial`; acabar carga no lo completa. Si todas las Rutas llegan a destino pero falta cantidad real, queda `partial`.

## 9. Elegibilidad y edición comercial

Crear Ruta exige, bajo lock:

- `dispatch_date >= (current_timestamp AT TIME ZONE 'America/Lima')::date`;
- Pedido `unrouted`, `scheduled` o `partial`;
- granja, carrier y destino no nulos;
- al menos un item;
- `expectedCommercialVersion` coincidente.

En estados editables del Pedido se permite ajustar jabas, densidad, pesos, precio y añadir líneas para futuras Rutas. `update_purchase_order_commercial_internal` llama, en la misma transacción, a un helper interno que rechaza borrar un item referenciado o cambiar su `product_id`. Los errores son `route.line_referenced_delete_forbidden` y `route.item_product_immutable`. Rutas existentes no se reescriben; nuevas Rutas usan la revisión vigente.

## 10. Asignación y exceso

Por item, bajo lock:

```text
ordered            = purchase_order_items.crates
assigned_elsewhere = suma assigned_crates de Rutas no canceladas,
                     excluyendo la Ruta editada
proposed           = assigned_crates solicitado, en jabas
remaining          = ordered - assigned_elsewhere
excess             = max(proposed - remaining, 0)
actual             = suma actual_crates de Rutas no canceladas
```

Completadas cuentan; canceladas no. `remaining` puede ser negativo. Cantidad real no sustituye cantidad programada al decidir nuevas asignaciones.

### Exceso como resultado normal

`preview_route_allocation` no escribe ni usa `request_id`:

```json
{ "outcome": "ready" | "requires_confirmation", "lines": [], "warnings": [] }
```

`create_route` y `update_route` siempre recalculan bajo lock. Con exceso y `confirm_overallocation = false`, devuelven sin escritura:

```json
{ "outcome": "requires_confirmation", "preview": {}, "warnings": [{ "code": "route.overallocation" }] }
```

Con confirmación devuelven `outcome: "created" | "updated"`, la Ruta y el mismo warning. `route.overallocation` es exclusivamente warning/result code, nunca excepción SQL. Confirmar exceso no permite saltar versión, elegibilidad, permisos, catálogos, líneas o transiciones.

## 11. Idempotencia persistente

7B.1 crea `public.route_operation_requests`:

| Columna | Tipo / contrato |
|---|---|
| `request_id` | `uuid PRIMARY KEY`; UUID generado una vez por el cliente por intención de usuario. |
| `actor_profile_id` | `uuid NOT NULL REFERENCES profiles(id) ON DELETE RESTRICT`; índice. |
| `operation` | `text NOT NULL`, check: create, update, cancel, start, arrive_at_farm, start_loading, finish_loading_and_depart, complete; índice con actor. |
| `purchase_order_id` | `uuid NULL REFERENCES purchase_orders(id) ON DELETE RESTRICT`; índice. |
| `route_id` | `uuid NULL REFERENCES routes(id) ON DELETE RESTRICT`; índice. |
| `payload_hash` | `text NOT NULL`, check SHA-256 hexadecimal de 64 caracteres. |
| `status` | `text NOT NULL DEFAULT 'pending'`; check `IN ('pending','completed')`. |
| `result_payload` | `jsonb NULL`; nulo si `pending`, no nulo si `completed`. |
| `created_at` | `timestamptz NOT NULL DEFAULT current_timestamp`. |
| `updated_at` | `timestamptz NOT NULL DEFAULT current_timestamp`. |
| `completed_at` | `timestamptz NULL`; nulo si `pending`, no nulo si `completed`. |
| `expires_at` | `timestamptz NOT NULL DEFAULT (current_timestamp + interval '30 days')`; índice; debe ser mayor que `created_at`. |

La PK global de `request_id` es deliberada. Checks adicionales obligan: `pending` implica `result_payload` y `completed_at` nulos; `completed` implica ambos no nulos. Existen índices de `actor_profile_id`, `operation`, y parciales no nulos de `purchase_order_id` y `route_id`.

### Payload canónico y hash

El hash no se calcula sobre HTTP/RPC crudo. El servidor construye un `jsonb` canónico con nombres físicos `snake_case`, null explícito cuando sea semántico, UUID convertidos a su texto PostgreSQL, observaciones con `btrim` y cadena vacía convertida a null, y numéricos convertidos a la escala contractual. Excluye `request_id`, `actor_profile_id`, timestamps servidor, códigos, snapshots, pesos totales, warnings, respuestas y versiones resultantes.

Las propiedades JSON no dependen de su orden de transporte. Antes de serializar, el objeto se convierte a `jsonb`; se usa su texto estable UTF-8 y se calcula:

```text
payload_hash = encode(
  extensions.digest(
    pg_catalog.convert_to(canonical_payload::text, 'UTF8'),
    'sha256'
  ),
  'hex'
)
```

El contrato usa exclusivamente `extensions.digest`; no existe fallback a `public.digest` ni una llamada no calificada. Antes de crear cualquier función dependiente, 7B.1 garantiza esta precondición conceptual:

```sql
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
```

Después verifica que `pgcrypto` existe en el namespace `extensions` y que `extensions.digest(bytea, text)` es resoluble. Si `pgcrypto` ya existe en otro esquema, la migración se detiene con un error claro de precondición: no mueve la extensión automáticamente, no crea funciones inválidas y no usa otro `digest`. Con ello, `canonical_payload` es `jsonb`, `convert_to` entrega `bytea`, el algoritmo es `sha256`, el resultado es hexadecimal lowercase de 64 caracteres y el check es `payload_hash ~ '^[0-9a-f]{64}$'`.

| Operación | Campos exactos del payload canónico |
|---|---|
| `create_route` | `purchase_order_id`, `expected_commercial_version`, `origin`, `scheduled_departure_at`, `estimated_farm_arrival_at`, `estimated_destination_arrival_at`, `distance_km`, `price_category`, `driver_id`, `fleet_unit_id`, `trailer_id`, `observations`, `confirm_overallocation`, `lines`. |
| `update_route` | `route_id`, `expected_route_version`, `scheduled_departure_at`, `estimated_farm_arrival_at`, `estimated_destination_arrival_at`, `distance_km`, `price_category`, `driver_id`, `fleet_unit_id`, `trailer_id`, `observations`, `confirm_overallocation` y `lines` editables. |
| `cancel_route` | `route_id`, `expected_route_version`, `cancel_reason`. |
| `start_route`, `arrive_at_farm`, `start_loading`, `complete_route` | `route_id`, `expected_route_version`. |
| `finish_loading_and_depart` | `route_id`, `expected_route_version`, `lines` reales. |

No hay otros campos semánticos. `create_route` obtiene autoritativamente del Pedido `supplier_id`, `farm_id`, `carrier_id`, `destination_snapshot`, los códigos/nombres de snapshot, `purchase_order_code_snapshot` y `source_commercial_version`; el frontend no los envía ni el hash incluye esos valores derivados. Las líneas de create/update se reducen a `purchase_order_item_id`, `assigned_crates`, `planned_average_weight_kg`, `observations` y `display_order`; las de fin de carga a `purchase_order_item_id`, `actual_crates`, `actual_average_weight_kg` y observación cuando se modifica.

Todos los arreglos de líneas se ordenan por `purchase_order_item_id ASC`, no por el orden recibido ni por `display_order`; este último se conserva como valor semántico, por lo que cambiarlo cambia el hash.

La logística heredada (`supplier`, `farm`, `carrier` y destino) se valida al crear Ruta, se guarda mediante FKs y snapshots, y es inmutable en Ruta. Una edición posterior del Pedido no reescribe Rutas existentes; las futuras Rutas usan la logística y `commercial_version` vigentes. `update_route` no acepta `supplier_id`, `farm_id`, `carrier_id`, `destination`, snapshots ni `origin`; los rechaza antes de canonizar como `route.immutable_source_logistics`, sin cambiar Ruta, líneas, versión ni resultado idempotente exitoso. No existe operación de reasignación logística en 7B.1.

Para una actualización válida, el wrapper reserva/verifica `request_id`, bloquea Pedido y Ruta, compara `expected_route_version`, exige `status = 'scheduled'`, modifica solo los campos operativos listados, recalcula exceso si cambian líneas y aumenta la versión exactamente una vez.

### Reserva concurrente y retry

Dentro de la misma transacción de mutación, el wrapper intenta primero:

```sql
insert into public.route_operation_requests (..., status, result_payload)
values (..., 'pending', null)
on conflict (request_id) do nothing
returning request_id;
```

Si retorna fila, la transacción posee la intención, adquiere los locks de negocio y, solo al confirmar la mutación, actualiza la misma fila a `completed` con `result_payload`, `completed_at` y `updated_at`. No hay commit intermedio de `pending`.

Si no retorna fila, PostgreSQL espera al conflicto no confirmado. Tras commit del ganador, la segunda transacción lee la fila con `SELECT ... FOR UPDATE`, compara actor, operación y hash, y devuelve exactamente el resultado si está `completed`; no ejecuta la mutación. Si el ganador hizo rollback, se reintenta una sola vez la reserva. Una fila `pending` visible después de esperar es inconsistencia interna segura, no resultado normal ni polling.

Mismo request ID con actor, operación o hash distintos falla `route.request_id_reused`. Preview/list/detail no usan request ID. La garantía mínima es 30 días; tras eliminar una fila vencida deja de existir garantía idempotente para ese ID. La limpieza solo puede borrar expiradas y queda fuera de 7B.1.

Con exceso sin confirmar, `requires_confirmation` no escribe Ruta, líneas ni resultado idempotente: la reserva `pending` revierte con la transacción. La confirmación posterior es una intención nueva, con request ID nuevo porque cambia `confirm_overallocation`. Con exceso confirmado, mutación y resultado `completed` se confirman juntos.

## 12. Orden global de locks

Todas las RPC mutantes siguen este orden único:

1. fila idempotente/request, si existe o se reserva;
2. `purchase_orders`;
3. `routes`, si existe;
4. `purchase_order_items` ordenados por UUID;
5. `route_lines` ordenadas por UUID.

Creación: reserva request, bloquea Pedido, valida versión comercial, bloquea/lee items, recalcula asignación, crea Ruta/líneas, recalcula Pedido y almacena resultado.

Edición/transición: reserva request, bloquea Pedido, bloquea Ruta, comprueba versión, bloquea líneas necesarias, muta, recalcula Pedido y almacena resultado.

No se realizan llamadas externas dentro de la transacción. Los locks solo cubren validación y escritura.

## 13. Seguridad y catálogo

| Rol | Lectura | Escritura |
|---|---|---|
| Administrator | Proyección T1 completa | Todas las mutaciones válidas. |
| T1 | Proyección T1 completa | Crear, editar `scheduled`, transiciones y cancelación programada. |
| Buyer | Solo resumen limitado dentro de su Pedido | Ninguna operación de Ruta. |
| Driver | Sin acceso Cloud hasta la fase de vínculo | Luego solo Rutas asignadas, sin precios/proveedor. |
| Anon/inactivo | Ninguna | Ninguna. |

Granjas y carriers nuevos deben estar activos y la granja pertenecer al supplier del Pedido. Chofer, unidad y carreta deben estar activos al seleccionarse; antes de inicio, chofer/unidad son obligatorios. La compatibilidad carrier se valida solo si ambos registros tienen `carrier_id`; el modelo actual no aporta exclusividad operacional por asignación.

La fase Mi Carga añade `drivers.profile_id uuid UNIQUE NULL REFERENCES profiles(id) ON DELETE RESTRICT`. Administrator asigna o retira el vínculo solo a perfiles activos con rol `driver`; no hay fallback por nombre/correo/documento. Un perfil inactivado no autoriza nuevas acciones; las rutas históricas preservan snapshots.

`routes` y `route_lines` habilitan RLS sin `FORCE ROW LEVEL SECURITY`; `anon` no accede y `authenticated` no recibe DML directo. Sus escrituras son exclusivamente RPC y sus lecturas usan proyecciones/RPC autorizadas. Una política `SELECT` directa futura debe ser explícita y limitada al rol correspondiente; 7B.1 no crea políticas permisivas genéricas para `authenticated`.

Las funciones públicas son wrappers mínimos; los helpers internos no se otorgan a `authenticated`. Toda función `SECURITY DEFINER` necesaria tiene propietario técnico controlado, fija `search_path = ''`, califica referencias y verifica `auth.uid()`, usuario activo, perfil, rol y permiso antes de llamar al helper. `EXECUTE` se revoca de `PUBLIC` y `anon`; los helpers también de `authenticated`, y únicamente wrappers públicos concretos reciben el grant mínimo para `authenticated`. El actor se obtiene desde `auth.uid()` y la relación de perfiles: `actor_profile_id` recibido nunca es autoridad.

### ACL de solicitudes idempotentes

`route_operation_requests` habilita RLS y **no usa** `FORCE ROW LEVEL SECURITY`. No se crean políticas de acceso directo para `anon` ni `authenticated`. Se ejecutan `REVOKE ALL ON TABLE public.route_operation_requests FROM PUBLIC`, `anon` y `authenticated`; no se concede `SELECT`, `INSERT`, `UPDATE` ni `DELETE` directo, ni existe una vista pública sobre resultados. RLS permanece como defensa adicional, mientras que los `REVOKE` y la ausencia de políticas bloquean el acceso directo del cliente.

Los helpers y wrappers de mutación usan `SECURITY DEFINER` con el propietario técnico controlado y las restricciones de funciones anteriores. Así, ese propietario puede acceder de forma controlada sin que sus privilegios sustituyan la autenticación y autorización del wrapper. No se usa `FORCE RLS`: interferiría con esta estrategia propietaria y no protege frente a superuser/`BYPASSRLS`. La fila, incluido `result_payload`, solo se lee/escribe dentro de helpers y wrappers autorizados. En un retry, el wrapper vuelve a autenticar y autorizar, obtiene el actor desde `auth.uid()`, y compara actor, operación y hash con la fila almacenada; conocer `request_id` no concede acceso y otro actor recibe un error seguro, nunca `result_payload`. `service_role` no es un actor de frontend ni una excepción al contrato.

## 14. Códigos de dominio

**Errores:** `route.unauthenticated`, `route.forbidden`, `route.not_found`, `route.purchase_order_not_found`, `route.purchase_order_in_past`, `route.purchase_order_not_eligible`, `route.purchase_order_changed`, `route.logistics_incomplete`, `route.immutable_source_logistics`, `route.version_conflict`, `route.invalid_transition`, `route.already_cancelled`, `route.already_completed`, `route.request_id_reused`, `route.line_mismatch`, `route.catalog_not_found`, `route.catalog_inactive`, `route.line_referenced_delete_forbidden`, `route.item_product_immutable`.

**Resultados/warnings:** `outcome = requires_confirmation`; `route.overallocation`.

Los repositorios futuros nunca exponen detail, hint, constraint names ni SQL crudo.

## 15. Proyecciones

**T1:** Ruta, Pedido, versiones, snapshots, recursos, ambos tramos de horarios, estado/fase, líneas, cantidades, pesos totales calculados, precios, warnings, auditoría y retraso.

**Driver:** solo Ruta asignada, origen, granja, destino, unidad/carreta, estado/fase, jabas, densidad y pesos necesarios. Excluye precio, supplier, versión comercial y auditoría sensible.

**Buyer:** solo conteo y estado agregado dentro del detalle comercial de su Pedido; nunca un listado operativo ni recursos.

## 16. Traducción obligatoria

### 7B.1

1. Tablas `routes`, `route_lines` y `route_operation_requests`, secuencias y todos los checks/FKs/índices descritos.
2. Triggers de código, auditoría/inmutabilidad, coherencia de snapshots, timestamps de estados y protección de items referenciados.
3. Helpers internos de Lima, relación Pedido-item-producto, asignación/exceso y recomputación transaccional del Pedido.
4. RLS, ACL, owners, revocaciones y privilegios mínimos.

### 7B.2

1. Lecturas operativas T1 y detalle.
2. Preview, creación, edición y todas las transiciones definidas.
3. Canonización/hash/idempotencia, versiones, warnings normales y proyecciones.
4. Resumen Buyer limitado. Contrato Driver solo después de `profile_id`.

## 17. Casos SQL de aceptación

1. Relación 1:N: varias Rutas del mismo Pedido; ninguna Ruta mezcla Pedidos.
2. Pedido de hoy/futuro Lima con logística completa crea `scheduled`; uno pasado falla `route.purchase_order_in_past`.
3. Ciclo completo: `scheduled → moving(to_farm) → at_farm → loading → moving(to_destination) → completed`; verifica actores, timestamps y una sola versión por transición.
4. Finalizar carga no completa Ruta/Pedido; llegar al destino sí puede completar.
5. Cancelar `scheduled` con motivo; cancelar iniciada falla.
6. Sin chofer/unidad no inicia; con ambos activos válidos inicia.
7. Dos creaciones concurrentes serializan asignación y la segunda recibe exceso actualizado.
8. Exceso sin confirmar devuelve `requires_confirmation` y cero escritura; confirmado persiste con warning `route.overallocation`.
9. `expectedCommercialVersion` obsoleto falla `route.purchase_order_changed`, sin Ruta/líneas/resultado exitoso.
10. `expectedRouteVersion` obsoleto falla sin sobrescribir.
11. Mismo request ID/actor/operación/payload devuelve el resultado original sin duplicar; payload distinto falla `route.request_id_reused`.
12. Estado Pedido: scheduled antes de salir, partial durante ambos tramos/carga, completed solo con todas Rutas en destino y cobertura real; insuficiente queda partial.
13. Rutas canceladas no cuentan; una cancelada sin otras deja `unrouted`.
14. Item referenciado no se borra ni cambia producto; cambios comerciales permitidos preservan snapshots y sirven solo nuevas Rutas.
15. Buyer no lee T1 ni muta; Driver sin `profile_id` no lee ni muta; anon no accede.
16. Retraso se calcula en SQL por tramo y nunca aparece como status.
17. Dos payloads con la misma semántica, pero orden de propiedades JSON o de líneas de entrada distinto, producen el mismo `payload_hash`; cambiar `display_order`, una cantidad, una versión esperada o cualquier otro valor semántico produce otro hash.
18. Dos conexiones usan el mismo request ID: la perdedora espera el conflicto, lee con `FOR UPDATE` el resultado `completed` del ganador y no ejecuta una segunda mutación.
19. Si el ganador de la reserva revierte, la segunda conexión reintenta una sola vez `INSERT ... ON CONFLICT DO NOTHING`; puede convertirse en ganadora y no deja una fila `pending` confirmada.
20. `requires_confirmation` revierte la reserva pendiente; reenviar con la confirmación aceptada exige un request ID nuevo y puede completar solo una mutación.
21. Un request ID reutilizado con actor, operación o hash incompatibles falla `route.request_id_reused`; request IDs distintos no cambian el hash de una misma intención.
22. Acceso SQL directo de `authenticated` a `route_operation_requests` falla por ACL/RLS y no expone `result_payload`.
23. Cada forma temporal inválida —actor sin timestamp, timestamp sin actor, fase `moving` ambigua, orden cronológico inverso, cancelación mezclada con viaje o llegada distinta de completado— falla antes de persistir.
24. Las siete mutaciones de Ruta existente aceptan `expected_route_version`; una versión obsoleta falla sin cambio y una operación exitosa incrementa la versión exactamente una vez.
25. `route_operation_requests` tiene RLS habilitado sin `FORCE ROW LEVEL SECURITY`; `authenticated` no puede hacer `SELECT` ni DML directo, el helper no tiene `EXECUTE` público y un wrapper autorizado puede completar la operación para su propio actor.
26. Un request ID conocido por otro actor no devuelve `result_payload`: el wrapper vuelve a autorizar y exige coincidencia de actor, operación y hash.
27. Con esquema `extensions`, `pgcrypto` instalado allí y `extensions.digest(bytea, text)` resoluble, el hash SHA-256 se calcula correctamente. Si falta `pgcrypto`, 7B.1 lo crea en `extensions` antes de crear funciones dependientes.
28. Si `pgcrypto` ya pertenece a otro esquema, la precondición falla explícitamente; no hay fallback, movimiento automático ni función creada contra un `digest` distinto.
29. `update_route` válido cambia horarios, recursos operativos, observaciones o líneas, conserva supplier/granja/carrier/destino heredados y aumenta la versión una sola vez.
30. Un intento de `update_route` con `farm_id`, `carrier_id`, supplier, destino, snapshot u `origin` falla `route.immutable_source_logistics`; no modifica Ruta/líneas, no aumenta versión ni guarda resultado idempotente exitoso.
31. Tras cambiar la logística del Pedido, la Ruta existente conserva sus snapshots; una Ruta nueva usa la versión/logística vigente y `update_route` no sincroniza la histórica.

## 18. No alcance

Sin GPS, realtime, hard delete operativo, importación legacy, asignación por nombre, conversión automática de IDs legacy o edición directa de farm/carrier/destination desde Ruta.
