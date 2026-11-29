# NET-09 F5C — referencia de artefacto y continuidad 29/11/2026

Implementación: `912a1a33f3093d9519d8604487a06fc5cb768fff`. Build conectado PASS comunicado por operador el 28/11 (Vite 6.4.6, 1748 módulos); no se reconstruyó. El 29/11 se ejecutó F5C_PREPARAR_DRAFT.ps1: F5C_BUNDLE_FOCUSED_SCAN_PASS y F5C_CONTEXTO_LOCAL_PREPARADO_NO_DEPLOY. El escáner es focalizado, no acredita ausencia universal de secretos.

La siguiente referencia SHA-256 se calculó el 29/11 sobre los cinco archivos existentes en dist/t1-local, después del build; no es un manifiesto generado durante la compilación y por sí sola no acredita su integridad histórica. Las rutas son relativas a dist/t1-local:

```text
8919d8c143f3e4e27e51692703a994ef74085540413556f8ccd8effdc258e15d  assets/panel-Dc91cS6h.js
b8316d00602c3d77577eade913bed0089c7a08dcfd67b8991bcc86a166e5e784  assets/supabase-BinN1NRK.js
db0e6d42344e616fa97399e6cb3aaab9fda91700defdfa9d83b3c99faf280a91  assets/t1-read-local-B3hGDn8c.js
25be6ac3efe97fc3c34a672863788d3e519efe26a047a221199f43ab4de33614  assets/t1-read-local-BmEZ9YCA.css
116083bd9209305c39cdb35c02312cd570518f002be73602592bbcd48a7f5482  t1-read-local.html
```

Antes del draft, desde la raíz del worktree de implementación, volver a calcular la lista completa con el siguiente comando y cotejar exactamente rutas, cantidad y hashes con la referencia anterior; detener si hay diferencias. Volver a ejecutar F5C_PREPARAR_DRAFT.ps1 para repetir el escáner y generar contexto local fresco; confirmar que sus directorios de Functions y Edge Functions están vacíos.

```powershell
$artifact = (Resolve-Path -LiteralPath 'dist/t1-local').Path
Get-ChildItem -LiteralPath $artifact -Recurse -File | Sort-Object FullName | ForEach-Object {
  $relative = $_.FullName.Substring($artifact.Length + 1).Replace('\','/')
  $hash = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
  "$hash  $relative"
}
```

Consulta de solo lectura de Netlify el 29/11: sitio existente avelizafase2, deploy publicado NET-08 ID `6b09a92c27f5016e74ad7399`, rama publicadora `qa/f2-r7-netlify-standalone-20261124`. La CLI indica que deploy crea draft por defecto; --context selecciona variables y no demuestra privacidad. El contexto preparado tiene directorios locales de Functions y Edge vacíos; la exclusión efectiva debe comprobarse después del draft.

**Bloqueo vigente:** Data/TI aún debe confirmar congelación efectiva de la rama publicadora durante F6. No desplegar hasta cerrarla y comprobar de nuevo el deploy publicado. Una vez cerrado, usar el comando mostrado por el script, revisar privacidad del nuevo draft en incógnito y acceso autorizado, cabeceras/CSP, ausencia de Functions y Edge ajenas y mismo Deploy ID publicado. No introducir credenciales ni datos comerciales si la privacidad falla. Solo después proceder a identidad, rol, concesión temporal, F6, revocación y cierre de sesión. P07 cerrado, P06 OFF, SEC-01 backlog y D3 separada. No crear ambientes ni promover automáticamente.

## Draft conectado — 29/11/2026

Data/TI respondió «Ok dale continua» y «Me avisas al final» a la consulta de estabilidad y preview privado; se entiende como ventana coordinada, sin afirmar bloqueo técnico de auto publishing. Antes de subir, los cinco hashes y rutas coincidieron con la referencia; F5C_BUNDLE_FOCUSED_SCAN_PASS y contexto local con directorios Functions y Edge vacíos. Consulta Netlify: NET-08 publicado ID `6b09a92c27f5016e74ad7399`; lista reciente sin despliegues en curso.

