# Arquitectura de Base de Datos — Aveliza SaaS (Supabase / PostgreSQL)

**Estado:** Aprobada — pendiente de migración SQL  
**Proyecto Supabase:** `tvwjtuotawpamkgtiote`  
**Rama:** `feature/supabase-foundation`  
**Versión:** v2 (post-auditoría crítica)  
**Fecha última revisión:** 2026-07-24

---

## 1. Contexto

El frontend usa `localStorage` como único almacén de datos hasta esta fase.  
Supabase Cloud está vinculado (`supabase link`), pero **ninguna tabla existe aún** y ningún módulo del frontend está conectado.  
El proceso de autoría de migraciones ocurrirá **local-first** (Docker → Supabase Studio local → `supabase db push` a Cloud).

### Estado inicial de Cloud y regla de aplicación

- El esquema remoto `public` fue revisado manualmente y está vacío: no existen tablas ni vistas de negocio, ni historial de migraciones remoto o local.
- No corresponde ejecutar `supabase db pull`; no se ha ejecutado `supabase db push`.
- Las migraciones se crearán como archivos locales versionados. No se usarán Table Editor ni SQL Editor de Cloud para crear tablas o modificar el esquema.
- Una única persona autorizada aplicará `supabase db push` después de validar localmente las migraciones y antes de hacerlo confirmará que no existen cambios manuales remotos.
- La CLI presenta un error de transporte al inicializar PostgreSQL remoto. Resolver esa conectividad es requisito previo para aplicar la primera migración remota.
- Auth y roles es la siguiente fase productiva; su primera migración se autorizará solo después de resolver la conectividad y los bloqueos de diseño vigentes.

### Invariantes de compatibilidad

- `uuid` PKs en todas las tablas de negocio.
- Columna `legacy_id TEXT UNIQUE NULL` en cada entidad principal para mapear claves actuales de `localStorage`.
- La capa de mapping (camelCase ↔ snake_case) vive en `src/services/`; la BD usa siempre `snake_case`.
- Ninguna migración toca el frontend hasta fase 3 (conexión activa).

---

## 2. Decisiones confirmadas

| # | Decisión | Detalle |
|---|---|---|
| 1 | Un proveedor puede tener varias granjas | Tabla `farms` separada de `suppliers` |
| 2 | Pedido sanitario: una ruta, un pedido | `routes.order_id` FK + FK compuestas en `route_load_lines` garantizan que ninguna línea de carga pertenece a un pedido distinto al de su ruta |
| 3 | Densidad: entero 1–15, aves por jaba | `CHECK (density BETWEEN 1 AND 15)` en `purchase_order_lines` y `route_load_lines` |
| 4 | Solo Comprador edita precio por kg | Enforced por trigger `trg_price_guard`, no por RLS (RLS es row-level; el precio es column-level) |
| 5 | Solo Admin ajusta precio después del cierre | Mismo trigger: `auth_has_role('comprador','administrador')` |
| 6 | Chofer no edita precio ni programación | Mismo trigger |
| 7 | Rutas completadas/canceladas son inmutables | Trigger `trg_route_lock` + restricción de borrado |
| 8 | `reference_amount` y `difference` son columnas generadas | `GENERATED ALWAYS AS ... STORED`; no se actualizan manualmente |
| 9 | `uuid` PKs + `legacy_id` para migración | Todos los maestros y entidades operativas |
| 10 | Enums nativos solo para conjuntos estables | Estados de pedido y ruta: `text + CHECK` |
| 11 | RLS default-deny | Toda tabla nueva abre con `ENABLE ROW LEVEL SECURITY` sin políticas permisivas; se añaden en Fase 3 |
| 12 | Sin JSONB en el núcleo | `audit_logs.diff` es el único JSONB legítimo (es variante sin esquema por definición) |
| 13 | `numeric(14,2)` para dinero | Nunca `float` ni `real` |
| 14 | Local-first | Migraciones en Docker → validar → push a Cloud; nunca editar en Studio Cloud; nunca `db push --force` |
| 15 | `DRIVERS_MASTER` key activa en localStorage | Clave real: `aveliza_drivers_master_official`; la columna `legacy_id` de `drivers` mapeará con ese valor |

---

## 3. Decisiones pendientes (bloquean SQL)

