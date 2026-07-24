# Arquitectura de Base de Datos — Aveliza SaaS (Supabase / PostgreSQL)

**Estado:** Aprobada — pendiente de migraciones SQL
**Fase actual:** 3 (Auth y roles) — en diseño
**Versión del documento:** v3 (decisiones Auth incorporadas)
**Última revisión:** 2026-07-24

---

## 1. Contexto

El frontend usa `localStorage` exclusivamente como almacén de datos durante las fases de fundación.  
Supabase Cloud está vinculado localmente y la instancia centralizada del cliente está configurada.  
**Ninguna tabla de negocio existe todavía** en el esquema remoto `public`.  
No se han ejecutado migraciones locales ni remotas.

### Invariantes de compatibilidad

- `uuid` PKs en todas las tablas de negocio.
- Columna `legacy_id TEXT UNIQUE NULL` en cada entidad principal para mapear claves actuales de `localStorage`.
- La capa de mapping (camelCase ↔ snake_case) vivirá en `src/services/`; la BD usa siempre `snake_case`.
- Ninguna migración toca el frontend hasta Fase 4 (conexión activa de módulos).

---

## 2. Reglas de proceso (no negociables)

1. **Migraciones locales primero.** Todos los archivos SQL nacen en `supabase/migrations/` y se autoran contra la instancia Docker local. Solo se ejecuta `supabase db push` contra Cloud cuando la migración está validada localmente.
2. **Sin Table Editor.** Ninguna tabla se crea o modifica desde el Table Editor del Studio en Cloud. La única fuente de verdad del esquema son los archivos de migración versionados en git.
3. **Un solo operador por `db push`.** Solo una persona ejecuta `supabase db push` en cada sprint para evitar colisiones de migración. El orden es: local → staging (si existe) → Cloud.
4. **Sin `db push --force`.** Siempre se usa el flujo normal; `--force` está prohibido salvo emergencia aprobada explícitamente.
5. **Sin editar en el Studio Cloud.** Cualquier cambio de esquema realizado manualmente en el Studio Cloud queda fuera del historial de migraciones y genera drift irreversible.
6. **Conectividad remota resuelta antes de `db push`.** El error de transporte al conectar a PostgreSQL remoto (`migration list --linked` falla) debe resolverse antes de aplicar cualquier migración a Cloud. Trabajar exclusivamente en local hasta entonces.
7. **Auth y roles es la primera migración productiva.** El orden conceptual de migraciones (§14) asegura que extensiones, enums, maestros y Auth se crean antes que las tablas operativas.

---

## 3. Decisiones confirmadas

| # | Decisión | Detalle |
|---|---|---|
| 1 | Un proveedor puede tener varias granjas | Tabla `farms` separada de `suppliers` |
| 2 | Pedido sanitario: una ruta, un pedido | `routes.order_id` + FKs compuestas en `route_load_lines` impiden mezcla de pedidos |
| 3 | Densidad: entero 1–15, aves por jaba | `CHECK (density BETWEEN 1 AND 15)` en `purchase_order_lines` y `route_load_lines` |
| 4 | Solo Comprador edita precio por kg | Enforced por trigger `trg_price_guard` (RLS es row-level, no column-level) |
| 5 | Solo Admin ajusta precio tras el cierre | Mismo trigger: `auth_has_role('comprador','administrador')` |
| 6 | Chofer no edita precio ni programación | Mismo trigger |
| 7 | Rutas completadas/canceladas son inmutables | Trigger `trg_route_lock` + restricción de borrado |
| 8 | `reference_amount` y `difference` son columnas generadas | `GENERATED ALWAYS AS ... STORED` |
| 9 | `uuid` PKs + `legacy_id` para migración | Todos los maestros y entidades operativas |
| 10 | Enums nativos solo para conjuntos estables | Estados de pedido y ruta: `text + CHECK` (modificables sin cirugía de tipo) |
| 11 | RLS default-deny | Toda tabla nueva: `ENABLE ROW LEVEL SECURITY` sin políticas permisivas hasta Fase 3 |
| 12 | Sin JSONB en el núcleo | Solo `audit_logs.diff` (variante sin esquema por definición) |
| 13 | `numeric(14,2)` para dinero | Nunca `float` ni `real` |
| 14 | Local-first | Docker → validar → push a Cloud; sin drift de Studio; sin `db push --force` |
| 15 | `DRIVERS_MASTER` key activa en localStorage | Clave real: `aveliza_drivers_master_official`; `legacy_id` de `drivers` mapeará ese valor |

