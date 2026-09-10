# Auditoría de gaps SaaS para migración BI Compras

Fecha de auditoría: 2026-09-09  
Rama auditada: `feature/bi-compras-source-migration` (base `origin/development` en `0ca9fc7`).

## 1. Resumen

El SaaS ya contiene la autoridad operativa para JABAS: `route_lines.assigned_crates`, `route_lines.actual_crates` y `routes.loading_completed_at`. No se necesita, ni se recomienda, crear una entidad de ajustes/revisiones de jabas para reproducir la forma histórica de SharePoint.

La regla BI aprobada es técnicamente segura para rutas SaaS:

```sql
case
  when routes.loading_completed_at is null then route_lines.assigned_crates
  else route_lines.actual_crates
end
```

`loading_completed_at` y las cantidades reales se escriben atómicamente en la misma RPC. Una corrección posterior actualiza `actual_crates` y conserva `loading_completed_at`; por tanto el valor corregido sigue siendo la autoridad. `actual_crates = 0` es permitido: el constraint de línea exige `>= 0`, la UI acepta entero no negativo y ambas RPCs aceptan el patrón `0|[1-9][0-9]*`.

Los cambios SaaS mínimos que aparecen realmente necesarios para los campos solicitados son dos, separados: RS_COMPRA y ETA declarada por el chofer. Producto/clase, estados, jabas, orden, zona y pedido pueden resolverse desde datos existentes o desde BI, con las dependencias indicadas abajo.

## 2. Flujo actual de cantidades reales

### Pantallas, componentes y repositorios

- `src/features/routes/MyRouteDetailModal.tsx` muestra **Registrar carga** para `scheduled`, `moving`, `at_farm` y `loading`, y **Editar datos reales** para `completed`.
- Ambas acciones usan `src/features/routes/FinalizeLoadingModal.tsx`. En modo `finalize` precarga cada línea con `assignedCrates`; en modo `editActuals` precarga `actualCrates`.
- El formulario exige un entero no negativo por línea y Peso Bruto estrictamente positivo. Envía `actual_average_weight_kg: null`; ese campo por línea se conserva sólo para compatibilidad histórica.
- `src/features/routes/driverRoutesRepository.ts` genera un `request_id` UUID y llama `finish_loading_and_depart` o `update_completed_route_actuals`.
- `src/features/routes/driverRoutesRepositorySupport.ts`, `src/types/driverRoutesCloud.ts`, `src/features/offline/driverOfflineExecutor.ts` y `src/features/offline/driverOfflineRouteCache.ts` sostienen el contrato, lectura y cola offline. La cola reintenta exactamente el mismo payload, incluido el mismo `request_id`.

### A. Escritura inicial

La definición vigente de `public.finish_loading_and_depart(jsonb)` está en `supabase/migrations/20260827100000_driver_route_gross_weight.sql`. Es exclusiva de un chofer activo asignado a la ruta. Acepta exactamente una entrada por cada `route_line`, identificada por `purchase_order_item_id`; bloquea las líneas, escribe `actual_crates` y luego, en la misma transacción:

- cambia `routes.status` a `completed`;
- escribe `loading_completed_at = clock_timestamp()`;
- escribe `completed_at` y `completed_by`;
- incrementa `version`;
- opcionalmente escribe `gross_weight_kg`.

Acepta los estados de origen `scheduled`, `moving`, `at_farm` y `loading`. No escribe `departed_farm_at` ni inventa hitos intermedios.

### B. Corrección posterior

`public.update_completed_route_actuals(jsonb)`, en la misma migración, es exclusiva del chofer asignado y exige `status = 'completed'`. Requiere nuevamente el conjunto completo de líneas, actualiza `actual_crates` (y el campo histórico de peso por línea si se enviara), y conserva todos los timestamps de lifecycle, incluido `loading_completed_at` y `completed_at`. Sólo incrementa versión si hubo un cambio material; una llamada no-op tiene éxito pero no genera evento ni notificación.

