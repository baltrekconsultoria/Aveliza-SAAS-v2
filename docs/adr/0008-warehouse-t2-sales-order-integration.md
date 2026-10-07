# 0008 — Integración de Pedidos de Venta de SharePoint para Warehouse T2

**Estado:** Propuesta — no autoriza una integración productiva. Requiere el spike read-only y las definiciones operativas indicadas en este ADR.

## Context

El Pedido de Venta operativo que inicia Pesadas no es un Pedido T1 ni debe obtenerse desde Power BI. Power Apps lo persiste en SharePoint Lists: `TBR_CLIENTES` es la cabecera y `TBR_CLIENTES_DETALLE` es el detalle. La relación funcional vigente usa `Title`/Título.

El Incremento 3B, cerrado en `9379c27`, ya separó el dominio de su transporte: `TBR_CLIENTES.ID` es el `externalId` técnico de cabecera; `Title` es un valor externo opaco (`displayLabel`), no una clave de Aveliza ni un valor que se pueda reconstruir. `mapWarehouseT2SalesOrders()` recibe cabeceras y detalles raw, devuelve pedidos normalizados e incidencias, y solo relaciona detalle con exactamente una cabecera de igual `Title`.

Data confirma que al editar un pedido o detalle se modifica la misma fila, no se crea una fila de reemplazo; `Title` permanece estable aunque cambien producto o cantidades. La fuente tiene una transición comercial PRE-VENTA -> CONFIRMADO. El export 2026 de `ListSchema` confirma los nombres visibles/internos actuales: en `TBR_CLIENTES_DETALLE`, `cantidad` -> `cantidad`, `Cantidad_preventa` -> `Cantidad_confirmada`, `Hembra_preventa` -> `Hembra_Confirmado` y `Macho_preventa` -> `Macho_confirmado`; en `TBR_CLIENTES`, `Estado_venta` -> `Estado_venta`. Los valores observados de `Estado_venta` son `Pre-venta` y `Confirmado`. Funcional confirma que Pesadas usa la **cantidad confirmada** y que preventa es una proyección para Compras al pedir a granja. La nomenclatura histórica visible/interna sigue siendo contraintuitiva: permanece pendiente auditar la lógica de Power Apps para determinar qué campo físico representa cada concepto. No se infiere que CONFIRMADO vuelva elegible al pedido para Pesadas.

Los problemas históricos de calidad conocidos no se corrigen en el transporte: `duplicate_header_title`, `blank_header_title`, `blank_header_customer`, `blank_detail_title`, `orphan_detail_title` y `customer_mismatch` siguen siendo diagnósticos. Aveliza puede detectar y presentar inconsistencias, pero no infiere automáticamente que una diferencia de cliente, producto o cantidad sea un error de negocio. El Supervisor de despacho determina si constituye un dato equivocado y puede corregir o autorizar la continuación. Toda autorización o corrección deberá conservar actor, fecha/hora, motivo, valores originales y valores corregidos. El Pedido original debe conservarse histórico. Está confirmado que una corrección en Aveliza queda solo en Aveliza y no se propaga actualmente a Power Apps/SharePoint.

La auditoría de este repositorio confirma un frontend React/Vite estático, desplegado en Hostinger, sin backend Node productivo. Supabase sí ofrece Auth, Postgres, RLS, RPC y Edge Functions. Las funciones locales verifican JWT, aplican CORS restringido, realizan autorización con un cliente del llamador antes de usar privilegios elevados cuando corresponde, y usan IDs de correlación en los flujos R2. Warehouse T2 continúa siendo un preview sin acceso real a SharePoint, persistencia ni operación offline propia.

## Decision drivers