### Decisiones de Auth y roles (Fase 3)

| # | Decisión | Detalle |
|---|---|---|
| 16 | Alta de usuarios exclusivamente administrativa | Registro público deshabilitado en Supabase Auth (`enable_signup = false` en config) |
| 17 | Un usuario, un rol | `profiles.role app_role NULL`; no existe tabla `user_roles` |
| 18 | Enum definitivo: `public.app_role` | Valores: `administrador`, `comprador`, `programador_t1`, `chofer` |
| 19 | Rol almacenado en `profiles.role` | Columna única en `profiles`; no hay tabla separada de roles |
| 20 | `profiles.is_active` controla acceso operativo | `false` por defecto; solo Admin puede activar un perfil |
| 21 | Perfil recién creado tiene `role NULL` e `is_active false` | El Admin asigna rol y activa manualmente; sin rol asignado el usuario no puede operar |
| 22 | Comprador consulta todos los pedidos del área | RLS: SELECT en `purchase_orders` sin filtro de `created_by` para el rol `comprador` |
| 23 | Comprador puede leer en modo lectura el estado de rutas vinculadas a pedidos | RLS: SELECT en `routes` WHERE `order_id IN (SELECT id FROM purchase_orders)` para `comprador` |
| 24 | Programador T1 no registra ni confirma carga real | Programador T1 no tiene escritura sobre `real_jabas` ni puede marcar `confirmed = true` |
| 25 | Solo Chofer registra y confirma carga real | RLS + trigger garantizan que únicamente el rol `chofer` puede escribir `real_jabas` y `confirmed` |
| 26 | Administrador no edita cargas confirmadas en flujo normal | Una corrección excepcional queda para un flujo futuro auditado (fuera de alcance actual) |
| 27 | Un chofer del catálogo puede existir sin usuario Auth | `drivers.profile_id` permanece nullable indefinidamente; no hay `SET NOT NULL` en Fase 3 |
| 28 | Solo chofer vinculado a `profiles` puede acceder a Mi Carga | RLS en `routes`: `driver_id IN (SELECT id FROM drivers WHERE profile_id = auth.uid())` |
| 29 | El usuario puede cambiar `display_name` mediante operación limitada | RPC `set_display_name` o política UPDATE restringida a `display_name` en `profiles` |
| 30 | El email se modifica mediante Supabase Auth y validación | No hay UPDATE directo de email en `profiles`; se lee de `auth.users` |
| 31 | Un usuario inactivo (`is_active = false`) ve pantalla suspendida y se cierra su sesión | El frontend verifica `is_active` al cargar la sesión; el backend rechaza operaciones |
| 32 | Recuperación de contraseña incluida en esta fase | Supabase Auth `resetPasswordForEmail`; flujo estándar |
| 33 | MFA fuera de alcance | No se implementa en Fase 3 |
| 34 | Email visible solo para el propio usuario y Administradores | RLS en la consulta de `profiles`: `id = auth.uid() OR auth_has_role('administrador')` |
| 35 | El frontend nunca es la única barrera de autorización | Toda restricción de rol se duplica en trigger o política RLS |
| 36 | `localStorage` no es fuente de verdad para rol ni permisos | El rol se lee de `profiles.role` en cada sesión activa |

---

## 4. Decisiones pendientes (bloquean SQL)