CLI Netlify 27.20.1 rechazó `--no-build --context deploy-preview` antes de crear deploy: «--context flag is only available when using the --build flag». La implementación local de CLI usa --context para variables de build y no lo incluye en la solicitud de creación de draft. Se ejecutó el comando preparado con --no-build y sin --context, sin --prod ni --prod-if-unlocked, contra el sitio existente y con Functions vacío; no se reconstruyó ni se cambió configuración global.

Draft ID `6b0c34ba75d27b0ac55bbd36`, estado ready, contexto reportado deploy-preview, published_at null. CLI reportó no cached functions y empaquetado de Edge; API reportó available_functions, required_functions y required_edge_functions vacíos; edge_functions_present fue null, por lo que la ausencia efectiva de Edge no se declara certificada. Tras el draft, API confirmó NET-08 publicado con el mismo ID.

Solicitud HTTPS anónima sin cookies a la raíz del draft: HTTP 401, HTML de redirección a autenticación Netlify. Esto acredita denegación anónima en esa solicitud, no sustituye la prueba de navegador incógnito ni el acceso autorizado. El navegador de este entorno no estaba disponible: pendientes comprobar visualmente incógnito y acceso con cuenta Netlify autorizada, cabeceras/CSP y redirección efectivas tras autenticación, y ausencia efectiva de Edge/Functions ajenas. No introducir credenciales Auth ni consultar datos comerciales hasta completar los controles. No se inició alta, asignación ni concesión. Revalidar publicación y actividad antes de continuar. P07 cerrado, P06 OFF, SEC-01 independiente y D3 separada.

## Comprobaciones manuales comunicadas posteriormente — 29/11

Operador y revisión comunicada: incógnito muestra «This site is private» y requiere cuenta invitada; cuenta Netlify autorizada alcanza formulario de Aveliza, sin introducir credenciales Auth ni consultar datos. Las seis cabeceras previstas y HSTS se observaron; resumen del deploy muestra cinco archivos (una página y cuatro assets), una regla de redirección y una de cabeceras sin errores, post-processing completo, sin Functions ni Edge adicionales visibles. Estas son evidencias comunicadas, no inspección directa del navegador por Codex.

Consulta de solo lectura posterior: NET-08 sigue publicado ID `6b09a92c27f5016e74ad7399`. API para el draft mantiene available_functions, required_functions y required_edge_functions vacíos; edge_functions_present=null no equivale a false. La CLI informó que no encontró funciones en caché; los directorios de entrada estaban vacíos. Junto con el resumen comunicado constituyen evidencia focalizada favorable; el inventario explícito de Edge no se recibió por API.

Pendiente antes de cerrar alojamiento/F6: consola muestra error CSP persistente `about:srcdoc:126`, script inline bloqueado por `script-src 'self'`. No se ha identificado el origen ni su impacto; se solicitó al operador identificar el documento y repetir en perfil limpio sin extensiones. No relajar CSP ni atribuirlo a Netlify o Aveliza sin evidencia. No se hizo alta, rol ni concesión; no reconstruir ni redesplegar por defecto. Tras resolver el control, seguir procedimiento privado F5C/F6 y revocar la concesión al terminar.

## Investigación focalizada CSP y componentes

Se contrastó el HTML de entrada y la configuración Vite aislada: entrada mediante módulo externo, sin PWA ni analítica configuradas; búsqueda literal en fuentes y artefacto de `srcdoc`, `hud?variant`, `pre-launch` y `powered by netlify` sin coincidencias. Esto no descarta generación dinámica o código de terceros. El operador comunica que Network muestra `hud?variant=owner-private`; todavía falta vincularlo directamente al iframe `about:srcdoc:126`.

