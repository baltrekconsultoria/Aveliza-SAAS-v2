# Continuidad por frente

## F5C/F6 — autorización y hosting existente

Dashboard adicional comunicado: producción Public y Deploy Preview Private; build global activo base `/`, `npm run build:qa-standalone`, `dist-qa-standalone`, funciones `netlify/functions`, todos los métodos de deploy habilitados. Auto publishing ON para rama `qa/f2-r7-netlify-standalone-20261124`; no modificarla ni fusionar. NET-08-QA/código `7ec4db6` publicado el 27/11 11:00, Deploy ID exacto por confirmar. En coordinación con Data mantener congelación efectiva de publicación; evaluar bloqueo temporal solo si procede y se acuerda restauración. Falta acreditar modalidad/protección del draft manual, aislamiento de variables, exclusión de funciones/Edge ajenas y recuperación exacta. Verificar desde sesión sin Netlify antes de credenciales/datos. Preparar build primero y conceder dos horas solo al iniciar F6. No se ha desplegado.

Verificación parcial posterior del operador: CLI `npx netlify` 27.20.1 con token en keychain, Node 24.13.1; confirma sitio `avelizafase2`, ID `f75f1430-911a-4376-9ed2-bfda2fdf50f2`, equipo Baltrek, repositorio y dominio; NET-08-QA publicado y previews anteriores. Proyecto **Public**: protección de preview/staging no acreditada; tampoco modalidad, publicación automática, variables o deploy actual/recuperación. Referencia histórica, no verificada como deploy actual: `6b09a92c27f5016e74ad7399` / `7ec4db68f95bf0f91184b16fe74bc7d61a3d7205`. No desplegar hasta cerrar esos puntos. CLI requiere `npx netlify`, no vincular worktree ni usar `--prod`/`--prod-if-unlocked`; contexto `deploy-preview` no equivale a privacidad.

Data comunicó «Ok procede» y pidió usar el Netlify existente/staging, sin sitio nuevo ni links permanentes adicionales. Una identidad, fecha, par ruta/compra, negativo, dos horas y revocación están autorizados en términos generales; identificadores y contexto efectivo aún por seleccionar/cotejar en privado. El cotejo anterior se hizo por el operador; no se hizo una lectura directa desde Codex. No publicar el standalone sobre el sitio existente ni promover antes de F6/D3.

[Procedimiento](f2/net09-ro/F5C_F6_OPERACION_PREPARADA.md) y scripts locales para Auth real `scripts/ops/net09F5cProfile.mjs`, concesión/revocación `F5C_CONCESION_OPERADOR.ps1`, y build/escáner focalizado `F5C_BUILD_LOCAL.ps1`/`scripts/ops/net09F5cScan.mjs`; no ejecutados conectados. `npm ci --no-audit --no-fund` instaló dependencias fijadas localmente; los ensayos nuevos offline del cliente Auth positivo y rechazo de no administrador y los casos sintéticos del escáner pasaron. Los scripts PowerShell pasaron análisis de sintaxis, no se han ensayado contra producción. No se han creado usuarios, grants, consultas comerciales ni deploy. P07/P06 cerrados, SEC-01 pendiente, SP-12 NO-GO, NET-08 intacto.

## F5B PASS técnico; F5C/F6 preparados

Propuesta posterior del operador para F5C/F6: identidad nueva sin rol/inactiva por Auth administrativo, asignación y activación por RPC con admin autenticado, fecha y par ruta/compra inspeccionados, negativo designado, concesión de dos horas y revocación al cerrar; sitio independiente protegido y operador técnico/hosting sujeto a permisos, Data/TI coordina recuperación. **Pendiente confirmación definitiva** y autorización expresa de certificación conectada; custodiar identificadores en canal privado. No ejecutar alta, grants, consultas comerciales ni deployment antes de esa confirmación.

El operador aplicó solo `20261128194132_net09_ro_f3d_candidate.sql` con CLI 2.117.0 y salida 0; ambos postflight PASS/salida 0. ChatGPT verificó por SELECT 90 versiones/MD5 `b2213366de1c171b29a4ea7e1ce423fe`, cero perfiles/grants NET-09, worker SQL OFF/sin leases ni EXECUTE service_role en worker_step, 13 tablas P07 FORCE RLS, RLS public/storage, rol privado y dos wrappers/ACL conformes, siete políticas y P06 SQL OFF. Advisors: 77/77 claves iguales, sin altas/bajas; Edge 15 paquetes iguales sin acreditar valores runtime. F5B PASS técnico en ese alcance, sin afirmar F6 real. La versión instalada se copia íntegra a `supabase/migrations`, blob `10298f4b0f81c6936dc1cae17468f4962b9f423d` y SHA-256 `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383`, sin tocar historia remota. Planning `87c96de1f72048a2dddb046804487a37a5690e0a`.

