# Arquitectura de Base de Datos — Aveliza SaaS (Supabase / PostgreSQL)

> **Historical document.** Written 2026-07-27 (v5), when "ninguna tabla de negocio existe todavía en el esquema remoto". Cloud today has 25 business tables, 60 RPCs and full RLS across every domain listed in this document's pending-decisions section. For the current source of truth see [docs/DATABASE.md](DATABASE.md) and [docs/ARCHITECTURE.md](ARCHITECTURE.md). Kept for its historical record of the approved general/Auth decisions (§ confirmed decisions table).

**Estado:** Aprobada — primera migración aplicada en Cloud; segunda migración validada en local
**Fase actual:** 3 (Auth y roles) — migraciones Auth completadas; pendiente frontend Fase 3
**Versión del documento:** v5 (segunda migración `auth_function_privilege_hardening` documentada)
**Última revisión:** 2026-07-27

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
| 5 | Solo Admin ajusta precio tras el cierre | Mismo trigger: verifica `current_user_role() IN ('buyer','administrator')` |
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
| 18 | Enum definitivo: `public.app_role` | Slugs técnicos (PostgreSQL/TypeScript): `administrator`, `buyer`, `t1_programmer`, `driver`. Etiquetas UI: Administrador / Usuario Comprador / Programador T1 / Chofer |
| 19 | Rol almacenado en `profiles.role` | Columna única en `profiles`; no hay tabla separada de roles |
| 20 | `profiles.is_active` controla acceso operativo | `false` por defecto; solo Admin puede activar un perfil |
| 21 | Perfil recién creado tiene `role NULL` e `is_active false` | El Admin asigna rol y activa manualmente; sin rol asignado el usuario no puede operar |
| 22 | Comprador consulta todos los pedidos del área | RLS: SELECT en `purchase_orders` sin filtro de `created_by` para el rol `buyer` |
| 23 | Comprador puede leer en modo lectura el estado de rutas vinculadas a pedidos | RLS: SELECT en `routes` WHERE `order_id IN (SELECT id FROM purchase_orders)` para `buyer` |
| 24 | Programador T1 no registra ni confirma carga real | Programador T1 no tiene escritura sobre `real_jabas` ni puede marcar `confirmed = true` |
| 25 | Solo Chofer registra y confirma carga real | RLS + trigger garantizan que únicamente el rol `driver` puede escribir `real_jabas` y `confirmed` |
| 26 | Administrador no edita cargas confirmadas en flujo normal | Una corrección excepcional queda para un flujo futuro auditado (fuera de alcance actual) |
| 27 | Un chofer del catálogo puede existir sin usuario Auth | `drivers.profile_id` permanece nullable indefinidamente; no hay `SET NOT NULL` en Fase 3 |
| 28 | Solo chofer vinculado a `profiles` puede acceder a Mi Carga | RLS en `routes`: `driver_id IN (SELECT id FROM drivers WHERE profile_id = auth.uid())` |
| 29 | El usuario puede cambiar `display_name` mediante operación limitada | **Exclusivamente** RPC `set_display_name` (exige usuario activo; no hay política UPDATE directa sobre `profiles`; no genera auditoría) |
| 30 | El email se modifica mediante Supabase Auth y validación | No hay columna `email` en `profiles`; `auth.users` es la única fuente de verdad |
| 31 | Un usuario inactivo (`is_active = false`) ve pantalla suspendida y se cierra su sesión | El frontend verifica `is_active` al cargar la sesión; el backend rechaza operaciones |
| 32 | Recuperación de contraseña incluida en esta fase | Supabase Auth `resetPasswordForEmail`; flujo estándar |
| 33 | MFA fuera de alcance | No se implementa en Fase 3 |
| 34 | Email visible solo para el propio usuario y Administradores | El email vive en `auth.users`, no en `profiles`. El usuario lee el suyo desde la sesión Auth; los Administradores consultarán emails ajenos mediante una futura Edge Function administrativa (no vía JOIN en Fase 3) |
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
- El email **no se almacena** en `profiles`; `auth.users` es la única fuente de verdad. El usuario lee su propio email desde la sesión Auth; los Administradores consultarán emails de otros usuarios mediante una **futura Edge Function administrativa** (no vía JOIN en esta fase) (Decisiones 30 y 34).
- `role NULL` + `is_active false` es el estado inicial de todo perfil nuevo (Decisión 21).
- Solo Admin puede cambiar `role` e `is_active`, exclusivamente vía RPC `admin_set_user_role` / `admin_set_user_active`. No existe política UPDATE directa sobre `profiles`.
- `display_name` se actualiza **exclusivamente** mediante RPC `set_display_name` (Decisión 29); la RPC exige que el usuario esté activo, solo toca `display_name` y **no** registra auditoría.