- Mantener secretos, certificados y tokens Microsoft fuera del navegador y del repositorio.
- No convertir el navegador del Pesador en cliente Microsoft ni depender de CORS, consentimiento y renovación de sesión Microsoft en cada pesada.
- Reducir la dependencia de Microsoft durante una operación de planta, sin ocultar la frescura del dato.
- Tratar SharePoint/Power Apps como una fuente mutable: la sincronización futura debe propagar altas y modificaciones, no ser append-only.
- Cumplir la expectativa observada de Data de frescura casi en tiempo real o mínima latencia; el SLA definitivo sigue pendiente.
- Usar la evidencia de identidad estable bajo edición para una sincronización incremental, y verificar técnicamente los item IDs y campos actuales durante el spike.
- Considerar reconciliación para excepciones de eliminación directa en SharePoint, sin asumir que las filas son físicamente indelebles.
- Conservar la frontera `raw -> mapWarehouseT2SalesOrders() -> orders + issues` y no reparar datos en el transporte.
- Hacer visibles fallas, rate limits, datos incompletos, reintentos y procedencia.
- Proteger como datos críticos el cliente y el producto, que deben provenir de listas; cliente, producto y cantidad incorrectos son riesgos operativos explícitos.
- Dar una base compatible con futura autorización/corrección, conservación de origen, RLS/RPC y una operación degradada; sin diseñarlas ni implementarlas en 3C.
- Para 4A.3, limitar el spike a una Edge Function autenticada que adquiere un token `client_credentials` y hace un único GET del Site configurado. No leer items, no invocar el mapper, no persistir, no añadir UI ni escribir en Graph/SharePoint.

## Options considered

### A. Browser/PWA -> Microsoft Graph -> SharePoint Lists

El cliente estático adquiere y renueva credenciales Microsoft, invoca Graph y mapea los resultados.

### B. Browser/PWA -> Supabase Edge Function -> Microsoft Graph -> SharePoint Lists

El cliente Aveliza se autentica solo contra Supabase; una fachada Edge Function autoriza al usuario Aveliza, conserva credenciales Microsoft server-side, lee Graph y devuelve una proyección del contrato Warehouse T2.

### C. Sincronización SharePoint/Graph -> normalización y validación -> Supabase Postgres -> Aveliza

Un proceso server-side lee SharePoint, conserva una frontera raw y produce una lectura operacional en Supabase. El navegador consulta Supabase bajo RLS/RPC. Esta opción requeriría, en un incremento posterior, tablas, políticas, estrategia de scheduler/ejecutor, reconciliación y contratos de lectura.

### D. C + refresh server-side bajo demanda

Supabase sigue siendo la lectura operacional, pero un refresh acotado consulta Microsoft cuando una regla explícita lo exige. No es una alternativa base: añade carreras, latencia y semántica de frescura que aún no están definidas.

## Analysis