[Procedimiento F5C/F6 preparado](f2/net09-ro/F5C_F6_OPERACION_PREPARADA.md): acordar una sola vez identidad individual, canal Auth y RPC con administrador autenticado, ruta/compra, fecha, negativo, vencimiento y hosting separado/protegido. No usar admin-invite-user con rol temporal. No se crearon usuarios, grants o sitio ni se consultaron datos comerciales; sin certificación F6 o promoción D3. P07/P06 cerrados; SEC-01 pendiente; NET-08 intacto y SP-12 NO-GO. Sin respaldo acreditado, riesgo aceptado por Data. Los scripts históricos que esperan 89 migraciones son evidencia del corte anterior y no deben lanzarse sobre HEAD de 90.

## F5B — dry-run PASS; aplicación por operador preparada

El operador comunica dry-run CLI 2.117.0 con `NET09_F5A_CUT_VERIFIED_PASS count=90`, exclusivamente `20261128194132_net09_ro_f3d_candidate.sql` y `F5B_DRY_RUN_EXIT=0`. ChatGPT comunica SELECT posterior: 89 versiones/MD5 `89b720a5218e6a3374cece9edd474168`, worker SQL OFF, cero leases, sin EXECUTE de service_role en los worker_step identificados ni RPC NET-09. No se ha instalado. Referencia coordinación `30bedec165d6f451ce75b0b60c3db5ababda2711` registra SEC-01 sin acreditar valores runtime.

**GO condicionado para aplicación por operador:** D2, recuperación y riesgo residual sin respaldo comunicados; exclusividad y worker cerrado/drenado deben seguir vigentes. [Script de aplicación](f2/net09-ro/F5B_INSTALAR_OPERADOR.ps1) vuelve a verificar 90 archivos, CLI 2.117.0, gate con identidad de instalador, leases y dry-run inequívoco de una sola candidata, y repite gate/corte antes del push normal. Pide contraseña oculta; no usar repair ni include-all. Si se inicia el push y hay fallo o interrupción, estado incierto: no reintentar, consultar historial/catálogo y coordinar con Data/TI. Script preparado y analizado sintácticamente, no ejecutado contra producción.

Postflight inmediato en la misma sesión psql: [gate F3D](f2/net09-ro/postflight_f3d_gate_solo_lectura.sql) y [complemento F5B](f2/net09-ro/F5B_POSTFLIGHT_COMPLEMENTO_SELECT.sql), exigir ambos marcadores PASS y salida 0; después comparación administrativa de objetos y Advisors con las 77 claves anteriores. Los gates no sustituyen comparación manual de todo catálogo y configuración. No altas, grants ni deploy hasta superar postflight y su autorización correspondiente. Sin respaldo, no se acredita restauración integral. No se iniciaron F5C/F6; NET-08 intacto, SP-12 NO-GO.

## F5B — revisión material cerrada para dry-run

El operador confirma exposición `public, graphql_public`, única tabla seleccionada `public.farm_reference_media`, autoexposición OFF y search path `public, extensions`. ChatGPT ejecutó el SQL exacto de columnas blob `4d7a960148a8a22df01920fa53832fd018bfd602` y comparó 77/77 claves Advisors sin altas/bajas. Analizados TEMP/TRIGGER y SECURITY DEFINER: no se identificó vía NET-09 de SQL arbitrario o creación de triggers en el alcance certificado; no es prueba de ausencia universal de vulnerabilidades. ACL generales quedan para backlog, sin cambios F5B. Ver [dictamen y límites](f2/net09-ro/F5B_REVISION_MANUAL.md).