| # | Pregunta | Impacto |
|---|---|---|
| A | ¿La granja se registra a nivel de ruta o de pedido? | FK `farm_id` en `routes` o en `purchase_orders` |
| B | ¿`price_category` (0–4) implica una tarifa con valor monetario? | Si sí → tabla `price_categories`; si no → solo etiqueta con `CHECK` |
| C | ¿Diferencia positiva (sobre-recojo) es válida? ¿El excedente reduce saldo de otra ruta? | Lógica de `v_order_balance` y si `Σreal > solicitado` es error o estado |
| D | ¿Estados completos de pedido y ruta? | Ver §8 para lista propuesta; confirmar inclusión de `en_curso`, `con_diferencia`, etc. |
| E | ¿Densidad legacy `0.85` (fraccionaria)? | Coercionar a `1` en migración vs. columna de cuarentena `legacy_density NUMERIC` |

---

## 5. Entidades y tablas

### 5.0 Auth (Fase 3)

#### `profiles`

Esta tabla extiende `auth.users` de Supabase. Se crea automáticamente al registrar un usuario mediante trigger en `auth.users`.

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK, REFERENCES `auth.users(id)` ON DELETE CASCADE |
| `display_name` | `text` | NULL (editable por el usuario vía `set_display_name`) |
| `role` | `app_role` | NULL (asignado por Admin; NULL = sin acceso operativo) |
| `is_active` | `boolean` | NOT NULL, DEFAULT false |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger `set_updated_at` |

**Notas:**
- El email no se almacena en `profiles`; se lee de `auth.users.email`. Solo es visible para el propio usuario y Admin (Decisión 34).
- `role NULL` + `is_active false` es el estado inicial de todo perfil nuevo (Decisión 21).
- Solo Admin puede cambiar `role` e `is_active` (enforced por RLS y trigger).
- `display_name` puede actualizarse mediante RPC `set_display_name` (Decisión 29).
- El email se cambia vía Supabase Auth directamente; no hay columna `email` en `profiles` (Decisión 30).

### 5.1 Maestros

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
| `updated_at` | `timestamptz` | trigger `set_updated_at` |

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

Índices únicos de flota (ver §7): una asignación activa predeterminada por chofer; un vehículo activo por una sola asignación; una carreta activa por una sola asignación.

#### `price_categories` *(condicional — Decisión B)*
| Columna | Tipo | Restricción |
|---|---|---|
| `category` | `smallint` | PK, CHECK (0..4) |
| `price_kg` | `numeric(10,4)` | NOT NULL |
| `valid_from` | `date` | NOT NULL |
| `created_at` | `timestamptz` | DEFAULT now() |

### 5.2 Operativas

#### `purchase_orders`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `legacy_id` | `text` | UNIQUE NULL |
| `supplier_id` | `uuid` | NOT NULL, FK → `suppliers(id)` RESTRICT |
| `farm_id` | `uuid` | NULL*, FK → `farms(id)` RESTRICT *(si Decisión A → pedido)* |
| `date` | `date` | NOT NULL |
| `status` | `text` | NOT NULL, CHECK ('borrador','sin_ruta','parcial','programado','en_curso','completado','con_diferencia','anulado'), DEFAULT 'borrador' |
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
| `reference_amount` | `numeric(14,2)` | GENERATED ALWAYS AS `(requested_jabas * density * selected_weight_min * unit_price) STORED` |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

Constraints adicionales:
- `UNIQUE (order_id, id)` — habilita FK compuesta desde `route_load_lines`
- `UNIQUE (id, product_id)` — habilita FK compuesta de producto

#### `routes`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `order_id` | `uuid` | NOT NULL, FK → `purchase_orders(id)` RESTRICT |
| `farm_id` | `uuid` | NULL*, FK → `farms(id)` RESTRICT *(si Decisión A → ruta)* |
| `assignment_id` | `uuid` | NULL, FK → `driver_vehicle_assignments(id)` RESTRICT |
| `driver_id` | `uuid` | NULL, FK → `drivers(id)` RESTRICT |
| `status` | `text` | NOT NULL, CHECK ('programada','en_movimiento','en_granja','en_carga','en_despacho','retraso','completada','cerrada_con_diferencia','cancelada'), DEFAULT 'programada' |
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

Constraint adicional: `UNIQUE (id, order_id)` — habilita FK compuesta desde `route_load_lines`.

