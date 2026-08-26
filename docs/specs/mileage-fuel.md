# Spec — Mileage & Fuel

Ver también: [../MILEAGE_FUEL.md](../MILEAGE_FUEL.md) (detalle)

**Problem.** Registrar kilometraje y combustible por Unidad para control administrativo, con evidencia fotográfica del odómetro y cálculo confiable de distancia recorrida entre lecturas.

**Business requirements.** `distance_km` se calcula por trigger a partir de lecturas consecutivas de odómetro — no es un dato manual del Chofer ni tiene relación con el extinto `routes.distance_km`.

**Non-functional requirements.** Debe funcionar offline (mismo mecanismo de cola que Mi Carga).

**Roles.** driver registra su propio kilometraje; administrator ve el reporte mensual agregado.

**Acceptance criteria.**
- Un registro nuevo calcula `distance_km` correctamente contra la lectura anterior de la misma Unidad.
- El registro no se abre sin fallar cuando no se selecciona ninguna Ruta relacionada (campo opcional).
- La evidencia fotográfica solo es accesible por el Chofer dueño del registro o un administrator.

**Data model impact.** `vehicle_mileage_fuel_logs`, `fuel_types`, `fleet_unit_fuel_types`, `vehicle_mileage_fuel_log_routes`. RPCs: `driver_create_mileage_fuel_log`, `driver_mileage_log_vehicle_options`, `driver_my_mileage_fuel_logs`, `admin_monthly_mileage_fuel_report`.

**Security / RLS impact.** Chofer-scoped vía `auth.uid()`; reporte agregado solo para administrator.

**Offline impact.** Registro de kilometraje sigue el mismo patrón online-first + cola que Mi Carga.

**Migration impact.** `20260819090000_mileage_fuel_tracking.sql` y siguientes.

**QA checklist.** Registrar kilometraje con la lista de Rutas cargando correctamente (bug de `routes.map is not a function` ya corregido — ver [PROJECT_STATUS.md](../PROJECT_STATUS.md)); verificar cálculo de `distance_km`.

**Definition of Done.** Cumplido — funcionalidad en producción.