P06: cierre histórico y barreras SQL actuales verificadas por ChatGPT; valores Edge runtime no observados. El wrapper solo permite lectura y fuerza escritura OFF; configuración insuficiente falla cerrada. El estado SQL actual no permite inferir que el flag Edge esté OFF, pero sí cierra las vías observadas. Orígenes y allowlists continúan sin valores observados: Auth/perfil y SQL son barreras independientes, y su configuración para otros módulos corresponde a su certificación. Detener ante deriva que altere barreras NET-09. Coordinación de referencia `549133b0f19b5308155f7a26f0c77cfb7effc4fb`.

PASS comunicados: gate instalador y migration list 89+1. Verificación local `NET09_F5A_CUT_VERIFIED_PASS count=90`; candidata SHA-256 `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383`. Siguiente paso: operador ejecuta `docs/f2/net09-ro/F5B_DRY_RUN_PREPARADO.ps1` en PowerShell, contraseña oculta, y comunica solo código y lista saneada. Exigir exclusivamente `20261128194132_net09_ro_f3d_candidate.sql`. El dry-run no se ha ejecutado; no instalar en este corte. Mantener exclusividad, worker cerrado y drenado; riesgo sin respaldo aceptado por Data no acredita restauración integral. NET-08 intacto; SP-12 NO-GO.

## F5B — corte de revisión comunicado y línea base Advisors

Data/TI aceptó el riesgo sin respaldo según respuesta al operador; Juan Antonio instala y Alexis Casas coordina recuperación. No se ha acreditado restauración integral. Mantener worker cerrado y exclusividad; ante resultado incierto detener escrituras y consultar catálogo/historial; postflight fallido detiene altas/grants/deploy. Sin fechas o garantías inventadas.

ChatGPT informa que ejecutó la consulta de relaciones con la corrección `ORDER BY 1,2,9` (264 filas) y revisó políticas relevantes; el archivo [corregido](f2/net09-ro/F5B_REVISION_MANUAL_SELECT.sql) modifica solo esa ordenación. Consultas complementarias confirmaron 2 funciones SECURITY DEFINER `RETURNS trigger`, con un trigger no interno cada una; privileges de columnas authenticated SELECT/UPDATE incluyen notifications 10/1 y farm_reference_media 13/13. No se identificó nueva discrepancia material que requiera modificar candidata. Los grants de anon en farm_reference_media no demuestran acceso a filas: revisar RLS efectiva. La [consulta exacta adicional](f2/net09-ro/F5B_COLUMNAS_ADVISORS_SELECT.sql) queda publicada, pendiente de ejecución independiente.

Línea base individual [Advisors saneada](f2/net09-ro/F5B_ADVISORS_BASELINE_SANITIZED.json) recuperada byte por byte de coordinación `05ff7b3ea328d4087fcab551438329cc40c927fc`, 77 hallazgos (0 ERROR/54 WARN/23 INFO), SHA-256 `7303128357f9bfdbb0a4cc80128a53ddb8f929c7c9926050535c6a64f868e229`. Es referencia previa a instalar, no comparación individual histórica. P06 y T2 fallback de entorno contrastados con handler exacto. [Matriz y evidencias](f2/net09-ro/F5B_REVISION_MANUAL.md).

Pendiente agrupado: operador confirma nombres de dos esquemas y una tabla expuestos; Data/TI atestigua flags/allowlists actuales sin revelar secretos; ChatGPT ejecuta el SQL exacto publicado y concluye revisión de columnas/triggers/ACL y riesgos NET-09 en Advisors. No volver a pedir aceptación de riesgo concedida. Gate y migration list siguen PASS comunicados; no dry-run/instalación aún. No modificar candidata, worker, usuarios ni hosting; NET-08 intacto y SP-12 NO-GO.


## F5B — aceptación de riesgo y revisión manual en curso

El operador comunica que Data respondió «Si correcto acepta el riesgo» y «Claro pasame al final hasta que punto llegaste del plan inicial» a la propuesta de responsables, recuperación sin respaldo y ventana. Se registra a Juan Antonio Méndez Arteaga como instalador y Alexis Casas, Data/TI, como coordinador de recuperación, con aceptación de riesgo residual sin respaldo acreditado. No se afirma restauración integral ni plazo. Ante resultado incierto se detienen escrituras y se consulta historial/catálogo; postflight fallido bloquea altas, grants y despliegue; contención NET-09 solo si procede y sus precondiciones pasan. Worker cerrado y exclusividad se mantienen. La propuesta y aceptación sustituyen los estados previos de responsable/riesgo pendientes, sin requerir repetir esa autorización.