| # | Pregunta | Impacto |
|---|---|---|
| A | ¿La granja se registra a nivel de ruta o de pedido? | FK `farm_id` en `routes` o en `purchase_orders` |
| B | ¿`price_category` (0–4) implica una tarifa con valor monetario? | Si sí → tabla `price_categories`; si no → solo etiqueta con `CHECK` |
| C | ¿Diferencia positiva (sobre-recojo) es válida? ¿El excedente reduce saldo de otra ruta? | Lógica de `v_order_balance` y si `Σreal > solicitado` es error o estado |
| D | ¿Estados completos de pedido y ruta? | Ver §8 para lista propuesta; confirmar inclusión de `en_curso`, `con_diferencia`, etc. |
| E | ¿Densidad legacy `0.85` (no entero)? | Coercionar a `1` en migración de datos vs. columna de cuarentena `legacy_density NUMERIC` |

---

## 4. Entidades y tablas

### 4.1 Maestros

#### `products`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK, `gen_random_uuid()` |
| `legacy_id` | `text` | UNIQUE NULL |
| `name` | `text` | NOT NULL |
| `description` | `text` | |
| `weight_min` | `numeric(5,2)` | NOT NULL, > 0 |
| `weight_max` | `numeric(5,2)` | NOT NULL, ≥ weight_min |
| `status` | `entity_status` | NOT NULL, DEFAULT 'activo' |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | — trigger set_updated_at |

#### `suppliers`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `legacy_id` | `text` | UNIQUE NULL |
| `name` | `text` | NOT NULL |
| `zone` | `text` | |
| `status` | `entity_status` | NOT NULL, DEFAULT 'activo' |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

#### `farms`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `supplier_id` | `uuid` | NOT NULL, FK → `suppliers(id)` RESTRICT |
| `name` | `text` | NOT NULL |
| `zone` | `text` | |
| `status` | `entity_status` | NOT NULL, DEFAULT 'activo' |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

#### `carriers`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `legacy_id` | `text` | UNIQUE NULL |
| `name` | `text` | NOT NULL |
| `status` | `entity_status` | NOT NULL, DEFAULT 'activo' |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

#### `drivers`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `legacy_id` | `text` | UNIQUE NULL |
| `carrier_id` | `uuid` | NOT NULL, FK → `carriers(id)` RESTRICT |
| `profile_id` | `uuid` | UNIQUE NULL, FK → `profiles(id)` (Fase 3) |
| `name` | `text` | NOT NULL |
| `phone` | `text` | |
| `status` | `driver_status` | NOT NULL, DEFAULT 'activo' |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

#### `vehicles`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `legacy_id` | `text` | UNIQUE NULL |
| `plate` | `text` | NOT NULL, UNIQUE |
| `status` | `entity_status` | NOT NULL, DEFAULT 'activo' |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

#### `trailers`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `legacy_id` | `text` | UNIQUE NULL |
| `plate` | `text` | NOT NULL, UNIQUE |
| `status` | `entity_status` | NOT NULL, DEFAULT 'activo' |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

#### `driver_vehicle_assignments`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `driver_id` | `uuid` | NOT NULL, FK → `drivers(id)` RESTRICT |
| `vehicle_id` | `uuid` | NOT NULL, FK → `vehicles(id)` RESTRICT |
| `trailer_id` | `uuid` | NULL, FK → `trailers(id)` RESTRICT |
| `carrier_id` | `uuid` | NOT NULL, FK → `carriers(id)` RESTRICT |
| `is_default` | `boolean` | NOT NULL, DEFAULT false |
| `status` | `assignment_status` | NOT NULL, DEFAULT 'activa' |
| `valid_from` | `date` | |
| `valid_until` | `date` | |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

**Índices únicos de flota (ver §6):** una sola asignación activa predeterminada por chofer; un vehículo activo por una sola asignación; una carreta activa por una sola asignación.

#### `price_categories` *(condicional — Decisión B)*
| Columna | Tipo | Restricción |
|---|---|---|
| `category` | `smallint` | PK, CHECK (0..4) |
| `price_kg` | `numeric(10,4)` | NOT NULL |
| `valid_from` | `date` | NOT NULL |
| `created_at` | `timestamptz` | DEFAULT now() |

### 4.2 Operativas

#### `purchase_orders`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `legacy_id` | `text` | UNIQUE NULL |
| `supplier_id` | `uuid` | NOT NULL, FK → `suppliers(id)` RESTRICT |
| `farm_id` | `uuid` | NULL*, FK → `farms(id)` RESTRICT *(si decisión A → pedido)* |
| `date` | `date` | NOT NULL |
| `status` | `text` | NOT NULL, CHECK (status IN ('borrador','sin_ruta','parcial','programado','en_curso','completado','con_diferencia','anulado')), DEFAULT 'borrador' |
| `created_by` | `uuid` | NULL, FK → `profiles(id)` (Fase 3) |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

