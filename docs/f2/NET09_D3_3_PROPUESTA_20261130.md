# Propuesta D3.3 — revisión e integración gobernada, no autorizada

## D3.3B.2 — diagnóstico desechable por etapas

El run `46508887467` pasó frontend y falló en PG17 con exit 1 sin identificar el comando; la salida del arranque fue redirigida y el archivo temporal no se conservó. No se ha establecido la causa raíz. La CLI 2.117.0 se mantuvo y se consultó su ayuda para start, status y stop. La documentación oficial contempla una red Docker con binding de loopback mediante `--network-id`.

El workflow descompone CLI/Docker, arranque, estado JSON privado, endpoints, binding e identidad PG17/89, diferencial 90, Auth/PostgREST, autorización y limpieza. El diagnóstico del arranque emite únicamente categorías fijas; no se imprime el log privado. El estado se interpreta como JSON, no como shell; las URLs y los puertos se validan antes de ejecutar SQL. La red usa identificador de ejecución y etiqueta propios, con binding local exigido; no se acepta 0.0.0.0. El stop, contenedores, volúmenes, red y archivos temporales se comprueban sin limpieza global. El resultado del nuevo CI debe registrarse externamente sin crear otro HEAD sin certificar. Las pruebas PG17 previas no se repitieron en local; no se modificaron migraciones ni scripts PG17.

## D3.3B.1 — corrección focalizada del workflow

La publicación D3.3A creó la rama candidata en el SHA `41e3999b7a42f07fe6abd5f421477d0a146962ff`. El run `46505173810` terminó en failure sin crear jobs; el mensaje interno de rechazo no estaba disponible por la API consultada. Se confirmó por documentación oficial que `runner` no está permitido en `jobs.<job_id>.env`; esto constituye un defecto y una explicación probable, no una atribución confirmada del rechazo concreto.

El job desechable inicializa sus dos rutas mediante `GITHUB_ENV` desde `RUNNER_TEMP` en su primer step; comprueba las rutas antes de usarlas. La limpieza `always()` exige ruta temporal exacta, archivo de configuración e identidad local, y tolera inicialización fallida. Se conservan las guardias de destino, permisos, triggers, migraciones y fixtures. La guardia estática comprueba inicialización, orden y limpieza. `actionlint` 1.7.12, obtenido de la release oficial y comprobado con su archivo de SHA-256, pasó; también pasaron la guardia y `bash -n` de los siete bloques. La ausencia local de ShellCheck limita el análisis de shell. No se repitió PG17: sus inputs no cambiaron. Los resultados del nuevo run corresponden al SHA del commit que contiene este texto y deben registrarse tras su ejecución; no se presupone PASS.

**Estado:** propuesta para revisión posterior; no ejecutar push, PR, Actions, merge ni deploy desde este documento. El candidato local sigue en `integration/f2-net09-persist07-candidate-20261130`; obtener el SHA exacto con `git rev-parse HEAD`. `origin` apunta al repositorio local protegido y **nunca debe usarse como destino de push**.

## Destino y publicación de rama

1. Con autorización explícita y alcance documentado, revalidar los seis heads, worktree protegido, SHA candidato, estado limpio, datos permitidos y ausencia de secretos. Si cambió cualquiera, parar y evaluar. Verificar que la rama remota de revisión elegida aún no exista; no forzar ni reemplazar otra rama.
2. El repositorio GitHub previsto es `baltrekconsultoria/Aveliza-SAAS-v2`, confirmado por las lecturas previas. Verificar identidad y URL por canal autorizado; en el candidato independiente, proponer un remoto de revisión separado `github-review`, sin alterar `origin`. Añadirlo y publicar un SHA concreto a una rama nueva solo después de la autorización. No almacenar token en URL, argumentos o Git.
3. Antes del push, revisar los triggers exactos del SHA y la configuración efectiva de GitHub y Netlify, incluidos integraciones externas, protección de ramas y auto publishing. `netlify.toml` del candidato contiene `ignore = "exit 0"`, pero no acredita por sí solo la configuración o comportamiento efectivo del sitio. No usar rama publicadora existente.

