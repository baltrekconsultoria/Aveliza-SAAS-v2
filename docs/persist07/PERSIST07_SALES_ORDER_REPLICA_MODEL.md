# PERSIST-07.3B.3.1 — Modelo SQL de réplica operacional de Pedidos de Venta

**Fecha:** 26/11/2026  
**Rama:** \`feat/f2-t2-persistence-foundation-20261125\`  
**Estado:** <strong>PASS en PostgreSQL 17 desechable</strong>. Modelo probado; no es una migración aplicada ni una autorización de escritura en Supabase compartido.

## 1. Decisión y alcance

SharePoint Lists alimentadas por Power Apps continúan siendo la fuente comercial oficial. Supabase conserva la réplica operacional permanente que consulta Aveliza. Las modificaciones comerciales continúan en SharePoint; Aveliza no las escribe de vuelta.

El modelo no reutiliza Compras T1 como origen de Pedidos de Venta, ni convierte rutas T1 en rutas de reparto T2. Los movimientos de despacho, recepción/pesadas, reservas y reparto siguen siendo operaciones propias de Aveliza.

La implementación SQL de este incremento es una fixture desechable bajo \`docs/persist07/PERSIST07_SALES_ORDER_REPLICA_DISPOSABLE.sql\`. El workflow la instala únicamente en un servicio PostgreSQL 17 local de GitHub Actions. No se ejecutó en SQL Editor ni en el proyecto Supabase compartido.

## 2. Esquemas privados

- \`persist07_sales\`: tablas de origen, réplica actual, versiones, cursores, ejecuciones, incidencias, overrides y auditoría. No se expone en PostgREST.
- \`persist07_sales_api\`: funciones privadas de lectura, sincronización y validación de identidad. Tampoco se expone como esquema API.
- \`public\`: wrappers RPC INVOKER con permisos explícitos.

Los ámbitos son \`PRODUCTIVE\` y \`SYNTHETIC_QA\`. Las relaciones cabecera/línea, versiones, ejecuciones y overrides llevan claves foráneas compuestas con el ámbito para impedir referencias cruzadas. La RPC de lectura consulta exclusivamente \`PRODUCTIVE\`.

## 3. Tablas del modelo

| Tabla | Propósito | Acceso previsto |
|---|---|---|
| \`source_sync_runs\` | Ejecución por lista, modo, estado, páginas, contadores y error saneado | Worker privado |
| \`source_cursors\` | Cursor Graph opaco, estado y versión por ámbito/lista | Worker privado; nunca navegador |
| \`replication_state\` | Baseline de cabeceras/detalles y última sincronización | Lectura RPC |
| \`sales_order_headers\` | Snapshot actual de cabecera, ID externo, Title, cliente, estado comercial y payload raw | Lectura RPC filtrada |
| \`sales_order_header_versions\` | Historial inmutable de revisiones originales de cabecera, incluidas tombstones | Worker privado |
| \`sales_order_lines\` | Snapshot actual de detalle, cantidades, unidad y asociación a cabecera | Lectura RPC filtrada |
| \`sales_order_line_versions\` | Historial inmutable de revisiones originales de detalle | Worker privado |
| \`sales_order_sync_issues\` | Incidencias de adaptador/mapping, severidad, estado y recurrencia | Worker y resumen RPC |
| \`sync_page_receipts\` | Recibos idempotentes de página, hash de payload y versión de cursor antes/después | Worker privado |
| \`sales_order_overrides\` | Corrección local separada del origen, con valor original, corregido, motivo y actor | Lectura RPC; escritura todavía no habilitada |
| \`sales_order_override_events\` | Auditoría append-only de creación y revocación de overrides | Lectura RPC filtrada; inserción por trigger |

Las cantidades se almacenan como \`numeric\` nullable: cero y \`NULL\` conservan significados diferentes. El modelo conserva \`sales_status\` como dato comercial de origen; no transforma \`Confirmado\` en permiso de despacho ni en autorización de carga.

## 4. Identidad y asociación

- Cabecera: \`TBR_CLIENTES\` + Graph item ID como \`external_id\`.
- Detalle: \`TBR_CLIENTES_DETALLE\` + Graph item ID como \`external_id\`.
- \`Title\` se conserva como referencia funcional literal y opaca.
- La asociación detalle/cabecera se hace sólo si existe exactamente una cabecera no eliminada con el mismo Title.
- Si hay cero coincidencias, la línea queda \`ORPHAN\`; con más de una, \`AMBIGUOUS\`; si el cliente difiere, \`CUSTOMER_MISMATCH\`.
- La discrepancia de cliente no se repara ni se descarta: queda vinculada a la cabecera única, marcada como incidencia bloqueante.
- No se deduplica por Title, cliente, producto o cantidad.

Los estados de enlace y las incidencias son diagnósticos. No crean stock, reserva, carga, permiso ni ruta.

## 5. Versiones y eliminaciones

La tabla actual guarda la última proyección y el payload raw más reciente válido. Cada cambio añade una fila a la tabla de versiones, con revisión de origen, tipo de cambio, payload original, SHA-256, fecha observada y ejecución.

La unicidad por entidad/revisión hace que repetir la misma revisión y payload no duplique el historial. Si llega la misma revisión con otro payload, se rechaza como conflicto y se revierte la transacción.

Un tombstone:
1. añade una versión de tipo \`deleted\`;
2. marca \`source_deleted_at\` en la fila actual;
3. conserva el último payload completo no eliminado;
4. no borra versiones, incidencias, overrides ni movimientos operativos.

La política de retención y purga del raw/historial aún requiere aprobación de seguridad y negocio.

## 6. Sincronización, cursores e idempotencia

Cada lista mantiene su propio cursor:

- \`TBR_CLIENTES\`
- \`TBR_CLIENTES_DETALLE\`

El cursor tiene \`cursor_version\`, estado \`INITIAL / NEXT_PAGE / DELTA\`, URL opaca y última ejecución. No hay un cursor compartido para ambas listas.

### RPC server-side

| RPC | Uso | Quién puede ejecutarla |
|---|---|---|
| \`public.p07_sales_sync_start(run_id, scope, source_list, run_kind)\` | Inicia o recupera una ejecución y devuelve el cursor al worker | \`service_role\` desde backend |
| \`public.p07_sales_apply_page(run_id, request_key, expected_cursor_version, next_cursor, items, issues, final_page)\` | Persiste página, versiones, incidencias, cursor y recibo en una transacción | \`service_role\` desde backend |
| \`public.p07_sales_sync_fail(run_id, error_code)\` | Cierra una ejecución fallida sin avanzar cursor | \`service_role\` desde backend |
| \`public.p07_sales_orders_read(search, limit, offset)\` | Consulta pedidos normalizados y estado de sincronización | \`authenticated\` con perfil elegible |

La escritura del worker sigue esta secuencia dentro de una sola transacción:

1. Comprueba el recibo por \`request_key\`. Si ya existe con el mismo hash, devuelve el resultado previo como replay.
2. Si la clave existe con otro hash, rechaza el replay conflictivo.
3. Bloquea la ejecución y el cursor de esa lista con \`FOR UPDATE\`.
4. Compara \`expected_cursor_version\`; si no coincide, rechaza la página obsoleta.
5. Valida registros, upsertea la proyección actual y añade versiones.
6. Persiste incidencias y reconcilia asociaciones Title.
7. Avanza el cursor y su versión, actualiza contadores/estado y registra el recibo.
8. Marca baseline completado cuando termina la lista.

Si falla un registro, una revisión, una FK, la persistencia o la actualización del cursor, PostgreSQL revierte toda la página. El cursor no avanza y se puede reintentar desde el estado anterior. El recibo cubre la pérdida de ACK después del commit.

La lectura inicial sólo declara \`baseline_ready=true\` cuando ambas listas han completado su baseline. Un baseline parcial no publica una lista de pedidos como completa.

## 7. Incidencias

Se conservan códigos de adaptador y mapping: Title duplicado/blanco, cliente en blanco o distinto, detalle huérfano, ID Graph ausente o de tipo incorrecto, campo Graph inválido y revisión faltante/inválida.

Cada incidencia mantiene fingerprint, severidad \`BLOCKING / REVIEW\`, estado \`OPEN / RESOLVED\`, primera/última observación y contador de ocurrencias. La resolución funcional y el procedimiento de cierre manual de incidencias quedan para el siguiente incremento; el modelo no elimina automáticamente incidencias históricas.

## 8. Overrides y auditoría

La tabla de overrides permite asociar una corrección a una cabecera o línea, nunca a ambas, y exige motivo y actor de perfil. El trigger escribe eventos \`CREATED\` y \`REVOKED\`. Una corrección no puede mutar sus valores originales ni corregidos; sólo se permite revocación de una vía. La tabla de eventos es append-only.

**No se instaló RPC de escritura de overrides.** Falta aprobar quién puede corregir, qué campos son corregibles, motivo obligatorio, vigencia y efecto de la corrección sobre cada operación. No se habilita edición genérica desde el navegador.

## 9. RLS y lectura desde Aveliza

- Las 11 tablas tienen RLS habilitado y \`FORCE ROW LEVEL SECURITY\`.
- Los roles internos \`aveliza_p07_sales_reader\` y \`aveliza_p07_sales_writer\` son \`NOLOGIN\`, \`NOBYPASSRLS\` y reciben privilegios mínimos.
- El writer sólo se invoca mediante RPC server-side; no hay grants directos de tablas a \`anon\`, \`authenticated\` ni \`service_role\`.
- El reader consulta sólo \`PRODUCTIVE\`, valida sesión Supabase Auth vigente y perfil activo.
- La política inicial permite lectura a \`administrator\` y \`buyer\`; deniega \`driver\`, \`qa_viewer\`, \`t1_programmer\`, perfiles inactivos y anónimos. Es una restricción conservadora de este modelo, pendiente de ratificación de la matriz funcional final.
- La RPC pública es SECURITY INVOKER y llama a una función privada de lectura SECURITY DEFINER cuyo propietario es el rol reader sin BYPASSRLS.
- La respuesta devuelve campos normalizados, estado de baseline, frescura, incidencias y overrides activos; nunca incluye \`raw_payload\`, historial completo ni cursores.
- Los cursores Graph se devuelven sólo al RPC de worker con permiso \`service_role\`; nunca a Aveliza en navegador.

La política de lectura de pedidos es independiente de la activación de Despacho, Recepción/Pesadas o Reparto. No abre los gates P06 ni concede permisos operativos T2.

## 10. Evidencia CI

<badge color="success">PASS</badge> Workflow: [PERSIST-07.3B.3.1 SQL model](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45871680352)

El job ejecutó PostgreSQL 17 desechable y terminó con \`PERSIST07_SALES_ORDER_REPLICA_SQL_PASS\`. Verificó:

- 11 tablas y relaciones con integridad de ámbito.
- Cursores independientes y barrera de baseline.
- Historial de cabeceras/detalles.
- Replay idempotente, conflicto de hash y cursor obsoleto.
- Rollback de una página inválida sin avance de cursor.
- Tombstone conservando snapshot anterior e historial.
- Lectura RPC de administrator/buyer y denegación a otros perfiles.
- Ausencia de acceso directo a tablas y de raw payload en respuesta.
- Auditoría append-only y revocación de overrides.

En el mismo SHA también pasaron PERSIST-01..05, PERSIST-06 y Graph Delta offline:
- [PERSIST-01..05](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45871680471)
- [PERSIST-06](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45871680382)
- [Graph Delta offline](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45871680402)

**No hubo conexión a Microsoft Graph, Supabase alojado, migración, DDL/DML remoto, cambio de grants, secreto, deploy ni activación.**

## 11. Pendientes antes de migración formal

1. Ratificar funcionalmente la matriz de lectura y las reglas de campos/overrides.
2. Aprobar retención de payload raw, versiones, tombstones e incidencias.
3. Acordar el SLA de frescura y la conducta ante pedidos nuevos, retrasos, 429/410 y eliminación de origen.
4. Recibir el SHA/contrato de Graph certificado por el otro programador y acreditar identidad/grant propios del runtime de Aveliza.
5. Implementar el worker server-side y mapear su DTO exacto al contrato JSON de \`p07_sales_apply_page\`.
6. Revisar el SQL contra el catálogo alojado actual y crear una migración formal con \`supabase migration new\`; no copiar este fixture a \`supabase/migrations\` ni aplicarlo a Cloud.
7. Repetir pruebas con PostgREST/Auth real y verificar sesión, grants, RLS, rollback, concurrencia y restauración antes del GO integral.

La migración formal, el worker y la conexión real son entregas posteriores. El PASS de esta etapa certifica el modelo y su comportamiento en PostgreSQL desechable, no la réplica productiva.