#### `purchase_order_lines`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `order_id` | `uuid` | NOT NULL, FK → `purchase_orders(id)` CASCADE |
| `product_id` | `uuid` | NOT NULL, FK → `products(id)` RESTRICT |
| `requested_jabas` | `integer` | NOT NULL, > 0 |
| `density` | `smallint` | NOT NULL, CHECK (density BETWEEN 1 AND 15) |
| `selected_weight_min` | `numeric(5,2)` | NOT NULL |
| `selected_weight_max` | `numeric(5,2)` | NOT NULL |
| `unit_price` | `numeric(10,4)` | NOT NULL, DEFAULT 0 |
| `reference_amount` | `numeric(14,2)` | **GENERATED ALWAYS AS** `(requested_jabas * density * selected_weight_min * unit_price) STORED` |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

**Constraints adicionales:**  
- `UNIQUE (order_id, id)` — habilita FK compuesta desde `route_load_lines`  
- `UNIQUE (id, product_id)` — habilita FK compuesta de producto desde `route_load_lines`

#### `routes`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `order_id` | `uuid` | NOT NULL, FK → `purchase_orders(id)` RESTRICT |
| `farm_id` | `uuid` | NULL*, FK → `farms(id)` RESTRICT *(si decisión A → ruta)* |
| `assignment_id` | `uuid` | NULL, FK → `driver_vehicle_assignments(id)` RESTRICT |
| `driver_id` | `uuid` | NULL, FK → `drivers(id)` RESTRICT |
| `status` | `text` | NOT NULL, CHECK (status IN ('programada','en_movimiento','en_granja','en_carga','en_despacho','retraso','completada','cerrada_con_diferencia','cancelada')), DEFAULT 'programada' |
| `price_category` | `smallint` | NULL, CHECK (0..4) |
| `origin` | `text` | |
| `load_point` | `text` | |
| `destination` | `text` | |
| `departure_date` | `date` | |
| `departure_time` | `time` | |
| `eta` | `time` | |
| `distance_km` | `numeric(8,2)` | |
| `locked` | `boolean` | NOT NULL, DEFAULT false |
| `observations` | `text` | |
| `driver_name` 📸 | `text` | snapshot al programar |
| `truck_plate` 📸 | `text` | snapshot al programar |
| `trailer_plate` 📸 | `text` | snapshot al programar |
| `carrier_name` 📸 | `text` | snapshot al programar |
| `farm_name` 📸 | `text` | snapshot al programar |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

**Constraint adicional:** `UNIQUE (id, order_id)` — habilita FK compuesta desde `route_load_lines`.

#### `route_load_lines`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `route_id` | `uuid` | NOT NULL, FK → `routes(id)` CASCADE |
| `order_id` | `uuid` | NOT NULL (redundante controlada — garantía de integridad cruzada) |
| `order_line_id` | `uuid` | NOT NULL, FK → `purchase_order_lines(id)` RESTRICT |
| `product_id` | `uuid` | NOT NULL, FK → `products(id)` RESTRICT |
| `programmed_jabas` | `integer` | NOT NULL, DEFAULT 0 |
| `real_jabas` | `integer` | NULL |
| `density` | `smallint` | NOT NULL, CHECK (density BETWEEN 1 AND 15) |
| `selected_weight_min` | `numeric(5,2)` | NOT NULL |
| `selected_weight_max` | `numeric(5,2)` | NOT NULL |
| `price_kg` | `numeric(10,4)` | NOT NULL, DEFAULT 0 |
| `difference` | `integer` | **GENERATED ALWAYS AS** `(COALESCE(real_jabas, 0) - programmed_jabas) STORED` |
| `confirmed` | `boolean` | NOT NULL, DEFAULT false |
| `observation` | `text` | |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

**FKs compuestas (integridad cruzada — matan C1/auditoría):**
- `(route_id, order_id) → routes(id, order_id)` — la ruta y la línea comparten el mismo pedido
- `(order_id, order_line_id) → purchase_order_lines(order_id, id)` — la línea de carga pertenece al pedido correcto
- `(order_line_id, product_id) → purchase_order_lines(id, product_id)` — el producto no puede cambiar en la línea de carga

#### `route_events`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `route_id` | `uuid` | NOT NULL, FK → `routes(id)` CASCADE |
| `event_type` | `text` | NOT NULL, CHECK (event_type IN ('estado_cambiado','observacion','diferencia_registrada','carga_confirmada','ruta_completada','ruta_cancelada','admin_override')) |
| `payload` | `jsonb` | |
| `created_by` | `uuid` | NULL, FK → `profiles(id)` |
| `created_at` | `timestamptz` | DEFAULT now() |