ChatGPT comunica inventario de 7 roles, 28 membresías, 264 relación/rol, 139 políticas, 36 secuencia/rol, 558 función/rol, 9 ACL por defecto; P07/T2/P06 sin acceso directo de roles API en tablas privadas examinadas y sin vistas en el alcance. Corrigió y ejecutó el orden de la consulta relación/rol: de `ORDER BY 1,2,8` a `1,2,9`; el archivo local se corrigió solo en esa línea. No se confunde recuento con PASS semántico ni falta de UPDATE en tabla con ausencia de grant de columna `notifications.read_at`. Se preparó [consulta SELECT de columnas y triggers](f2/net09-ro/F5B_COLUMNAS_ADVISORS_SELECT.sql), no ejecutada por Codex.

Dashboard comunicado: 2/14 esquemas y 1/133 tablas expuestos, 0/177 funciones según contador, autoexposición desactivada, search path `public, extensions`; faltan nombres exactos. Contador de funciones no equivale a EXECUTE efectivo. [Matriz manual](f2/net09-ro/F5B_REVISION_MANUAL.md): `P06_QA_RO_HMAC_HEX` es obligatoria si P06 lectura está habilitada y no tiene fallback; si lectura está deshabilitada no es necesaria. `AVELIZA_T2_QA_ORIGINS` ausente usa `http://localhost:3000`, no sustituye Auth/SQL. Ambos nombres no observados en capturas; no se presume que falten ni se crean secretos. Data/TI debe atestiguar configuración sin revelar valores.

Advisors actuales comunicados: 23 RLS sin política, 2 SECURITY DEFINER ejecutables por anon, 51 por authenticated, 1 protección de contraseñas filtradas y 0 ERROR. Las dos funciones anon versionadas devuelven `trigger` y operan como triggers de granja y kilometraje; no se declaran inocuas sin revisar ACL, CREATE/TRIGGER/TEMP y rutas SQL. Falta snapshot individual histórico: conservar línea base actual y clasificar riesgos relevantes sin afirmar igualdad histórica por recuento. No modificar grants o configuración por estos hallazgos en F5B.

Se mantiene PASS del gate, migration list y corte de 90. No se ejecutó dry-run ni instalación. Evidencia pendiente agrupada: nombres exactos de esquemas/tabla, revisión semántica focalizada de ACL/RLS/columnas/triggers y Advisors, y atestación de flags/allowlists sin secretos. Tras cerrar esos controles y mantener worker/exclusividad, comunicar comando de dry-run; no repetir QA ni pedir nuevamente la aceptación ya concedida. NET-08 intacto; SP-12 NO-GO.


## F5B — revisión manual consolidada; dry-run aún no ejecutado

ChatGPT comunica nueva lectura: 89 versiones y MD5 `89b720a5218e6a3374cece9edd474168`, worker SQL cerrado, cero leases vigentes, cero tablas sin RLS en public/storage, 62 políticas y ausencia del rol y las dos RPC NET-09; exposición efectiva no obtenida del catálogo. No se interpreta el conteo de políticas como comparación semántica ni cero leases como prueba de drenaje externo. Permanecen vigentes el gate `NET09_PREFLIGHT_GATE_PASS` y `migration list` 89 remotas más única candidata pendiente, comunicados por el operador.

[Revisión manual unificada](f2/net09-ro/F5B_REVISION_MANUAL.md) y [consultas de catálogo preparadas](f2/net09-ro/F5B_REVISION_MANUAL_SELECT.sql): ACL, membresías, RLS, propietarios, funciones y vistas; matriz de nombres de flags y allowlists derivada de handlers certificados sin valores secretos; evidencia Dashboard de exposición y comparación individual de Advisors; planes de parada y recuperación. Las consultas nuevas no se han ejecutado y la comparación humana no está cerrada. Se verificaron los hashes de los archivos Edge disponibles y 14 del handoff privado sin publicar bundles.

[Dry-run preparado](f2/net09-ro/F5B_DRY_RUN_PREPARADO.ps1) ahora exige salida exacta `NET09_F5A_CUT_VERIFIED_PASS count=90` y código 0 antes de solicitar contraseña o invocar CLI. Prueba focalizada con mocks locales: rechaza 89, marcador alterado y salida de error, acepta 90 hasta el punto de contraseña; no se invocó CLI ni red. La copia usada por migration list contenía un único metadato temporal `cli-latest`; se retiraron ese archivo y su directorio vacío tras verificar su contenido, y la copia real volvió a pasar con 90. La candidata permanece intacta y no se hizo dry-run o instalación.

