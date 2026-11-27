# INT-F03.7 — contrato de lectura propuesto para Data

**Borrador, no instalado ni aprobado.** No existe un endpoint productivo acreditado con estas firmas. El puerto TypeScript está desacoplado del transporte y solo se ejercita con fixtures. Las funciones amplias actuales no son un sustituto minimizado: transportan campos adicionales. Las decisiones de rol, alcance y despliegue corresponden a Data.

## Operaciones propuestas

| Operación | Entrada | Salida máxima |
| --- | --- | --- |
| `t1_ro_routes_by_date_v1` | `route_date date` obligatoria; `limit integer` fijo a 20 para esta candidata; `offset integer` múltiplo de 20, de 0 a 180. | `items[]`, `limit`, `offset`, `hasMore`; hasta 20 rutas y una fila adicional interna para detectar más. Orden estable por `departure_order`, `created_at`, `id`; `hasMore` indica si existe página posterior. |
| `t1_ro_route_detail_v1` | `route_id uuid` explícito seleccionado; `line_limit integer` fijo a 50. | Una ruta y hasta 50 líneas, ordenadas por `display_order, id`; `linesHasMore` se calcula con una línea adicional. Si hay más, la UI presenta cobertura parcial; no se leen automáticamente páginas adicionales. |

El límite de offset y la paginación de líneas son propuestas, no reglas actuales. Offset es susceptible a cambios entre páginas; no acredita snapshot. El detalle debe resolver de forma uniforme ruta inexistente y no autorizada. Cada llamada requiere usuario autenticado no anónimo, perfil activo y autorización de servidor tanto para la función como para cada recurso y su ámbito. No basarse en el rol enviado por frontend, `user_metadata` o solo el grant de `authenticated`. Data define el modelo efectivo de rol y ámbito; la UI aislada actual restringe administrador, sin crear un nuevo rol. Revisar privilegios de dueño, RLS, SECURITY DEFINER/INVOKER y revocación de PUBLIC/anon antes de habilitar cualquier función.

## Proyección mínima propuesta (claves de la interfaz)

**Lista `items[]`:** `id: uuid` técnico, `code: string`, `date: date ISO`, `purchaseCode: string`, `plate: string|null`, `status: string`, `version: integer|null`. No mostrar `id` en tablas; necesario para la selección. `limit`, `offset` enteros y `hasMore: boolean`.

**Detalle:** `id: uuid`, `code: string`, `status: string`, `version: integer|null`, `purchaseCode: string`, `purchaseStatus: string|null`, `supplier: string`, `plate: string|null`, `trailer: string|null`, `commercialVersion`, `syncedCommercialVersion`, `sourceCommercialVersion`: `integer|null`; `linesHasMore: boolean`; `lines[]`: `id: uuid`, `productCode: string`, `product: string`, `assigned`, `actual`, `density`: `integer|null`. El ID de línea solo identifica y evita duplicados; no implica un viaje ni identidad de captura. Validar con Data si cantidad real y densidad están autorizadas para el funcional. El detalle no incluye compras completas, rutas relacionadas ni total de inventario.

**Excluidos:** precios, moneda, importes, totales financieros, eventos y payload, coordenadas, granjas y referencias geográficas, medios, observaciones, datos personales de conductor, auditoría/actores, capacidad y demás campos no listados. La proyección debe ocurrir en servidor; esconder columnas no minimiza el transporte. No llamar a las RPC amplias para luego ocultar campos en navegador. La propuesta SQL identifica columnas versionadas, pero no afirma que existan o tengan esas propiedades en la instancia alojada.

## Semántica y límites

Cero es un valor explícito; `null` significa desconocido o no disponible, nunca se convierte a cero. Versiones no negativas; cero sincronizado se conserva y requiere interpretación acordada. Si faltan versiones, se indica ausencia; si comercial y sincronizada difieren, sincronización pendiente; si fuente de ruta y comercial actual difieren, divergencia de origen. Cambio de versión o estado entre resumen y detalle es discrepancia temporal, no prueba de corrupción. La respuesta no ofrece snapshot entre operaciones. Todas las filas de esta vista son cobertura **parcial de la ruta seleccionada**; `linesHasMore=true` añade truncamiento. Un arreglo vacío no autoriza inferir inventario, viaje o subtotal. No relaja bloqueos de recepción.

## Decisiones concretas para Alexis / Data

1. ¿Qué perfiles activos y qué ámbito por ruta/organización pueden leer, y qué esquema y controles efectivos aplican a SECURITY DEFINER, grants y RLS?
2. ¿Aprueban las dos firmas, filtros obligatorios, límites 20/180 y 50, y el comportamiento con más líneas o cambios concurrentes?
3. ¿Son necesarios y autorizables proveedor, placas, producto, asignadas, reales y densidad para este público? ¿Qué debe omitirse o enmascararse?
4. ¿Confirman semántica de versión 0, comparación de origen con versión comercial y estados elegibles?
5. ¿Qué entorno, origen web y configuración Auth permitirán una certificación acotada, con qué identidad individual y ruta autorizada?

## Certificación tras aprobación e instalación por Data

Data revisa e instala su implementación en entorno autorizado, confirma firmas, proyección, políticas, grants y límites, y ejecuta los casos de `casos_prueba.sql` con datos inventados. El equipo integra entonces un transporte explícito al puerto (no hay binding hoy), genera build independiente con URL y clave **publicable** del entorno autorizado, sin secretos; se revisan CSP y redirect allowlist. Probar primero usuario denegado y límites con un conjunto autorizado, después una fecha/página y una ruta elegida; capturar solo conteos de Auth/perfil, preflight y una RPC por acción, sin cuerpos, identificadores o datos comerciales. Verificar cambio de sesión en vuelo, ausencia de fallback/escrituras, eliminación de sesión y separación del sitio sintético. Detener ante campos extra, acceso indebido, llamadas no previstas o volumen superior. Revisión y autorización de publicación separadas; SP-12 NO-GO.