---

## 5. Relaciones

```
suppliers ──< farms
suppliers ──< purchase_orders
farms ──< purchase_orders  (o routes — Decisión A)
purchase_orders ──< purchase_order_lines
purchase_orders ──< routes
routes ──< route_load_lines
routes ──< route_events
purchase_order_lines ──< route_load_lines  (+ FKs compuestas)
products ──< purchase_order_lines
products ──< route_load_lines
carriers ──< drivers
carriers ──< driver_vehicle_assignments
drivers ──< driver_vehicle_assignments
vehicles ──< driver_vehicle_assignments
trailers ──< driver_vehicle_assignments
driver_vehicle_assignments ──< routes
drivers ──< routes
profiles ──< drivers  (Fase 3)
profiles ──< purchase_orders.created_by  (Fase 3)
profiles ──< route_events.created_by  (Fase 3)
```

---

## 6. Enums y dominios de estado

### Enums nativos (conjuntos pequeños y estables)

| Enum | Valores |
|---|---|
| `entity_status` | `activo`, `inactivo` |
| `user_role` | `administrador`, `comprador`, `programador_t1`, `chofer` |
| `driver_status` | `activo`, `inactivo`, `suspendido` |
| `assignment_status` | `activa`, `inactiva`, `vencida` |

### Dominios por `text + CHECK` (estados sujetos a cambio)

| Dominio | Valores válidos |
|---|---|
| `purchase_orders.status` | `borrador`, `sin_ruta`, `parcial`, `programado`, `en_curso`, `completado`, `con_diferencia`, `anulado` |
| `routes.status` | `programada`, `en_movimiento`, `en_granja`, `en_carga`, `en_despacho`, `retraso`, `completada`, `cerrada_con_diferencia`, `cancelada` |
| `route_events.event_type` | ver §4.2 `route_events` |

*Justificación:* Los enums nativos de PostgreSQL son irrevocables; un valor eliminado rompe la BD. `text + CHECK` permite `ALTER TABLE ... DROP CONSTRAINT` + nuevo `ADD CONSTRAINT` sin cirugía de tipo.*

---

## 7. Restricciones y reglas de integridad

### Estructurales (BD garantiza sin código de app)

| # | Tabla | Constraint | Descripción |
|---|---|---|---|
| R1 | `route_load_lines` | FK compuesta `(route_id, order_id)→routes` | Una línea de carga no puede pertenecer a un pedido distinto al de su ruta |
| R2 | `route_load_lines` | FK compuesta `(order_id, order_line_id)→purchase_order_lines` | La línea de carga referencia correctamente la línea del pedido |
| R3 | `route_load_lines` | FK compuesta `(order_line_id, product_id)→purchase_order_lines` | El producto no puede cambiar dentro de la misma línea |
| R4 | `purchase_order_lines` | CHECK `density BETWEEN 1 AND 15` | Densidad siempre entera 1–15 |
| R5 | `route_load_lines` | CHECK `density BETWEEN 1 AND 15` | Mismo control en la carga real |
| R6 | `products` | CHECK `weight_max >= weight_min` | Rango de peso coherente |
| R7 | `driver_vehicle_assignments` | UNIQUE PARTIAL `(driver_id) WHERE is_default AND status='activa'` | Un chofer tiene como máximo una asignación activa predeterminada |
| R8 | `driver_vehicle_assignments` | UNIQUE PARTIAL `(vehicle_id) WHERE status='activa'` | Un camión no puede tener dos asignaciones activas simultáneas |
| R9 | `driver_vehicle_assignments` | UNIQUE PARTIAL `(trailer_id) WHERE status='activa' AND trailer_id IS NOT NULL` | Una carreta no puede tener dos asignaciones activas |
| R10 | `purchase_order_lines` | UNIQUE `(order_id, id)` | Habilita FK compuesta desde `route_load_lines` |
| R11 | `purchase_order_lines` | UNIQUE `(id, product_id)` | Habilita FK compuesta de producto |
| R12 | `routes` | UNIQUE `(id, order_id)` | Habilita FK compuesta de pedido |

### Por trigger (BD garantiza, vía función PL/pgSQL)