### C. Validaciones

- usuario autenticado, activo, rol `driver` y vínculo `drivers.profile_id`;
- la ruta debe pertenecer al chofer;
- UUIDs, versión esperada positiva y array no vacío;
- una línea, sin duplicados, por cada línea existente; los IDs deben coincidir;
- `actual_crates` es entero no negativo, incluido cero;
- bloqueo de ruta/líneas y optimistic locking mediante `version`;
- transición inicial permitida sólo desde los cuatro estados activos; corrección sólo en `completed`.

### D. Idempotencia

Ambas RPCs canonizan el payload (líneas ordenadas, ruta, versión y peso), calculan hash y usan `route_reserve_operation_request` / `route_complete_operation_request`. El mismo `request_id`, actor, operación y payload canónico devuelve el resultado almacenado (`replay`); reutilizarlo con un payload distinto no es una nueva operación válida. La cola PWA conserva y reenvía el payload literalmente.

### E. Auditoría y eventos

- alta de reales: `route_events.event_type = 'completed'`, payload con `actual_crates_total`; además notificación `route_completed` al creador de la ruta si corresponde;
- corrección material: evento `actual_load_values_updated`, con el total recalculado, y notificación `route_actuals_updated`;
- ambos eventos guardan actor, timestamp, versión, estado anterior/posterior y payload. Las líneas no tienen una tabla de revisiones porque la auditoría del evento y el valor autoritativo actual ya cubren la operación aprobada.

### Referencias RT-000036 y RT-000043

El código actual corresponde al comportamiento funcional descrito. Una ruta `completed` como RT-000036 recibe **Editar datos reales** y muestra el valor `actual_crates` recibido por `driver_route_detail`. Una ruta `scheduled` como RT-000043 recibe **Registrar carga**, inicialmente muestra `actual_crates = 0` pero precarga el formulario con las asignadas, por ejemplo H=200 y M=600. Esta auditoría fue estática; no consulta ni modifica el proyecto Supabase, por lo que no certifica los valores vivos de esas dos filas concretas.

## 3. RPCs y estado de salida

La observación previa se confirma contra la definición efectiva: `finish_loading_and_depart` escribe `loading_completed_at`, cantidades reales, `completed`, `completed_at` y `completed_by`, pero deja `departed_farm_at` en su valor previo (normalmente `NULL` en el flujo UI actual). La restricción de forma de estado admite la forma directa completada; no se debe cambiar la máquina de estados sólo para BI.

## 4. ETA legacy eliminada

El commit `35dd9cc` (`refactor: remove legacy route eta and distance fields`) eliminó de `routes`:

- `estimated_to_farm_minutes`;
- `estimated_to_destination_minutes`;
- `distance_km`.

Eran números manuales, opcionales y no timestamps: el programador los ingresaba en `AssignRouteModal` y podía editarlos en `EditRouteModal`. Se mostraban como planificación en los detalles de Administrador/T1 y del chofer. El commit retiró campos de UI, tipos, repositorios, RPCs `create_route`/`update_route`, respuestas de detalle y finalmente las columnas (sin backfill, conservando ningún valor histórico).

La propia migración `20260824200000_remove_legacy_route_eta_distance.sql` documenta el motivo: la referencia de viaje debía proceder exclusivamente del catálogo de granjas/geolocalización (`estimated_outbound_minutes`, `estimated_return_minutes`, `outbound_distance_km`, `return_distance_km` de `farm_reference_summary`), no de valores manuales de ruta. También preservó la validación independiente `departure_order >= 1` que habría sido borrada al eliminar la constraint compuesta. Por semántica, actor y unidad, esta ETA legacy no es la nueva ETA requerida; restaurarla reintroduciría un dato manual de planificación del programador y una distancia que se decidió retirar.

## 5. Nueva ETA funcional del chofer

