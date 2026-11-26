# PERSIST-07.3B — Clasificación de cargas y mapa de fuentes T2

Fecha: 26/11/2026  
Estado: discovery/read-only; sin autorización de sincronización productiva, carga de datos, permisos nuevos ni activación.

## 1. Resultado ejecutivo

P07.3B.1 queda completado como clasificación de los registros existentes y conciliación documental de fuentes:

- Hay dos registros en t2.loads: una carga inicial y una carga sucesora.
- La sucesora tiene un recibo load.create_next y conserva la misma unidad y el mismo conductor de la carga anterior.
- La carga inicial tiene una revisión histórica de carga físicamente vacía y balance cero. El auxiliar tenía duty AUXILIAR vigente en el momento de esa revisión.
- La revisión de carga vacía no es un certificado de inventario vacío de todo el almacén.
- No hay stock, demanda ni reservas T2; tampoco hay espejos de estas cargas en persist06_cloud_inventory.loads.
- Las dos duties históricas están vencidas y los cinco grants históricos están revocados o vencidos; no hay permisos operativos T2 vigentes.
- Los pedidos de venta que originan el flujo de Pesadas proceden de SharePoint Lists, no de public.purchase_orders ni de Power BI.
- No se deben importar las rutas T1 de abastecimiento como rutas T2 de reparto.

La preparación de inventario físico queda fuera del camino crítico de este incremento. Si el almacén continúa sin iniciar operación, no se cargan movimientos ni saldos históricos para avanzar con el contrato de fuentes.

## 2. Evidencia del Supabase compartido — consultas SELECT-only

Preflight reproducible: PERSIST07_LOAD_CLASSIFICATION_PREFLIGHT.sql. Ejecutado en el proyecto compartido, sin DDL/DML.

| Indicador | Resultado | Interpretación |
|---|---:|---|
| t2.loads | 2 | Un registro inicial y uno sucesor |
| Cargas con unidad activa | 2 | Ambas tienen unidad vigente |
| Cargas con perfil driver activo | 2 | Ambas tienen perfil activo con rol driver |
| Sucesoras con recibo load.create_next | 1 | La segunda fue creada por el comando previsto |
| Cargas con readiness propio | 1 | Sólo la inicial |
| Carga certificada físicamente vacía y balance cero | 1 | Revisión de la carga inicial |
| Revisor con perfil activo y duty AUXILIAR vigente al momento de revisar | 1 | La certificación histórica cumple la condición temporal |
| Espejos en persist06_cloud_inventory.loads | 0 | Ninguna carga está reflejada en Cloud |
| Duties históricas / vigentes | 2 / 0 | AUXILIAR y CHOFER vencidas |
| Grants históricos / vigentes | 5 / 0 | Manuales e heredados, revocados o vencidos |
| Stock / demanda / reservas T2 | 0 / 0 / 0 | No hay operación de inventario iniciada |
| Gates Cloud RO / RW / evidence | OFF / OFF / OFF | Se mantienen cerrados |

No borrar ni recrear las dos cargas. Son registros previos de preparación y no acreditan movimientos comerciales, despacho ni operación real. No reactivar las duties o grants históricos: cualquier autorización de inicio deberá aprobarse y emitirse con vigencia nueva conforme a la matriz funcional.

El readiness physically_empty_certified corresponde a una carga específica antes de crear su sucesora; no acredita el inventario global del almacén ni debe usarse para inferir saldos.

## 3. Mapa de fuentes por módulo

### 3.1 Despacho — Pedido de Venta y demanda comercial

**Fuente confirmada:** SharePoint Lists alimentadas por Power Apps.

| Elemento | Fuente / identidad | Regla confirmada | Límite |
|---|---|---|---|
| Cabecera | TBR_CLIENTES; Graph item.id / TBR_CLIENTES.ID | externalId técnico | No usar Title como PK |
| Referencia funcional | TBR_CLIENTES.Title | displayLabel literal | Se relaciona con detalle; no reconstruir ni normalizar |
| Detalle | TBR_CLIENTES_DETALLE; Graph item.id | externalLineId técnico | No deduplicar por contenido |
| Relación header/detail | Title literal en ambas listas | Asociar sólo a una cabecera coincidente | Duplicados, blancos y huérfanos son incidencias; no reparar automáticamente |
| Elegibilidad comercial | TBR_CLIENTES.Estado_venta | Exactamente Confirmado es elegible por estado; Pre-venta no | No equivale a autorización logística de despacho o salida |
| Cantidad confirmada | cantidad, cantidadhembra, cantidadmacho | Son cantidades confirmadas según DataCards | Pesadas usa la cantidad confirmada |
| Cantidad de preventa | Cantidad_confirmada, Hembra_Confirmado, Macho_confirmado (nombres internos) | Son cantidades de preventa según DataCards | No usar como cantidad confirmada ni hacer fallback entre familias |