| Trigger | Tabla | Cuándo | Qué garantiza |
|---|---|---|---|
| `trg_route_lock` | `routes` | BEFORE UPDATE, BEFORE DELETE | Si `locked=true`: rechaza cambios en campos operativos, prohíbe `locked→false`; solo permite borrado si `status='programada'` |
| `trg_load_line_confirmed` | `route_load_lines` | BEFORE UPDATE | Si `confirmed=true`: rechaza cambios en `real_jabas` y campos operativos; prohíbe `confirmed→false` salvo RPC admin |
| `trg_price_guard` | `purchase_order_lines`, `route_load_lines` | BEFORE UPDATE | Si `unit_price`/`price_kg` cambia y `NOT auth_has_role('comprador','administrador')`: rechaza |
| `trg_no_overassign` | `route_load_lines` | AFTER INSERT/UPDATE/DELETE (deferrable) | Valida `Σprogrammed_jabas ≤ requested_jabas` por `order_line_id` excluyendo rutas canceladas |

---

## 8. Snapshots (datos inmutables en la ruta)

Al momento de programar una ruta, estos valores se copian directamente en `routes` para preservar el historial aunque los maestros cambien:

| Campo snapshot | Origen |
|---|---|
| `driver_name` | `drivers.name` |
| `truck_plate` | `vehicles.plate` |
| `trailer_plate` | `trailers.plate` |
| `carrier_name` | `carriers.name` |
| `farm_name` | `farms.name` |

Los campos FK (`driver_id`, `assignment_id`, `farm_id`) siguen apuntando al maestro para consultas actuales; los snapshots sirven para historial y reporting.

---

## 9. Columnas calculadas

| Tabla | Columna | Expresión | Tipo |
|---|---|---|---|
| `purchase_order_lines` | `reference_amount` | `requested_jabas * density * selected_weight_min * unit_price` | `GENERATED ALWAYS AS ... STORED numeric(14,2)` |
| `route_load_lines` | `difference` | `COALESCE(real_jabas, 0) - programmed_jabas` | `GENERATED ALWAYS AS ... STORED integer` |

Ambas son `STORED`: se persisten en disco y son indexables sin recalcular en cada lectura.

---

## 10. Índices

### Por FK (Postgres no los crea automáticamente)

```
farms(supplier_id)
drivers(carrier_id)
drivers(profile_id)
driver_vehicle_assignments(driver_id)
driver_vehicle_assignments(vehicle_id)
driver_vehicle_assignments(trailer_id)
driver_vehicle_assignments(carrier_id)
purchase_order_lines(order_id)
purchase_order_lines(product_id)
routes(order_id)
routes(farm_id)
routes(driver_id)
routes(assignment_id)
route_load_lines(route_id)
route_load_lines(order_id)
route_load_lines(order_line_id)
route_load_lines(product_id)
route_events(route_id)
```

### Compuestos para consultas frecuentes

```
routes(order_id, status)                     — saldo pendiente de pedido
route_load_lines(order_line_id, confirmed)   — líneas por confirmar
purchase_order_lines(order_id, product_id)   — desglose de pedido por producto
```

### Parciales

```
purchase_orders WHERE status NOT IN ('completado','anulado')       — pedidos activos
routes WHERE locked = false                                         — rutas editables
driver_vehicle_assignments WHERE is_default AND status = 'activa'  — asignación vigente
drivers WHERE status = 'activo'
```

---

## 11. Vistas

### `v_order_totals`
Por pedido: `requested_jabas`, `assigned_jabas` (Σ programadas en rutas activas), `real_jabas` (Σ carga real confirmada), `pending_jabas = GREATEST(0, requested − assigned)`.

### `v_route_totals`
Por ruta: `total_programmed`, `total_real`, `total_difference`.

### `v_order_balance`
Combina ambas. Campo clave: `pending_pickup = GREATEST(0, requested_jabas − Σreal_jabas)` para evitar negativos en sobre-recojo (Decisión C pendiente).

---

## 12. Funciones / RPC previstas

| RPC | Descripción | Tablas que toca |
|---|---|---|
| `create_order(header, lines[])` | Crea pedido + líneas en una sola transacción atómica | `purchase_orders`, `purchase_order_lines` |
| `assign_route(route_id, lines[])` | Valida saldo disponible (`SELECT FOR UPDATE` sobre `purchase_order_lines`), inserta `route_load_lines`, actualiza estado del pedido | `routes`, `route_load_lines`, `purchase_orders` |
| `confirm_load(route_id, lines[])` | Registra `real_jabas`, marca `confirmed=true`, dispara evento | `route_load_lines`, `route_events` |
| `complete_route(route_id)` | Marca ruta como `completada`/`cerrada_con_diferencia`, activa `locked=true`, actualiza estado pedido | `routes`, `purchase_orders`, `route_events` |
| `cancel_route(route_id, reason)` | Cancela ruta, devuelve jabas al saldo del pedido, registra evento | `routes`, `route_load_lines`, `purchase_orders`, `route_events` |
| `set_line_price(line_id, price, table)` | Cambia precio validando rol llamante | `purchase_order_lines` o `route_load_lines` |
| `auth_has_role(role)` | Helper `SECURITY DEFINER` que lee `user_roles` para el `auth.uid()` actual | `user_roles` (Fase 3) |