La nueva necesidad es un timestamp estimado de llegada al destino, declarado por el chofer al confirmar carga/salida de granja; no es llegada real ni ETA de planificación. El nombre candidato `driver_estimated_destination_arrival_at` es coherente con los nombres de timestamps actuales (`departed_farm_at`, `arrived_destination_at`) y con el actor explícito. Debe confirmarse el nombre en la implementación, no reutilizar los campos legacy.

Cambio mínimo recomendado:

1. añadir en `routes` un `timestamptz` nullable para la ETA; nullable para rutas históricas y para rutas no cargadas;
2. aceptar y validar un timestamp con zona horaria en `finish_loading_and_depart`; hacerlo requerido para la UI/nueva operación una vez se despliegue, con una compatibilidad explícita si se necesita replay de payload PWA previo;
3. escribirlo en la misma actualización transaccional que `actual_crates`, `loading_completed_at` y `completed_at`, e incluirlo en el payload del evento `completed` para auditoría;
4. devolverlo en `driver_route_detail`, capturarlo en el modal **Registrar carga** como fecha/hora local que pueda cruzar medianoche y mostrarlo de sólo lectura; las correcciones de reales no deben cambiarlo salvo que se apruebe expresamente otra regla;
5. no escribir artificialmente `departed_farm_at`, ni agregar un estado `moving_to_destination`.

Riesgo a decidir antes de implementar: la regla "al salir" pide ETA pero el flujo actual culmina directamente en `completed`, no representa una salida física pendiente. El cambio mínimo conserva el lifecycle actual y registra la ETA declarada en esa operación; no debe afirmarse que `departed_farm_at` sea prueba de salida hasta que el flujo operativo se rediseñe por una necesidad distinta.

## 6. RS_COMPRA

No existe una entidad/campo equivalente a la razón social compradora/pagadora en el esquema efectivo, tipos, formularios, repositorios ni documentación auditados. `suppliers` es proveedor, `farms` es granja y `carriers` sólo representa transportista; no sustituyen RS_COMPRA. `purchase_orders` contiene proveedor, moneda, fecha, líneas y snapshots logísticos, pero no legal entity/company/purchasing company/billing entity/business entity.

El mínimo conceptual es un catálogo de razones sociales compradoras, una FK en `purchase_orders` como autoridad comercial y snapshots de código/nombre en `routes` al crear la ruta, para preservar historia y exponer BI sin joins que reescriban el pasado. Los ejemplos Avícola Oasis, R&R, DIST. EKA y Sagrada Atalaya serían filas de ese catálogo. No se implementa en esta fase.

## 7. Destinos

`public.destinations` es el catálogo oficial. Tiene UUID relacional, `code` generado e inmutable con forma `DEST-nnn`, `name`, y desactivación lógica. Las rutas nuevas usan `routes.destination_id` y congelan `routes.destination_snapshot` desde el nombre de catálogo; las rutas históricas pueden tener `destination_id = NULL` y sólo el snapshot de texto. El formulario/repositorio usa `id_destino = code` y `nombre = name`.

No existe evidencia en este repositorio de una clave compartida con Ventas ni de que `destinations.code` sea la clave que Ventas consume. BI puede usar el UUID/FK cuando exista, el código tras un join al catálogo y el snapshot histórico para etiqueta, pero la suficiencia de `destinations.code` para cruzar Ventas queda como dependencia técnica a confirmar con el modelo de Ventas. No inventar mapping.

## 8. Orden de salida

`routes.departure_order` es la autoridad futura y se puede consumir directamente. La constraint `routes_date_departure_unique` impone unicidad global por `(route_date, departure_order)`; las rutas terminales no liberan el número. Al crear, modo auto usa `MAX + 1` bajo advisory lock por fecha; modo manual detecta conflicto. Es editable por `update_route` en estados operativos permitidos y usa la misma detección de conflicto. Cancelar/anular no reasigna ni libera orden. Si se reordena una ruta, BI debe reflejar el valor vigente de la ruta; no existe historial de cada reordenamiento como entidad separada.