| Criterio | A. Browser -> Graph | B. Edge facade | C. Sync a Supabase | D. Sync + refresh |
|---|---|---|---|---|
| Seguridad y secretos/tokens | Expone la integración Microsoft al navegador; exige gestionar tokens y consentimiento allí. No es aceptable como patrón productivo. | Mantiene secretos/certificados Microsoft server-side y permite separar JWT Aveliza de identidad Microsoft. | Igual que B para el proceso server-side; además el cliente no necesita tocar Microsoft. | Igual que C, pero añade otra ruta privilegiada y controles de refresh. |
| Encaje con Aveliza actual | Débil: evade Supabase como frontera de backend. | Natural: Edge Functions ya son frontera server-side autenticada y con CORS controlado. | Compatible con Postgres/RLS/RPC, pero no existe todavía infraestructura de sync. | Compatible solo después de C; no hay evidencia que justifique la complejidad adicional. |
| Dependencia de Microsoft durante una pesada | Total: lectura, token y Graph son necesarios en el puesto. | Total para cada lectura solicitada, aunque centraliza el fallo. | No para pedidos ya sincronizados; depende de Microsoft solo para frescura y pedidos nuevos. | Normalmente no, pero el refresh puede reintroducirla cuando se invoque. |
| Disponibilidad en planta | Peor: Internet, Graph, CORS y sesión Microsoft fallan en el punto de operación. | Mejor control de timeout/error, pero Microsoft sigue en el camino crítico. | Mejor para continuidad con la última lectura válida y estado de frescura visible. | Puede degradarse a C, pero una regla mal definida puede bloquear por refresh. |
| Frescura de datos | Máxima al leer con éxito, sin garantía frente a errores. | Máxima al leer con éxito; la latencia queda en la interacción del Pesador. | Debe definirse una ventana de frescura, watermark y tratamiento de altas no sincronizadas. | Puede mejorar un caso puntual, pero requiere definir cuándo el dato deja de ser suficiente. |
| Complejidad de implementación | Parece corta, pero desplaza complejidad a OAuth, CORS, permisos y soporte de clientes. | Menor primer incremento server-side; requiere contrato, auth Microsoft, límites y observabilidad. | Mayor: esquema, sync, idempotencia, scheduler, reconciliación y proyección de lectura. | Mayor que C por coordinación sync/refresh y deduplicación de ejecuciones. |
| Operación y mantenimiento | Alto soporte por dispositivo/usuario Microsoft. | Centralizado, pero con dependencia online por consulta y gestión de límites Graph. | Mayor plataforma a operar, con controles centralizados y auditablemente repetibles. | Aún mayor; no debe incorporarse por defecto. |
| Data quality | Riesgo de repetir mapping o de ocultar incidencias en UI. | Puede conservar una única proyección y devolver `orders + issues`, sin reparar. | Es el mejor lugar para conservar procedencia, ejecuciones e incidencias sin mutar raw y, en el futuro, distinguir origen, corrección y valor operativo efectivo. | Igual que C, pero el refresh no debe cambiar ni reparar silenciosamente datos. |
| Observabilidad y auditoría | Fragmentada entre navegadores y Microsoft. | Puede usar correlación, categorías de error y logs server-side, siguiendo patrones existentes. | Puede auditar corrida, watermark, origen, resultados, incidencias y reconciliación. | Requiere además distinguir refresh solicitado de sync ordinario. |
| Retry e idempotencia | Poco controlable y no centralizado. | Reintentos de lectura acotados; no resuelve por sí solo replay, cursor ni duplicados. | Permite cursores/watermarks, claves técnicas, reintentos y reconciliación idempotentes; deben diseñarse explícitamente. | Debe coordinar locks/idempotencia entre sync y refresh. |
| Escalabilidad | Multiplica llamadas Graph por navegador y uso. | Centraliza y puede aplicar límites/cache temporal, pero conserva consultas por interacción. | Amortiza Graph mediante sync y escala las lecturas sobre Supabase. | Puede disparar picos de refresh y requiere protección adicional. |
| Experiencia del Pesador | Sesión Microsoft, errores de consentimiento o CORS interrumpen el flujo. | Una sola identidad Aveliza; errores se pueden presentar de forma uniforme. | Lectura rápida y estable de la copia operacional, con indicador de frescura/degradación futuro. | Puede ser confuso si una búsqueda dispara espera o resultado distinto por refresh. |
| Autorización/corrección futura | Mezcla identidad Microsoft y reglas Aveliza en el cliente. | Autoriza por usuario/rol Aveliza antes de Graph; el workflow funcional sigue pendiente. | Da un punto auditable para estados de incidencia, autorización y corrección posteriores. | Añade decisiones de quién puede disparar refresh antes de definir ese workflow. |
| Offline/degradado potencial | No aporta datos cuando no hay red. | No aporta datos cuando el puesto pierde Internet. | Puede servir una copia previamente sincronizada mientras Supabase sea alcanzable; offline local requeriría trabajo adicional. | No resuelve offline local y puede empeorar la dependencia si obliga refresh. |

**A queda descartada para producción.** El frontend es estático y sus variables `VITE_*` son visibles en el bundle; aunque se usara una biblioteca de autenticación apropiada, la dependencia de tokens Microsoft, CORS y Graph por dispositivo sigue siendo un acoplamiento operacional innecesario. No debe introducirse como atajo.

**B encaja naturalmente como patrón de integración server-side.** Es la menor opción para una lectura remota controlada y es útil como mecanismo de diagnóstico o eventual transición. No obstante, cada consulta de pedido mantiene a Microsoft en el camino crítico del Pesador; una caché temporal en la función aliviaría latencia/rate limit, pero no sustituye una definición de frescura, invalidación, auditoría o continuidad.

**C merece preferencia como arquitectura objetivo para el flujo productivo de planta**, porque desacopla la pesada de una llamada Microsoft en tiempo real y ofrece el lugar correcto para cursor, idempotencia, diagnóstico, reintento y reconciliación. Esa preferencia no equivale a aprobar su implementación: el repositorio no proporciona aún la identidad Microsoft, el método de autenticación, los identificadores de sitio/lista, la tasa/volumen, el SLA de frescura ni la política para un pedido nuevo no sincronizado.

**D no se recomienda ni se implementa por defecto.** Podrá reconsiderarse durante el spike o el diseño previo a producción si C por sí sola no puede cumplir el SLA de frescura finalmente confirmado. Un refresh no puede ser una reparación automática ni un mecanismo implícito de autorización.

### Fallos y modo degradado que cualquier alternativa posterior debe declarar