Data/TI gestiona ventana/exclusividad, confirmación de Alexis, estrategia de recuperación y aceptación del riesgo de la excepción de respaldo solicitada. No ejecutar dry-run hasta cerrar los controles correspondientes ni instalar mientras falte cualquier condición de parada. No activar worker, crear usuarios, consultar datos comerciales ni desplegar. NET-08 intacto; SP-12 NO-GO.


## F5B — migrador de lectura verificado; dry-run preparado

El operador comunica `NET09_PREFLIGHT_GATE_PASS` y código 0 en PSQL Session pooler con la identidad prevista; separadamente ejecutó [migration list](f2/net09-ro/F5B_PRUEBA_MIGRADOR.ps1), informó `F5B_MIGRATION_LIST_EXIT=0`, 89 versiones remotas coincidentes y `20261128194132` como única pendiente local. La CLI 2.117.0 aceptó el canal Session pooler/TLS y autenticación temporal para esa lectura. No es ejecución de Codex, no es dry-run, no acredita por sí sola la identidad interna de la sesión de CLI ni garantiza aplicación.

El [dry-run](f2/net09-ro/F5B_DRY_RUN_PREPARADO.ps1) está preparado con `--dry-run --skip-vault`, no ejecutado; debe ejecutarse solo tras los controles de ventana y revisión de exposición, ACL/RLS, autorización runtime y drenaje correspondientes. Confirmar salida inequívoca de una sola migración. El dry-run enumera pendientes y no certifica ejecución del SQL. No se efectuó instalación ni cambio productivo.

Data solicitó omitir el respaldo inexistente: excepción solicitada, no respaldo ni recuperación acreditados. Alexis Casas sigue propuesto y sin confirmación como responsable. El [análisis de conexión y riesgo](f2/net09-ro/F5B_CONEXION_Y_RIESGO.md) distingue dump parcial de recuperación de infraestructura y desactivación NET-09. Antes de cualquier aplicación deben resolverse aceptación explícita del riesgo o respaldo utilizable, responsable/estrategia de recuperación, ventana y controles pendientes. No activar worker, dar altas, conceder rutas ni desplegar. NET-08-QA intacto; SP-12 NO-GO.


## F5B — gate de operador superado; migrador y recuperación pendientes

El operador comunica que configuró y verificó `net09_f5b` mediante Session pooler IPv4/TLS verify-full y CA oficial; PSQL 18.6, servidor 17.6, `current_user=session_user=postgres`, base postgres, 89 versiones/MD5 esperado y worker SQL cerrado. Informó después `NET09_PREFLIGHT_GATE_PASS`, `EXIT_CODE=0`, desde su terminal con contraseña interactiva. Es evidencia reportada por el operador de esa sesión, no una ejecución de Codex ni validación automática de la conexión que use Supabase CLI.

Se preparó [lectura separada del migrador](f2/net09-ro/F5B_PRUEBA_MIGRADOR.ps1) para ejecución local por el operador: `supabase migration list`, Session pooler, certificado verificado y contraseña temporal en entorno del proceso, sin contraseña en URL ni argumentos. Sintaxis revisada; **aún no ejecutada**. Si falla o requiere autenticación inesperada, parar y no insistir. Debe confirmarse historial remoto de 89 y candidata única local pendiente. No hay dry-run ni instalación.

Data solicitó omitir respaldo inexistente; no consta respaldo verificable ni recuperación integral. Alexis continúa propuesto, no confirmado. Es indispensable acordar responsable, estrategia posterior al commit y aceptación explícita del riesgo o un respaldo utilizable, además de exposición de esquemas, ACL/RLS, flags/allowlists y drenaje. La [guía de conexión y riesgo](f2/net09-ro/F5B_CONEXION_Y_RIESGO.md) distingue backup, dump parcial y desactivación. No instalar, activar worker, crear usuarios ni desplegar; NET-08 intacto y SP-12 NO-GO.


## F5B — diagnóstico comunicado y conexión del instalador pendiente