## Workflows y CI requeridos

En el corte local inspeccionado, `net09-f3d-pg17.yml` y `net09-f5a-frontend.yml` escuchan la rama histórica NET-09 y `workflow_dispatch`; `net09-persist07-integrated-offline.yml` escucha la rama Data y `workflow_dispatch`; la suite R7 escucha ramas QA concretas. No se observó que esos filtros de push nombren la rama candidata. `hostinger-release.yml` se activa por PR hacia `development` con rutas relevantes o manualmente y empaqueta un artefacto; otros workflows tienen permisos `contents: write` para ramas específicas. Estos hechos son del árbol local, no garantía de la configuración remota ni de la ausencia de otros disparadores o integraciones.

Preparar y revisar una variante CI aislada con `contents: read`, sin secretos de plataforma ni pasos de deploy, que fije `GITHUB_SHA` y use imágenes/herramientas fijadas. No ejecutar ciegamente workflows históricos: F3D espera 89 archivos en árbol, pero el candidato tiene 90 y la formal ya está versionada. La variante debe:

1. Verificar 90 nombres/orden/unicidad y los tres blobs. Preparar en directorio temporal exclusivo los 89 anteriores con `d32b1Prepare89.qa.mjs`, normalización LF y semillas sintéticas; no editar las migraciones Git. Usar PostgreSQL 17 y Auth/PostgREST desechables con identidad/puertos verificados y sin proyecto enlazado.
2. Reconstruir las 89, verificar historial y worker OFF, ejecutar el diferencial que aplica solo la formal al stack temporal, comprobar 90 y postflight; ejecutar suites de Auth, ACL/RLS, expiración, revocación, límites, P06 OFF y P07. Revisar rutas, fixtures, CLI y guards antes de adaptar `d32b1RunLocal.ps1`, que contiene rutas y puertos Windows específicos; no copiarlo ciegamente a Linux. La suite de servicios requiere ejecutarse una vez en base limpia y después la de autorización, que depende de sus datos sintéticos.
3. Ejecutar npm ci revisado, lint, build R7 y pruebas focalizadas/montadas, auditoría del grafo NET-09 y build de convivencia con configuración sintética. Adaptar la ruta de navegador del runner y los tests de cabeceras sin interpretar el servidor local como Netlify. Registrar SHA, resultados y límites; ningún secreto o dato comercial en logs/artefactos.
4. Mantener acciones de empaquetado/subida separadas de despliegue y revisar cada workflow y sus permisos antes de habilitarlo. La publicación del commit y la ejecución de Actions son autorizaciones separadas; si los resultados divergen, detener D3.3 y corregir/revisar localmente.

## Revisión e integración

Revisión independiente de diffs, migraciones por blob, origen de cada conjunto, PERSIST-07 y fuentes separadas, seguridad Auth y controles de convivencia. Resolver bloqueos y repetir pruebas afectadas sobre el SHA final. Una eventual propuesta de integración debe identificar base, SHA, responsables y riesgo de conflictos; **no fusionar development** en esta etapa. Los resultados locales y un CI verde no equivalen a aceptación funcional integral.

## Gate posterior de artefacto alojado

Diseñar y revisar primero rutas, CSP sin solapamiento inseguro, Functions/Edge, PWA/caché y aislamiento de configuración. La [documentación de Netlify sobre cabeceras](https://docs.netlify.com/manage/routing/headers/) distingue contenido estático de respuestas de Functions y señala que las declaraciones pueden ser globales; la [documentación de redirecciones](https://docs.netlify.com/manage/routing/redirects/redirect-options/) exige revisar precedencia. La configuración sintética local no demuestra comportamiento alojado.

Antes de un eventual draft: autorización específica para destino, privacidad, identidad, datos y ventanas; revisión de auto publishing y deploy actual; build identificado sin secretos, plan de recuperación practicable y protección comprobada sin sesión antes de datos. Solo después del permiso de deploy, certificar HTTP efectivo y smoke de NET-08/NET-09. La evaluación por Roberto y la aceptación de tráiler → Hoja → Tablero → Pesadas siguen independientes y pendientes.