La nomenclatura visible/interna es contraintuitiva y debe conservarse literalmente. No inferir el significado por el nombre de columna. El mapper local 4A.7-A ya implementa la correspondencia; no acredita aún persistencia, SubmitForm/OnSuccess E2E ni sincronización productiva.

**No existe relación directa confirmada entre Pedido de Venta y Compras T1.** Los pedidos de venta son menores por cliente; Compras T1 representa abastecimiento/lotes/categorías más amplias. No crear una FK Pedido de Venta -> purchase_order T1 ni derivar demanda T2 de sus líneas.

La condición Confirmado sólo satisface el criterio de estado. No resuelve congelamiento comercial, cambios posteriores, pedido aprobado, autorización de carga, permiso de salida ni relación concreta con pesada/carga.

### 3.2 Compras y pesadas — abastecimiento, lote y recepción

Las tablas T1 public.purchase_orders y public.purchase_order_items son una fuente existente de abastecimiento T1, no el origen del Pedido de Venta. El contrato de apertura propone esas tablas o una fuente SharePoint oficialmente aprobada como referencia de compra/línea, pero la fuente definitiva de recepción T2 y su revisión comercial deben quedar ratificadas por Compras/funcional antes de materializar lotes.

Pendiente de cerrar:
- qué compra/línea y estado comercial son elegibles para recepción T2;
- cómo se vincula el lote físico con producto/variante y unidad;
- cómo se registra la pesada y su evidencia;
- cómo se concilian correcciones, recepción y cross-dock sin duplicar el movimiento físico;
- cómo se conserva el origen T1 sin convertir el Pedido de Venta en una compra T1.

No importar todas las compras históricas como lotes ni convertir sus cantidades solicitadas en stock físico.

### 3.3 Mi reparto T2 — ruta de entrega y paradas

Las tablas public.routes y public.route_lines son parte del flujo T1 de abastecimiento, incluyendo rutas programadas asociadas a compra, granja, unidad y conductor. No equivalen por sí mismas a rutas de reparto comercial T2.

El modelo conceptual R2 define unidad física T2 -> ruta -> sesiones de carga -> movimientos. La proyección P06/P07 de reparto ya espera un contexto route_run con paradas, líneas, conductor y grants específicos. La fuente de planificación comercial de esas rutas T2, sus paradas y destinatarios sigue pendiente de confirmación funcional; no copiar los 494 registros T1 programados como route_runs.

La asignación de producto disponible a una ruta T2 debe derivarse de operaciones T2 autorizadas y de la demanda comercial elegible; no inventar demanda a partir de route_lines T1.

## 4. Arquitectura de integración de Pedidos de Venta

Se conserva ADR 0008 en estado Propuesta:

- A (Browser -> Graph) descartada para producción: no poner tokens ni secretos Microsoft en el navegador, VITE_*, almacenamiento local o Git.
- B (Edge server-side -> Graph) sirve para spike read-only y diagnóstico; cada consulta mantiene Microsoft en el camino crítico.
- C (Graph server-side -> frontera raw -> mapper -> orders + issues -> Supabase -> Aveliza) es la arquitectura objetivo preferida, aún no aprobada para implementación.
- D (sync + refresh bajo demanda) diferida; no agregarla por defecto.

Un full scan de TBR_CLIENTES no es viable con la estrategia probada: la evidencia histórica llegó a 269 páginas y al menos 53,800 items antes de agotar el budget; la lectura de detalle no comenzó en esa ejecución. Graph delta / @odata.deltaLink es candidato para un spike read-only, no una capacidad ya implementada.

Antes de persistir la copia operacional se requiere:
1. validar Graph delta para ambas listas y su continuidad/reinicio seguro;
2. confirmar identidad técnica, permisos Microsoft mínimos de sólo lectura, ownership y rotación de credenciales;
3. definir SLA de frescura, watermark y política para pedidos nuevos aún no sincronizados;
4. definir cómo propagar modificaciones y eliminaciones directas sin dedupe/reparación silenciosa;
5. conservar raw, issues, origen y versión; correcciones en Aveliza no sobrescriben SharePoint;
6. validar la semántica de SubmitForm/OnSuccess y el guardado end-to-end en Power Apps.

