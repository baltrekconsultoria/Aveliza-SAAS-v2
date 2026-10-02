# Database / Supabase

Fuente: inventario en vivo de Supabase Cloud (proyecto `tvwjtuotawpamkgtiote`) vía Supabase MCP en modo solo lectura, cruzado con `supabase/migrations/`. Última verificación: 2026-08-28, con schema hasta la migración `20260827100000_driver_route_gross_weight.sql` aplicada.

> Vigencia: el catálogo `purchasing_companies` y sus columnas de Pedido están implementados y verificados en local en la rama `feature/purchasing-companies`; siguen pendientes de despliegue a Cloud.

No es un dump completo del schema — para el detalle exacto de columnas/tipos, la fuente autoritativa siempre es `supabase/migrations/` y el propio Cloud (`list_tables`, `execute_sql` de solo lectura). Este documento explica la forma y las convenciones.

Ver también: [ARCHITECTURE.md](ARCHITECTURE.md) · [AUTH_BOOTSTRAP.md](AUTH_BOOTSTRAP.md) · [BUSINESS_RULES.md](BUSINESS_RULES.md)

## Convenciones del schema

- **RLS habilitado en las 25 tablas** de `public`. Ninguna tabla de negocio es de acceso libre.
- **Catálogos con soft-deactivate**: `carriers`, `destinations`, `origins`, `products`, `suppliers`, `farms` usan `is_active boolean`, nunca DELETE físico — ninguna tiene política RLS de `delete`, así que el borrado físico está bloqueado a nivel de base de datos, no solo de UI.
- **Fleet con `status` (texto/enum), no `is_active`**: `drivers`, `fleet_units`, `trailers` usan `status`.
- **Snapshots para integridad histórica**: `purchase_orders`, `route_lines` y sobre todo `routes` congelan copias de código/nombre en el momento relevante (`supplier_code_snapshot`, `farm_name_snapshot`, `destination_snapshot`, `driver_code_snapshot`, etc.). Renombrar un catálogo después nunca reescribe el historial — ver ADR [0002](adr/0002-catalog-snapshots.md).
- **Razón social compradora en Pedidos**: `purchasing_companies` es un catálogo con `code`, `name` e `is_active`. `purchase_orders` conserva la FK `purchasing_company_id` y los snapshots `purchasing_company_code_snapshot`/`purchasing_company_name_snapshot`. Las tres columnas pueden ser `NULL` sólo en Pedidos históricos anteriores a la mejora; su backfill será manual con decisión de negocio.
- **Códigos de negocio inmutables generados por trigger**: cada catálogo tiene su secuencia + trigger `tg_<tabla>_assign_code` (`PROD-nnn`, `PROV-nnn`, `GRAN-nnn`, `TR-nnn`, `DRV-nnn`, `UNT-nnn`, `TRL-nnn`, `DEST-nnn`, `ORG-nnn`, códigos de Ruta/Pedido propios). El código nunca se reutiliza ni se edita.
- **Escritura solo vía RPC**: las tablas operacionales (`routes`, `route_lines`, `purchase_orders`, `purchase_order_items`) tienen políticas RLS de **solo SELECT** para los roles de negocio — todo INSERT/UPDATE pasa por una función `SECURITY DEFINER`. `route_operation_requests` tiene RLS activo con **cero políticas**: es deliberadamente inaccesible salvo desde dentro de una RPC.
- **Idempotencia**: `route_operation_requests` guarda `request_id` + hash del payload canónico por operación (`create_route`, `update_route`, `finish_loading_and_depart`, etc.) — un reintento con el mismo `request_id` devuelve la respuesta original en vez de repetir el efecto (crítico para la cola offline del Chofer, ver [PWA_OFFLINE.md](PWA_OFFLINE.md)).

## Tablas por dominio

### Identidad
| Tabla | Notas |
|---|---|
| `profiles` | `id` (= `auth.users.id`), `display_name`, `role` (enum `app_role`: `administrator`/`buyer`/`t1_programmer`/`driver`), `is_active`. Es la fuente del rol, no un catálogo con snapshot. |
| `profile_access_audit` | Append-only: quién cambió el rol/estado activo de quién. |

### Comercial
| Tabla | Notas |
|---|---|
| `suppliers` | Catálogo `PROV-nnn`. |
| `purchasing_companies` | Catálogo `PCO-nnn` de razones sociales compradoras. |
| `products` | Catálogo `PROD-nnn`, `weight_min_kg`/`weight_max_kg`. |
| `purchase_orders` | `supplier_id`/`purchasing_company_id`/`farm_id`/`carrier_id` + sus snapshots; la razón social compradora es inmutable tras crear el Pedido. `destination` (texto plano — **de nivel Pedido**, distinto de `routes.destination_id`, ver [ROUTES_AND_LOGISTICS.md](ROUTES_AND_LOGISTICS.md)), `operational_status`, `commercial_version`/`synced_commercial_version` (control de concurrencia optimista), cancelación con actor/motivo. |
| `purchase_order_items` | Líneas del Pedido: `product_id` + snapshot, `configured_min/max_weight_snapshot`, `crates`, `birds_per_crate`, `requested_min/max_weight`, `price_per_kg`, `reference_amount`, `display_order`. |

