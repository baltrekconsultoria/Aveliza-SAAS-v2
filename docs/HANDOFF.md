# Continuidad por frente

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
