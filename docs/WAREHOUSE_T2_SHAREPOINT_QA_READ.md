# Aveliza Fase 2 · Piloto QA de lectura SharePoint

La entrada `/qa-sharepoint/` tiene un build dedicado. El modo predeterminado compila el acceso Supabase y exige una acción explícita de consulta. `sharepoint-live` permite configurar el mismo acceso mediante un entorno de compilación dedicado. Las fixtures sintéticas requieren el modo explícito `sharepoint-fixtures`. [Preparación y dependencias del piloto R7](WAREHOUSE_T2_R7_SHAREPOINT_INTEGRATION_QA.md)

## Contrato de Pedidos de Venta

`AVELIZA_APPS` expone las listas `TBR_CLIENTES` para cabeceras y `TBR_CLIENTES_DETALLE` para líneas. Cada lista usa Graph `item.id` como identidad técnica. La asociación exige igualdad literal de `Title` y una cabecera única. Se conserva el ID de cada cabecera autorizada aunque su referencia esté duplicada. Las duplicidades, referencias vacías y asociaciones inciertas se presentan como diagnósticos. Compras T1 tiene un contrato independiente y sigue fuera de esta vista.

| Lista | Campos |
| --- | --- |
| Cabecera | `item.id`, `Title`, `cliente`, `Estado_venta` |
| Detalle | `item.id`, `Title`, `cliente`, `Producto0`, `Ave`, `Proveedor`, `unidades` y las seis cantidades |
| Confirmado | `cantidad`, `cantidadhembra`, `cantidadmacho` |
| Preventa | `Cantidad_confirmada`, `Hembra_Confirmado`, `Macho_confirmado` |

`Estado_venta = Confirmado` se reconoce literalmente como estado confirmado. La vista puede mostrar otros estados de los IDs autorizados para revisión. Las cantidades se leen de forma independiente, sin derivación ni sustitución, y `null` se distingue de `0`. Los campos legacy `producto` y `granja` carecen de sustitución automática. [Discovery de fuente](WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md), [DataCards](WAREHOUSE_T2_R3_SHAREPOINT_QUANTITY_DISCOVERY.md), [ADR 0008](adr/0008-warehouse-t2-sales-order-integration.md)

## Vista y alcance de la lectura

La vista muestra un snapshot inmutable y guarda los seis valores corregibles por ID técnico de detalle en un `Map` de React. Cancelar descarta el borrador. Restaurar elimina la corrección del ID. El cambio entre Pedidos y Diagnósticos conserva ambas cosas. Recargar, cerrar sesión o dejar vencer la sesión elimina las correcciones. Una celda vacía del editor equivale a `null`. El editor admite números finitos, con punto o coma decimal, y conserva la unidad de origen. La etiqueta **CORRECCIÓN SIMULADA · NO GUARDADA EN SHAREPOINT** acompaña cada línea corregida.

La función nueva `warehouse-t2-sharepoint-qa-read` verifica el JWT del usuario contra Supabase Auth y consulta su perfil con el propio JWT del usuario. Requiere rol `administrator` activo y UUID autorizado explícitamente en el backend. El handler aplica la verificación en cada GET y devuelve 401/403 antes de obtener un token Microsoft. El CORS acepta un único origen QA. Las respuestas, errores y preflight llevan `Cache-Control: no-store`. La entrada live solo usa la clave publicable de Supabase y la sesión queda en memoria. El acceso real depende también de publicar bajo un origen HTTPS controlado que sea distinto del standalone público.