#### `profile_access_audit`

Registro inmutable de cambios administrativos de rol y estado. Solo el sistema (RPC `SECURITY DEFINER`) puede insertar; nadie puede modificar ni borrar. `profile_id` y `actor_user_id` son **snapshots técnicos de identidad sin FK**: se preservan aunque se elimine el `auth.users` o `profiles` referenciado.

| Columna | Tipo | Restricción |
|---|---|---|
| `id` | `uuid` | PK, `gen_random_uuid()` |
| `profile_id` | `uuid` | NOT NULL, **sin FK** (snapshot de identidad del sujeto) |
| `actor_user_id` | `uuid` | NOT NULL, **sin FK** (snapshot de identidad del Admin que actuó) |
| `action` | `text` | NOT NULL, CHECK ('set_role', 'set_active') |
| `old_role` | `app_role` | NULL |
| `new_role` | `app_role` | NULL |
| `old_is_active` | `boolean` | NULL |
| `new_is_active` | `boolean` | NULL |
| `correlation_id` | `uuid` | NULL (trace opcional no autoritativo) |
| `created_at` | `timestamptz` | DEFAULT now() |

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
| `app_role` | `administrator`, `buyer`, `t1_programmer`, `driver` | Slugs técnicos PostgreSQL/TypeScript (Decisión 18); no se llama `user_role`. Etiquetas UI: Administrador / Usuario Comprador / Programador T1 / Chofer |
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
| `trg_price_guard` | `purchase_order_lines`, `route_load_lines` | Cambio de precio solo si `current_user_role() IN ('buyer','administrator')` |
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

### Fase 3 — Auth (se crean en esta fase)

| Función | Tipo | Qué hace |
|---|---|---|
| `current_user_role()` | Helper `SECURITY DEFINER` | Devuelve `profiles.role` del usuario autenticado actual; NULL si no tiene rol |
| `is_active_user()` | Helper `SECURITY DEFINER` | Devuelve `profiles.is_active` del usuario actual |
| `is_admin()` | Helper `SECURITY DEFINER` | Shortcut: `current_user_role() = 'administrator' AND is_active_user()` |
| `admin_set_user_role(target_id, new_role)` | RPC (solo Admin) | Cambia `profiles.role`; inserta fila en `profile_access_audit` |
| `admin_set_user_active(target_id, active)` | RPC (solo Admin) | Cambia `profiles.is_active`; inserta fila en `profile_access_audit` |
| `set_display_name(name text)` | RPC (usuario propio) | Actualiza `profiles.display_name WHERE id = auth.uid()`; exige `is_active_user()`; no toca rol/`is_active`/email; **no** inserta en `profile_access_audit` |

### Fases 5–6 — Operativas (se crean cuando existan las tablas)

| RPC | Fase | Qué hace |
|---|---|---|
| `create_order(header, lines[])` | 5 | Crea pedido + líneas atómicamente |
| `assign_route(route_id, lines[])` | 6 | Valida saldo (`SELECT FOR UPDATE`), inserta `route_load_lines`, actualiza estado del pedido |
| `confirm_load(route_id, lines[])` | 6 | Registra `real_jabas`, marca `confirmed=true`, dispara evento |
| `complete_route(route_id)` | 6 | Marca ruta como `completada`/`cerrada_con_diferencia`, activa `locked=true`, actualiza pedido |
| `cancel_route(route_id, reason)` | 6 | Cancela ruta, devuelve jabas al saldo, registra evento |
| `set_line_price(line_id, price, table)` | 6 | Cambia precio validando `current_user_role()` del llamante |

---

## 14. Orden de migraciones

