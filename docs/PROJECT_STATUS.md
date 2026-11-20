# Project Status

Estado real al 2026-09-24, sobre la rama `feat/product-priority-order`. Basado en el código, `supabase/migrations/` y QA local; no implica que los cambios locales estén desplegados en Supabase Cloud.

Ver también: [BUSINESS_RULES.md](BUSINESS_RULES.md) para el detalle de cada regla.

## PENDIENTE DE APLICAR A CLOUD (implementado local, no desplegado)

- `supabase/migrations/20260922204549_purchasing_companies_compatibility.sql`: crea el catálogo `purchasing_companies`, agrega la FK y snapshots de razón social compradora a `purchase_orders`, y actualiza las RPC comerciales. Durante el rollout local, la RPC acepta temporalmente payloads sin `purchasing_company_id` para no romper el frontend anterior. **Pendiente post-deploy:** volver obligatorio el campo en backend; esta compatibilidad no es una regla funcional definitiva.
- `supabase/migrations/20260902130000_route_cancel_and_annul.sql`: crea `public.cancel_route(jsonb)` y `public.annul_route(jsonb)` (nunca existieron pese a que el esquema y `docs/ROUTES_CLOUD_CONTRACT.md` ya los contemplaban desde la migración fundacional) y amplía `notifications_type_check` con `route_cancelled`/`route_annulled`. **No aplicada aún a Supabase Cloud** — pendiente de checkpoint de revisión antes de `supabase db push`.
- Fix en `EditRouteModal.tsx`: "Guardar cambios" no se habilitaba tras reasignar Chofer porque dependía de una vista previa (`preview !== null`) que cualquier edición invalidaba sin volver a pedirla automáticamente. `handleSave` ahora obtiene la vista previa on-demand si falta, en vez de exigir un clic manual previo en "Ver vista previa".
- UI de "Cancelar ruta"/"Anular ruta" en `RouteDetailModal.tsx` (Programador T1/Administrador), con panel de motivo obligatorio inline (sin `window.confirm`, sin modal nuevo).

## DONE

- Ticket **“MENSAJES CON RESUMEN DE PEDIDOS”**: Programación de Rutas dispone de un modal por fecha para resumir Rutas vigentes por proveedor. Recupera todas las páginas operativas (200 por solicitud), deriva en memoria el ordinal por proveedor antes de la selección y renumera al excluirse una Ruta cancelada/anulada. Valida detalle, empresa compradora y líneas antes de generar; permite vista previa, copia y apertura manual de WhatsApp Web sin teléfono, API ni cambios de Supabase. `ARRIBO APROX` queda fuera de alcance.
- Ticket **“ORDEN DE ITEMS”**: prioridad visual centralizada para líneas de Pedido y Ruta: Pollo Macho, Pollo Hembra, Gallinas, Pavos y Otros. El helper es puro, no muta sus entradas y conserva el orden relativo dentro de cada grupo. Es exclusivamente de renderizado/resumen: no modifica `display_order`, relaciones ni datos existentes; no hay backfill ni migración SQL. QA visual de Administrador PASS en lista, detalle y edición de Pedido; creación, detalle y edición de Ruta; y responsive. El flujo de Chofer fue revisado estáticamente mediante el helper compartido; no se registra QA manual de Chofer.
- Ticket **“MÓDULO T1 NO PERMITE CORREGIR”**: corregida la regresión de `tg_route_lines_integrity_audit()` mediante `20260923150306_fix_scheduled_route_line_edits.sql`. Administrador y Programador T1 pueden corregir `assigned_crates`, `planned_average_weight_kg`, `price_category` y `display_order` mientras la Ruta está en `scheduled`; esos campos siguen inmutables después. El flujo de carga directa del Chofer para registrar `actual_*` desde `scheduled` permanece sin cambios. QA local completo PASS, incluidos permisos, sobrecapacidad con y sin confirmación, snapshots de capacidad, lifecycle y validación visual.
- Catálogo de Destinos (`destinations`, `DEST-nnn`), catalog-backed, soft-deactivate, snapshot en `routes.destination_snapshot`.
- Catálogo de Orígenes (`origins`, `ORG-nnn`), `origin_id` obligatorio en Ruta nueva, snapshot en `routes.origin`, seed desde datos históricos reales.
- Razón social compradora en Pedidos: catálogo `purchasing_companies` (`PCO-nnn`), FK + snapshots inmutables al crear; históricos sin la terna se muestran como “Pendiente de asignación histórica” y esperan backfill manual de negocio.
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

## BUSINESS_RULE_REVIEW_PENDING

- **Reasignación de Chofer durante operación física** (`update_route` con la Ruta en `moving`/`at_farm`/`loading`): el comportamiento vigente (heredado, sin cambios en este checkpoint) permite reasignar chofer/unidad/tráiler incluso con la Ruta ya en curso, sujeto solo a `route_active_resource_conflict` (no duplicar el nuevo recurso en otra Ruta activa). No hay una regla de negocio explícita que decida si esto debería restringirse más (p. ej. bloquear reasignación una vez que la Ruta llegó a granja o inició carga). Se documenta como pendiente de decisión de negocio; no se modificó en este checkpoint.