| Situación | A/B | C (lectura sincronizada) |
|---|---|---|
| Microsoft caído, Graph 429, token no renovable o SharePoint lento | La consulta debe fallar de forma explícita, con timeout y categoría segura; no hay pedido nuevo disponible desde esa ruta. | La última copia válida puede permanecer disponible si Supabase está disponible; debe exponerse su antigüedad y quedar en cola/reintento la lectura Microsoft. |
| Supabase disponible pero Microsoft no | A no obtiene datos; B no puede completar la consulta. | Se lee la copia existente según la política de frescura futura; nunca se afirma que esté actualizada. |
| Puesto Pesador pierde Internet | Ninguna lectura remota funciona. | Tampoco funciona sin una solución offline específica. El PWA actual solo tiene cola/caché operacional para `driver`; Warehouse T2 no hereda esa capacidad. |
| Pedido nuevo aún no sincronizado | Puede aparecer si la consulta Microsoft llega a completarse. | No debe aparecer como si no existiera ni inventarse: se requiere una regla explícita de espera, refresh autorizado, corrección o contingencia. |

## Decision

1. Se descarta A como arquitectura productiva para Warehouse T2. Aveliza no consumirá Graph directamente desde Browser/PWA y no pondrá tokens, secretos ni credenciales Microsoft en `VITE_*`, UI, almacenamiento local ni repositorio.
2. C es la arquitectura objetivo propuesta para la lectura operativa de Pedidos de Venta: SharePoint/Graph server-side -> frontera raw -> `mapWarehouseT2SalesOrders()` -> `orders + issues` -> lectura controlada desde Supabase. La fuente técnica continúa siendo SharePoint; una copia futura no la convierte en fuente funcional de verdad ni autoriza reparación de datos. Una corrección operativa futura no sobrescribirá silenciosamente la copia sincronizada del origen.
3. B queda como mecanismo server-side viable para el spike read-only y como posible transición limitada. Solo podría elegirse en producción si negocio acepta explícitamente que Microsoft esté disponible durante la consulta del Pesador y el spike confirma sus supuestos.
4. D queda diferida y no se implementará por defecto; podrá reconsiderarse durante el spike o diseño previo a producción si C por sí sola no cumple el SLA de frescura finalmente confirmado.
5. El estado queda **Propuesta**, no Aceptada, hasta completar el spike y acordar frescura/contingencia. El incremento 4A.3 crea solo el diagnóstico de conectividad server-side; no crea tablas, migraciones, UI, persistencia ni secretos versionados. El E2E real del 2026-10-07 dio **TECHNICAL PASS / E2E PASS**, pero no `semantic PASS`: con JWT real de un `administrator` activo la función desplegada activa (versión 1, `verify_jwt = true`) obtuvo `HTTP 200`, `ok: true`, `status: connected` y `latency_ms: 447` al hacer un único GET del Site `AVELIZA_APPS`. La correlación respuesta/log fue validada. No se documenta su UUID concreto.

## Consequences