#### `route_load_lines`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `route_id` | `uuid` | NOT NULL, FK → `routes(id)` CASCADE |
| `order_id` | `uuid` | NOT NULL (redundante controlada para FK compuesta) |
| `order_line_id` | `uuid` | NOT NULL, FK → `purchase_order_lines(id)` RESTRICT |
| `product_id` | `uuid` | NOT NULL, FK → `products(id)` RESTRICT |
| `programmed_jabas` | `integer` | NOT NULL, DEFAULT 0 |
| `real_jabas` | `integer` | NULL |
| `density` | `smallint` | NOT NULL, CHECK (density BETWEEN 1 AND 15) |
| `selected_weight_min` | `numeric(5,2)` | NOT NULL |
| `selected_weight_max` | `numeric(5,2)` | NOT NULL |
| `price_kg` | `numeric(10,4)` | NOT NULL, DEFAULT 0 |
| `difference` | `integer` | GENERATED ALWAYS AS `(COALESCE(real_jabas, 0) - programmed_jabas) STORED` |
| `confirmed` | `boolean` | NOT NULL, DEFAULT false |
| `observation` | `text` | |
| `created_at` | `timestamptz` | DEFAULT now() |
| `updated_at` | `timestamptz` | trigger |

FKs compuestas (garantía de integridad cruzada):
- `(route_id, order_id) → routes(id, order_id)` — ruta y línea comparten el mismo pedido
- `(order_id, order_line_id) → purchase_order_lines(order_id, id)` — línea de carga pertenece al pedido correcto
- `(order_line_id, product_id) → purchase_order_lines(id, product_id)` — el producto no cambia en la línea

#### `route_events`
| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK |
| `route_id` | `uuid` | NOT NULL, FK → `routes(id)` CASCADE |
| `event_type` | `text` | NOT NULL, CHECK ('estado_cambiado','observacion','diferencia_registrada','carga_confirmada','ruta_completada','ruta_cancelada','admin_override') |
| `payload` | `jsonb` | |
| `created_by` | `uuid` | NULL, FK → `profiles(id)` |
| `created_at` | `timestamptz` | DEFAULT now() |

---

