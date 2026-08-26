# Spec — Origins catalog

Ver también: [../CATALOGS.md](../CATALOGS.md) (detalle) · [destinations-catalog.md](destinations-catalog.md) (mismo patrón)

**Problem.** Igual que Destinos: el Origen de una Ruta era texto libre, sin catálogo administrable.

**Business requirements.** Catalog-backed, soft-deactivate, administrator administra, t1_programmer solo selecciona. `origin_id` **obligatorio** al crear una Ruta nueva (a diferencia de `destination_id`, que conserva una ruta de compatibilidad legacy en el RPC).

**Roles.** administrator: CRUD + activar/desactivar. t1_programmer: solo SELECT. buyer/driver: sin acceso.

**Acceptance criteria.**
- Crear un Origen genera un código `ORG-nnn` inmutable.
- `create_route` rechaza la creación sin `origin_id` válido y activo.
- El selector de Ruta solo ofrece Orígenes activos.
- No existe DELETE físico.
- Navegar/recargar `/origenes` como administrator abre el módulo (bug de 404 por ruta faltante en `moduleRoutes.ts` ya corregido).

**Data model impact.** `public.origins`. `routes.origin_id` (FK, nullable — nullable solo por compatibilidad histórica, obligatorio en la práctica para Rutas nuevas) + `routes.origin` (snapshot).

**Security / RLS impact.** SELECT: administrator + t1_programmer (buyer excluido). INSERT/UPDATE: administrator. DELETE: sin política.

**Offline impact.** Ninguno.

**Migration impact.** `20260826130000_route_origins_catalog.sql`. Seed inicial desde valores reales distintos ya existentes en `routes.origin` (`Bambues`, `CIELO 7`, `Ica`, `PECUARIA`, `TOSHI 6`) — no una lista de negocio inventada.

**QA checklist.** Crear Ruta sin seleccionar Origen (debe bloquear); crear/editar/desactivar/reactivar un Origen; navegar directamente a `/origenes` y confirmar que no da 404; confirmar que t1_programmer no ve el módulo administrativo pero sí puede seleccionar Origen al crear Ruta.

**Definition of Done.** Cumplido — funcionalidad en producción, incluyendo el fix de routing.