### Logística / Rutas
| Tabla | Notas |
|---|---|
| `farms` | Catálogo `GRAN-nnn`, `supplier_id`, `zone`. Ahora también dueño de la referencia de viaje (`estimated_outbound/return_minutes`, `outbound/return_distance_km`) — la Ruta ya no tiene campos manuales de ETA/distancia (retirados por `20260824200000`). |
| `carriers` | Catálogo `TR-nnn`. |
| `destinations` | Catálogo `DEST-nnn`, seed inicial desde valores históricos reales de `routes.destination` (no lista de negocio inventada). |
| `origins` | Catálogo `ORG-nnn`, mismo patrón que `destinations`. |
| `routes` | La tabla más ancha (65 columnas). Logística **propia de la Ruta**, no heredada solo del Pedido: `farm_id`, `carrier_id`, `destination_id`+`destination_snapshot`, `origin_id`+`origin` (el snapshot de origen se llama literalmente `origin`, no `origin_snapshot`), `driver_id`/`fleet_unit_id`/`trailer_id` + sus propios snapshots de código/placa/capacidad, `route_date`, `departure_order`, `status`, `default_price_category` (0–5; 5 = Categoría B/Brasa), `version` (concurrencia optimista), timestamps de lifecycle en pares valor/actor, `effective_capacity_crates_snapshot`/`effective_max_payload_kg_snapshot`/`planned_load_weight_kg_snapshot` (capacidad planificada), **`gross_weight_kg`** (Peso Bruto real, `numeric(10,3)`, nullable, `CHECK > 0` cuando no es NULL — añadido por `20260827100000`). |
| `route_lines` | `route_id`, `purchase_order_item_id`, snapshots de producto, `ordered_crates_snapshot`, `assigned_crates` (planificado), `actual_crates` (real), `planned_average_weight_kg`, `actual_average_weight_kg` (**legacy** — per-línea, ya no se captura desde la UI del Chofer, reemplazado por `routes.gross_weight_kg`), `price_category`, `display_order`. |
| `route_events` | Append-only: bitácora de transiciones de estado de cada Ruta. |
| `route_operation_requests` | Idempotencia (ver arriba). |

