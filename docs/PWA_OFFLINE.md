# PWA / Offline

Ver también: [ARCHITECTURE.md](ARCHITECTURE.md) · [DRIVER_APP.md](DRIVER_APP.md) · [DEPLOYMENT.md](DEPLOYMENT.md)

Soporte offline implementado **solo para el rol `driver`** (Mi Carga, Kilometraje/Combustible) — el resto de la app no tiene cola offline.

## Service Worker

`vite-plugin-pwa` (Workbox), configurado en `vite.config.ts`:

- `registerType: 'autoUpdate'`, `injectRegister: 'auto'`
- Precachea el bundle de la app: JS, CSS, HTML, íconos, fuentes.
- `navigateFallback: '/index.html'` (comportamiento SPA offline).
- `navigateFallbackDenylist` excluye explícitamente `/rest/*` y `supabase.co` — **el Service Worker nunca intercepta ni cachea llamadas a Supabase**. Los datos operacionales (rutas, registros) viven exclusivamente en IndexedDB, gestionados por la app, no por el SW.

Artefactos generados en build: `registerSW.js`, `sw.js`, `workbox-*.js` (nombres con hash) — ver [DEPLOYMENT.md](DEPLOYMENT.md) para el riesgo de caché de versiones antiguas en producción.

## Cola de operaciones del Chofer

`src/features/offline/`:

| Archivo | Rol |
|---|---|
| `driverOfflineDb.ts` | Wrapper IndexedDB (`idb`) — define los stores (cola, caché de lista/detalle de Ruta) |
| `driverOfflineQueue.ts` | Persiste/lee la cola de operaciones pendientes |
| `driverOfflineTypes.ts` | Tipos de operación offline (`start_route`, `finish_loading_and_depart`, `update_completed_route_actuals`, etc.) |
| `driverOfflineExecutor.ts` | `executeDriverOperation` — intenta la llamada online primero; si falla por red (no por regla de negocio), encola y aplica una transición optimista local |
| `driverOfflineRouteCache.ts` | Caché de lista/detalle de Ruta + `applyOptimisticTransition` (actualiza el caché local con el resultado esperado antes de confirmar con el servidor) |
| `driverOfflineSync.ts` | Vacía la cola al reconectar, en orden, respetando idempotencia |
| `networkErrorClassifier.ts` | Distingue "falla de red" (encolable) de "rechazo de negocio" (nunca se encola, se muestra el error real) |
| `useConnectivity.ts` / `useDriverOfflineSync.ts` | Hooks de estado de conexión y disparo de sincronización |
| `OfflineStatus.tsx` / `PendingSyncIndicator.tsx` | UI de estado offline / acciones pendientes |

## Reglas clave

- **Online-first**: toda operación del Chofer intenta la red antes de encolar — nunca se encola preventivamente.
- **Nunca se enmascara un rechazo de negocio como error de red**: si el servidor rechaza por una regla de dominio (versión desactualizada, Ruta ya completada, etc.), el error se muestra tal cual — solo una falla real de conectividad se encola.
- **Idempotencia real**: cada operación encolada lleva su `request_id` original; al reintentar, `route_operation_requests` en el backend detecta el mismo `request_id` y devuelve el resultado ya procesado en vez de duplicar el efecto.
- **Compatibilidad de payload hacia adelante**: cuando un campo nuevo se agrega a una RPC (p. ej. `gross_weight_kg`), el RPC lo trata como opcional para no romper una acción que ya estaba en la cola de un Chofer con una versión de la app anterior al cambio — ver la nota de compatibilidad en la migración `20260827100000_driver_route_gross_weight.sql`.
- **Caché optimista, no autoridad**: el caché de IndexedDB permite reabrir/seguir viendo una Ruta sin conexión, pero el servidor sigue siendo la fuente de verdad al reconectar.
