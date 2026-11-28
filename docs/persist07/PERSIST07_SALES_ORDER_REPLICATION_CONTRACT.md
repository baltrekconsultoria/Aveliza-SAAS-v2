# PERSIST-07.3B.3 — Contrato de réplica operacional de pedidos SharePoint

Fecha: 26/11/2026  
Rama: `feat/f2-t2-persistence-foundation-20261125`  
Estado: proyección pura y modelo SQL PASS en PostgreSQL 17 desechable; sin migración ni escritura alojada.

## Contexto operativo comunicado por Data — 28/11/2026

La sincronización de pedidos de venta tiene frecuencia objetivo de **5 minutos**. Una antigüedad superior a **15 minutos** debe bloquear nuevas operaciones dependientes de esos pedidos. La secuencia prevista es certificación inicial QA y, posteriormente, lectura productiva sujeta a su autorización. La conservación del historial original sigue pendiente de aprobación específica. Estas decisiones no autorizan instalación, acceso productivo ni activación del worker. El umbral de la réplica de ventas no se incorpora automáticamente a NET-09-RO, que consulta rutas y compras T1.

## Decisión arquitectónica confirmada

- SharePoint Lists alimentadas por Power Apps siguen siendo la fuente oficial de los pedidos de venta y de sus modificaciones comerciales.
- Supabase conservará una copia operacional permanente para que Aveliza consulte los pedidos sincronizados sin depender de Graph en cada interacción.
- Aveliza no escribirá cambios comerciales de vuelta a SharePoint. Las correcciones operativas futuras se conservarán como overrides/auditoría separados del snapshot original.
- Los movimientos de despacho, recepción/pesadas, asignaciones, reservas y reparto son datos operativos propios de Aveliza; no son réplicas de pedidos SharePoint.
- Compras T1 sigue siendo abastecimiento y contexto de recepción, no la fuente del Pedido de Venta. No se crea FK Pedido de Venta -> purchase_order T1.
- Las rutas T1 no se convierten automáticamente en rutas de reparto T2.

## Contrato de origen

| Concepto | Identidad / campo | Regla |
|---|---|---|
| Cabecera | Lista `TBR_CLIENTES`, Graph `item.id` / ID de SharePoint | Clave externa estable de la cabecera |
| Referencia funcional | `TBR_CLIENTES.Title` | Valor literal opaco; no es PK ni se reconstruye |
| Detalle | Lista `TBR_CLIENTES_DETALLE`, Graph `item.id` | Clave externa estable de la línea |
| Relación cabecera/detalle | `Title` literal en ambas listas | Sólo asociar si coincide con exactamente una cabecera |
| Estado comercial | `Estado_venta` | Conservar valor original; Confirmado no equivale a permiso de despacho |
| Cantidades | `cantidad`, `cantidadhembra`, `cantidadmacho` y familia de preventa según el mapping validado | Mantener campos separados; no inferir ni hacer fallback |

Los IDs externos son la identidad de reconciliación. El mismo item ID puede recibir una nueva revisión al editarse. No deduplicar por Title, cliente, producto ni cantidad.

## Contrato de réplica

La proyección pura en `src/features/warehouseT2/warehouseT2SalesOrderReplication.ts` produce un lote que conserva:

- Sistema y lista de origen.
- ID externo de cabecera/línea.
- Tipo de cambio recibido (snapshot, added, modified).
- Revisión de origen (eTag/cTag) y timestamp de modificación cuando Graph los proporciona.
- Timestamp de observación del proceso.
- Payload Graph original completo, sin reparar ni normalizar.
- Pedido normalizado mediante el mapper existente.
- Incidencias del adaptador y del mapper, con referencia a la lista e IDs externos y severidad.
- Tombstones como registros de eliminación con lista e ID externo, nunca como borrado físico del histórico.

La proyección no contiene ni persiste `nextLink`/`deltaLink`. Los cursores son opacos y cada lista mantiene el suyo. El worker futuro debe guardar la página, sus snapshots, issues y el cursor siguiente en una sola transacción. Si la transacción falla, el cursor no avanza. Así se evita perder cambios entre lectura y persistencia.