Todos los RPC usan `BEGIN … COMMIT` implícito; en caso de error hacen `ROLLBACK` automático. Los que tocan saldos hacen `SELECT … FOR UPDATE` para serializar.

---

## 13. Estrategia RLS

### Fase 2 (actual): default-deny sin políticas activas

Cada tabla nueva se crea con `ALTER TABLE ... ENABLE ROW LEVEL SECURITY`. Sin agregar ninguna `POLICY`, el resultado es denegación total para el rol `authenticated`. Solo el `service_role` (usado exclusivamente en backend/migrations, nunca en el frontend) puede leer/escribir.

### Fase 3: políticas por rol de negocio

Helper `auth_has_role(role text) RETURNS boolean SECURITY DEFINER` lee `user_roles` y cachea el resultado.

| Tabla | Lectura (`SELECT`) | Escritura (`INSERT/UPDATE`) | Restricción especial |
|---|---|---|---|
| Maestros (`products`, `suppliers`, etc.) | `authenticated` | Admin / Comprador (según tabla) | `status='activo'` para no-Admin |
| `purchase_orders` | Admin, Comprador, Programador | Comprador, Admin | Solo sus propios pedidos (Comprador) |
| `purchase_order_lines` | igual que `purchase_orders` | igual | `unit_price` protegido por trigger |
| `routes` | Admin, Programador, Chofer (solo suyas) | Programador, Admin | `locked=true` → trigger rechaza edición |
| `route_load_lines` | igual que `routes` | Chofer (solo `real_jabas` en sus rutas, antes de `confirmed`) | `price_kg` protegido por trigger |
| `route_events` | todos los que ven la ruta | sistema vía RPC | Solo INSERT, nunca UPDATE/DELETE |
| `farms` | todos los `authenticated` | Admin | |

**Chofer**: `routes WHERE driver_id = (SELECT id FROM drivers WHERE profile_id = auth.uid())`.  
Esta política requiere `drivers.profile_id` ≠ NULL, por eso `profile_id` es nullable en Fase 2 (se vuelve NOT NULL en Fase 3).

---

## 14. Orden de migraciones