- Un incremento posterior para C tendrá más componentes que B: almacenamiento/proyección de lectura, controles de acceso, ejecución programada o equivalente, reintentos, reconciliación, métricas y una superficie de lectura. Nada de ello existe todavía ni se crea con este ADR.
- El mapping 3B permanece puro y común: el adaptador de Graph solo traduce el payload a raw. No deduplica, no rellena, no reescribe `Title`, no transforma cantidades y no decide si una incidencia permite pesar.
- `externalId` y `externalLineId` conservan las identidades técnicas externas. Data confirma que las ediciones modifican la misma fila; `Title` permanece estable y la asociación de detalle continúa por igualdad exacta de `Title` y una única cabecera coincidente. `Title` no es PK técnica ni se reconstruye.
- La copia sincronizada debe modelar procedencia y frescura cuando se diseñe; no debe confundirse una copia desactualizada con un pedido inexistente.
- La fuente es mutable: el diseño posterior deberá propagar altas y modificaciones de registros existentes, reconciliar por identidad externa estable y cubrir excepciones de eliminación directa en SharePoint. No se diseña aquí el mecanismo concreto.
- La transición PRE-VENTA -> CONFIRMADO forma parte de la fuente y deberá propagarse; no decide por sí sola la elegibilidad para Pesadas.
- El adapter Graph no debe asignar las columnas de cantidad a conceptos `presale`/`confirmed` basándose únicamente en su `DisplayName` o `Internal Name`; debe validar su semántica contra la lógica vigente de Power Apps/Data antes de fijar el mapping real.
- La expectativa de Data es near-real-time o mínima latencia. La referencia actual aproximada de dos minutos en tableros no es un SLA definitivo; intervalos largos no serían compatibles con esa expectativa observada.
- La corrección futura debe separar conceptualmente el valor de origen, el valor corregido u override, el valor operativo efectivo y la auditoría de autorización/corrección. Debe conservar quién autorizó o corrigió, fecha/hora, motivo y los valores originales y corregidos; no se diseñan todavía tablas ni SQL para ello.
- La arquitectura desacoplada con Supabase como capa operativa favorece esa trazabilidad porque evita mutar o reinterpretar silenciosamente el payload de SharePoint. Esto refuerza la preferencia por C, pero no cambia el estado de este ADR de **Propuesta** a Aceptada.
- La autorización Aveliza para leer pedidos deberá definirse y hacerse server-side. Funcional confirma que el Supervisor de despacho decide si una inconsistencia constituye un dato equivocado y puede corregir o autorizar la continuación. No se infiere todavía un rol técnico, workflow ni permisos de los roles actuales.
- El E2E de 4A.3 confirmó `OPTIONS` 204, GET autenticado 200 y GET sin `Authorization` 401. Su log de aplicación se limita a `fn`, `correlation_id`, `category`, `http_status` y `latency_ms`; no registra tokens Microsoft, secretos, el header `Authorization` completo, payload SharePoint ni datos de Pedido de Venta.
- Tenant ID, Client ID, Client Secret y Site ID se mantienen como secretos server-side. El Client Secret de QA tiene vigencia temporal y el PAT temporal usado solo para el deploy fue revocado después de este. No se versionan ni documentan valores reales.
- El grant Microsoft actual puede ser más amplio que `read`. 4A.3 usa exclusivamente GET contra Microsoft Graph; antes de producción el grant debe reducirse a `read`, salvo un requerimiento explícito aprobado que justifique escritura.
- Cliente, producto y cantidad deben hacerse visibles como riesgos operativos cuando difieran; Aveliza no decide automáticamente que la diferencia sea un error de negocio ni la normaliza u oculta.
- Aveliza no usará Power BI ni su PBIX/iframe como API o acoplamiento de Pesadas.

## Deferred decisions