## Modelo lógico que debe materializar el siguiente incremento

El siguiente diseño de migración deberá separar al menos:

1. **source_sync_runs**: ejecución, lista, inicio/fin, resultado, páginas, contadores, latencia, 429/reintentos y error saneado.
2. **source_cursors**: un cursor opaco por tenant/sitio/lista, con versión y referencia a la ejecución que lo avanzó; acceso server-side exclusivo.
3. **sales_order_source_headers**: identidad externa, revisión, payload original, estado de origen, fechas y estado de eliminación.
4. **sales_order_source_lines**: identidad externa de línea, cabecera asociada cuando la relación es inequívoca, revisión y payload original.
5. **sales_orders / sales_order_lines**: proyección operacional consultable por Aveliza, versionada por revisión de origen.
6. **sales_order_sync_issues**: incidencias reproducibles y trazables; no se resuelven silenciosamente.
7. **sales_order_overrides**: correcciones autorizadas en Aveliza, separadas del valor original y con actor, fecha, motivo y valores anteriores/nuevos.

El diseño y sus nombres SQL quedaron materializados en la fixture desechable [PERSIST07_SALES_ORDER_REPLICA_DISPOSABLE.sql](PERSIST07_SALES_ORDER_REPLICA_DISPOSABLE.sql) y documentados en [PERSIST07_SALES_ORDER_REPLICA_MODEL.md](PERSIST07_SALES_ORDER_REPLICA_MODEL.md). La fixture no es migración. Antes de migrar hay que aprobar retención de raw, unicidad, tombstones, auditoría, permisos y matriz funcional.

## Reglas de sincronización e idempotencia

- Clave natural de cabecera: `(source_system, source_list, external_id)`.
- Clave natural de línea: `(source_system, source_list, external_id)`; relación a cabecera por FK interna sólo cuando `Title` coincide con una cabecera única.
- Una revisión repetida con el mismo item ID y la misma revisión no debe duplicar filas ni issues.
- Una revisión nueva actualiza el snapshot de origen y su proyección; no crea una nueva orden por cada modificación.
- Conservar revisiones/auditoría suficientes para reconstruir el estado anterior; la política de retención exacta queda pendiente.
- Un tombstone marca el registro como eliminado en origen y excluye el pedido de nuevas selecciones activas. No borra snapshots, incidencias, overrides ni movimientos operativos ya comprometidos.
- Si una cabecera se elimina, las líneas no se borran físicamente; se marca el estado de origen y se reconcilia la proyección según la regla de dominio que se apruebe.
- Los errores de mapping no descartan silenciosamente un lote completo ni publican parcialmente una vista incoherente. Se conserva raw e issue y se aplica la política de bloqueo por incidencia.
- Un lote no publicable no se convierte en dato operativo elegible. Un estado comercial de SharePoint no otorga permisos T2 ni crea stock, reservas, cargas o rutas.

## Consistencia de publicación

La primera enumeración Delta es un baseline, no una colección de altas nuevas. Las dos listas deben completar su baseline antes de publicar una vista inicial completa.

Para lecturas incrementales posteriores, el worker debe:

1. Leer una página desde el cursor de cada lista.
2. Convertir la página a snapshots e incidencias.
3. Guardar raw, proyección, tombstones y issues de manera idempotente.
4. Avanzar el cursor de esa lista en la misma transacción.
5. Publicar una revisión coherente de cabeceras/detalles para la lectura de Aveliza.

Si falla cualquier paso, se revierte esa transacción y se reintenta desde el cursor anterior. No se mezclan cabeceras de una revisión nueva con detalles de una revisión vieja sin registrar el estado de sincronización. El contrato no promete una transacción distribuida entre ambas listas; la publicación debe exponer estado/frescura y detectar referencias huérfanas temporalmente mientras una lista va por delante.

## Eliminaciones y correcciones