## 6. Relaciones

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
auth.users ──< profiles                  (ON DELETE CASCADE)
profiles ──< drivers.profile_id          (nullable; chofer puede existir sin Auth — Decisión 27)
profiles ──< purchase_orders.created_by  (Fase 3)
profiles ──< route_events.created_by     (Fase 3)
```

---

## 7. Enums y dominios de estado

### Enums nativos (conjuntos pequeños y estables)

| Enum | Valores | Nota |
|---|---|---|
| `entity_status` | `activo`, `inactivo` | |
| `app_role` | `administrador`, `comprador`, `programador_t1`, `chofer` | Nombre definitivo (Decisión 18); no se llama `user_role` |
| `driver_status` | `activo`, `inactivo`, `suspendido` | |
| `assignment_status` | `activa`, `inactiva`, `vencida` | |

### Dominios por `text + CHECK` (estados sujetos a cambio)

| Dominio | Valores válidos |
|---|---|
| `purchase_orders.status` | `borrador`, `sin_ruta`, `parcial`, `programado`, `en_curso`, `completado`, `con_diferencia`, `anulado` |
| `routes.status` | `programada`, `en_movimiento`, `en_granja`, `en_carga`, `en_despacho`, `retraso`, `completada`, `cerrada_con_diferencia`, `cancelada` |
| `route_events.event_type` | ver §5.2 `route_events` |

---

## 8. Restricciones de integridad

### Estructurales (BD garantiza sin código de app)

| # | Tabla | Constraint |
|---|---|---|
| R1 | `route_load_lines` | FK compuesta `(route_id, order_id)→routes` — línea no puede pertenecer a pedido distinto al de su ruta |
| R2 | `route_load_lines` | FK compuesta `(order_id, order_line_id)→purchase_order_lines` |
| R3 | `route_load_lines` | FK compuesta `(order_line_id, product_id)→purchase_order_lines` |
| R4 | `purchase_order_lines` | CHECK `density BETWEEN 1 AND 15` |
| R5 | `route_load_lines` | CHECK `density BETWEEN 1 AND 15` |
| R6 | `products` | CHECK `weight_max >= weight_min` |
| R7 | `driver_vehicle_assignments` | UNIQUE PARTIAL `(driver_id) WHERE is_default AND status='activa'` |
| R8 | `driver_vehicle_assignments` | UNIQUE PARTIAL `(vehicle_id) WHERE status='activa'` |
| R9 | `driver_vehicle_assignments` | UNIQUE PARTIAL `(trailer_id) WHERE status='activa' AND trailer_id IS NOT NULL` |
| R10 | `purchase_order_lines` | UNIQUE `(order_id, id)` |
| R11 | `purchase_order_lines` | UNIQUE `(id, product_id)` |
| R12 | `routes` | UNIQUE `(id, order_id)` |

### Por trigger (PL/pgSQL)

| Trigger | Tabla | Qué garantiza |
|---|---|---|
| `trg_route_lock` | `routes` | Si `locked=true`: rechaza edición de campos operativos, prohíbe `locked→false`, permite borrado solo en `status='programada'` |
| `trg_load_line_confirmed` | `route_load_lines` | Si `confirmed=true`: rechaza cambios en `real_jabas`, prohíbe `confirmed→false` salvo RPC admin |
| `trg_price_guard` | `purchase_order_lines`, `route_load_lines` | Cambio de precio solo si `auth_has_role('comprador','administrador')` |
| `trg_no_overassign` | `route_load_lines` | Constraint deferrable: `Σprogrammed_jabas ≤ requested_jabas` por `order_line_id` (excluye canceladas) |

---

## 9. Snapshots

Al programar una ruta, estos valores se copian en `routes` para preservar el historial aunque los maestros cambien:

| Campo snapshot | Origen |
|---|---|
| `driver_name` | `drivers.name` |
| `truck_plate` | `vehicles.plate` |
| `trailer_plate` | `trailers.plate` |
| `carrier_name` | `carriers.name` |
| `farm_name` | `farms.name` |

---

## 10. Columnas calculadas

| Tabla | Columna | Expresión |
|---|---|---|
| `purchase_order_lines` | `reference_amount` | `requested_jabas * density * selected_weight_min * unit_price` — `GENERATED ALWAYS AS STORED numeric(14,2)` |
| `route_load_lines` | `difference` | `COALESCE(real_jabas, 0) - programmed_jabas` — `GENERATED ALWAYS AS STORED integer` |

---

## 11. Índices

### Por FK (Postgres no los crea automáticamente)

```
farms(supplier_id)
drivers(carrier_id), drivers(profile_id)
driver_vehicle_assignments(driver_id, vehicle_id, trailer_id, carrier_id)
purchase_order_lines(order_id, product_id)
routes(order_id, farm_id, driver_id, assignment_id)
route_load_lines(route_id, order_id, order_line_id, product_id)
route_events(route_id)
```

### Compuestos

```
routes(order_id, status)                     — saldo pendiente de pedido
route_load_lines(order_line_id, confirmed)   — líneas por confirmar
purchase_order_lines(order_id, product_id)
```

### Parciales

```
purchase_orders WHERE status NOT IN ('completado','anulado')
routes WHERE locked = false
driver_vehicle_assignments WHERE is_default AND status = 'activa'
drivers WHERE status = 'activo'
```

---

## 12. Vistas

| Vista | Descripción |
|---|---|
| `v_order_totals` | Por pedido: `requested_jabas`, `assigned_jabas`, `real_jabas`, `pending_jabas = GREATEST(0, ...)` |
| `v_route_totals` | Por ruta: `total_programmed`, `total_real`, `total_difference` |
| `v_order_balance` | Combina ambas; `pending_pickup = GREATEST(0, requested − Σreal)` para evitar negativos en sobre-recojo |

---

## 13. Funciones / RPC previstas

| RPC | Qué hace |
|---|---|
| `create_order(header, lines[])` | Crea pedido + líneas atómicamente |
| `assign_route(route_id, lines[])` | Valida saldo (`SELECT FOR UPDATE`), inserta `route_load_lines`, actualiza estado del pedido |
| `confirm_load(route_id, lines[])` | Registra `real_jabas`, marca `confirmed=true`, dispara evento |
| `complete_route(route_id)` | Marca ruta como `completada`/`cerrada_con_diferencia`, activa `locked=true`, actualiza pedido |
| `cancel_route(route_id, reason)` | Cancela ruta, devuelve jabas al saldo, registra evento |
| `set_line_price(line_id, price, table)` | Cambia precio validando rol del llamante |
| `auth_has_role(role app_role)` | Helper `SECURITY DEFINER` que lee `profiles.role WHERE id = auth.uid()` y verifica `is_active = true` (Fase 3) |
| `set_display_name(name text)` | Permite al usuario actualizar su propio `profiles.display_name`; no toca rol ni `is_active` (Fase 3) |

---

## 14. Orden de migraciones

```
00  extensiones
      pgcrypto (gen_random_uuid)
      btree_gist (EXCLUDE para solapamiento de vigencias en asignaciones)

