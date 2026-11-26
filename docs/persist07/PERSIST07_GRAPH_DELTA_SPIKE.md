# PERSIST-07.3B.2 — SharePoint Graph Delta spike

Fecha: 26/11/2026  
Rama: `feat/f2-t2-persistence-foundation-20261125`  
Estado: **PASS offline en GitHub Actions; ejecución Graph conectada BLOQUEADA por precondiciones externas**.

## Objetivo

Evaluar la lectura incremental de las listas `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE` mediante Microsoft Graph listItem delta, sin escribir en SharePoint ni Supabase, sin persistir cursores y sin modificar las Edge Functions desplegadas.

## Base técnica

Microsoft Graph documenta el endpoint:

`GET /sites/{site-id}/lists/{list-id}/items/delta`

- La primera enumeración devuelve páginas del estado de la lista.
- Se debe seguir cada `@odata.nextLink` sin reconstruirlo hasta recibir `@odata.deltaLink`.
- En consultas posteriores se usa el `deltaLink` anterior como cursor de inicio.
- El feed representa el estado más reciente por elemento, no necesariamente cada transición intermedia. Un mismo ID puede aparecer más de una vez; se conserva la última ocurrencia.
- Las eliminaciones llegan mediante la faceta `deleted`; el lector también reconoce `@removed` para mantener compatibilidad con la forma de tombstone.
- Un `410 Gone` indica que el cursor ya no puede utilizarse y requiere una decisión explícita de resincronización.

Referencia oficial: https://learn.microsoft.com/en-us/graph/api/listitem-delta?view=graph-rest-1.0

## Implementación aislada

- Módulo: `supabase/functions/_shared/warehouseT2SharePointDelta.ts`.
- Pruebas offline: `scripts/qa/persist07SharePointGraphDelta.qa.ts`.
- Workflow: `.github/workflows/persist07-sharepoint-delta.yml`.
- No se cambia `warehouse-t2-sharepoint-spike` v61, `warehouse-t2-sharepoint-metadata-qa` v56 ni `warehouse-t2-sharepoint-qa-read` v52.
- Las credenciales se reciben por parámetro en el lector y nunca se escriben en logs ni se incluyen en resultados.
- El módulo devuelve el cursor opaco al llamador; no usa localStorage, sessionStorage, Supabase, archivos ni tablas para conservarlo.
- Las solicitudes Graph del lector son GET; el módulo no contiene operaciones de escritura.

## Contrato de datos

Cada lista mantiene su propio cursor. No se permite reutilizar el cursor de cabeceras para detalles ni viceversa.

- `initialEnumeration=true`: los elementos recibidos se clasifican como `snapshot`; no se presentan como altas nuevas.
- Lectura incremental: IDs presentes en el conjunto conocido se clasifican como `modified`; IDs desconocidos como `added`; facetas de eliminación como `deleted`.
- La identidad es el `listItem.id` de Graph, no `Title`, nombre del cliente ni contenido de la fila.
- Duplicados de un mismo ID en un feed se cuentan y se resuelven por última ocurrencia, según el contrato de Graph. IDs distintos con el mismo Title permanecen separados.
- El módulo no decide elegibilidad comercial ni corrige relaciones entre cabecera y detalle. Se conserva el mapper existente y sus incidencias para una fase posterior.

## Recuperación y límites

- `@odata.nextLink` y `@odata.deltaLink` se validan para HTTPS, origen `graph.microsoft.com` y el mismo endpoint exacto de la lista.
- Los cursores se siguen byte por byte; no se decodifican, editan, reconstruyen ni registran.
- HTTP 429 respeta `Retry-After`; si falta, aplica backoff exponencial acotado. Reintentos y espera quedan dentro del presupuesto temporal.
- HTTP 410 se devuelve como `cursor_expired` con un indicador booleano de si Graph entregó `Location`. El lector **no** reinicia automáticamente ni sustituye el estado local.
- Los errores 401/403, timeout, respuesta inválida, cursor inseguro y límite de páginas se distinguen.
- Métricas: requests, páginas, elementos recibidos, IDs únicos, duplicados, snapshot/altas/modificaciones/eliminaciones, respuestas 429, reintentos, espera acumulada, latencia y códigos HTTP.

## Alcance de las pruebas automatizadas

El workflow usa transporte simulado; no contiene secretos Microsoft ni URL del tenant y no hace solicitudes Graph reales.