La función solo admite **un ID numérico de cabecera** fijado en el backend. Tras autorizar al usuario, ejecuta el siguiente flujo en Microsoft Graph v1.0. [Lista de ítems](https://learn.microsoft.com/en-us/graph/api/listitem-list?view=graph-rest-1.0) · [Ítem por ID y proyección de columnas](https://learn.microsoft.com/en-us/graph/api/listitem-get?view=graph-rest-1.0)

| Paso | Proyección y límite | Máximo de GET |
| --- | --- | --- |
| Índices | Coteja `name` e `indexed` en las dos columnas `Title` configuradas. | 2 |
| Cabecera | Trae la cabecera permitida por ID usando los campos del contrato. | 1 |
| Unicidad | Pide una página de hasta 2 candidatos con `$select=id` y `$expand=fields(select=Title)`. Exige un único `Title` literal con el ID autorizado y sin continuación. | 1 |
| Candidatos de detalle | Pide una página de hasta 20 candidatos con la misma proyección mínima. El filtro por `Title` se verifica localmente con igualdad literal. Los candidatos distintos quedan sin lectura comercial por ID. | 1 |
| Detalle comercial | Trae por ID hasta las primeras 5 líneas acreditadas. Verifica de nuevo el ID y el `Title` antes de adaptar los campos. Omite líneas desaparecidas o con un `Title` distinto. | 5 |
| Revalidación de cabecera | Repite la comprobación acotada de unicidad antes de devolver líneas. Si falla, publica la cabecera y el diagnóstico sin líneas. | 1 |
| **Total** | **Sin continuaciones ni reintentos.** | **11** |

El diseño anterior de un pedido usaba hasta cinco GET y solicitaba campos comerciales de hasta 20 candidatos en la búsqueda. El piloto actual solicita esos campos para una cabecera y hasta cinco detalles por ID. Un cursor de detalle, más de cinco coincidencias literales, candidatos no acreditados o líneas cambiadas o desaparecidas producen cobertura parcial. Si Graph supera el tope de la página o devuelve campos fuera de la proyección permitida, el lector bloquea el resultado. Los IDs repetidos provocan error. «Completa dentro del alcance» se refiere a las observaciones de esa ejecución.

Las lecturas por ID son secuenciales. El límite global permanece en 18 segundos y cada solicitud usa el menor valor entre 8 segundos y el tiempo restante. Un 429 detiene la ejecución sin reintentos. Los valores inválidos en campos permitidos y ya acreditados se muestran con un aviso y conservan el valor original. El intercambio de credenciales usa POST exclusivamente contra OAuth de Microsoft. Las llamadas a Graph son GET y rechazan redirecciones. El snapshot y las correcciones viven en memoria, sin logs de aplicación con valores comerciales ni escrituras a SharePoint o a Supabase. [Límites de solicitudes de Graph](https://learn.microsoft.com/en-us/graph/throttling)

## Evidencia previa y condiciones para habilitar el piloto

El spike histórico tuvo éxito técnico el **7 de octubre de 2026** con una sesión de administrador. Su v5 procesó muestras de hasta 600 cabeceras y 600 detalles y devolvió métricas agregadas. La integración de noviembre prepara un contrato separado. La evidencia de octubre no acredita vigencia de credenciales, permisos mínimos, índices ni lectura actual con una identidad autorizada.

Para pedir autorización específica antes de una primera lectura real, completar este registro con los propietarios del entorno:

| Dato | Requerido para la primera lectura |
| --- | --- |
| Ambiente exacto | Origen HTTPS privado elegido para `/qa-sharepoint/` y proyecto Supabase QA exacto. Sitio `AVELIZA_APPS` identificado en el repositorio. Host, tenant y sitio efectivos por confirmar con sus propietarios. |
| Identidad | UUID de un administrador activo autorizado para la prueba y aplicación Microsoft aprobada con acceso mínimo de lectura a ambas listas. Vigencia y alcance actuales pendientes de confirmar. |
| Listas | `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE`, con ID exacto de lista y de columna `Title` por ambiente. Confirmar que `Title` está indexado en ambas. |
| Tope inicial | 1 cabecera, hasta 2 candidatos por comprobación de unicidad, hasta 20 candidatos de detalle y hasta 5 detalles comerciales, sin seguir continuaciones. |
| Campos | ID y `Title` en ambas búsquedas. Campos del contrato exclusivamente en la cabecera autorizada y en las consultas por ID de líneas acreditadas. |
| Protección | HTTPS, acceso privado al origen QA, lista explícita de usuarios, control de perfil activo, CORS exacto y `no-store`. Registrar solo resultado técnico y conteos de la prueba. |
| Persistencia | Memoria del servidor durante la solicitud y React durante la sesión. Sin copia comercial estática ni almacenamiento en Supabase. |

Una vez autorizado ese registro, solicitar autorización de despliegue y configuración del endpoint separado, probar el 401/403 sin lectura y efectuar un único GET positivo con la identidad aprobada. Durante la revisión local, el acceso protegido se prueba con Auth y Edge simulados. Las fixtures siguen disponibles como preview explícito.

Configuración privada de la función, con valores aprovisionados por el propietario:

- `WAREHOUSE_T2_QA_ALLOWED_ORIGIN`, origen HTTPS exacto del piloto, sin barra final.
- `WAREHOUSE_T2_QA_ALLOWED_USER_IDS`, UUIDs autorizados, separados por comas.
- `WAREHOUSE_T2_QA_HEADER_ITEM_IDS`, exactamente un ID Graph numérico. El nombre de la variable se conserva.
- `WAREHOUSE_T2_QA_HEADER_LIST_ID`, `WAREHOUSE_T2_QA_DETAIL_LIST_ID`, `WAREHOUSE_T2_QA_HEADER_TITLE_COLUMN_ID`, `WAREHOUSE_T2_QA_DETAIL_TITLE_COLUMN_ID`.
- `WAREHOUSE_T2_QA_MS_TENANT_ID`, `WAREHOUSE_T2_QA_MS_CLIENT_ID`, `WAREHOUSE_T2_QA_MS_CLIENT_SECRET`, `WAREHOUSE_T2_QA_MS_SITE_ID`.
- `SUPABASE_URL` y `SUPABASE_ANON_KEY` provistos por el runtime. El navegador recibe solo `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY` para el modo live.

## Habilitación controlada de un pedido

### Preparación local

El esquema conciliado tiene **GO de compatibilidad**. El nuevo lector tiene **GO local** y queda en **NO-GO para despliegue** hasta acreditar el comportamiento de la proyección en el proveedor y completar la configuración, la revisión del riesgo concurrente y las autorizaciones del piloto. [Evidencia del esquema](WAREHOUSE_T2_R7_SHAREPOINT_INTEGRATION_QA.md#conciliación-del-inventario-real)

| Control | Comportamiento del lector local |
| --- | --- |
| JWT, perfil y allowlist | Verifica el bearer contra `/auth/v1/user` de Supabase. Exige un usuario autenticado, UUID explícitamente permitido y perfil `administrator` activo consultado con el JWT del usuario. Los rechazos preceden a OAuth de Microsoft. CORS exige el origen exacto y todas las respuestas usan `no-store`. |
| Cabecera y detalle | Un único ID de backend. Una página de hasta 20 candidatos con ID y `Title`. Hasta cinco GET de detalle por ID y un máximo total de 11 GET a Graph y un POST de OAuth a Microsoft. |
| Asociación | Exige ambos índices `Title` e igualdad literal y sensible a mayúsculas. Una cabecera ambigua, vacía o con unicidad indeterminada impide leer el detalle. Revalida `Title` de cada línea y vuelve a comprobar la unicidad antes de publicar líneas. Los IDs repetidos generan error, sin consolidación. |
| Datos, memoria y logs | Conserva `null` frente a `0` y mantiene las cantidades de Confirmado y Preventa separadas. Solo usa GET contra Graph. El código carece de rutas de escritura, persistencia y logs de valores de pedidos. React mantiene el snapshot y las correcciones en memoria. Revisar la captura de cuerpos, cabeceras y parámetros de las solicitudes salientes. El filtro enviado a Graph contiene `Title`. |

**Riesgo residual.** El lector pide solo ID y `Title` para identificar candidatos. Si un proveedor ignora la proyección, el backend solo puede detectarlo después de recibir la respuesta. En ese caso bloquea la operación sin publicar el cuerpo. La proyección debe comprobarse con evidencia del entorno autorizado o con una prueba controlada sobre datos sintéticos que represente ese entorno. El GET por ID puede recibir una línea reasignada después de acreditarla. La revalidación impide publicarla si detecta el cambio, pero Graph no ofrece una lectura atómica de cabecera y detalle en este flujo. Si el alcance exige impedir incluso esa recepción transitoria, mantener NO-GO hasta disponer de un mecanismo de asociación atómico acreditado. [Filtros y proyección de Graph](https://learn.microsoft.com/en-us/graph/api/listitem-list?view=graph-rest-1.0) · [Lectura por ID](https://learn.microsoft.com/en-us/graph/api/listitem-get?view=graph-rest-1.0)

#### Checklist de preflight

- [ ] El propietario confirma que `tvwjtuotawpamkgtiote` es el destino autorizado y registra el SHA exacto del candidato. Coteja que `warehouse-t2-sharepoint-qa-read` está ausente antes de su primer despliegue y registra la versión de la función de metadatos. Si el lector ya existe, detenerse y acordar la reversión de esa versión.
- [ ] El propietario de Supabase coteja el UUID de la cuenta existente con `public.profiles.id`, `role = administrator` e `is_active = true`. Confirma que la cuenta puede consultar su propio perfil con las políticas vigentes. Ese UUID será el único valor de `WAREHOUSE_T2_QA_ALLOWED_USER_IDS`. Validar el UUID por el canal privado del piloto.
- [ ] El responsable funcional elige un pedido reconocido, preferentemente de prueba y con un máximo conocido de cinco líneas. El dueño de los datos entrega el `item.id` numérico de una sola cabecera de `TBR_CLIENTES` por el canal privado. Cotejar la lista y el formato `^[1-9][0-9]{0,9}$`. Reservar el valor para `WAREHOUSE_T2_QA_HEADER_ITEM_IDS`, que se configura después de las comprobaciones negativas.
- [ ] El responsable de SharePoint coteja el sitio `AVELIZA_APPS`, las listas `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE` y los IDs de sitio, listas y columnas `Title` con el inventario aprobado. El responsable de Microsoft confirma que la aplicación y las credenciales vigentes ya permiten las lecturas acotadas. Una ampliación de permisos queda fuera de este piloto.
- [ ] El origen de `/qa-sharepoint/` es privado y HTTPS. Usar su origen exacto `https://host[:puerto]` en `WAREHOUSE_T2_QA_ALLOWED_ORIGIN`, sin ruta ni barra final. Verificar la observabilidad del hosting y del backend para excluir cuerpos, cabeceras con credenciales y parámetros de salida que incluyan `Title`.
- [ ] El propietario coteja por nombre todas las variables de la sección anterior, incluidas `SUPABASE_URL` y `SUPABASE_ANON_KEY` provistas por el runtime. Los valores de backend se gestionan en Edge Functions Secrets en la fase autorizada. El frontend solo recibe `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. Los secretos y valores privados se excluyen de Git, la ficha y los comandos reproducibles. [Variables de Edge Functions](https://supabase.com/docs/guides/functions/secrets)
- [ ] Acreditar la proyección mínima de Graph con evidencia aprobada del entorno o de una prueba sintética representativa. El dueño de los datos y el revisor de seguridad aprueban el alcance de ID y `Title` de candidatos y el riesgo residual de reasignación entre solicitudes.
- [ ] Registrar por separado la autorización expresa del despliegue y la de la única lectura positiva. Acordar quién autoriza y ejecuta la reversión.

Compilar el frontend con las variables públicas del proyecto en el entorno local autorizado. El artefacto sale en `dist-qa-sharepoint-live`. Su publicación pertenece a la fase remota.

```powershell
npm exec -- vite build --configLoader runner --config vite.sharepoint.config.ts --mode sharepoint-live
```

### Operaciones remotas después de autorización

1. Cotejar el destino por CLI y en el Dashboard. Configurar los valores aprobados en Edge Functions Secrets con `WAREHOUSE_T2_QA_HEADER_ITEM_IDS` ausente. Si ya existe ese valor, detenerse y resolver su procedencia antes del piloto. Confirmar que el lector conserva `verify_jwt = false` en `supabase/config.toml`; el handler valida JWT, perfil y allowlist. Desde la raíz del worktree desplegar solo el lector del SHA revisado. Verificar su versión en el Dashboard y cotejar la función de metadatos con el registro inicial. [Despliegue de Edge Functions](https://supabase.com/docs/guides/functions/deploy)

```powershell
$qaFunctions = & .\node_modules\.bin\supabase.cmd functions list --project-ref tvwjtuotawpamkgtiote --output json
if ($LASTEXITCODE) { throw 'Falló el inventario de funciones' }
$qaFunctionNames = @($qaFunctions | ConvertFrom-Json | ForEach-Object { $_.slug })
if ($qaFunctionNames -cnotcontains 'warehouse-t2-sharepoint-metadata-qa' -or
    $qaFunctionNames -ccontains 'warehouse-t2-sharepoint-qa-read') { throw 'El inventario no coincide con el destino esperado' }
$qaSecrets = & .\node_modules\.bin\supabase.cmd secrets list --project-ref tvwjtuotawpamkgtiote --output json
if ($LASTEXITCODE) { throw 'Falló el inventario de nombres' }
$qaSecretNames = @($qaSecrets | ConvertFrom-Json | ForEach-Object { $_.name })
$qaExpected = @(
  'WAREHOUSE_T2_QA_ALLOWED_ORIGIN', 'WAREHOUSE_T2_QA_ALLOWED_USER_IDS',
  'WAREHOUSE_T2_QA_HEADER_LIST_ID', 'WAREHOUSE_T2_QA_DETAIL_LIST_ID',
  'WAREHOUSE_T2_QA_HEADER_TITLE_COLUMN_ID', 'WAREHOUSE_T2_QA_DETAIL_TITLE_COLUMN_ID',
  'WAREHOUSE_T2_QA_MS_TENANT_ID', 'WAREHOUSE_T2_QA_MS_CLIENT_ID',
  'WAREHOUSE_T2_QA_MS_CLIENT_SECRET', 'WAREHOUSE_T2_QA_MS_SITE_ID'
)
$qaMissing = @($qaExpected | Where-Object { $qaSecretNames -cnotcontains $_ })
if ($qaMissing.Count) { throw ('Faltan variables: ' + ($qaMissing -join ', ')) }
if ($qaSecretNames -ccontains 'WAREHOUSE_T2_QA_HEADER_ITEM_IDS') { throw 'El ID de piloto debe seguir ausente' }
Write-Output 'Inventarios de funciones y variables del piloto cotejados'
```

Una vez aprobados esos inventarios y con autorización expresa del operador, cotejar el SHA y ejecutar el despliegue.

```powershell
$qaApprovedSha = Read-Host 'SHA aprobado para el despliegue'
$qaHead = git rev-parse HEAD
$qaWorktree = @(git status --porcelain)
if ($qaApprovedSha -notmatch '^[0-9a-f]{40}$' -or $qaHead -cne $qaApprovedSha -or $qaWorktree.Count) {
  throw 'El checkout no coincide con el SHA aprobado o tiene cambios locales'
}
& .\node_modules\.bin\supabase.cmd functions deploy warehouse-t2-sharepoint-qa-read --project-ref tvwjtuotawpamkgtiote
if ($LASTEXITCODE) { throw 'Falló el despliegue del lector' }
& .\node_modules\.bin\supabase.cmd functions list --project-ref tvwjtuotawpamkgtiote
```

2. Publicar el artefacto protegido en el origen autorizado. Con el ID aún ausente, ejecutar las comprobaciones negativas desde PowerShell 7 con la clave publicable ya cargada. Si existe una cuenta de control autorizada fuera de la allowlist, comprobar también su 403 desde la app mientras el ID sigue ausente. Para esa prueba se usa el login habitual, sin copiar el JWT. Estos rechazos se producen antes de Graph.

```powershell
$qaOrigin = Read-Host 'Origen HTTPS aprobado, sin barra final'
$qaKey = $env:VITE_SUPABASE_PUBLISHABLE_KEY
if ($qaOrigin -notmatch '^https://[^/?#@]+$' -or $qaOrigin -eq 'https://fuera-del-piloto.invalid' -or
    $qaKey -notmatch '^sb_publishable_[A-Za-z0-9_-]+$') { throw 'Falta origen o clave pública aprobada' }
$qaEndpoint = 'https://tvwjtuotawpamkgtiote.supabase.co/functions/v1/warehouse-t2-sharepoint-qa-read'
$anonymous = Invoke-WebRequest -Uri $qaEndpoint -Method Get -Headers @{ Origin = $qaOrigin; apikey = $qaKey } -MaximumRedirection 0 -TimeoutSec 23 -SkipHttpErrorCheck
$outside = Invoke-WebRequest -Uri $qaEndpoint -Method Get -Headers @{ Origin = 'https://fuera-del-piloto.invalid'; apikey = $qaKey } -MaximumRedirection 0 -TimeoutSec 23 -SkipHttpErrorCheck
if ($anonymous.StatusCode -ne 401 -or $outside.StatusCode -ne 403 -or
    @($anonymous.Headers['Access-Control-Allow-Origin']) -cnotcontains $qaOrigin -or
    $outside.Headers['Access-Control-Allow-Origin'] -or
    $anonymous.Headers['Cache-Control'] -notmatch 'no-store' -or
    $outside.Headers['Cache-Control'] -notmatch 'no-store') { throw 'Fallo de autenticación, origen o caché' }
Write-Output '401 anónimo y 403 por origen verificados'
```

3. Con los controles negativos aprobados y la lectura específica autorizada, configurar en el Dashboard solo el ID ya cotejado en `WAREHOUSE_T2_QA_HEADER_ITEM_IDS`. El operador permitido inicia sesión en `/qa-sharepoint/` y pulsa **Consultar pedidos autorizados** una vez. El servidor aplica sus topes por solicitud. Validar una cabecera como máximo y hasta cinco líneas asociadas. Revisar **Cobertura de la consulta** y **Diagnósticos**. «Lectura parcial» es un resultado acotado. Los diagnósticos de ambigüedad, cambio, desaparición o truncamiento se conservan como tales.
4. El éxito de la lectura acredita que las respuestas observadas pasaron las comprobaciones de proyección, ID, igualdad literal y unicidad del lector. Para un conteo real de solicitudes, usar solo métricas técnicas ya autorizadas del entorno, con método y conteo, sin URL, parámetros ni cuerpos. Si esas métricas no están disponibles, registrar el máximo comprobado en el código y las pruebas e indicar que el conteo real quedó sin observar. Para comprobar correcciones, observar que una edición local no genera solicitudes nuevas ni escribe en SharePoint. Cerrar sesión al terminar. Registrar únicamente hora, versión, estado HTTP, cobertura, recuentos y códigos de diagnóstico, sin copiar el snapshot.

### Detención y reversión

- Detener la ejecución ante discrepancias de destino, configuración, identidad, permisos, CORS o caché, o ante un 401/403 inesperado, 429, timeout o fallo del proveedor. `graph_projection_violation`, `graph_candidate_limit_exceeded` y `graph_request_budget_exceeded` bloquean el snapshot. Ante cualquier bloqueo, conservar solo el resultado técnico y cerrar la sesión.
- Ante cobertura parcial, ambigüedad o cambios concurrentes, registrar el diagnóstico, terminar la prueba y mantener el resultado como parcial. Los topes de 20 candidatos y cinco lecturas comerciales permanecen vigentes. Evitar reintentos, recorridos de cursors o ampliaciones de alcance dentro de la misma autorización.
- Con la reversión autorizada, retirar la publicación del frontend privado y restaurar la ausencia de `WAREHOUSE_T2_QA_HEADER_ITEM_IDS` si se creó para el piloto. Eliminar únicamente la función comercial, que estaba ausente en el preflight. Cotejar por inventario su ausencia y la versión intacta de la función de metadatos. Revertir solo la configuración creada para este piloto y conservar las variables compartidas. La comprobación posterior usa el inventario de funciones. [Supabase CLI para retirar una función](https://supabase.com/docs/reference/cli/supabase-functions-delete)

```powershell
# Solo con reversión autorizada, después de retirar el frontend y si el piloto creó la variable:
& .\node_modules\.bin\supabase.cmd secrets unset WAREHOUSE_T2_QA_HEADER_ITEM_IDS --project-ref tvwjtuotawpamkgtiote
# Retirar exclusivamente el lector comercial, incluso si el ID se omitió durante el piloto.
& .\node_modules\.bin\supabase.cmd functions delete warehouse-t2-sharepoint-qa-read --project-ref tvwjtuotawpamkgtiote
if ($LASTEXITCODE) { throw 'No se pudo retirar la función. Escalar al propietario' }
& .\node_modules\.bin\supabase.cmd functions list --project-ref tvwjtuotawpamkgtiote
```

## Desarrollo y pruebas

```text
npm exec -- vite --configLoader runner --config vite.sharepoint.config.ts
npm exec -- vite build --configLoader runner --config vite.sharepoint.config.ts --mode sharepoint-fixtures
node --experimental-transform-types --test supabase/functions/warehouse-t2-sharepoint-qa-read/handler.qa.ts
deno check --config supabase/functions/warehouse-t2-sharepoint-qa-read/deno.json supabase/functions/warehouse-t2-sharepoint-qa-read/index.ts
```

Abrir `http://127.0.0.1:4175/qa-sharepoint/`. Sin la configuración pública se muestra el acceso restringido. Para repetir las pruebas de navegador tras compilar las fixtures, usar el modo `sharepoint-live` con `VITE_SUPABASE_URL=https://qa-auth.example.test`, `VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_synthetic_only` y `VITE_AUTH_MODE=mock` para comprobar que la entrada protegida ignora el modo mock. Ejecutar `npm exec -- vite build --configLoader runner --config vite.sharepoint.config.ts --mode sharepoint-live` y luego `node scripts/qa/sharepoint-browser.qa.mjs`. El script usa Chrome local (`QA_CHROME_PATH` permite indicar otro binario Chromium), intercepta Supabase Auth, perfiles y Edge, y bloquea orígenes externos inesperados. Las capturas se escriben en `evidence-qa-sharepoint/`.

Para comprobar también el acceso restringido, quitar ambas variables públicas del entorno y compilar con `npm exec -- vite build --configLoader runner --config vite.sharepoint.config.ts --outDir dist-qa-sharepoint-restricted`. Ejecutar el script de navegador con `--restricted`.

Para el smoke integrado, compilar el funcional con `vite.qa.config.ts`, HW01 con `vite.hardware.config.ts` y la entrada protegida con los valores sintéticos anteriores. Iniciar el preview integrado e indicar su origen local en `QA_INTEGRATED_SMOKE_URL` antes de ejecutar el script. Se verifica el tablero sintético, HW01 offline con las capturas deshabilitadas y la entrada protegida del montaje SharePoint.

Las auditorías del funcional, de HW01 y de SharePoint examinan los módulos incluidos en cada build. Los filtros de rutas del funcional y de HW01 usan la ruta relativa al worktree para que el nombre del directorio no altere el resultado. El handler se prueba con Auth y Graph simulados. El navegador cubre contraseña incorrecta, perfil ausente/inactivo, rol insuficiente, respuestas 401/403/504 y 200, vencimiento local, cierre, cambio de identidad, descarte al recargar y ausencia de almacenamiento y de tráfico al editar, a 1920 × 1080 y 1600 × 900.
