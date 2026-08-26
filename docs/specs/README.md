# Specs — Spec Driven Development en Aveliza

Ver también: [../BUSINESS_RULES.md](../BUSINESS_RULES.md) · [current-state.md](current-state.md) · [../PROJECT_STATUS.md](../PROJECT_STATUS.md) · [../adr/README.md](../adr/README.md)

## Qué ya existía antes de esta carpeta

Aveliza **ya practicaba una forma de Spec Driven Development** antes de que existiera `docs/specs/` — solo que no estaba en una carpeta dedicada. El patrón real, visible en `docs/CATALOG_*.md`, `docs/FLEET_CLOUD_DECISIONS.md`, `docs/PURCHASE_ORDERS_*_DECISIONS.md` y `docs/PURCHASE_ORDERS_FOUNDATION.md`, era:

1. **Doc de diseño pre-migración** — alcance, modelo de datos propuesto, reglas de RLS/permisos, antes de escribir SQL ejecutable.
2. **Bitácora de decisiones de negocio** (`docs/CLIENT_OBSERVATIONS_DECISIONS.md`) — feedback real del negocio, con estado `IMPLEMENTADA`/pendiente por ítem.
3. **Contrato técnico vivo** (`docs/ROUTES_CLOUD_CONTRACT.md`) — el más profundo, cubre el contrato físico y de RPC completo de un dominio, actualizado incrementalmente.

Esos documentos tienen valor real y no se reescriben — quedaron marcados como históricos con enlace al doc canónico correspondiente cuando su contenido quedó superado por la implementación real (ver el banner en cada uno).

## Qué formaliza esta carpeta

De aquí en adelante, un cambio funcional significativo debería tener una spec en `docs/specs/<dominio>.md` seguida antes de implementar, con esta plantilla:

- **Problem** — qué problema de negocio se resuelve, en una frase.
- **Business requirements** — reglas de negocio involucradas (enlazar a `BUSINESS_RULES.md` cuando ya existan).
- **Non-functional requirements** — performance, disponibilidad offline, etc., si aplica.
- **Roles** — quién puede hacer qué.
- **Acceptance criteria** — cómo se comprueba que está resuelto.
- **Data model impact** — tablas/columnas/RPCs nuevos o modificados.
- **Security / RLS impact** — políticas nuevas o modificadas.
- **Offline impact** — si afecta la cola del Chofer, cómo.
- **Migration impact** — nombre de la migración, si aplica.
- **QA checklist** — casos concretos a probar.
- **Definition of Done** — cuándo se considera terminado.

## current-state.md y specs de dominio

`current-state.md` es un snapshot de qué dominios tienen spec y su estado. Las specs de dominio en esta carpeta (`purchase-orders.md`, `route-level-logistics.md`, `fleet-assignments.md`, `driver-my-load.md`, `mileage-fuel.md`, `destinations-catalog.md`, `origins-catalog.md`, `auth-rbac.md`) describen el **estado ya implementado** de cada área crítica, escritas retroactivamente a partir del código/schema real — no reescriben la historia de cómo se decidió, solo documentan qué existe hoy con la plantilla de arriba, para que la próxima extensión de esa área tenga una base clara de la que partir.