> El Cloud está vacío. La Fase 3 es la primera migración que se ejecutará.
> Las fases 4–6 crean las tablas de dominio y operativas, que no existen aún.
> No se deben escribir policies ni ALTER TABLE sobre tablas inexistentes.

```
──── Fase 3 — Auth y roles (primera migración — Cloud vacío) ────────────────────

F3-01  CREATE TYPE public.app_role AS ENUM
           ('administrator', 'buyer', 't1_programmer', 'driver')
           -- UI labels: administrator→Administrador, buyer→Usuario Comprador,
           --            t1_programmer→Programador T1, driver→Chofer

F3-02  CREATE TABLE public.profiles
           id                uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE
           display_name      text NULL
           role              public.app_role NULL   — NULL = sin acceso operativo (Decisión 21)
           is_active         boolean NOT NULL DEFAULT false
           created_at        timestamptz NOT NULL DEFAULT now()
           updated_at        timestamptz NOT NULL DEFAULT now()
           role_changed_at   timestamptz NULL
           status_changed_at timestamptz NULL
           updated_by        uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL
           CONSTRAINT profiles_active_requires_role CHECK (is_active = false OR role IS NOT NULL)
           -- SIN columna email: auth.users es la única fuente de verdad (Decisiones 30, 34)
           ENABLE ROW LEVEL SECURITY

F3-03  CREATE TABLE public.profile_access_audit
           id             uuid PRIMARY KEY DEFAULT gen_random_uuid()
           profile_id     uuid NOT NULL     — snapshot de identidad del sujeto (SIN FK)
           actor_user_id  uuid NOT NULL     — snapshot de identidad del Admin (SIN FK)
           action         text NOT NULL     — CHECK ('set_role' | 'set_active')
           old_role       public.app_role NULL
           new_role       public.app_role NULL
           old_is_active  boolean NULL
           new_is_active  boolean NULL
           correlation_id uuid NULL         — trace opcional no autoritativo
           created_at     timestamptz NOT NULL DEFAULT now()
           -- profile_id/actor_user_id SIN FK: se preservan aunque se borre auth.users/profiles
           ENABLE ROW LEVEL SECURITY

F3-04  TRIGGER after_auth_user_created
           AFTER INSERT ON auth.users FOR EACH ROW
           → INSERT INTO profiles(id) VALUES (NEW.id)
           (display_name, role, is_active usan sus DEFAULT)

F3-05  TRIGGER set_updated_at ON profiles

F3-06  HELPERS — SECURITY DEFINER, sin argumentos, leen auth.uid():
           current_user_role() RETURNS public.app_role
               SELECT role FROM profiles WHERE id = auth.uid()
           is_active_user() RETURNS boolean
               SELECT is_active FROM profiles WHERE id = auth.uid()
           is_admin() RETURNS boolean
               current_user_role() = 'administrator' AND is_active_user()

F3-07  RPC admin_set_user_role(target_id uuid, new_role app_role, correlation_id uuid)
           — requiere is_admin(); rechaza new_role NULL; guards de auto-degradación
             y de último administrador; actualiza profiles.role; inserta 'set_role'
             en profile_access_audit

       RPC admin_set_user_active(target_id uuid, active boolean, correlation_id uuid)
           — requiere is_admin(); guards de auto-desactivación y de último admin;
             actualiza profiles.is_active; inserta 'set_active' en profile_access_audit

F3-08  RPC set_display_name(name text)
           — requiere is_active_user() (falla si el perfil no existe o está inactivo)
           — UPDATE profiles SET display_name = name WHERE id = auth.uid()
           — NO inserta en profile_access_audit (display_name no se audita)

F3-09  RLS policies — profiles:
           SELECT:  id = auth.uid() OR is_admin()
           INSERT:  sin política → bloqueado para authenticated (solo el trigger F3-04 inserta)
           UPDATE:  sin política → bloqueado para authenticated
                    (display_name via RPC set_display_name; role/is_active via RPC admin)
           DELETE:  sin política → bloqueado (solo cascade desde auth.users)

F3-10  RLS policies — profile_access_audit:
           SELECT:  is_admin()  — solo Administradores activos; el propio usuario NO lee su historial
           INSERT/UPDATE/DELETE: sin política → bloqueado para authenticated (solo RPC DEFINER)

F3-11  Revokes y grants mínimos:
           REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated
           GRANT USAGE ON SCHEMA public TO authenticated
           GRANT SELECT ON public.profiles TO authenticated          — filtrado por RLS
           GRANT SELECT ON public.profile_access_audit TO authenticated  — filtrado por RLS

──── Fase 3b — Hardening de privilegios de funciones (segunda migración) ───────

F3-12  MIGRACIÓN: 20260727212509_auth_function_privilege_hardening.sql
       Motivo: al aplicar la primera migración en Cloud se detectó que
       supabase_admin tiene un default-privilege que re-concede EXECUTE a
       anon, authenticated y service_role en toda función nueva del schema
       public. El REVOKE FROM PUBLIC de la primera migración no elimina
       esos grants específicos por rol.

F3-13  REVOKE EXECUTE en las 8 funciones Auth:
           FROM PUBLIC, anon, authenticated, service_role
           (incluye firmas completas para evitar ambigüedad de overloads)

F3-14  Re-GRANT EXECUTE a authenticated solo en 6 helpers/RPC:
           current_user_role(), is_active_user(), is_admin()
           admin_set_user_role(uuid, public.app_role, uuid)
           admin_set_user_active(uuid, boolean, uuid)
           set_display_name(text)
           — Las funciones de trigger (tg_*) NO reciben ningún grant directo

F3-15  Default privileges (BEST-EFFORT — no es barrera de seguridad):
           ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
             REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC, anon, authenticated,
             service_role
           ⚠️ LIMITACIÓN VERIFICADA: NO impide que una función nueva sea
              ejecutable por los roles Data API vía PUBLIC (acldefault incluye
              PUBLIC=EXECUTE y postgres es miembro de anon/authenticated/
              service_role). El control autoritativo es el REVOKE explícito por
              función (F3-13). CADA migración de Fase 4+ DEBE revocar EXECUTE
              explícitamente en cada función nueva. Ver AUTH_MIGRATION_TEST_PLAN
              §14.3 (ACL-09b).

F3-16  Índice parcial de rendimiento:
           CREATE INDEX IF NOT EXISTS profiles_updated_by_idx
             ON public.profiles(updated_by)
             WHERE updated_by IS NOT NULL
           — Parcial porque la mayoría de perfiles tienen updated_by = NULL
             tras el bootstrap (primer admin)

F3-17  Optimización de políticas RLS con (SELECT ...):
           Sustituye auth.uid() e is_admin() por (SELECT auth.uid()) y
           (SELECT public.is_admin()) — evaluación una vez por sentencia,
           no una vez por fila

       Grant matrix efectiva tras ambas migraciones:

       ┌──────────────────────┬───────────────┬───────────────────┬──────────────┐
       │ Función              │ anon          │ authenticated     │ service_role │
       ├──────────────────────┼───────────────┼───────────────────┼──────────────┤
       │ tg_set_updated_at    │ ✗             │ ✗                 │ ✗            │
       │ tg_handle_new_user   │ ✗             │ ✗                 │ ✗            │
       │ current_user_role    │ ✗             │ ✓                 │ ✗            │
       │ is_active_user       │ ✗             │ ✓                 │ ✗            │
       │ is_admin             │ ✗             │ ✓                 │ ✗            │
       │ admin_set_user_role  │ ✗             │ ✓ (guard is_admin)│ ✗            │
       │ admin_set_user_active│ ✗             │ ✓ (guard is_admin)│ ✗            │
       │ set_display_name     │ ✗             │ ✓ (guard activo)  │ ✗            │
       └──────────────────────┴───────────────┴───────────────────┴──────────────┘

       ⚠️  SECURITY DEFINER — advertencias:
       Las 7 funciones no-trigger tienen security_type = DEFINER. Esto significa
       que se ejecutan con los privilegios del owner (postgres), no del llamante.
       Guards internos (`is_admin()`, `is_active_user()`) aplican la autorización;
       el EXECUTE grant solo controla quién puede llamarlas. Un bug en un guard
       podría escalar privilegios independientemente del EXECUTE grant.
       Las funciones de trigger (tg_*) son INVOKER (tg_set_updated_at) y DEFINER
       (tg_handle_new_user). Las funciones de trigger nunca deben ser ejecutables
       directamente — sin grant de EXECUTE es la protección correcta.

──── Nota de configuración de Auth (no es SQL) ─────────────────────────────────

       Registro público (signup):
       - supabase/config.toml (clave auth.enable_signup) controla SOLO la instancia Docker local.
       - Para Cloud: deshabilitar en Supabase Dashboard > Authentication > Providers > Email
         > "Enable email signup" = off.
       - No modificar Cloud todavía: error de transporte pendiente (ver §2, regla 6).
       - No crear tablas desde el Table Editor del Dashboard (ver §2, regla 2).

──── Fase 3 — Frontend Auth (sin SQL; trabajo en src/) ─────────────────────────

       - Login, logout y recuperación de contraseña (Supabase Auth `signInWithPassword`,
         `signOut`, `resetPasswordForEmail`).
       - Guard de sesión: verificar `auth.getSession()` al montar la app.
       - Guard de estado: `is_active = false` → pantalla de cuenta suspendida + `signOut()`.
       - Guard de rol: `role = null` → pantalla de rol no asignado (no redirigir a módulos).
       - Lectura de `profiles` desde Supabase al iniciar sesión; cachear en estado de sesión.
       - Navegación responsive por rol (navItems filtrados según `current_user_role()`).
       - `localStorage` deja de ser fuente de verdad para rol/permisos (Decisión 36).

──── Fase 4 — Catálogos maestros ───────────────────────────────────────────────

00  extensiones: pgcrypto, btree_gist
01  enums adicionales: entity_status, driver_status, assignment_status
    set_updated_at() (si no creado en Fase 3)
02  products
03  carriers
04  suppliers
05  farms                        (FK suppliers RESTRICT)
06  drivers                      (FK carriers; profile_id NULL, FK → profiles — Decisión 27)
07  vehicles
08  trailers
09  driver_vehicle_assignments   (FKs + UNIQUE PARTIAL flota)
10  price_categories             [CONDICIONAL — Decisión B]
    índices de maestros
    RLS de maestros              (usando is_admin(), current_user_role(), is_active_user())

──── Fase 5 — Pedidos ──────────────────────────────────────────────────────────

11  purchase_orders              (FK suppliers; created_by FK → profiles NOT NULL aquí)
12  purchase_order_lines         (FK CASCADE + RESTRICT; UNIQUE compuestos; GENERATED; CHECK densidad)
    índices de pedidos
    trigger trg_price_guard      (en purchase_order_lines)
    trigger trg_no_overassign    (en purchase_order_lines)
    RPC create_order
    RLS de pedidos               (comprador ve todos; ver §15)

──── Fase 6 — Rutas y carga ────────────────────────────────────────────────────

13  routes                       (FK RESTRICT; farm_id depende de Decisión A; UNIQUE (id,order_id); snapshots)
14  route_load_lines             (FKs simples + FKs compuestas; GENERATED; CHECK densidad)
15  route_events                 (FK routes CASCADE; event_type text+CHECK)
16  índices de rutas y carga     (ver §11)
17  vistas                       (v_order_totals, v_route_totals, v_order_balance)
18  triggers de rutas            (trg_route_lock, trg_load_line_confirmed,
                                   trg_price_guard en route_load_lines, set_updated_at)
19  RPC operativos               (assign_route, confirm_load, complete_route,
                                   cancel_route, set_line_price)
    RLS de rutas y carga         (chofer solo sus rutas; solo Chofer escribe real_jabas)
    vinculación drivers.profile_id (puede ser NOT NULL aquí si todos tienen Auth)
    bloqueo productivo de carga confirmada
    políticas de Mi Carga

──── Fase 9 ────────────────────────────────────────────────────────────────────

    file_evidence                (FK routes RESTRICT; metadata de R2)

──── Fase 10 ───────────────────────────────────────────────────────────────────

    audit_logs                   (diff JSONB; append-only; sin FK operativas)
    notifications                (FK profiles)
    Realtime publications        (solo routes y route_load_lines; requiere RLS activo)
```