- SharePoint es la fuente de verdad comercial. Un override de Aveliza no altera el payload raw ni el cursor de origen.
- Los overrides deben registrar actor Supabase Auth, motivo, fecha, campo, valor original, valor corregido y vigencia.
- La pantalla debe distinguir valor de origen, corrección local y valor operativo efectivo.
- La eliminación directa en SharePoint se registra como tombstone. Los movimientos de Aveliza no se borran ni se revierten automáticamente.
- El proceso de reconciliación deberá identificar operaciones que referencian pedidos eliminados y pedir revisión funcional, sin deshacer movimientos comprometidos.

## Frescura y disponibilidad

El SLA exacto sigue pendiente de Data/funcional. Hasta su aprobación, no se puede afirmar "casi inmediato" ni mostrar un pedido nuevo como inexistente por no estar sincronizado.

La lectura operacional debe mostrar el estado de última sincronización y su antigüedad. Si Microsoft/Graph falla o devuelve 429/410, Supabase puede servir la última copia válida sólo si la regla funcional de frescura lo permite; si el pedido es demasiado antiguo o falta, la operación debe bloquearse o solicitar una contingencia explícita, no hacer fallback silencioso a Graph desde el navegador.

## Seguridad y límites

- Microsoft Graph se consume sólo server-side con credenciales app-only de solo lectura.
- Los tokens Microsoft y cursores delta no se envían al frontend, no se registran en logs y no se guardan en el repositorio.
- El worker utiliza una identidad técnica restringida; el frontend usa Supabase Auth y RPC/lecturas con RLS y permisos por módulo/carga/lote/ruta.
- No usar `service_role` ni una clave secreta en el navegador. No conceder acceso directo a las tablas raw/cursor a `anon` o `authenticated`.
- Toda tabla expuesta requiere RLS y grants mínimos. El diseño final debe conservar separación de `SYNTHETIC_QA` y `PRODUCTIVE`.
- El proceso no cambia compras T1, rutas T1, permisos, duties, gates ni datos operativos.

## Evidencia de implementación en este corte

- `warehouseT2SalesOrderReplication.ts`: proyección pura desde Graph Delta, sin I/O ni persistencia.
- `persist07SalesOrderReplication.qa.ts`: baseline, modificación, tombstones, identidad externa, revisión faltante, huérfanos y mismatch.
- [PERSIST07_SALES_ORDER_REPLICA_DISPOSABLE.sql](PERSIST07_SALES_ORDER_REPLICA_DISPOSABLE.sql): modelo de 11 tablas, RLS/FORCE RLS, roles mínimos, RPC de worker y lectura, cursores, recibos idempotentes, versiones, tombstones, overrides y auditoría.
- [PERSIST07_SALES_ORDER_REPLICA_MODEL.md](PERSIST07_SALES_ORDER_REPLICA_MODEL.md): diccionario, transacciones, permisos y pendientes.
- [GitHub Actions 45871680352](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45871680352): `PERSIST07_SALES_ORDER_REPLICA_SQL_PASS` en PostgreSQL 17 desechable.
- PERSIST-01..05, PERSIST-06 y Graph Delta offline también PASS en el mismo SHA.
- No se creó migración formal, no se ejecutó DDL/DML alojado, no se desplegó función, no se modificaron secretos ni gates y no se cambió Netlify.

## Criterios de cierre de 3B.3

- [x] CI offline PASS de la proyección Graph Delta.
- [x] Modelo SQL y transacciones idempotentes probados en PostgreSQL desechable.
- [ ] Revisión funcional de la semántica de cantidades y elegibilidad.
- [ ] Retención de raw/revisiones y tratamiento de eliminación aprobados.
- [ ] Matriz final de lectura, correcciones y permisos aprobada.
- [ ] Migración formal aditiva revisada y creada con Supabase CLI.
- [ ] Worker Graph server-side conectado y certificado para el runtime de Aveliza.
- [ ] Auth/PostgREST alojado y RLS/RPC validados con sesión real.
- [x] No se habilitó sincronización conectada productiva ni escritura operativa en este incremento.
