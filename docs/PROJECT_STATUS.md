# Project Status

Estado real al 2026-08-28, sobre la rama `development` (commit `195335d` como referencia). Basado en el código, `supabase/migrations/`, y el schema/RPC vigente en Supabase Cloud verificado vía MCP — no en lo que el código "debería" hacer.

Ver también: [BUSINESS_RULES.md](BUSINESS_RULES.md) para el detalle de cada regla.

## DONE

- Catálogo de Destinos (`destinations`, `DEST-nnn`), catalog-backed, soft-deactivate, snapshot en `routes.destination_snapshot`.
- Catálogo de Orígenes (`origins`, `ORG-nnn`), `origin_id` obligatorio en Ruta nueva, snapshot en `routes.origin`, seed desde datos históricos reales.
- Categoría de precio ampliada de 1–4 a **0–4**, default 1.
- Logística por Ruta (farm/carrier/destination/origin propios de `routes`, no solo heredados del Pedido).
- Reactivación de asignación de flota (crea fila nueva vía `reactivated_from_assignment_id`, nunca reabre la histórica).
- Registro directo de carga del Chofer (`finish_loading_and_depart` como única acción real; hitos intermedios retenidos solo por compatibilidad).
- **Peso Bruto** (`routes.gross_weight_kg`) reemplazando el "Peso promedio real (kg)" por línea — migración `20260827100000` aplicada a Cloud; RPCs `finish_loading_and_depart`/`update_completed_route_actuals`/`driver_route_detail` actualizados.
- Fix de routing: módulo Orígenes devolvía 404 por faltar su entrada en `moduleRoutes.ts` — corregido.
- Fix de UX: buscador del `SearchableSelect` de Transportista (en Nuevo Chofer) perdía el foco hacia "Nombre completo" por un focus-trap incompatible con el panel portado a `document.body` — corregido en los 3 modales afectados (`DriverFormModal`, `TrailerFormModal`, `FleetUnitFormModal`).
- Fix funcional: "Transportista" en la asignación de flota vigente mostraba "Sin transportista" para choferes flexibles porque leía el `carrier_id` del chofer en vez del de la Unidad asignada (`fleet_units.carrier_id`) — corregido.
- Fix de crash: `NewMileageLogForm` (Registrar recorrido) lanzaba `routes.map is not a function` por consumir mal el resultado de `listMyRoutes()`; corregido reutilizando el hook `useMyRoutes`.

## IN QA

- Ninguno pendiente identificado al momento de este documento — los últimos fixes funcionales fueron confirmados por el usuario en el checkpoint previo a esta auditoría documental. Si se detecta una regresión, agregarla aquí antes de reportarla como DONE.

## PENDING

- `VITE_POWER_BI_PUBLIC_URL` (referenciado en `DEVELOPMENT_RULES.md`) no pudo confirmarse en el código auditado — verificar si el módulo Power BI la usa realmente antes de darla por vigente.
- Formalización de `docs/specs/` y `docs/adr/` como proceso vivo hacia adelante (la estructura ya existe desde esta auditoría — falta que el equipo la use en el próximo cambio funcional real).

## KNOWN DATA ISSUE (no es bug de código)

- **Capacidad NULL en maestros de Flota**: unidades/carretas con `capacity_crates`/`max_payload_kg` en `NULL` muestran "No definida"/"0 jabas · 0 kg" — es el comportamiento correcto ante un dato maestro incompleto (nunca se debe inventar un valor). Corregir cargando el dato real en el catálogo de Unidades/Carretas, no en código. Caso confirmado: unidad `UNT-029` y carreta `TRL-013`.
- **Perfil `driver` sin vínculo en `drivers`**: un usuario con `profiles.role = 'driver'` pero sin fila en `drivers.profile_id` correspondiente no puede operar Mi Carga (`driver.profile_not_linked`, mensaje amigable ya implementado). Es un problema de vinculación de datos a resolver por un administrador, no un bug de la RPC — confirmado con un caso real durante QA. No vincular perfiles a ciegas sin evidencia de qué chofer real corresponde.

## TECH DEBT

- Sin suite de tests automatizada — `npm run lint` es únicamente `tsc --noEmit` (typecheck), no hay tests unitarios/e2e.
- Bundle de producción supera 500 kB tras minificación (advertencia de Vite en build) — candidato a code-splitting si el tamaño se vuelve un problema real de carga.
- `docs/ROUTES_CLOUD_CONTRACT.md` (2412 líneas) sigue siendo la referencia técnica más profunda de Rutas, pero solo se corrigió quirúrgicamente (categoría de precio, tabla física, nota de vigencia) — no se reescribió íntegramente; puede seguir teniendo menciones narrativas puntuales a campos ya retirados (`estimated_to_farm_minutes` y similares) en secciones de ejemplo/prosa no corregidas una por una.
- Varios documentos históricos de diseño pre-migración (`docs/CATALOG_*.md`, `docs/FLEET_CLOUD_DECISIONS.md`, `docs/PURCHASE_ORDERS_*.md`, `docs/SUPABASE_ARCHITECTURE.md`, `AI_CONTEXT.md`, `PROJECT_SPEC.md`) quedaron marcados como históricos con banner y enlace al canónico correspondiente, en vez de eliminados — es deuda documental aceptada, no un error.