01  enums y helpers
      entity_status, app_role, driver_status, assignment_status  (enums nativos — ver §7)
      set_updated_at()  (función trigger reutilizable)

02  products
03  carriers
04  suppliers
05  farms                        (FK suppliers RESTRICT)
06  drivers                      (FK carriers; profile_id NULL → Fase 3)
07  vehicles
08  trailers
09  driver_vehicle_assignments   (FKs + UNIQUE PARTIAL flota)
10  price_categories             [CONDICIONAL — Decisión B]
11  purchase_orders              (FK suppliers; created_by NULL → Fase 3; status text+CHECK)
12  purchase_order_lines         (FK CASCADE + RESTRICT; UNIQUE compuestos; GENERATED; CHECK densidad)
13  routes                       (FK RESTRICT; farm_id posición depende de Decisión A; UNIQUE (id,order_id); snapshots)
14  route_load_lines             (FKs simples + FKs compuestas; GENERATED; CHECK densidad)
15  route_events                 (FK routes CASCADE; event_type text+CHECK)
16  índices                      (todos los de FK + compuestos + parciales — ver §11)
17  vistas                       (v_order_totals, v_route_totals, v_order_balance)
18  triggers                     (trg_route_lock, trg_load_line_confirmed, trg_price_guard, trg_no_overassign, set_updated_at en todas las tablas)
19  RPC                          (create_order, assign_route, confirm_load, complete_route, cancel_route, set_line_price)

──── Fase 3 — Auth y roles (primera migración productiva) ──────────────────────
20  profiles
        id REFERENCES auth.users(id) ON DELETE CASCADE
        display_name text NULL
        role app_role NULL                    — NULL hasta que Admin asigne
        is_active boolean NOT NULL DEFAULT false
        trigger: crear perfil al insertar en auth.users (AFTER INSERT ON auth.users)
        trigger: set_updated_at

21  auth_has_role(role app_role) RETURNS boolean
        SECURITY DEFINER
        lee profiles.role WHERE id = auth.uid() AND is_active = true
        (no existe tabla user_roles — Decisión 17/19)

22  set_display_name(name text)
        RPC para que el usuario actualice su display_name
        solo modifica profiles.display_name WHERE id = auth.uid()

23  purchase_orders.created_by   SET NOT NULL (con backfill antes)
        drivers.profile_id permanece NULL — no se fuerza NOT NULL (Decisión 27)

24  RLS policies
        default-deny ya activo desde la migración de cada tabla
        aquí se añaden políticas permisivas usando auth_has_role()
        condición base en todas las políticas: is_active = true (leer de profiles)

──── Fase 9 ────────────────────────────────────────────────────────────────────
26  file_evidence                (FK routes RESTRICT; metadata de R2)

