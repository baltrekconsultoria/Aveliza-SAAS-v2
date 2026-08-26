# Spec — Route-level logistics

Ver también: [../ROUTES_AND_LOGISTICS.md](../ROUTES_AND_LOGISTICS.md) (detalle) · [ADR 0001](../adr/0001-route-level-logistics.md)

**Problem.** Un Pedido puede ejecutarse en varias Rutas, y cada una puede tener una granja, transportista, destino u origen distintos (p. ej. despachos parciales desde distintas granjas del mismo proveedor). Modelar farm/carrier/destino solo a nivel de Pedido no lo permitía.

**Business requirements.** Ver [BUSINESS_RULES.md §Rutas](../BUSINESS_RULES.md#rutas). Cada Ruta tiene su propio `farm_id`, `carrier_id`, `destination_id`, `origin_id`, cada uno con snapshot propio.

**Non-functional requirements.** Snapshots deben preservar la historia exacta aunque el catálogo cambie después.

**Roles.** administrator/t1_programmer crean y editan la logística de la Ruta. buyer y driver no la editan.

**Acceptance criteria.**
- Dos Rutas del mismo Pedido pueden tener granjas/destinos distintos.
- Renombrar un Destino/Origen/Transportista en el catálogo no cambia el texto mostrado en Rutas ya creadas.
- `origin_id` es obligatorio al crear una Ruta nueva.

**Data model impact.** `routes.farm_id/carrier_id/destination_id/origin_id` + sus snapshots. RPCs: `create_route`, `update_route`, `route_detail`.

**Security / RLS impact.** Sin cambio de matriz de roles — sigue siendo administrator/t1_programmer para SELECT y escritura vía RPC.

**Offline impact.** Ninguno — creación/edición de Ruta no es una operación offline del Chofer.

**Migration impact.** `20260824190000_route_level_logistics.sql` y evoluciones posteriores (`20260824210000` destinos, `20260826130000` orígenes).

**QA checklist.** Crear 2 Rutas para el mismo Pedido con distinta granja/destino → verificar independencia. Desactivar un Destino ya usado → verificar que la Ruta histórica sigue mostrando su snapshot.

**Definition of Done.** Cumplido — funcionalidad en producción.