```
00  extensions
      pgcrypto (gen_random_uuid)
      btree_gist (EXCLUDE para solapamiento de vigencias en asignaciones)

01  enums y dominios
      CREATE TYPE entity_status AS ENUM ('activo','inactivo')
      CREATE TYPE user_role AS ENUM ('administrador','comprador','programador_t1','chofer')
      CREATE TYPE driver_status AS ENUM ('activo','inactivo','suspendido')
      CREATE TYPE assignment_status AS ENUM ('activa','inactiva','vencida')
      CREATE FUNCTION set_updated_at() (trigger helper)

02  products

03  carriers

04  suppliers

05  farms
      FK → suppliers RESTRICT

06  drivers
      FK → carriers RESTRICT
      profile_id NULL (Fase 3 lo vuelve NOT NULL)

07  vehicles

08  trailers

09  driver_vehicle_assignments
      FK → drivers, vehicles, trailers, carriers (todos RESTRICT)
      UNIQUE PARTIAL (is_default, activa)
      UNIQUE PARTIAL (vehicle_id, activa)
      UNIQUE PARTIAL (trailer_id, activa, NOT NULL)
      Opción: EXCLUDE con tstzrange + btree_gist para solapamiento

10  price_categories   [CONDICIONAL — solo si Decisión B confirma que es tarifa]

11  purchase_orders
      FK → suppliers RESTRICT
      created_by NULL (Fase 3)
      status: text + CHECK

12  purchase_order_lines
      FK → purchase_orders CASCADE, products RESTRICT
      UNIQUE (order_id, id)
      UNIQUE (id, product_id)
      GENERATED reference_amount
      CHECK density 1–15

13  routes
      FK → purchase_orders RESTRICT, farms RESTRICT (o queda en purchase_orders — Decisión A)
      FK → driver_vehicle_assignments RESTRICT, drivers RESTRICT
      UNIQUE (id, order_id)
      status: text + CHECK
      snapshots (driver_name, truck_plate, trailer_plate, carrier_name, farm_name)

14  route_load_lines
      FK simple → routes CASCADE, purchase_order_lines RESTRICT, products RESTRICT
      FK compuesta (route_id, order_id) → routes(id, order_id)
      FK compuesta (order_id, order_line_id) → purchase_order_lines(order_id, id)
      FK compuesta (order_line_id, product_id) → purchase_order_lines(id, product_id)
      GENERATED difference
      CHECK density 1–15

15  route_events
      FK → routes CASCADE
      event_type: text + CHECK

16  índices
      Todos los índices de FK (ver §10)
      Índices compuestos y parciales (ver §10)

17  vistas
      v_order_totals
      v_route_totals
      v_order_balance  (con GREATEST(0,...) en campos de saldo)

18  triggers
      trg_route_lock         (BEFORE UPDATE/DELETE ON routes)
      trg_load_line_confirmed (BEFORE UPDATE ON route_load_lines)
      trg_price_guard        (BEFORE UPDATE ON purchase_order_lines, route_load_lines)
      trg_no_overassign      (AFTER INSERT/UPDATE/DELETE ON route_load_lines — DEFERRABLE)
      set_updated_at         (BEFORE UPDATE en todos los maestros y operativas)

19  RPC / funciones
      create_order
      assign_route
      confirm_load
      complete_route
      cancel_route
      set_line_price
      [auth_has_role → Fase 3]

──── Fase 3 ────────────────────────────────────────────────────────────────────
20  profiles
      id = auth.users.id (sin legacy_id; la identidad es Supabase Auth)

21  user_roles
      FK → profiles, user_role enum

22  auth_has_role()  (SECURITY DEFINER)

23  drivers.profile_id  →  SET NOT NULL

24  purchase_orders.created_by  →  SET NOT NULL

25  RLS policies (ver §13)

──── Fase 9 ────────────────────────────────────────────────────────────────────
26  file_evidence
      FK → routes RESTRICT
      R2 bucket metadata (storage_path, content_type, size_bytes, uploaded_by)

──── Fase 10 ───────────────────────────────────────────────────────────────────
27  audit_logs
      diff JSONB (único JSONB legítimo)
      No FK a tablas operativas (append-only, no cascada)

28  notifications
      FK → profiles

29  Realtime publications
      Solo en tablas donde el frontend necesite push: routes, route_load_lines
```

---

## 15. Estrategia de migración desde localStorage

### Principio general

Los datos de `localStorage` se leerán una sola vez, se transformarán en el cliente y se insertarán vía RPC. El frontend seguirá usando `localStorage` hasta que la migración esté validada.

### Mapeo de claves

| `STORAGE_KEYS` | Tabla destino | Notas de transformación |
|---|---|---|
| `PRODUCTS` (`aveliza_products_master`) | `products` | `id_producto→legacy_id`; `peso_min/max→weight_min/max`; `estado→status` (coerción a enum) |
| `SUPPLIERS` (`aveliza_suppliers_master`) | `suppliers` + `farms` | El campo `granja` de cada proveedor genera una fila en `farms` con `supplier_id` apuntando al proveedor migrado |
| `CARRIERS` (`aveliza_carriers_master`) | `carriers` | Directo |
| `DRIVERS_MASTER` (`aveliza_drivers_master_official`) | `drivers` | `carrier` (string) → lookup de `carriers.id`; `phone` directo |
| `ASSIGNMENTS` (`aveliza_driver_vehicle_assignments_official`) | `driver_vehicle_assignments` | Separar `truck` + `trailer` en `vehicles` y `trailers` primero |
| `VEHICLES` (`aveliza_unidades`) | `vehicles` + `trailers` | `Unidad {id, trailer}` — `id` va a `vehicles.plate`; `trailer` va a `trailers.plate` |
| `ORDERS` (`aveliza_orders`) | `purchase_orders` + `purchase_order_lines` | `products[]→purchase_order_lines`; `density=0.85` → ver nota E |
| `ROUTES` (`aveliza_routes`) | `routes` + `route_load_lines` + `route_events` | `loadLines[]→route_load_lines`; estados mapear a nuevo CHECK; `density=0.85` → ver nota E |

### Nota E — Densidad legacy `0.85`

La tabla `normalizeRoutes` en `src/utils/routes.ts` inicializa líneas de carga con `density: 0.85` como plantilla vacía.  
El CHECK `density BETWEEN 1 AND 15` rechazará estos registros.