| Caso | Evidencia esperada |
|---|---|
| Ambas listas | URL delta independiente y proyección de campos |
| Paginación | Continuación exacta de `nextLink` y captura de `deltaLink` final |
| Snapshot inicial | No confundir enumeración inicial con altas |
| Cambios incrementales | Altas, modificaciones y eliminaciones por ID |
| Duplicados | Última ocurrencia por ID; IDs distintos no se fusionan por Title |
| 429 | Respeto de `Retry-After`, backoff acotado y métricas |
| 410 | Parada segura y resincronización explícita |
| Seguridad | Rechazo de origen/ruta no Graph, redirect manual y GET únicamente |
| Continuidad | Rechazo de cursores repetidos o malformados |
| Límites | Presupuesto, timeout y máximo de páginas |

## Límite importante: baseline frente a incremental

Delta no evita la primera enumeración: la inicial debe recorrer el estado de la lista para establecer la base. El beneficio de volumen se obtiene en las lecturas posteriores desde el `deltaLink`. Por tanto, el primer barrido de `TBR_CLIENTES` todavía puede ser voluminoso; la evidencia histórica de full scan no debe compararse como si fuera una segunda consulta incremental.

La frecuencia objetivo de actualización, el SLA de frescura y el tratamiento de pedidos que cambien varias veces entre lecturas requieren decisión funcional. Graph entrega el estado más reciente por ID y no garantiza una notificación individual de cada transición.

## Bloqueos para la prueba conectada

No se ha ejecutado todavía una lectura real de Graph con la identidad app-only de Aveliza. Antes de hacerlo se debe acreditar:

1. Identidad efectiva del runtime Microsoft (tenant/app) y correspondencia con los secretos server-side existentes, sin revelarlos.
2. Grant efectivo mínimo de solo lectura para el endpoint Delta. La documentación de listItem delta identifica `Sites.Read.All` como permiso de aplicación menos privilegiado; TI/M365 debe verificar el grant real y el perímetro de QA autorizado, sin ampliar permisos automáticamente.
3. Ownership y destino exacto de QA-H01, con las dos listas autorizadas.
4. Aprobación vigente para ejecutar GET app-only desde el runtime autorizado. La autorización delegada previa no se debe interpretar como prueba de que la identidad app-only ya está acreditada.
5. Ventana y presupuesto para la enumeración inicial, especialmente por el volumen histórico.

El handoff SharePoint mantiene `remote_scope_verification_pending`, el grant efectivo y la identidad del runtime pendientes, y SP-12 en NO-GO. Si estas condiciones siguen abiertas, el resultado de 07.3B.2 será **PASS offline / BLOCKED connected**, no certificación completa de Graph en el tenant.

## Restricciones conservadas

- Sin POST/PATCH/PUT/DELETE a SharePoint.
- Sin DDL/DML, persistencia de pedidos ni persistencia de `deltaLink` en Supabase.
- Sin cambios de secretos, grants, duties o permisos.
- Sin despliegue ni sustitución de Edge Functions.
- Sin cambios en `development`, Netlify, frontend productivo ni activación.

## Siguiente paso después de la prueba conectada

Si ambas listas completan baseline y una segunda consulta incremental con cambios de prueba autorizados, registrar tiempos, páginas, elementos, 429 y comportamiento de cursor. Sólo entonces cerrar 07.3B.2 y pasar al contrato de persistencia normalizada, incidencias y trazabilidad. La persistencia de cursores y pedidos corresponde a una fase posterior y requiere su propio diseño transaccional.


## Resultado CI offline — 26/11/2026

- SHA validado: \`ed6cfaa286e3dfcb57abb29344c49cea8151e618\`.
- Workflow: [PERSIST-07.3B.2 SharePoint Graph Delta offline QA](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45861729559) — **SUCCESS**.
- Pasos confirmados: instalación locked dependencies, contrato offline, Deno check del módulo compartido, type-check aislado y guardia de ausencia de cambios remotos.
- Marcador de prueba: \`PERSIST07_SHAREPOINT_GRAPH_DELTA_OFFLINE_PASS\`.
- Las primeras ejecuciones detectaron y corrigieron dos defectos del propio arnés CI: ruta relativa del import de pruebas y escape del guard de variables de entorno. No se omitieron escenarios ni se relajó el contrato.

**Interpretación:** el módulo y su contrato offline quedan validados. Esto no acredita conectividad real a Microsoft Graph, permiso efectivo, identidad app-only ni rendimiento de las dos listas. El estado global del hito es **PASS offline / BLOCKED connected**; no cerrar 07.3B.2 como certificación completa hasta ejecutar la prueba QA-H01 autorizada.

