# Mileage & Fuel (Kilometraje y Combustible)

Ver también: [BUSINESS_RULES.md](BUSINESS_RULES.md#kilometraje--combustible) · [DRIVER_APP.md](DRIVER_APP.md) · [DATABASE.md](DATABASE.md)

Módulo `kilometraje-combustible`, visible para `administrator` (reporte) y `driver` (registro propio).

## Tablas

- `vehicle_mileage_fuel_logs` — registro por Unidad: `driver_id`, `fleet_unit_id`, `log_date`, `fuel_type_id`, `status`, `odometer_km`, `previous_odometer_km`, `distance_km`, `fuel_quantity`/`unit`/`fuel_quantity_liters`, `efficiency_km_per_liter`, `trip_direction`, evidencia fotográfica del odómetro (`storage_bucket`/`storage_path`).
- `fuel_types` / `fleet_unit_fuel_types` — catálogo de combustibles y qué tipos acepta cada Unidad.
- `vehicle_mileage_fuel_log_routes` — junction: qué Ruta(s) cubre un registro (referencia informativa, no un cálculo derivado).

## Cálculo de distancia

`distance_km` se calcula por el trigger `vehicle_mileage_fuel_logs_compute_reading` a partir de la diferencia entre `odometer_km` y la lectura anterior (`previous_odometer_km`) de esa misma Unidad. **Es un campo completamente distinto y sin relación con el extinto `routes.distance_km`** (campo manual a nivel de Ruta, retirado del schema por `20260824200000_remove_legacy_route_eta_distance.sql`) — no confundir ambos al leer documentación o migraciones antiguas.

## Flujo del Chofer

1. `driver_mileage_log_vehicle_options` — lista las Unidades disponibles para registrar (reutiliza el mismo hook `useMyRoutes` que Mi Carga para las Rutas relacionadas opcionales, ver [DRIVER_APP.md](DRIVER_APP.md)).
2. `driver_create_mileage_fuel_log` — crea el registro: odómetro, combustible, evidencia fotográfica, Ruta(s) relacionadas (opcional).
3. `driver_my_mileage_fuel_logs` — historial propio del Chofer.

## Evidencia

Foto del odómetro subida a Supabase Storage; `mileage_log_photo_path_authorized` valida que solo el Chofer dueño del registro (o un admin) pueda acceder a esa evidencia.

## Reporte administrativo

`admin_monthly_mileage_fuel_report` — de solo lectura, agregación mensual para `administrator`.
