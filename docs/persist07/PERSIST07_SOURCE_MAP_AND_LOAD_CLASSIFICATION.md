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

Las tablas T1 public.purchase_orders y public.purchase_order_items son una fuente existente de abastecimiento T1, no el origen del Pedido de Venta. La fuente definitiva de recepción T2 y su revisión comercial deben quedar ratificadas por Compras/funcional antes de materializar lotes.

Pendiente de cerrar:
- qué compra/línea y estado comercial son elegibles para recepción T2;
- cómo se vincula el lote físico con producto/variante y unidad;
- cómo se registra la pesada y su evidencia;
- cómo se concilian correcciones, recepción y cross-dock sin duplicar el movimiento físico;
- cómo se conserva el origen T1 sin convertir el Pedido de Venta en una compra T1.

No importar todas las compras históricas como lotes ni convertir sus cantidades solicitadas en stock físico.

### 3.3 Mi reparto T2 — ruta de entrega y paradas

Las tablas public.routes y public.route_lines son parte del flujo T1 de abastecimiento. No equivalen por sí mismas a rutas de reparto comercial T2.

El modelo conceptual R2 define unidad física T2 -> ruta -> sesiones de carga -> movimientos. La fuente de planificación comercial de esas rutas T2, sus paradas y destinatarios sigue pendiente de confirmación funcional; no copiar rutas T1 programadas como route_runs.

La asignación de producto disponible a una ruta T2 debe derivarse de operaciones T2 autorizadas y de la demanda comercial elegible; no inventar demanda a partir de route_lines T1.

## 4. Arquitectura de integración de Pedidos de Venta

ADR 0008 queda aceptado como decisión de fuente y réplica operacional:

- SharePoint/Power Apps es la fuente comercial oficial.
- Supabase conserva la copia operacional permanente consultada por Aveliza.
- Graph se consume exclusivamente server-side; no se exponen tokens ni cursores al navegador.
- El mapper conserva la frontera raw -> orders + issues.
- Las correcciones de Aveliza son overrides auditados, no escrituras de vuelta a SharePoint.
- Compras T1 y rutas T1 no se confunden con pedidos de venta ni reparto T2.

El baseline Graph debe completarse para ambas listas antes de declarar la primera réplica completa. Las consultas incrementales posteriores siguen los cursores opacos por lista.

## 5. Próxima secuencia

| Punto | Entrega | Estado |
|---|---|---|
| P07.3B.1 | Clasificación de las dos cargas, readiness y permisos históricos; preflight reproducible | COMPLETADO, read-only |
| P07.3B.2 | Módulo Graph Delta y CI offline | PASS offline; Graph conectado/certificación final bajo coordinación con el otro programador |
| P07.3B.3 | Contrato de réplica de pedidos, raw, proyección, incidencias y tombstones | Implementado en código puro; CI pendiente |
| P07.3B.4 | Contrato funcional de compras/lotes/recepción y rutas/paradas T2 | PENDIENTE, sólo dependencias necesarias para el GO |
| P07.3B.5 | Scope PRODUCTIVE separado de SYNTHETIC_QA, persistencia idempotente y lectura autorizada | PENDIENTE |

## 6. Guardias conservadas

- No DDL/DML remoto, migraciones, grants, duties, secretos, despliegue ni activación por este contrato.
- No sembrar datos productivos a partir de fixtures, compras históricas o rutas T1.
- No habilitar PRODUCTIVE reutilizando SYNTHETIC_QA ni cambiar CHECKs de forma masiva.
- No crear permisos operativos hasta contar con matriz aprobada.
- La activación general sin piloto sigue siendo objetivo, pero cada usuario recibe únicamente operaciones autorizadas.

## 7. Inventario de Edge Functions SharePoint existente

Consulta anterior de Supabase Edge Functions: warehouse-t2-sharepoint-spike v61, warehouse-t2-sharepoint-metadata-qa v56 y warehouse-t2-sharepoint-qa-read v52. Ninguna se modificó en el presente incremento. La aplicación independiente del otro programador no se considera automáticamente el runtime de estas funciones.