- Elegir autenticación Microsoft server-side: aplicación sin usuario, delegada/en nombre de usuario, certificado versus secreto, renovación y rotación. La decisión depende de propiedad del tenant y del alcance que SharePoint autorice.
- Confirmar, contra la documentación oficial vigente de Microsoft Graph y con el administrador Microsoft, el permiso mínimo exacto. El repositorio no permite afirmar un permiso Graph concreto; debe ser de solo lectura y limitado al sitio/listas necesarios.
- Obtener tenant, app registration, propietario técnico/operativo, site ID, list IDs de `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE`, columnas internas requeridas, ambiente de QA y datos de prueba permitidos.
- Definir quién provee y aprueba ese acceso: administrador Entra/tenant y propietario SharePoint/Power Apps deben proveerlo; el equipo Aveliza configura únicamente secretos/certificados aprobados como secretos de Supabase Edge Functions, nunca en `.env.example`, `VITE_*` ni Git.
- Definir SLA de frescura, frecuencia/paginación/delta si aplica, volumen, límites Graph, ventana de retención raw/proyección, y qué se muestra cuando la copia está vencida.
- Definir el comportamiento funcional de un pedido nuevo no sincronizado y la contingencia ante Microsoft caído, 429, expiración/no renovación de token, SharePoint lento, Supabase disponible y pérdida de Internet del puesto.
- Diseñar posteriormente, sin anticipar tablas ni SQL, el workflow y los permisos técnicos de la autorización/corrección ya definidos funcionalmente, incluida su auditoría obligatoria.
- Determinar el mecanismo futuro de corrección local en Aveliza, manteniéndola separada de Power Apps/SharePoint y preservando origen, Pedido original y auditoría.
- Definir qué estado vuelve elegible/listo un Pedido y cómo se asocia con pesada, lote o camión en Warehouse T2, si aplica. Pesadas usará cantidad confirmada; no existe una relación directa actual con Compras T1 y una asociación futura sería un nuevo vínculo del dominio T2.
- Validar contra la lógica vigente de Power Apps/Data qué campos confirmados representan funcionalmente la cantidad de preventa y la cantidad confirmada; no se debe inferir esa correspondencia desde `DisplayName` o `Internal Name`.
- Confirmar el SLA definitivo de frescura cuando Data/Roberto cierre el ticket.
- Definir tablas, RLS/RPC, scheduler/worker, idempotencia, reconciliación y retención en un ADR/especificación de implementación posterior; no anticiparlos mediante migraciones en 3C.
- Evaluar D durante el spike o diseño previo a producción solo si C por sí sola no puede cumplir el SLA de frescura finalmente confirmado.
- **4A.4 — TECHNICAL PASS / E2E PASS (2026-10-07):** la versión 3 del diagnóstico paginado y secuencial acotado (`header -> detail`, máximo 3 páginas por lista) fue desplegada y ejecutada con una sesión Supabase real de `administrator`: `HTTP 200`, `ok: true`, `status: diagnostic_read` y latencia total de 3965 ms. `TBR_CLIENTES` completó 3 páginas/600 items en 1178 ms y `TBR_CLIENTES_DETALLE` 3 páginas/600 items en 1350 ms; ambas respuestas indicaron `complete: false`, `has_more: true` y `stop_reason: diagnostic_page_cap`. Los samples acotados confirmaron SharePoint list item `id` y `fields.Title` literal en ambas listas, sin documentar sus valores. Los logs remotos solo registraron categoría, HTTP, latencia total y los contadores/latencias de cada lista; no incluyeron Titles, samples, fields completos, nextLink, skiptoken, token Microsoft, client secret ni `Authorization`. Esto **no es semantic PASS**: no hay sincronización productiva, persistencia, mapper Graph -> normalized orders en runtime ni Delta. El full scan previo permanece como evidencia: header alcanzó 269 páginas completas y al menos 53,800 items, con continuación aún presente, agotando el budget de 120 s en la página 270 antes de comenzar detail; no se afirma que 53,800 sea el total de `TBR_CLIENTES`, y un full scan request/response de ambas listas no es viable con esta estrategia. Siguen pendientes 4A.5 (Graph payload -> raw boundary existente -> mapper 3B), 4A.6 y 4A.7 (cierre semántico y auditoría Power Apps).
- **CANDIDATO PARA SINCRONIZACIÓN PRODUCTIVA / PENDIENTE DE SPIKE:** evaluar Graph v1.0 `GET /sites/{siteId}/lists/{listId}/items/delta`, que ofrece estado inicial y cambios mediante `@odata.deltaLink`. No se implementa, no se almacena deltaLink, no se agregan tablas y este ADR no cambia de **Propuesta** a Aceptada.

## Rollout approach

1. El incremento **4A.3** implementa el primer corte del spike **read-only, server-side y no productivo**: autenticación Aveliza, `client_credentials`, GET del Site configurado y diagnóstico seguro. No tiene UI, no escribe SharePoint, no persiste payloads y no expone secretos al navegador.
2. El corte **4A.4** implementa y cerró con **TECHNICAL PASS / E2E PASS** un diagnóstico paginado y acotado de ambas listas, con un GET por página, continuación Graph opaca validada, cap diagnóstico de tres páginas por lista, límite técnico y budget global. No transforma a raw ni ejecuta mapWarehouseT2SalesOrders(); eso pertenece exclusivamente a 4A.5 (Graph payload -> raw boundary existente -> mapper 3B). El resultado no es semantic PASS y el ADR continúa en estado **Propuesta**.
3. El spike debe medir el volumen y la estrategia disponible de lectura incremental, y producir evidencia para elegir frecuencia, reintento con backoff, idempotencia, watermark y reconciliación. Debe verificar el mismo SharePoint item ID antes/después de editar, `Title` estable, producto/cantidad cambiados reflejados en la misma línea, transición PRE-VENTA -> CONFIRMADO, que Graph expone los campos esperados y su semántica contra la lógica actual de Power Apps. Debe medir el tiempo real de propagación de una modificación y, si QA lo permite, el comportamiento ante una eliminación/reconciliación de prueba autorizada. No debe usar datos productivos destructivamente, inventar valores ni hacer dedupe.
4. Con el resultado y las definiciones funcionales, actualizar este ADR a Aceptada o cambiar la decisión. Solo entonces diseñar un incremento separado para C (o justificar B), con modelo, RLS/RPC, observabilidad y pruebas de degradación.
5. Antes de cualquier rollout productivo, probar explícitamente los escenarios de la tabla de fallos y confirmar con planta la conducta ante dato ausente o potencialmente desactualizado.