## 9. Productos y clases

La ruta congela `route_lines.product_code_snapshot` y `product_name_snapshot`. El mapping funcional aprobado puede mantenerse en una tabla/configuración BI (`bi_config.product_mapping`) y no requiere cambio operacional SaaS, incluyendo las clases adicionales P, G, N, BM y BH.

Hay una dependencia de gobierno de datos: el catálogo documentado hoy asigna `PROD-005`/`006`/`007` a Brasa/Brasa Hembra/Brasa Macho y no documenta `PROD-008`. Esto no bloquea el mapping BI aprobado, pero debe administrarse como regla BI explícita por código, no inferirse del nombre actual de producto ni alterar `products` en esta migración.

## 10. Estados BI

BI incluye `scheduled`, `moving`, `at_farm`, `loading`, `completed` y excluye `cancelled`, `annulled`. Es una regla de la capa BI: el constraint SaaS conserva esos siete estados y no requiere cambios. La ETA propuesta se escribe en la operación directa que hoy termina en `completed`; no exige inventar una transición adicional.

## 11. Ajustes históricos vs SaaS nuevo

La compatibilidad histórica puede conservar `bi_legacy.TABLA_E_PRODUCTO_AJUSTES` y producir `TABLA_FINAL` como lo hacía SharePoint. Para rutas SaaS futuras, la proyección final se obtiene directamente por la regla efectiva de jabas. No corresponde crear `route_line_adjustment_revisions`, duplicar cantidades ni emular internamente las tablas SharePoint.

## 12. Matriz de gaps

| Campo COMPRAS | Ya existe en SaaS | Se resuelve en BI | Requiere cambio SaaS | Evidencia |
|---|---|---|---|---|
| JABAS | Sí: asignadas, reales y timestamp de corte | Sí: `CASE` aprobado | No | `route_lines`; RPCs vigentes; constraint `actual_crates >= 0` |
| ETA chofer | No | No como dato de origen | Sí | No hay timestamp ETA en `routes`; legacy retirado |
| RS_COMPRA | No | No sin fuente autoritativa | Sí | No hay entidad/campo de razón social compradora |
| ORDEN_SALIDA | Sí | Consumo directo | No | `routes.departure_order`, unique `(route_date, departure_order)` |
| ZONA_DESPACHO | Sí, si el contrato significa zona de granja | Alias/proyección | No | `routes.farm_zone_snapshot` |
| producto/clase | Código/nombre snapshot sí | Sí, mapping por código | No | `route_lines.product_code_snapshot` |
| Pedido_RC | Sí, si equivale a identificador de pedido | Alias/proyección | No condicionado | `routes.purchase_order_code_snapshot`; confirmar que el significado funcional es el mismo |
| Estado | Sí | Filtro BI | No | `routes.status` |
| Destino canónico/cruce Ventas | Catálogo y snapshot sí | Join/proyección | No, salvo dependencia externa | `destinations`; clave de Ventas no está demostrada |

## 13. Archivos que se tocarían en una implementación posterior

No son cambios de esta fase. Lista mínima prevista, sujeta a la decisión de nombre/compatibilidad.

### SAAS-1: ETA chofer

