# Spec — Driver "Mi Carga" (registro directo + Peso Bruto)

Ver también: [../DRIVER_APP.md](../DRIVER_APP.md) (detalle) · [ADR 0007](../adr/0007-direct-load-registration.md)

**Problem.** El flujo original de hitos (salida → llegada a granja → inicio de carga → completar) era más fricción de la que el Chofer realmente necesitaba, y no capturaba el Peso Bruto real de la carga (solo un promedio por producto, que no es lo que dice la guía).

**Business requirements.** Ver [BUSINESS_RULES.md §Chofer](../BUSINESS_RULES.md#chofer-mi-carga) y [§Peso Bruto](../BUSINESS_RULES.md#peso-bruto). Una sola acción "Registrar carga" completa la Ruta. Peso Bruto es un valor único por Ruta, obligatorio > 0 al registrar/finalizar, nullable para Rutas históricas.

**Non-functional requirements.** Debe funcionar offline (cola + sync).

**Roles.** driver únicamente, y solo sobre Rutas propias (`drivers.profile_id = auth.uid()`).

**Acceptance criteria.**
- "Registrar carga" lleva la Ruta a `completed` desde cualquiera de `scheduled`/`moving`/`at_farm`/`loading`.
- El formulario no vuelve a pedir "Peso promedio real (kg)" por producto.
- El formulario exige un único campo "Peso Bruto (kg)" > 0 antes de confirmar.
- Una Ruta completada antes de este cambio (`gross_weight_kg = NULL`) abre su detalle normalmente, mostrando `—`.
- `update_completed_route_actuals` permite corregir jabas reales y/o Peso Bruto sin reabrir el lifecycle.
- Un perfil `driver` sin `drivers.profile_id` vinculado recibe el mensaje amigable de vínculo faltante, no un error técnico.

**Data model impact.** `routes.gross_weight_kg`. RPCs: `finish_loading_and_depart`, `update_completed_route_actuals`, `driver_route_detail`.

**Security / RLS impact.** Sin cambio — sigue siendo acceso propio vía `auth.uid()` → `drivers.profile_id`.

**Offline impact.** `gross_weight_kg` viaja dentro del mismo payload genérico ya encolado — opcional en el contrato del RPC para que una acción encolada antes de este cambio siga sincronizando sin error. Caché optimista de Ruta actualizado para reflejar el Peso Bruto localmente antes de confirmar con el servidor.

**Migration impact.** `20260819130000_driver_direct_load_registration.sql` (registro directo); `20260827100000_driver_route_gross_weight.sql` (Peso Bruto).

**QA checklist.** Ver [PROJECT_STATUS.md](../PROJECT_STATUS.md) — casos ya validados: registrar carga nueva con Peso Bruto válido/inválido/vacío; abrir Ruta histórica con `gross_weight_kg = NULL`; corregir Ruta completada.

**Definition of Done.** Cumplido — funcionalidad en producción, migración aplicada a Cloud.