──── Fase 10 ───────────────────────────────────────────────────────────────────
27  audit_logs                   (diff JSONB; append-only; sin FK operativas)
28  notifications                (FK profiles)
29  Realtime publications        (solo routes y route_load_lines; requiere RLS activo)
```

---

## 15. Estrategia RLS

### Fase 2 (actual): default-deny sin políticas activas

Cada tabla se crea con `ENABLE ROW LEVEL SECURITY`. Sin ninguna `POLICY` permisiva, el resultado es denegación total para `authenticated`. Solo `service_role` puede leer/escribir (usado exclusivamente en migraciones y Edge Functions, nunca en el bundle del cliente).

### Fase 3: políticas por rol de negocio

`auth_has_role(role app_role)` es el helper central (`SECURITY DEFINER`, lee `profiles.role` y verifica `is_active = true`).

**Condición base** de toda política para `authenticated`: el perfil debe tener `is_active = true`. Un usuario con `is_active = false` recibe denegación total idéntica a la del estado default-deny.

| Tabla | Lectura (SELECT) | Escritura (INSERT/UPDATE) | Nota |
|---|---|---|---|
| Maestros | `authenticated` con `is_active` | Admin / Comprador (según tabla) | `status='activo'` para no-Admin |
| `purchase_orders` | Admin, Comprador (todos del área), Programador | Comprador, Admin | Comprador ve **todos** los pedidos, sin filtro por `created_by` (Decisión 22) |
| `purchase_order_lines` | igual que pedidos | igual | `unit_price` protegido por trigger `trg_price_guard` |
| `routes` | Admin, Programador, Chofer (solo las suyas) | Programador, Admin | `locked=true` → trigger rechaza; Comprador puede leer rutas de sus pedidos (Decisión 23) |
| `route_load_lines` | igual que routes | **Solo Chofer** (`real_jabas`, `confirmed`, antes de `confirmed=true`) | Programador T1 **no tiene escritura** sobre carga real (Decisión 24/25); `price_kg` protegido por trigger |
| `route_events` | todos los que ven la ruta | sistema vía RPC | Solo INSERT |
| `farms` | todos los `authenticated` con `is_active` | Admin | |
| `profiles` | Solo propio (`id = auth.uid()`) + Admin | Solo propio para `display_name`; Admin para `role` e `is_active` | Email no almacenado aquí; `role`/`is_active` solo por Admin |

Política de Chofer en `routes`:
```sql
driver_id IN (SELECT id FROM drivers WHERE profile_id = auth.uid())
```
`drivers.profile_id` es nullable (Decisión 27). Un chofer sin `profile_id` no puede autenticarse y no activa esta política.

---

## 16. Estrategia de migración desde localStorage

### Principio

Los datos de `localStorage` se leen una sola vez, se transforman en el cliente y se insertan vía RPC. El frontend sigue usando `localStorage` hasta que la migración esté validada.

### Mapeo de claves

| `STORAGE_KEYS` | Tabla destino | Notas |
|---|---|---|
| `PRODUCTS` | `products` | `id_producto→legacy_id`; `peso_min/max→weight_min/max` |
| `SUPPLIERS` | `suppliers` + `farms` | `granja` de cada proveedor genera fila en `farms` |
| `CARRIERS` | `carriers` | Directo |
| `DRIVERS_MASTER` (`aveliza_drivers_master_official`) | `drivers` | `carrier` string → lookup `carriers.id` |
| `ASSIGNMENTS` | `driver_vehicle_assignments` | Dividir truck + trailer primero |
| `VEHICLES` (`aveliza_unidades`) | `vehicles` + `trailers` | `Unidad.id → vehicles.plate`; `Unidad.trailer → trailers.plate` |
| `ORDERS` | `purchase_orders` + `purchase_order_lines` | `products[]→lines`; density 0.85 → ver Decisión E |
| `ROUTES` | `routes` + `route_load_lines` + `route_events` | `loadLines[]→route_load_lines`; estados → nuevo CHECK |

### Nota E — Densidad legacy `0.85`

`normalizeRoutes` en `src/utils/routes.ts` inicializa plantillas con `density: 0.85`. El CHECK `BETWEEN 1 AND 15` rechazará estos registros.

**Opciones:**
1. Coerción: `GREATEST(1, ROUND(density_legacy)::smallint)` → `0.85 → 1`. Pérdida controlada.
2. Cuarentena: columna adicional `legacy_density numeric` sin CHECK durante la migración; limpiar después.

Decisión E pendiente. **La migración de datos no puede comenzar sin resolverla.**

### Orden de inserción (respeta FKs)

```
1. products
2. carriers
3. suppliers → farms (misma transacción)
4. vehicles → trailers
5. drivers (lookup carriers)
6. driver_vehicle_assignments (lookup drivers, vehicles, trailers, carriers)
7. purchase_orders (lookup suppliers)
8. purchase_order_lines (lookup purchase_orders, products)
9. routes (lookup purchase_orders, farms, drivers, assignments)
10. route_load_lines (lookup routes, purchase_order_lines, products)
```

---

## 17. Dependencias futuras — Cloudflare R2

- Tabla `file_evidence` (Fase 9): `storage_path`, `content_type`, `size_bytes`, `uploaded_by`, FK a `routes`.
- Bucket R2: acceso privado, URLs firmadas (expiración corta).
- El frontend recibe solo la URL firmada, nunca credenciales R2.
- Token R2 y `SUPABASE_SERVICE_ROLE_KEY` solo en Edge Functions / backend; nunca en el bundle del cliente.
- Sin acoplamiento FK directo entre `file_evidence` y tablas operativas salvo `routes.id` RESTRICT.

---

## 18. Dependencias futuras — Realtime

- Se habilitará `supabase_realtime` publication solo en:
  - `routes` — cambios de estado para Programador T1 y Chofer
  - `route_load_lines` — actualización de carga real en tiempo real
- No se activa en maestros (cambios infrecuentes).
- **Requiere RLS activo (Fase 3) antes de activar publicaciones.** Sin RLS un suscriptor autenticado vería todas las filas.
- La lógica de suscripción irá en `src/services/`, no en componentes.

---

## 19. Riesgos y alertas

| # | Riesgo | Severidad | Mitigación |
|---|---|---|---|
| M1 | Migrar datos sin resolver Decisión E (density 0.85) | 🔴 Crítico | No ejecutar migración de datos hasta confirmar coerción o cuarentena |
| M2 | Error de transporte al conectar PostgreSQL remoto (`migration list --linked` falla) | 🔴 Crítico | Resolver antes de cualquier `db push`; trabajar exclusivamente en local hasta entonces |
| M3 | Autorar migraciones directamente contra Cloud | 🔴 Crítico | Local-first siempre; sin `db push --force`; sin editar en Studio Cloud |
| M4 | FK compuestas en `route_load_lines` — Studio Cloud puede no mostrarlas visualmente | 🟠 Alto | Verificar post-migración via `\d route_load_lines` en psql |
| M5 | Decisión A sin resolver — `farm_id` en pedido o ruta | 🟠 Alto | Migraciones 11 y 13 bloquean hasta resolverla |
| M6 | `btree_gist` puede no estar disponible en el plan Supabase actual | 🟡 Medio | Verificar antes de usar EXCLUDE; fallback: UNIQUE PARTIAL |
| M7 | `DRIVERS_MASTER` usa clave `aveliza_drivers_master_official` (no convencional) | 🟡 Medio | `legacy_id` debe preservar ese valor exacto; no renombrar la clave de localStorage |
| M8 | `Unidad` acopla camión + carreta — debe dividirse en `vehicles` + `trailers` | 🟡 Medio | Verificar placas únicas antes de insertar |
| M9 | Realtime sin RLS expone todas las filas | 🟡 Medio | No activar publicaciones hasta Fase 3 |
| M10 | `supabase gen types` genera tipos del esquema actual — si corre antes de migraciones, queda vacío | ⚪ Bajo | Correr `gen types` solo después de validar todas las migraciones |

---

*Documento fuente de verdad para la arquitectura. Ninguna tabla de negocio existe en la BD aún.*
*Próxima actualización: al resolver las Decisiones A–E pendientes y antes de escribir el primer archivo SQL.*
*Decisiones de Auth (16–36) incorporadas y aprobadas — listas para migración.*