No incluir secretos, tokens, IDs privados de sitio/lista ni datos de pedidos en Git.

## 5. Próxima secuencia

| Punto | Entrega | Estado |
|---|---|---|
| P07.3B.1 | Clasificación de las dos cargas, readiness y permisos históricos; preflight reproducible | COMPLETADO, read-only |
| P07.3B.2 | Spike read-only de Graph delta para TBR_CLIENTES y TBR_CLIENTES_DETALLE; contrato de frescura y reconciliación | SIGUIENTE |
| P07.3B.3 | Contrato funcional de fuente de compras/lotes/recepción T2 | PENDIENTE |
| P07.3B.4 | Contrato de generación de rutas/paradas de reparto T2, sin reutilizar rutas T1 | PENDIENTE |
| P07.3B.5 | Scope PRODUCTIVE separado de SYNTHETIC_QA, proyección y alta idempotente | PENDIENTE; depende de 3B.2–3B.4 |

P07.3B.2 es una lectura acotada, sin escrituras a SharePoint ni Supabase. Si el delta spike necesita credenciales, se usarán únicamente los secretos server-side existentes y autorizados; nunca se copiarán a Git, frontend o chat. Si falta el permiso de sólo lectura o el ownership, el spike queda bloqueado y se documenta el requisito, sin ampliar privilegios.

## 6. Guardias conservadas

- No DDL/DML remoto, nuevas migraciones, grants, duties, secretos, despliegue ni activación.
- No sembrar datos productivos a partir de fixtures, compras históricas o rutas T1.
- No habilitar un scope PRODUCTIVE reutilizando SYNTHETIC_QA ni cambiando CHECKs de forma masiva.
- No crear permisos operativos hasta contar con matriz aprobada.
- La activación general sin piloto sigue siendo objetivo, pero cada usuario debe recibir únicamente las operaciones que su función permita.

## Referencias

- docs/WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md
- docs/WAREHOUSE_T2_SALES_ORDER_ELIGIBILITY.md
- docs/adr/0008-warehouse-t2-sales-order-integration.md
- docs/WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md
- docs/persist07/PERSIST07_PRODUCTIVE_DATA_ONBOARDING.md
- docs/persist07/PERSIST07_T1_SOURCE_PREFLIGHT.sql
- docs/persist07/PERSIST07_LOAD_CLASSIFICATION_PREFLIGHT.sql

## 4.1 Inventario de Edge Functions SharePoint existentes — inspección read-only

Consulta de Supabase Edge Functions y lectura de código desplegado; no se modificaron funciones ni secretos.

| Función | Versión / gateway JWT | Alcance observado | Uso para P07.3B.2 |
|---|---|---|---|
| warehouse-t2-sharepoint-spike | v61 / verify_jwt=true | Auth Supabase + perfil administrator; OAuth client_credentials server-side; GET de items de las dos listas; diagnóstico acotado y mapper, sin persistencia | Base técnica existente, pero sigue usando paginación ordinaria; no implementa delta |
| warehouse-t2-sharepoint-metadata-qa | v56 / verify_jwt=true | Auth Supabase + perfil administrator; Graph GET de sitio, listas y columnas; metadata_only | Útil para confirmar esquema; no lee pedidos ni sincroniza |
| warehouse-t2-sharepoint-qa-read | v52 / verify_jwt=false | Código desplegado desde el directorio separado Aveliza-SAAS-v2-r7-integrated-qa; valida bearer con /auth/v1/user, perfil administrator activo y origen permitido; sólo GET de Graph en el handler inspeccionado | QA legado; no usar como ruta productiva ni asumir que el gateway valida JWT |

El endpoint QA legado con verify_jwt=false implementa autenticación propia en el handler; esto no equivale a verificación del JWT por el gateway. Se conserva como observación de seguridad y procedencia, sin afirmar acceso anónimo ni cambiarlo en este incremento. Antes de cualquier uso productivo debe revisarse su origen, el contrato de autenticación y la necesidad de mantenerlo. No se reutiliza para P07.3B.2.

Ninguna de las funciones inspeccionadas ejecuta una sincronización incremental Graph delta ni persiste deltaLink. No desplegar una modificación de la función activa como parte de este discovery.
