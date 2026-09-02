# Driver App — Mi Carga

Ver también: [BUSINESS_RULES.md](BUSINESS_RULES.md#chofer-mi-carga) · [ROUTES_AND_LOGISTICS.md](ROUTES_AND_LOGISTICS.md) · [PWA_OFFLINE.md](PWA_OFFLINE.md) · [DATABASE.md](DATABASE.md)

Módulo `chofer-carga` (`/mi-carga`), exclusivo del rol `driver`.

## Login y vínculo chofer/perfil

Un usuario autenticado con `profiles.role = 'driver'` **no garantiza** poder operar Mi Carga. Se requiere además una fila en `drivers` con `profile_id` apuntando a ese mismo `auth.uid()`.

Si el perfil no tiene ese vínculo, toda RPC de Chofer (`driver_my_routes`, `driver_route_detail`, `finish_loading_and_depart`, etc.) lanza el error de dominio `driver.profile_not_linked`, que el frontend traduce a: *"Tu usuario todavía no está vinculado a un chofer. Contacte a un administrador."* Esto es un **problema de vínculo de datos** (falta crear/enlazar la fila en `drivers`), no un bug de código — confirmado auditando el caso real de un perfil `driver` sin fila `drivers` correspondiente. Ver [AUTH_BOOTSTRAP.md](AUTH_BOOTSTRAP.md#7-driver-profile-linkage).

## Lista de rutas (`driver_my_routes`)

Devuelve las Rutas asignadas al chofer resuelto desde `auth.uid()`. El frontend la consume a través del hook `useMyRoutes` (`src/features/routes/useMyRoutes.ts`), que expone `{ items, status, isFromCache, cachedAt, refresh }` — cualquier otro consumidor debe usar este hook en vez de reimplementar el fetch (una reimplementación ad-hoc en `NewMileageLogForm.tsx` asignó por error el objeto resultado completo en vez de `result.items`, causando `routes.map is not a function`; corregido reutilizando el hook).

`driver_my_routes` filtra estrictamente por `driver_id` **actual** — sin excepción histórica. Si Programación reasigna el Chofer de una Ruta (`update_route`), el chofer saliente deja de recibirla en la siguiente lectura (nada que ocultar en UI: ya no es su Ruta). Si Programación cancela (`cancel_route`) o anula (`annul_route`) una Ruta, esta sigue devolviéndose (mismo `driver_id`) pero con `status = 'cancelled'`/`'annulled'` — `MiCargaPage.tsx` ya clasifica y filtra ambos estados (`statusClasses`, filtro "Cancelada"/"Anulada") como no-activos; el Chofer los ve como historial, nunca como carga activa. El caché IndexedDB (`driverOfflineRouteCache.ts`) se sobrescribe completo en cada `listMyRoutes()` online exitoso, así que ninguno de estos cambios deja residuo tras la siguiente sincronización.

## Detalle de Ruta (`driver_route_detail`)

Devuelve cabecera, líneas, referencia de granja (notas + media) e hitos de lifecycle de una Ruta propia. Incluye `gross_weight_kg` (Peso Bruto, nullable — siempre presente en la respuesta, aunque sea `null`, nunca ausente; ver nota de compatibilidad de contrato en [PROJECT_STATUS.md](PROJECT_STATUS.md)).

## Registrar carga (`finish_loading_and_depart`)

La única acción operativa real del Chofer sobre una Ruta activa. De `scheduled`/`moving`/`at_farm`/`loading` a `completed`, en un solo paso:

- Por línea: `actual_crates` (jabas reales recogidas).
- Una sola vez por Ruta: **Peso Bruto** (`gross_weight_kg`) — peso total del camión cargado según la guía, **obligatorio y > 0**, nunca cero/negativo/vacío. Reemplaza al antiguo "Peso promedio real (kg)" que se pedía por producto.
- `route_lines.actual_average_weight_kg` (legacy, por línea) ya no se captura desde esta UI — se envía `null` explícitamente por línea, preservando el campo solo para Rutas históricas que ya lo tenían.

Las acciones de hitos intermedios (`start_route`, `arrive_at_farm`, `start_loading`, `complete_route`) existen en el backend únicamente por compatibilidad con Rutas que ya estaban en curso bajo el flujo anterior — **la UI actual no las invoca** para ninguna Ruta nueva.

## Corregir una Ruta completada (`update_completed_route_actuals`)

Permite corregir jabas reales y/o Peso Bruto de una Ruta ya `completed`, sin reabrir su lifecycle (no toca `completed_at` ni ningún otro timestamp). El formulario de corrección precarga el Peso Bruto ya guardado.

## Notas y evidencia de granja

`driver_add_farm_note` (nota compartida, visible a cualquier chofer con Ruta a esa granja) y subida de fotos de referencia (`farm_driver_can_upload_media` autoriza, Supabase Storage almacena) — solo permitido desde que el chofer llega a la granja en adelante.

## Notificaciones

El Chofer recibe notificaciones (`notifications`) por reasignación o cambios operativos relevantes en su Ruta. Nunca recibe notificaciones de cambios puramente financieros (categoría de precio).

## PWA / Offline

Toda acción de Mi Carga (registrar carga, corregir reales, notas) se intenta primero online; si falla por red, se encola en IndexedDB y se sincroniza al reconectar, con caché optimista de la Ruta mientras tanto. Ver [PWA_OFFLINE.md](PWA_OFFLINE.md).