La [documentación oficial de Netlify](https://docs.netlify.com/manage/projects/powered-by-netlify-badge/) describe un componente inyectado en un marco aislado y señala que una CSP sin unsafe-inline puede bloquear la insignia y la barra sin afectar el resto del proyecto. La [documentación de toolbar](https://docs.netlify.com/manage/projects/pre-launch-toolbar/) también describe la inyección y bloqueo por CSP; advierte que no aparece en proyectos protegidos por team login o SSO. La hipótesis es compatible con parte de la evidencia, pero ni la solicitud HUD ni la documentación identifican por sí solas el iframe concreto. Origen exclusivo e impacto funcional quedan por confirmar; no se ha declarado incidencia no bloqueante. CSP conservada.

Control focalizado de Functions/Edge: directorios de entrada y salida local .netlify sin archivos; CLI sin caché de Functions; API del draft con listas de Functions disponibles/requeridas y Edge requeridas vacías; resumen del deploy comunicado sin Functions/Edge adicionales. Evidencia favorable para ausencia de componentes ajenos en este deploy, limitada por `edge_functions_present=null`, que no equivale a false ni es inventario explícito. No reconstrucción ni nuevo deploy.

La preparación operativa existente permanece en F5C_F6_OPERACION_PREPARADA.md: una identidad nueva, perfil inicialmente inactivo y sin rol, script de perfil en terminal local con sesión administrativa real y concesión acotada solo al comenzar F6. No se crearon identidades ni concesiones en esta revisión. Ante error o resultado incierto, detener y comprobar estado antes de reintentar.

## Cierre de alojamiento y transición F6

El operador comunica que DevTools identifica el documento del aviso como `nl-hud-frame (about:srcdoc)`, con `.netlify/scripts` en el árbol principal y `hud?variant=owner-private` en Network; el aviso persiste en perfil limpio sin extensiones y el formulario Aveliza se muestra. DevTools no permite ver el código fuente del iframe. En conjunto con la documentación oficial citada, atribución de alta confianza al HUD auxiliar Netlify, sin inspección completa del código: incidencia de compatibilidad no bloqueante para alojamiento, sujeta a comprobar el recorrido real de Aveliza durante F6. CSP intacta.

Alojamiento F5C cerrado en el alcance de evidencias comunicadas: acceso anónimo denegado, acceso autorizado al formulario, cabeceras observadas, y controles focalizados favorables de Functions/Edge descritos arriba, con la limitación explícita del indicador null. NET-08 confirmado publicado con el ID registrado. No se declara PASS funcional F6 ni convivencia D3. No rebuild, redeploy ni cambios globales por el HUD.

Siguiente acción: operador crea una identidad nueva por Auth administrativo; verifica ausencia de asociaciones históricas; ejecuta `node scripts/ops/net09F5cProfile.mjs` en terminal local desde el worktree, con entradas privadas y sesión real de administrador. Registrar solo marcadores saneados; revisar estado antes de reintentar ante error. Selección privada de fecha, ruta/compra positiva y negativo; conceder dos horas únicamente al empezar F6, revocar y comprobar denegación y logout. No se realizó alta, activación ni concesión en este checkpoint.

## Preflight de identidad preparado

Código operativo preparado sobre `912a1a33f3093d9519d8604487a06fc5cb768fff`, rama `ops/net09-identity-preflight-20261129`, commit `8f35622048a671beff33e7e22855ad50993ef9ee`. Antes de las RPC, F5C_COMPROBAR_ASOCIACIONES.ps1 realiza transacción READ ONLY con UUID privado y marcador saneado, sobre las relaciones enumeradas en el procedimiento. No acredita listas externas, todas las asociaciones posibles ni URL firmadas históricas; responsable debe acreditarlas privadamente y verificar que servicio apunta al proyecto autorizado. No se ha ejecutado la consulta alojada ni validado contra el esquema alojado en esta jornada; si faltan objetos o falla, detener.

net09F5cProfile.mjs intenta logout Auth `scope=local` de la sesión creada, incluso tras error, y señala fallo sin ocultarlo; una interrupción forzada puede impedirlo, y JWT puede permanecer válido hasta expirar. Transporte simulado: casos positivo, admin denegado y fallo de logout PASS; sintaxis PowerShell y diff check PASS. No prueba el servicio Auth real. No hay alta, RPC ni concesión ejecutadas por esta revisión. No usar código anterior sin logout y preflight.

## Identidad y terminal — continuidad

Las dos cuentas existentes propuestas se comunicaron como perfiles operativos con historial; no cumplen la condición de identidad nueva y no se modificarán. La cuenta Data puede ser actor administrador por su canal aprobado. Se verificará primero la entrega del alias individual antes de crear la nueva identidad.

Rama operativa existente `ops/net09-identity-preflight-20261129`, commit `bd1c56eac154b065316123b71a6e60841d87de0d`: solicitudes numeradas persistentes, valores privados ocultos, confirmaciones visibles, cancelación Ctrl+C/Esc, restauración y logout local. PowerShell 7.6.10 / Node 24.13.1: ensayo PTY interactivo con transporte simulado y valores sintéticos pasó; etiquetas visibles y valores privados ausentes de salida; Ctrl+C tras login simulado produjo F5C_CANCELADO, logout local y retorno a terminal; Escape antes del login restauró terminal. Pruebas offline éxito, denegación y fallo de logout PASS. No prueba Auth alojado.

El worktree local `Aveliza-SAAS-v2-net09-f3d` sigue en rama audit/HEAD 912a1a3 con cambios locales sin commit; sus cinco archivos operativos y de QA se cotejaron por blob sin filtros con el commit publicado y coinciden byte a byte. Desde esa raíz ejecutar primero el preflight de asociaciones y después `node scripts/ops/net09F5cProfile.mjs`, únicamente cuando la identidad nueva esté elegida y creada y el alias probado. No ejecutar git checkout sobre los cambios locales. Control de asociaciones y logout alojados siguen sin ensayar; ante fallo detener y revisar estado, sin reintento a ciegas. No se ejecutaron altas, RPC ni concesiones.

## Identidad creada; confirmación pendiente

Operador creó una sola identidad Auth mediante alias, sin Auto Confirm; correo posterior falló con «Signups not allowed for this instance». El usuario comunica verificación administrativa RO: Auth y perfil existen, role NULL, is_active false, email_confirmed false y sin login histórico. No crear duplicado ni borrar. El operador no encontró una opción individual obvia de confirmación en Dashboard; no se verificó directamente su interfaz desde Codex.

Preparado, no ejecutado: `scripts/ops/net09ConfirmarCorreo.mjs` en rama operativa, commit `0413b822a54891bb5e52496d1c003020bc8b9a82`. Requiere autorización específica, control del alias acreditado y clave administrativa en terminal privada; compara UUID/correo, login y perfil antes de actualizar exclusivamente email_confirm, verifica después y no altera configuración global. Control de asociaciones independiente. Pruebas simuladas éxito, correo distinto y rol existente PASS, cero cambios remotos; la operación no ha sido probada en Auth alojado. Si la respuesta falla o se interrumpe, consultar estado antes de reintentar.

Conversión de la cuenta buyer del operador a administrador pendiente de autorización específica de Data; sin cambio de rol. Cuenta Data existente intacta. Sin concesión temporal. Mantener P07 cerrado, P06 OFF, SEC-01 independiente y D3 separada.

## Autorización comunicada y procedimiento de administrador

Data respondió «si normal», «O usa mi cuenta» y «Es cuenta de aveliza lo uso como qa» a la consulta sobre confirmación individual y cambio de buyer a administrador. El operador elige cuenta corporativa propia; Data permanece intacto, y la identidad nueva del alias queda reservada a net09_viewer. Control efectivo del alias sigue pendiente antes de confirmarlo. No crear ni borrar usuarios ni activar registro público.

Preparado en la rama operativa, commit `1ad7790e6945be9dbc491844dc0c718e3bf88b70`: F5C_REVISAR_BUYER.ps1 (revisión RO de relaciones concretas), net09CambioAdmin.mjs (sesión Auth de administrador distinto, buyer activo, confirmación, una RPC, verificación de perfil/auditoría y logout local) y procedimiento de recuperación mediante otro administrador. Preflight y RPC no son atómicos; conservar ventana estable y consultar estado si el resultado es incierto. Simulaciones de éxito, actor propio, perfil incorrecto, discrepancia de auditoría y recuperación PASS; sintaxis PowerShell PASS. No se ha ejecutado el cambio ni probado el preflight en alojado; no se han ejecutado confirmación, asignación viewer ni concesión. Cotejar la identidad por canal privado. P07 cerrado, P06 OFF, SEC-01 independiente y D3 separado.

## Preflight de identidades comunicado

El operador ejecutó F5C_REVISAR_BUYER.ps1 en el proyecto autorizado: F5C_BUYER_ACTIVO_PASS; CONDUCTOR, NET09_GRANTS, T2_DEBERES, T2_GRANTS, T2_CARGAS y P06_BINDING false. Son las relaciones concretas cubiertas, no prueba universal. Correo normal enviado al alias y recibido en buzón corporativo: control del alias comunicado como acreditado. Data autorizó confirmación individual y cambio de rol; no se ha comunicado ejecución de ninguna operación ni concesión.

Usar el script existente net09ConfirmarCorreo.mjs de la rama operativa con clave administrativa solo en terminal privada; verificar marcadores o consultar estado antes de reintentar. Data puede usar una sesión administrativa real para el cambio buyer→administrator, con revisión de rol y auditoría; módulo versionado UserManagementPage solo muestra invitación/listado, sin acción visible de cambio de rol existente, y no se acredita UI desplegada. Después preflight de asociaciones del viewer y asignación directa mediante administrador individual. No conceder hasta iniciar F6.

## Administrador individual PASS y corrección de confirmación

Marcadores reales comunicados: F5C_ADMIN_CAMBIO_PREFLIGHT_PASS, F5C_ADMIN_INDIVIDUAL_AUDITADO_PASS, F5C_ADMIN_LOGOUT_LOCAL_PASS. Verificación independiente comunicada: operador administrator activo, auditoría buyer→administrator atribuida al administrador de Data; Data sigue administrator activo. Alias aún sin confirmar, NULL/inactivo, sin login ni sesiones. No repetir el cambio de rol.

Dos intentos del script anterior se detuvieron con F5C_PERFIL_NO_CONFORME antes de CONFIRMAR. Causa comunicada de catálogo: service_role carece de SELECT sobre profiles pese a BYPASSRLS. Sin cambios ACL/RLS. Rama operativa commit `791b704e6ee583adf388b3c3ed3fdc785838f630` separa cliente con sesión Auth individual para perfiles y cliente secreto solo para Auth admin. Pruebas simuladas, incluido SDK real con transporte simulado, verifican separación de credenciales, denegaciones y logout local. Operación real de confirmación pendiente; no conceder acceso comercial aún. Si se interrumpe tras CONFIRMAR, leer estado antes de reintento.

## Identidad F5C certificada y preparación F6

Operador comunicó PASS real: F5C_CONFIRMACION_PREFLIGHT_PASS, F5C_CORREO_CONFIRMADO_PERFIL_INACTIVO_PASS, F5C_ADMIN_LOGOUT_LOCAL_PASS; F5C_ASOCIACIONES_ALCANCE_SQL_PASS; F5C_ADMIN_Y_PERFIL_INICIAL_PASS, F5C_ROL_DIRECTO_PASS, F5C_PERFIL_ACTIVO_PASS y logout local PASS. Verificación independiente comunicada: viewer activo y confirmado, sin login histórico, sin sesiones actuales ni concesiones, auditorías de rol y activación por administrador individual. No repetir identidad salvo deriva material.

Consulta directa RO posterior: P07 worker desactivado; Netlify mantiene NET-08 publicado `6b09a92c27f5016e74ad7399`, draft `6b0c34ba75d27b0ac55bbd36` ready y sin publicar con updated_at original; solicitud sin sesión devuelve 401. Lista de deploys reciente sin ejecuciones en curso; no prueba ausencia de cambios concurrentes fuera de Netlify. Perfil y grants concretos se revalidan privadamente en el resolver, no se consultaron aquí sin UUID.

Caso del 27/11 propuesto, pendiente ratificación privada de fecha/ruta/compra y selección negativa. Rama operativa `ops/net09-identity-preflight-20261129` commit `5958f7a1ac9c78b12fb34c9274392d561cbf8ada` contiene resolver de solo lectura por códigos exactos y guion de ventana, negativo y revocación. Resolver con sintaxis PowerShell PASS; no ejecutado contra el esquema alojado. No se concedió ni certificó F6. Revocar al finalizar o si falla; D3 separada y P06 OFF. La rama operativa es un único historial derivado del HEAD de implementación, no integrada a development; el worktree local permanece en rama audit con cambios sin commit y no debe sobrescribirse.

## Primer recorrido conectado F6 — parcial

El operador comunica: autenticación individual, listado autorizado, detalle y siete columnas favorables; un POST a t1_ro_route_detail_v1 HTTP 200 y una preflight OPTIONS 200; revocación desde terminal, UI dejó de permitir consulta y logout viewer. No se ha verificado aquí la fila de grant, conservación o sesiones por lectura. Auth tuvo varios HTTP 400 antes del acceso correcto: causa sin identificar. El error CSP del HUD mantiene atribución previa de alta confianza y no motivó modificación de CSP.

Prueba negativa mediante Edit and resend as fetch quedó bloqueada por CORS/credentials; no llegó a acreditarse respuesta de autorización. Resultado NO CONCLUYENTE, sin declarar PASS ni vulnerabilidad. Guiones de T. Pedido, Jaba y Ave corresponden a salidas literales «no acreditado» en IntF035HmiContextQa, coherentes con guion F6 que no inventa campos; no certifican valores comerciales subyacentes ni aprobación funcional adicional.

Rama operativa commit `3f1001ff3871190c6246cf0ea3cd87a13cee77db` prepara F6_VERIFICAR_CIERRE_PRIVADO.ps1 (consulta de grant revocado, grants vigentes y sesiones del viewer, sin UUID en salida), y net09F6Denegacion.mjs (Auth viewer real mediante clave publicable, una RPC por negativo autorizado y positivo revocado, exige P0002/NET09_NOT_FOUND sin datos y logout local). Solo pruebas simuladas y análisis de sintaxis, sin prueba alojada aquí. La denegación de negativo tras revocar no acredita el negativo durante una concesión vigente. Conservación de otros registros históricos no se demuestra sin línea de base independiente.

Fuente local configura persistSession=false para entrada aislada y usa invalidación de generación/abort en panel; esto no acredita aún limpieza real del navegador, ausencia de persistencia ni descarte de respuestas tardías en la ventana conectada. F6 integral pendiente; P07 cerrado, P06 OFF y D3 separada.

## Complemento real posterior a revocación

Operador comunicó dos lecturas privadas, antes y después de la prueba: PERFIL_VIEWER_ACTIVO=true, GRANT_REVOCADO_CONSERVADO=true, SIN_GRANTS_ACTIVOS=true, UN_GRANT_HISTORICO_TOTAL=true y SESIONES_AUTH_CERO=true. Con sesión Auth real viewer: F6_NEGATIVO_POST_REVOCACION_PASS, F6_POSITIVO_REVOCADO_DENEGADO_PASS y F6_VIEWER_LOGOUT_LOCAL_PASS. Alcance: esa identidad y rutas autorizadas, sin afirmar conservación global ni negativo bajo grant vigente. No nueva concesión.

[Matriz F6 y preparación F7](NET09_F6_MATRIZ_Y_F7_20261129.md) reúne pruebas históricas, límites y comprobación Chrome sin grants. F6 integral permanece pendiente de observación/aceptación expresa. Desactivación viewer preparada en rama operativa commit `6769d602ae73d5b2ac4fbe7698279265f7881855`, ensayos simulados PASS, no ejecutada. No modificar CSP/CORS/Netlify, frontend, migraciones, P06 ni P07; D3 separada.

## Persistencia alojada y entrega F7

Operador comunica ocho controles PASS en Chrome, perfil habitual autorizado: sin claves persistidas antes/después de login; recarga solicita login; segundo login, logout, panel y claves desaparecen; sin consultar rutas ni crear concesiones. Después: PERFIL_VIEWER_ACTIVO, GRANT_REVOCADO_CONSERVADO, SIN_GRANTS_ACTIVOS, UN_GRANT_HISTORICO_TOTAL y SESIONES_AUTH_CERO verdaderos. No acredita limpieza de datos comerciales previos ni respuesta tardía con datos reales.

Aceptación técnica/seguridad de Data/TI y aceptación funcional solicitadas por separado; respuestas definitivas pendientes. [Matriz F6](NET09_F6_MATRIZ_Y_F7_20261129.md) y [entrega F7](NET09_F7_ENTREGA_INTEGRACION_20261129.md) reúnen límites, comparación de ramas y propuesta D3. La desactivación del viewer sigue preparada, no ejecutada. No nueva concesión, merge, deploy ni publicación; P07 cerrado, P06 OFF, SEC-01 y D3 separados.