**Opciones:**
1. **Coerción:** `density = GREATEST(1, ROUND(density_legacy)::smallint)` — `0.85 → 1`. Simple, acepta pérdida controlada.
2. **Cuarentena:** columna adicional `legacy_density numeric` solo durante la migración; CHECK omitido hasta limpiar.

Decisión E pendiente. La migración de datos **no puede comenzar** hasta resolverla.

### Orden de inserción (respeta FKs)

```
1. products
2. carriers
3. suppliers → farms (en la misma transacción)
4. vehicles → trailers
5. drivers (lookup carriers)
6. driver_vehicle_assignments (lookup drivers, vehicles, trailers, carriers)
7. purchase_orders (lookup suppliers)
8. purchase_order_lines (lookup purchase_orders, products)
9. routes (lookup purchase_orders, farms, drivers, assignments)
10. route_load_lines (lookup routes, purchase_order_lines, products)
```

---

## 16. Dependencias futuras — Cloudflare R2

- Tabla `file_evidence` (Fase 9): `storage_path`, `content_type`, `size_bytes`, `uploaded_by`, FK a `routes`.
- R2 Bucket: acceso privado, URLs firmadas (tiempo de expiración corto).
- El frontend recibe solo la URL firmada, nunca la clave de R2.
- `SUPABASE_SERVICE_ROLE_KEY` o token R2 solo en Edge Function / backend; nunca en el bundle del cliente.
- No existe acoplamiento FK directo entre `file_evidence` y otras tablas operativas salvo `routes.id` (RESTRICT).

---

## 17. Dependencias futuras — Realtime

- Se habilitará `supabase_realtime` publication solo en las tablas que el frontend necesite escuchar:
  - `routes` — cambios de estado visibles para Programador T1 y Chofer
  - `route_load_lines` — actualización de carga real en tiempo real
- No se activa en maestros (cambios infrecuentes).
- Requiere RLS activo (Fase 3) antes de exponer publicaciones — sin RLS, un `SELECT` en realtime expondría todas las filas a cualquier suscriptor autenticado.
- La lógica de suscripción irá en `src/services/` (no en componentes directamente).

---

## 18. Riesgos y alertas

| # | Riesgo | Severidad | Mitigación |
|---|---|---|---|
| M1 | Migrar datos de `localStorage` sin resolver Decisión E (density 0.85) | 🔴 Crítico | No ejecutar migración de datos hasta confirmar coerción o cuarentena |
| M2 | Autorar migraciones directamente contra Cloud | 🔴 Crítico | Local-first (Docker); nunca `db push --force`; nunca editar en Studio Cloud |
| M3 | FK compuestas en `route_load_lines` — PostgreSQL las soporta; Supabase Studio puede no mostrarlas visualmente | 🟠 Alto | Verificar en Studio post-migración que las FK compuestas existen vía `\d route_load_lines` en psql |
| M4 | Decisión A sin resolver — `farm_id` en `purchase_orders` o en `routes` | 🟠 Alto | Migración 11 y 13 bloquean hasta resolverla |
| M5 | `btree_gist` puede no estar disponible en el plan Supabase actual | 🟡 Medio | Verificar en el proyecto antes de usar EXCLUDE; fallback: UNIQUE PARTIAL (suficiente para la mayoría de casos) |
| M6 | `DRIVERS_MASTER` key usa nombre no convencional (`aveliza_drivers_master_official`) | 🟡 Medio | El `legacy_id` de cada chofer debe preservar ese valor exacto para reconciliación; no renombrar la clave de localStorage |
| M7 | `Unidad` en localStorage acopla camión + carreta — debe dividirse en `vehicles` + `trailers` | 🟡 Medio | La migración debe crear ambas filas; verificar placas únicas antes de insertar |
| M8 | Realtime sin RLS expone todas las filas | 🟡 Medio | No activar publicaciones hasta Fase 3 (RLS activo) |
| M9 | `supabase gen types typescript` genera tipos del esquema actual — si se corre antes de crear tablas, el archivo queda vacío o parcial | ⚪ Bajo | Correr `gen types` solo después de validar todas las migraciones |
| M10 | La CLI no puede inicializar la conexión PostgreSQL remota por un error de transporte | 🟠 Alto | Resolver conectividad antes de la primera migración remota; no usar contraseñas ni cadenas directas en el frontend |

---

*Fin del documento. Este archivo es la fuente de verdad de la arquitectura antes de que exista SQL.*  
*Próxima actualización: después de resolver las Decisiones A–E y antes de escribir las migraciones.*