Data comunica ausencia de cambios, worker desactivado por variable y solicitud de omitir respaldo inexistente. No hay respaldo acreditado; la excepción solicitada no es recuperación. Juan Antonio Méndez Arteaga es instalador; Alexis Casas sigue propuesto, sin confirmación de responsabilidad. La aplicación permanece detenida hasta resolver responsable, estrategia y aceptación de riesgo/respaldo, ventana/exclusividad y preflight completo.

ChatGPT comunica PG17.6, 89/MD5 `89b720a5218e6a3374cece9edd474168`, 12/12 hashes previos, ausencia de objetos/perfiles NET-09, worker SQL cerrado con cero EXECUTE de service_role, cero leases no vencidos y consultas activas identificadas; 13 tablas P07 RLS/FORCE RLS, roles/ACL Auth revisados, y conexión administrativa postgres/postgres. Las 15 Edge conservan hashes de paquete; 14 JWT=true y la excepción QA-read=false; Advisors 0 ERROR, 54 WARN, 23 INFO, solo cotejo de recuentos. No se infiere exposición ni configuración runtime completa por esos hashes, y cero actividad identificada no prueba drenaje externo absoluto.

Esta sesión no ha accedido a PostgreSQL alojado ni ejecutado gate o dry-run. La CLI 2.117.0 admite `--db-url`, `--skip-vault` y `--dry-run`; `pg_dump` 18.6 está instalado pero no se generó ni verificó un dump. La [guía de conexión y riesgo](f2/net09-ro/F5B_CONEXION_Y_RIESGO.md) recoge Session pooler IPv4 y autenticación local privada sin secretos en chat, y distingue backup físico, dump lógico parcial y desactivación NET-09. No se ha verificado que la CLI migradora utilice el servicio/contraseña de libpq sin exposición. La candidata conserva SHA-256 LF `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383`; corte aislado 90 verificado. Coordinación leída en `7dada0e531a7760c170c0fb77f4c5305e9fc84f5`.

Siguiente acción: el operador prepara conexión privada Session pooler y confirma su disponibilidad sin comunicar credenciales; Data/TI resuelve recuperación y riesgo. Después ejecutar gate como instalador y completar exposición, ACL/RLS, configuración y worker drenado; dry-run solo cuando correspondan sus precondiciones. No aplicar migración, activar worker, crear usuarios, consultar datos comerciales ni desplegar. NET-08 intacto y SP-12 NO-GO.


## NET-09 F5B — intervención detenida antes de preflight conectado

Data/TI comunicó autorización general para proceder directamente en producción en el orden NET-09 y luego PERSIST-07; F5B comprende solo preflight, instalación exacta y postflight. Juan Antonio Méndez Arteaga es responsable de instalación mediante Codex; Alexis Casas es responsable de recuperación **propuesto, pendiente de confirmación**. La ventana comienza solo cuando estén acreditadas exclusividad y condiciones; aún no se ha confirmado ventana efectiva. Se requiere respaldo utilizable y plan de recuperación, configuración efectiva del worker, ausencia de ejecuciones activas y cambios concurrentes. La autorización no sustituye esos gates ni incluye F5C/F6 o D3.

Puntas verificadas: NET-09 `6b3ea827f9c473afc024e70f9bd8f0ea35b8735d`; coordinación `5a150152f7aeb58c6a814ace0a38827d0bb83713`. La candidata conserva blob `10298f4b0f81c6936dc1cae17468f4962b9f423d` y SHA-256 LF `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383`; el blob Git coincide byte a byte con el archivo de la copia aislada de 90 archivos, verificada con `node scripts/qa/net09F5aInstallCut.mjs verify`. No se cambió la candidata ni se repitió QA.

El operador comunica que ChatGPT reconfirmó por lectura 89 migraciones, `worker_control.enabled=false` y cero EXECUTE efectivos de service_role sobre las funciones worker_step identificadas. La observación anterior de MD5 `89b720a5218e6a3374cece9edd474168` se conserva como corte previo, no como nuevo resultado de esta sesión. La CLI administrativa de esta sesión devolvió HTTP 403 al listar Edge y metadatos de backup; `supabase db query --linked --project-ref` no abrió conexión por falta de ruta IPv4 enlazada. No se intentó modificar permisos ni enlazar el proyecto. No se ejecutó el gate F3D, dry-run, migración ni postflight; versión PostgreSQL, ACL/RLS/Advisors, configuración efectiva, respaldo y catálogo de ventana siguen sin acreditar aquí.