### Flota
| Tabla | Notas |
|---|---|
| `drivers` | Catálogo `DRV-nnn`. `carrier_id` nullable (chofer "flexible"), `status`, `profile_id` nullable — el vínculo con `auth`/Mi Carga (ver [AUTH_BOOTSTRAP.md](AUTH_BOOTSTRAP.md#7-driver-profile-linkage)). |
| `fleet_units` | Catálogo `UNT-nnn`. `carrier_id`, `vehicle_type` (`truck`/`tractor`), `capacity_crates`, `max_payload_kg` — ambas nullable, NULL es "sin dato", nunca se asume 0. |
| `trailers` | Catálogo `TRL-nnn`. `carrier_id`, `capacity_crates`, `max_payload_kg` — mismas reglas de NULL. |
| `driver_fleet_assignments` | `driver_id`/`carrier_id`/`fleet_unit_id`/`trailer_id`, `start_date`, `end_date` (**NULL = asignación activa**), `end_reason`, `reactivated_from_assignment_id` (reactivar crea una fila nueva enlazada, nunca reabre la histórica). |

### Chofer / referencia de granja
| Tabla | Notas |
|---|---|
| `farm_driver_notes` | Notas compartidas visibles para cualquier Chofer que haya tenido una Ruta a esa granja. |
| `farm_reference_media` | Fotos de acceso/destino de granja, en Supabase Storage (`storage_bucket`/`storage_path`). |
| `notifications` | `recipient_profile_id`, `type`, `route_id`, `payload`, `read_at`. |

### Kilometraje / Combustible
| Tabla | Notas |
|---|---|
| `fuel_types` | Catálogo simple (`is_active`). |
| `fleet_unit_fuel_types` | Junction: qué tipos de combustible acepta cada Unidad. |
| `vehicle_mileage_fuel_logs` | `driver_id`, `fleet_unit_id`, `log_date`, `odometer_km`, `previous_odometer_km`, `distance_km` (**calculado por trigger `vehicle_mileage_fuel_logs_compute_reading` a partir de lecturas consecutivas — no relacionado con el extinto `routes.distance_km`**), `fuel_quantity`/`unit`/`fuel_quantity_liters`, `efficiency_km_per_liter`, `trip_direction`, evidencia fotográfica del odómetro. |
| `vehicle_mileage_fuel_log_routes` | Junction: qué Ruta(s) cubre un registro de kilometraje. |

## RPCs vigentes (todas `SECURITY DEFINER`)

**Auth/sesión:** `current_user_role`, `is_active_user`, `is_admin`, `set_display_name`, `admin_set_user_active`, `admin_set_user_role`

**Pedidos de Compra:** `create_purchase_order_commercial`, `update_purchase_order_commercial`, `update_purchase_order_logistics`, `purchase_order_commercial_list`, `purchase_order_commercial_detail`, `purchase_order_operational_list`, `purchase_order_operational_detail`, `purchase_order_latest_supplier_product_price`, `validate_purchase_order_items`, `recompute_purchase_order_operational_status` (+ variantes `_internal`/`_core`)

**Rutas (administrator/t1_programmer):** `create_route`, `update_route`, `route_detail`, `list_routes_operational`, `preview_route_allocation`, `next_route_departure_order`, `route_effective_capacity`, `route_assigned_coverage`, `route_active_resource_conflict`, `route_state_shape_is_valid`, `route_hash_canonical_payload`, `route_reserve_operation_request`/`route_release_operation_request`/`route_complete_operation_request` (primitivas de idempotencia), `route_create_notification`, `insert_route_event`

**Chofer / Mi Carga:** `driver_my_routes`, `driver_route_detail` (incluye `gross_weight_kg`), `finish_loading_and_depart` (**la única acción real de "Registrar carga"** — de `scheduled`/`moving`/`at_farm`/`loading` a `completed` en un paso, acepta `gross_weight_kg` opcional > 0), `update_completed_route_actuals` (corrige jabas reales/Peso Bruto de una Ruta ya completada, sin reabrir su lifecycle), `start_route`/`arrive_at_farm`/`start_loading`/`complete_route` (**legacy** — siguen existiendo por compatibilidad con Rutas antiguas en vuelo bajo el flujo previo de hitos; la UI actual no las llama), `driver_add_farm_note`, `farm_driver_has_route_to_farm`, `farm_driver_can_upload_media`, `farm_reference_summary`

**Flota:** `reactivate_driver_fleet_assignment`

**Kilometraje/Combustible:** `driver_create_mileage_fuel_log`, `driver_mileage_log_vehicle_options`, `driver_my_mileage_fuel_logs`, `admin_monthly_mileage_fuel_report`, `mileage_log_owned_by_current_driver`, `mileage_log_photo_path_authorized`

**Triggers de negocio destacados:** `tg_routes_audit_invariants` (resuelve snapshots + fuerza inmutabilidad de la Ruta fuera de `scheduled`), `tg_route_lines_integrity_audit`, `tg_purchase_orders_audit_immutable`, `tg_farms_require_active_supplier`, `tg_suppliers_prevent_deactivation_with_active_farms`, `tg_handle_new_user` (crea el `profile` al registrarse en `auth.users`)

## RLS — patrón por grupo

| Grupo de tablas | SELECT | INSERT/UPDATE | DELETE |
|---|---|---|---|
| Catálogos (carriers/destinations/origins/products/suppliers/farms) | `is_active_user()` + rol permitido (varía; `destinations`/`origins` excluyen `buyer`) | `is_admin()` | ninguna política → bloqueado |
| Flota (drivers/fleet_units/trailers/driver_fleet_assignments) | administrator + t1_programmer | administrator + t1_programmer | ninguna |
| Operacionales (routes/route_lines/route_events/purchase_orders/purchase_order_items) | administrator + t1_programmer (+ buyer en purchase_orders) | **solo vía RPC** — sin política de escritura directa | ninguna |
| Chofer-scoped (notifications, vehicle_mileage_fuel_logs, farm_driver_notes) | propio `auth.uid()` + admin | propio `auth.uid()` (RPC en la mayoría) | según tabla |
| `profiles` | propio o admin | admin (vía RPC) | ninguna |
| `route_operation_requests` | ninguna política | ninguna política | ninguna — 100% interno a las RPCs |

## Extensions / Edge Functions

- Extensiones instaladas: `plpgsql`, `uuid-ossp`, `pgcrypto`, `pg_stat_statements`, `supabase_vault`.
- Edge Functions desplegadas: `admin-invite-user` (v7, `verify_jwt: true`), `admin-create-driver-user` (v3, `verify_jwt: true`). No hay `supabase/functions/` local — se administran directamente en Cloud.

## Advisors (auditoría de seguridad/performance de Supabase)

Sin hallazgos bloqueantes al 2026-08-28. Los `INFO` de `rls_enabled_no_policy` (`fleet_unit_fuel_types`, `fuel_types`, `route_operation_requests`) son intencionales — catálogos simples o tablas 100% RPC-only. Los `WARN` de `security_definer_function_executable` son esperables en una arquitectura donde toda RPC pública es `SECURITY DEFINER` por diseño. Un `WARN` real y accionable: **leaked-password protection está deshabilitado en Auth** (configuración del proyecto Supabase, no del código) — pendiente de habilitar.