---

## 15. Estrategia RLS

### Fase 2 (actual): default-deny sin políticas activas

Cada tabla se crea con `ENABLE ROW LEVEL SECURITY`. Sin ninguna `POLICY` permisiva, el resultado es denegación total para `authenticated`. Solo `service_role` puede leer/escribir (usado exclusivamente en migraciones y Edge Functions, nunca en el bundle del cliente).

### Fase 3: profiles y profile_access_audit únicamente

Los tres helpers SECURITY DEFINER (`current_user_role()`, `is_active_user()`, `is_admin()`) son la base de todas las políticas futuras. En la Fase 3, solo existen dos tablas con RLS activo:

**Condición base** de toda política para `authenticated`: el perfil debe tener `is_active = true`. Un usuario con `is_active = false` recibe denegación total idéntica al estado default-deny.

| Tabla | SELECT | INSERT | UPDATE | DELETE |
|---|---|---|---|---|
| `profiles` | `id = auth.uid()` OR `is_admin()` | Sin política → bloqueado (solo trigger `after_auth_user_created`) | Sin política → bloqueado | Sin política → bloqueado |
| `profile_access_audit` | `is_admin()` | Sin política → bloqueado (solo RPC DEFINER) | Sin política → bloqueado | Sin política → bloqueado |