Se preparó [diagnóstico SELECT](f2/net09-ro/F5B_DIAGNOSTICO_SELECT.sql) para la conexión administrativa legítima existente de ChatGPT: inventario auxiliar, hashes previos y lease de worker. Cero leases o consultas visibles **no acredita por sí solo** ausencia de actividad; Data/TI confirma drenaje y exclusividad. Ejecutar también el inventario completo y Advisors/Edge por canal autorizado. El diagnóstico no sustituye `preflight_f3d_gate_solo_lectura.sql`, que exige identidad y privilegios del instalador y debe ejecutarse en la conexión prevista antes de cualquier dry-run o instalación. No revelar secretos ni datos comerciales.

Siguiente acción: confirmar formalmente a Alexis, respaldo utilizable y recuperación, ventana exclusiva, worker desactivado en configuración y sin actividad; habilitar al operador un canal administrativo legítimo de lectura y una conexión de instalador para el gate. Si cualquier control difiere, parar y revisar el alcance. No activar worker, crear usuarios, conceder rutas, hacer deploy ni modificar NET-08. SP-12 permanece NO-GO.


[Run 46187525554](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46187525554), SHA `f70416f1e7416059c41a23f6c62cd91642d50f7f`: **PASS** focalizado de tipos Vite, navegador con origen sintético/red bloqueada e inspección del bundle y cabeceras propuestas; no se desplegó.

El primer run de frontend [46187392970](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46187392970) falló porque el directorio de inventario `dist` no existía en el runner limpio; se corrigió la creación del directorio de QA. No hubo despliegue.

## NET-09-RO F5A — preparación local, 28/11/2026

Responsable de ejecución, recuperación y ventana: por designar por TI/Data. Base `7ee8a9d0e9dd5c830b589f061a34aff283e6867d`, rama de revisión `review/net09-ro-f3b-pg17`; coordinación de solo lectura `e5c2810ba7d3cca5a504f4fe3b12a291a9623162` con C1/C2 cerrados y C4 actual. **Preparado para coordinación de D2; no autorizado para ejecutarla.** No se instaló en alojamiento, consultaron datos comerciales ni desplegó.

[Corte/manifiesto y ventana](f2/net09-ro/F5A_PAQUETE_OPERATIVO.md) ([manifiesto](f2/net09-ro/F5A_MANIFIESTO_CORTE.txt)): 89 migraciones canónicas exactas y una candidata promovida solo en copia aislada, hash LF `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383`; alteración deliberada del archivo rechazada. Copia sin vínculo productivo ni publicación. CLI 2.117.0 confirma `--dry-run` y `--skip-vault`; no se ejecutaron conectados.

Alta y grants sintéticos: Auth/PostgREST local PG17, perfil nuevo inactivo/sin asociaciones ni grants, rol dedicado directo, activación, concesión individual con vencimiento, alcance cruzado denegado, vencimiento finito/duplicado/revocación y recuperación: PASS. Plantillas probadas solo con valores sintéticos. TI debe confirmar canal Auth que permita la secuencia y nombrar responsables; si no existe, parar y decidir cambio mínimo.

Hosting separado propuesto: `vite.t1-local.config.ts` excluye el adaptador mock y usuarios de ejemplo solo del build aislado; no cambia Auth compartido ni NET-08. Navegador con origen sustituido por loopback solo en build QA y servicios externos bloqueados: PASS de Auth ficticio, siete columnas, una RPC por acción, denegación y respuesta tardía. Escáner sintético PASS y CSP/cabeceras preparadas, sin desplegar. TypeScript focalizado pasó; `tsc --noEmit` global falla en fixture Deno P06 preexistente. El build QA no certifica el artefacto conectado futuro. [Guion F6](f2/net09-ro/F6_GUION_CERTIFICACION.md).

Próxima acción: presentar D2 consolidada y coordinar responsable/ventana, worker detenido y configuración efectiva. Dry-run y aplicación solo tras autorización; preflight/postflight y recuperación según el paquete. NET-08-QA intacto; SP-12 NO-GO; D3 independiente.


## NET-09 F3D.1 — cierre de evidencia y solicitud D2

