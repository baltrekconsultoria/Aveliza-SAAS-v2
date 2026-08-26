# Spec — Destinations catalog

Ver también: [../CATALOGS.md](../CATALOGS.md) (detalle) · [origins-catalog.md](origins-catalog.md) (mismo patrón)

**Problem.** El Destino de una Ruta era texto libre — sin catálogo, sin reutilización, sin forma de desactivar un destino obsoleto sin perder el histórico.

**Business requirements.** Catalog-backed, soft-deactivate, administrator administra, t1_programmer solo selecciona activos.

**Roles.** administrator: CRUD + activar/desactivar. t1_programmer: solo SELECT (para el selector de Ruta). buyer/driver: sin acceso.

**Acceptance criteria.**
- Crear un Destino genera un código `DEST-nnn` inmutable.
- Desactivar un Destino ya usado en Rutas no afecta su snapshot histórico.
- El selector de Ruta solo ofrece Destinos activos.
- No existe DELETE físico.

**Data model impact.** `public.destinations`. `routes.destination_id` (FK, nullable) + `routes.destination_snapshot`.

**Security / RLS impact.** SELECT: administrator + t1_programmer (buyer excluido). INSERT/UPDATE: administrator. DELETE: sin política.

**Offline impact.** Ninguno — el catálogo no se gestiona offline.

**Migration impact.** `20260824210000_route_destinations_catalog.sql`.

**QA checklist.** Crear/editar/desactivar/reactivar un Destino; crear Ruta con Destino desactivado (debe rechazarse); verificar snapshot tras renombrar.

**Definition of Done.** Cumplido — funcionalidad en producción.