Notas:
- **`profiles` no tiene ninguna política UPDATE** para `authenticated`. `display_name` se cambia mediante la RPC `set_display_name`; `role` e `is_active` mediante las RPC admin (`admin_set_user_role`, `admin_set_user_active`). Todas se ejecutan con `SECURITY DEFINER` y como owner omiten RLS.
- **`profile_access_audit` solo lo leen Administradores activos** (`is_admin()`). El propio usuario **no** puede leer su historial en esta fase (se habilitará, si procede, en una fase posterior).

### Fases 4–6: tablas operativas (se implementan cuando las tablas existan)

> Estas tablas no existen en la Fase 3. Las políticas se crean junto con cada tabla en su fase correspondiente. No se deben definir aquí.

| Tabla | Fase | SELECT | INSERT/UPDATE | Nota |
|---|---|---|---|---|
| Maestros (products, suppliers, farms, carriers, vehicles, trailers, drivers, assignments) | 4 | `authenticated` con `is_active_user()` | Admin / según tabla | `status='activo'` para no-Admin |
| `purchase_orders` | 5 | Admin, Comprador, Programador | Comprador, Admin | Comprador ve **todos** los pedidos sin filtro por `created_by` (Decisión 22) |
| `purchase_order_lines` | 5 | igual que pedidos | igual | `unit_price` protegido por `trg_price_guard` |
| `routes` | 6 | Admin, Programador, Chofer (solo las suyas) | Programador, Admin | `locked=true` → trigger rechaza; Comprador puede leer rutas de sus pedidos (Decisión 23) |
| `route_load_lines` | 6 | igual que routes | **Solo Chofer** (`real_jabas`, `confirmed`) | Programador T1 sin escritura sobre carga real (Decisiones 24/25) |
| `route_events` | 6 | todos los que ven la ruta | solo vía RPC | Solo INSERT |

Política de Chofer en `routes` (Fase 6):
```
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
| M2 | Error de transporte al conectar PostgreSQL remoto (`migration list --linked` falla) | 🔴 Crítico | Resolver antes de aplicar la segunda migración a Cloud; trabajar exclusivamente en local hasta entonces |
| M11 | Funciones nuevas de `public` quedan ejecutables por roles Data API (PUBLIC=EXECUTE + `supabase_admin` default-privilege). `ALTER DEFAULT PRIVILEGES` NO lo previene de forma fiable | 🔴 Crítico | Control autoritativo: REVOKE EXECUTE explícito por función (de PUBLIC y de cada rol Data API, firma completa) en CADA migración. `ALTER DEFAULT PRIVILEGES` es solo best-effort. Verificado por ACL-01/04/09b; ver AUTH_MIGRATION_TEST_PLAN §14.3 |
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
*Decisiones de Auth (16–36) incorporadas y aprobadas. Primera migración aplicada en Cloud. Segunda migración validada en local, pendiente de aplicar en Cloud.*