**GO para presentar D2, sin autorización de ejecución.** ChatGPT comunica historial alojado de 89 versiones (MD5 `89b720a5218e6a3374cece9edd474168`), worker SQL cerrado, sin EXECUTE de service_role sobre worker_step y sin RPC NET-09 instaladas; 13 hashes de paquete anteriores sin cambios, verify_jwt de 15 funciones, y seis archivos P07 alojados iguales al corte Data. Se cotejaron localmente los seis blobs Git del commit `55aea0dcd5d8784455a7cafaf1237f998b8be01e`; F3D ejecutó las barreras de tres archivos y sustituyó tres módulos posteriores por espías. El dictamen NO-GO de F3D más abajo queda como historial.

Solicitud y límites en [D2](f2/net09-ro/F3D1_SOLICITUD_D2.md); [matriz Edge](f2/net09-ro/F3C_EDGE_ALCANCE.md). No se realizó dry-run conectado. En la ventana detener ante historial/código/configuración distintos, control SQL o worker abierto, o evidencia incompleta. Los valores runtime no se infieren de los hashes y no se consultaron secretos. NET-08-QA intacto; SP-12 NO-GO; D3 será independiente.

Para coordinación compartida, conservar como referencia el commit de planificación `0c8c766b5ef33dd6fc2ff73496e87543b95fddab`; no se modifica esa rama. Data comunica como aprobada la retención permanente de cabeceras, detalles, versiones, correcciones y auditoría; 12 meses para incidencias resueltas e historial de sincronización; 90 días para recibos sujetos a recuperación segura; journal pendiente hasta procesarlo y último cursor válido por lista. Data mantiene responsabilidad del worker y retención; no se implementan eliminaciones automáticas ni se activa el worker.


[Run 46184247816](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46184247816), SHA `f1c89524cc893d6834a1fe5363855caefb3b2234`: **PASS** del workflow diferencial en Supabase local PG17/CLI 2.117.0; confirmó SHA-256 de la candidata, 89→90, gates y Auth/PostgREST con denegación P07 y alcance T1. Se sustituyeron 14 semillas históricas por valores sintéticos en la copia temporal. Marcadores `NET09_F3D_PG17_89_TO_90_DIFFERENTIAL_PASS` y `NET09_F3D_AUTH_POSTGREST_SCOPE_AND_P07_PASS`. No verifica despliegue alojado.


## NET-09 F3D — continuidad 28/11/2026

Trabajo aislado basado en NET-09 `e69e39f0d906247d6dcab26f954842b1012bc61b` y corte Data `55aea0dcd5d8784455a7cafaf1237f998b8be01e`; 87 blobs previos idénticos y dos canónicos añadidos. Candidata F3D `20261128194132_net09_ro_f3d_candidate.sql`, SHA-256 `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383`, admite solo 89 versiones con MD5 `89b720a5218e6a3374cece9edd474168`; permanece fuera del flujo automático. La candidata F3C anterior no sirve para el historial de 89 y queda como evidencia histórica.

Stack local PG17: 89→90 con migrador normal, drift rechazado, worker cerrado y Auth/PostgREST sintéticos con controles P07 y ámbito NET-09. Las Edge nuevas fueron probadas offline desde Git sin red; no se pudo cotejar el despliegue/configuración actual porque el CLI administrativo devolvió 403. Dictamen **NO-GO para solicitar D2** hasta resolver esa dependencia y confirmar otra vez el historial real. Ver [matriz](f2/net09-ro/F3C_EDGE_ALCANCE.md) y [paquete D2](f2/net09-ro/F3C_D2_PENDIENTE.md). NET-08 y SP-12 no cambian; no se autoriza instalación ni despliegue.


Consulta el [roadmap](ROADMAP.md) y el [estado global](PROJECT_STATUS.md). Elige el frente de trabajo y revisa su rama, entorno y autorización antes de continuar.

| Frente | Handoff |
| --- | --- |
| F2 · SharePoint | [Diagnóstico delegado y condiciones del piloto conectado](handoff/F2_SHAREPOINT.md) |
| F2 · Almacén y despacho | [Recepción, HMI, stock y despacho](handoff/F2_WAREHOUSE_DISPATCH.md) |
| F2 · Permisos y RLS | [Permisos operativos, autorización y QA transaccional](handoff/F2_PERMISSIONS_RLS.md) |
| F2 · Balanzas | [Lectura, captura supervisada y recuperación](handoff/F2_SCALES.md) |

Cada frente actualiza su propio handoff. Para mantenimiento y operaciones remotas, aplica [AGENTS.md](../AGENTS.md).