- una nueva migration, por ejemplo `supabase/migrations/<timestamp>_driver_estimated_destination_arrival.sql`: columna, constraint, `finish_loading_and_depart`, `driver_route_detail`, comentario de contrato y evento;
- `src/types/database.ts` regenerado desde el schema;
- `src/types/driverRoutesCloud.ts`;
- `src/features/routes/driverRoutesRepositorySupport.ts` y `driverRoutesRepository.ts`;
- `src/features/routes/FinalizeLoadingModal.tsx` y `MyRouteDetailModal.tsx`;
- `src/features/offline/driverOfflineExecutor.ts` y `driverOfflineRouteCache.ts` para payload/cache optimista; posiblemente tipos de cola sólo si se tipa el nuevo valor allí;
- documentación actual: `docs/DRIVER_APP.md`, `docs/ROUTES_AND_LOGISTICS.md`, `docs/BUSINESS_RULES.md`, `docs/DATABASE.md` y, si sigue siendo el contrato mantenido, `docs/ROUTES_CLOUD_CONTRACT.md`;
- pruebas SQL/RPC y UI/offline nuevas si se establece infraestructura de pruebas (el árbol auditado no contiene suites de tests versionadas para estas RPCs).

### SAAS-2: RS_COMPRA

- una nueva migration para catálogo, FK/snapshots de `purchase_orders`/`routes`, RLS, triggers y RPCs comerciales/de creación de ruta que materialicen snapshots;
- `src/types/database.ts`, tipos de Pedido/Ruta, formularios y repositorios de compras (`src/features/purchaseOrders/*`), y los contratos de lectura de rutas si deben exponerlo al SaaS;
- pantalla/repositorio del nuevo catálogo sólo si el negocio necesita administrarlo desde SaaS; de otro modo, no inventar esa UI;
- documentación de catálogo, pedidos, rutas, base de datos y pruebas SQL/RPC.

## 14. Plan mínimo separado

1. **SAAS-1 — RS_COMPRA.** Definir catálogo y autoridad comercial en Pedido; snapshot en Ruta. No mezclarlo con logística ni producto.
2. **SAAS-2 — ETA chofer.** Añadir un timestamp estimado, capturado y auditado dentro de `finish_loading_and_depart`, sin restaurar ETA/distance legacy ni rediseñar estados.
3. **BI-1 — reglas y mapping.** Mapping producto/clase por `product_code_snapshot`, estados incluidos/excluidos y expresión de jabas efectiva.
4. **BI-2 — compatibilidad.** Mantener la proyección histórica de `bi_legacy` y crear vistas/proyección de compatibilidad que unifiquen el resultado final, no el modelo operativo de SharePoint.

## 15. Clasificación de alcance y riesgos

| Posible cambio | Clasificación | Motivo |
|---|---|---|
| RS_COMPRA | NECESARIO_PARA_MIGRACION_COMPRAS | No hay fuente autoritativa actual |
| ETA chofer | NECESARIO_PARA_MIGRACION_COMPRAS | No existe y la necesidad funcional está confirmada |
| `assigned_crates`/`actual_crates`/corrección | YA_EXISTE_NO_TOCAR | Flujo y auditoría actuales cubren el resultado final |
| `departure_order`, destino catálogo, zona de granja | YA_EXISTE_NO_TOCAR | Existen; sólo consumir/proyectar |
| estados BI, product mapping, CASE de jabas, vistas históricas | SOLO_BI | Reglas de transformación/compatibilidad |
| recrear ajustes SharePoint en SaaS | FUERA_DE_ALCANCE | Duplica una capacidad ya existente |
| restaurar ETA/distance legacy | FUERA_DE_ALCANCE | Semántica y responsable distintos; decisión explícita de retiro |
| rediseñar lifecycle o añadir estado de salida | FUERA_DE_ALCANCE | La ETA cabe en la transacción vigente; no hay decisión para rediseño |

Riesgos/dependencias a cerrar antes de construir: (1) definir si ETA es obligatoria de inmediato frente a replay offline anterior; (2) acordar nombre, zona horaria y validación temporal de ETA; (3) confirmar qué significa exactamente `Pedido_RC`; (4) confirmar la clave de destino que Ventas consume; (5) administrar el mapping de producto por código, especialmente la discrepancia documental de `PROD-008`.

## Límites de esta auditoría

No se creó migration ni se modificó código, Supabase, frontend, backend o Power BI. No hubo commit ni push. La única escritura de la fase es este documento.