## KNOWN DATA ISSUE (no es bug de código)

- **Capacidad NULL en maestros de Flota**: unidades/carretas con `capacity_crates`/`max_payload_kg` en `NULL` muestran "No definida"/"0 jabas · 0 kg" — es el comportamiento correcto ante un dato maestro incompleto (nunca se debe inventar un valor). Corregir cargando el dato real en el catálogo de Unidades/Carretas, no en código. Caso confirmado: unidad `UNT-029` y carreta `TRL-013`.
- **Perfil `driver` sin vínculo en `drivers`**: un usuario con `profiles.role = 'driver'` pero sin fila en `drivers.profile_id` correspondiente no puede operar Mi Carga (`driver.profile_not_linked`, mensaje amigable ya implementado). Es un problema de vinculación de datos a resolver por un administrador, no un bug de la RPC — confirmado con un caso real durante QA. No vincular perfiles a ciegas sin evidencia de qué chofer real corresponde.

## TECH DEBT

- Sin suite de tests automatizada — `npm run lint` es únicamente `tsc --noEmit` (typecheck), no hay tests unitarios/e2e.
- Bundle de producción supera 500 kB tras minificación (advertencia de Vite en build) — candidato a code-splitting si el tamaño se vuelve un problema real de carga.
- `docs/ROUTES_CLOUD_CONTRACT.md` (2412 líneas) sigue siendo la referencia técnica más profunda de Rutas, pero solo se corrigió quirúrgicamente (categoría de precio, tabla física, nota de vigencia) — no se reescribió íntegramente; puede seguir teniendo menciones narrativas puntuales a campos ya retirados (`estimated_to_farm_minutes` y similares) en secciones de ejemplo/prosa no corregidas una por una.
- Varios documentos históricos de diseño pre-migración (`docs/CATALOG_*.md`, `docs/FLEET_CLOUD_DECISIONS.md`, `docs/PURCHASE_ORDERS_*.md`, `docs/SUPABASE_ARCHITECTURE.md`, `AI_CONTEXT.md`, `PROJECT_SPEC.md`) quedaron marcados como históricos con banner y enlace al canónico correspondiente, en vez de eliminados — es deuda documental aceptada, no un error.

## Piloto QA de lectura SharePoint (2026-11-19)

Entrada independiente con fixtures y correcciones efímeras. La lectura real queda pendiente de autorización, configuración y validación del entorno QA. Consulte [contrato y condiciones del piloto](WAREHOUSE_T2_SHAREPOINT_QA_READ.md).

## Tablero de despacho F2 · QA local (2026-11-20)

- Seleccionar una zona en el tablero filtra los pedidos pendientes y actualiza el contador. El filtro se puede quitar con «Ver todos» o con el botón «Filtrar» de la zona activa.
- La etapa A del tablero MOCK conserva la asignación directa de pedidos que caben, agrega «Asignar parte» y permite confirmar de forma explícita una sobrecarga calculada. El [inventario T1 y propuesta F2](WAREHOUSE_T2_F2_ASSIGNMENT_FOLLOWUP.md) registra el alcance y las decisiones pendientes.
- F2 B1 incorpora una proyección pura de demanda con correspondencias explícitas por versión de origen y cobertura MOCK. Los saldos operativos y la conexión al tablero se mantienen pendientes. [Contrato B1](WAREHOUSE_T2_F2_ASSIGNMENT_FOLLOWUP.md#b1--proyección-de-demanda-qa)
- F2 B2 incorpora un ledger puro MOCK para pendiente y disponibilidad compartida, con confirmación atómica, versiones por saldo, idempotencia y reversión. [Contrato B2](WAREHOUSE_T2_F2_ASSIGNMENT_FOLLOWUP.md#b2--ledger-mock-de-disponibilidad-compartida)
- F2 B3-A incorpora un editor experimental de reservas B1+B2 en una compilación standalone optativa. La etapa A conserva su editor y sus datos. [Alcance B3-A](WAREHOUSE_T2_F2_ASSIGNMENT_FOLLOWUP.md#b3-a--editor-experimental-mock)
- El ZIP estático Hostinger QA B3-B del 20/11/2026 fue verificado con datos MOCK en raíz y subcarpeta. La revisión técnica manual fue favorable según el operador. La aprobación del funcional y la publicación siguen pendientes. [Guion de revisión](WAREHOUSE_T2_F2_B3B_E2E_MOCK.md)
- Quedan por acreditar el permiso operativo de salida, la corrección entre autorización y partida, la evidencia de recepción y la elegibilidad del temporal. [Máquina de estados MOCK](WAREHOUSE_T2_F2_B3B_DISPATCH_CYCLE_MOCK.md)
