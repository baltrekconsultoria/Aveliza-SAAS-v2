# Estado del proyecto Aveliza

## NET-09 — F6 parcial, 29/11/2026

Identidad, recorrido positivo y persistencia/logout en Chrome alojados comunicados PASS; revocación conservada, cero grants activos y cero sesiones. Negativo durante grant vigente no concluyente; limpieza de datos comerciales y respuesta tardía reales no acreditadas. Conformidad funcional preliminar comunicada, alcance por precisar; aceptación técnica de seguridad Data/TI y aceptación funcional integral pendientes por separado. [Preflight documental D3.0](f2/NET09_D3_0_PREFLIGHT_20261129.md) preparado; D3 bloqueado. Ver [matriz F6](f2/NET09_F6_MATRIZ_Y_F7_20261129.md) y [entrega F7 y revisión de integración](f2/NET09_F7_ENTREGA_INTEGRACION_20261129.md). F6 integral y promoción pendientes de evidencias o aceptación explícita; desactivación del viewer preparada, no ejecutada. NET-08 conservado según último cotejo; P07 cerrado, P06 OFF, SEC-01 y D3 separados. Las secciones fechadas inferiores registran cortes históricos.

**Corte de coordinación: 28/11/2026.** Documento de seguimiento; no es autorización de instalación, activación ni publicación. Se conserva la fotografía del 26/11 más abajo como histórica.

## F5C/F6 — cierre de jornada 28/11/2026 (build local PASS)

F5B cerrado técnico/documental: candidata formal en supabase/migrations con blob 10298f4b0f81c6936dc1cae17468f4962b9f423d, 90 versiones. Data respondió «Ok procede» y pidió reutilizar el sitio Netlify existente, sin nuevos ambientes/sitios permanentes; publicación allí mismo condicionada al PASS, sin promoción D3 automática. Operador confirmó sitio avelizafase2, CLI 27.20.1 autenticada vía npx/keychain, ID f75f1430-911a-4376-9ed2-bfda2fdf50f2. Dashboard: producción Public, previews Private; preview anterior denegó acceso en incógnito con invitación Netlify requerida; NET-08-QA publicado ID 6b09a92c27f5016e74ad7399, no reversión ensayada. Rama producción qa/f2-r7-netlify-standalone-20261124, branch deploys solo producción, previews PR contra ramas habilitadas, auto publishing ON/build Active, sin variables de entorno a nivel proyecto según Dashboard. No modificar rama/configuración global; coordinar estabilidad con Data antes del draft. El contexto deploy-preview no garantiza privacidad del draft manual: comprobar nuevo URL en incógnito, acceso autorizado, cabeceras, ausencia de Functions/Edge ajenas, y mismo deploy publicado antes/después. No usar --prod ni --prod-if-unlocked.

Operador ejecutó F5C_BUILD_LOCAL.ps1: Vite 6.4.6, 1748 módulos, F5C_BUNDLE_FOCUSED_SCAN_PASS y F5C_BUILD_LOCAL_PASS_NO_DEPLOY. Clave publicable introducida localmente, no compartida. Artefacto dist/t1-local local regenerable desde código y scripts; no subir bundle/clave ni parámetros privados a Git. HEAD implementación verificado `912a1a33f3093d9519d8604487a06fc5cb768fff`; F5C_PREPARAR_DRAFT.ps1 publicado, no ejecutado. Próximo paso: ejecutar preparación local (sin deploy), coordinar estabilidad de rama productiva, verificar comando y realizar draft privado en sitio existente; después delimitar identidad/caso positivo/negativo y administrador por canal privado, alta/rol/activación, concesión 2h solo cuando hosting listo, F6 y revocación/logout. Cuota restante comunicada 17%; jornada cerrada sin draft, altas ni concesiones según operador/Codex. P07 cerrado, P06 OFF con salvedad runtime, SEC-01 backlog; D3 independiente. No repetir F5B ni migraciones. No prueba funcional real hasta F6. Data puede retomar desde las ramas remotas y regenerar artefacto local sin depender de secretos o archivos privados de otro operador.

## F5B — instalación productiva y postflight PASS, 28/11/2026

Operador ejecutó el script publicado en `b7001eb7a90a2cfed3bbf686edf50d7b27b7c738`, confirmó VENTANA y aplicó exclusivamente `20261128194132_net09_ro_f3d_candidate.sql` mediante CLI 2.117.0. Preflight y ausencia leases PASS antes y después del dry-run, corte 90, `F5B_APLICACION_EXIT=0`, `F5B_APLICACION_CLI_OK_POSTFLIGHT_OBLIGATORIO`. Postflight operador: `NET09_F3D_POSTFLIGHT_GATE_PASS`, `NET09_F5B_POSTFLIGHT_COMPLEMENT_PASS`, `F5B_POSTFLIGHT_EXIT=0`. SELECT independiente ChatGPT: 90 versiones, MD5 `b2213366de1c171b29a4ea7e1ce423fe`, versión candidata exactamente una; 0 perfiles net09_viewer, 0 route_grants, worker SQL false, 0 leases vigentes y 0 EXECUTE efectivos service_role en worker_step identificadas, 13 tablas P07 FORCE RLS, 0 tablas public/storage sin RLS. Rol lector NOLOGIN/NOINHERIT/NOSUPERUSER/NOBYPASSRLS/NOCREATEROLE/NOCREATEDB/NOREPLICATION; route_grants RLS/FORCE y sin SELECT/INSERT/UPDATE/DELETE efectivos en roles API. Dos wrappers públicos invoker con EXECUTE authenticated y no anon/service_role; cuatro funciones privadas instaladas con ACL esperadas, siete políticas NET-09 presentes incluida restrictiva notifications. P06 tres controles SQL OFF. Advisors 77/77 claves iguales a referencia 05ff7b3, cero agregadas/retiradas (0 ERROR/54 WARN/23 INFO); 15 paquetes Edge conservan hashes y versiones del corte previo, no acredita valores runtime. Sin consultas comerciales ni altas. F5B técnico PASS; falta cierre documental Codex y conciliación exacta de migración instalada en Git (no reescribir historial). F5C/F6 siguiente, únicamente identidad individual y alcance comercial/hosting autorizados, sin publicar definitivamente D3. P07 permanece cerrado hasta certificación propia. SEC-01 conserva salvedades runtime y mínimos privilegios. Recuperación sin respaldo acreditado mantiene riesgo aceptado. No afirmar certificación funcional real antes F6.

## F5B — dry-run conectado PASS, 28/11/2026

Operador ejecutó F5B_DRY_RUN_PREPARADO.ps1 del corte de revisión `c704ff713a6bdaf5f71f42aab4c7f418aef252eb`: `NET09_F5A_CUT_VERIFIED_PASS count=90`, `DRY RUN: migrations will not be pushed to the database`, única candidata `20261128194132_net09_ro_f3d_candidate.sql`, `F5B_DRY_RUN_EXIT=0`, CLI 2.117.0. SELECT posterior de ChatGPT confirma 89 versiones, MD5 `89b720a5218e6a3374cece9edd474168`, worker SQL false, 0 leases vigentes, 0 EXECUTE efectivos de service_role en worker_step identificadas, 0 RPC NET-09. No aplicación. Candidata blob `10298f4b0f81c6936dc1cae17468f4962b9f423d`, SHA-256 LF `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383`. Dictamen Codex favorable al dry-run con salvedades; siguiente decisión instalación exacta bajo D2, exclusividad vigente, controles materiales evaluados y recuperación coordinada con Data (sin respaldo acreditado). No confundir dry-run con autorización automática de aplicación. No altas, concesiones, deploy ni worker hasta postflight conforme y alcance correspondiente.

Coordinación de seguridad: registrar **SEC-01** como backlog independiente propuesto por chat Data y adoptado en esta rama documental: auditar configuración efectiva de Edge/pilotos, orígenes y fallbacks, allowlists frente a autorizaciones históricas, pruebas positivas/negativas autorizadas, residuos QA y mejoras de mínimos privilegios (incluido TEMP/TRIGGER). P06 Cloud permanece OFF con salvedad de flags Edge no observados. No cambiar secretos ni permisos por este registro; si aparece vulnerabilidad material reevaluar GO correspondiente. No sustituye planificación P07.3B.5C.1E.4 ni D3. La separación del backlog no acredita por sí sola valores runtime ni autoriza instalación.

## F5B — comprobaciones exactas y exposición confirmada, 28/11/2026

- Operador confirmó Dashboard: `public`, `graphql_public`, única tabla `public.farm_reference_media`, autoexposición OFF, search path public/extensions (captura previa). No se modificó Data API.
- SQL exacto `docs/f2/net09-ro/F5B_COLUMNAS_ADVISORS_SELECT.sql` en `0c9d251a1ccdef2937066770982e9d031ad49cd8`, blob `4d7a960148a8a22df01920fa53832fd018bfd602`, cinco SELECT ejecutados por ChatGPT: 255 filas columnas, 6 función/rol, 2 triggers, 3 roles API, 0 CREATE esquemas persistentes. notifications UPDATE por columna read_at confirmado. Ambas funciones RETURNS trigger, postgres SECURITY DEFINER, search_path vacío, EXECUTE efectivo en tres roles API, MD5 farm `bb180b9c6e4a9346112a8080c8e7f3eb`, mileage `ed8205360eba3320cce4eb3323d1d558`. Los tres roles API NOLOGIN, TEMP=true, TRIGGER en farm_reference_media=true y vehicle_mileage_fuel_logs=false. No prueba SQL arbitrario por API; evaluar alcance efectivo y conservar como hallazgo, no aplicar cambios generales de ACL. Cuerpo farm protege inmutabilidad; mileage lee última lectura confirmada bajo definer. No ejecutar pruebas de explotación productivas.
- Advisors actuales 77/77 claves individuales iguales a baseline `05ff7b3...`, 0 agregados/retirados; no acredita igualdad de descripciones ni cierre de hallazgos.
- Historial P06 (docs/persist06/PERSIST06_CLOUD_RO_ACTIVATION_CHECKLIST.md, corte 0c9d251a y Data integrado 55aea0d): 25/11 cierre documentado READ/WRITE Edge=0, retirada HMAC tras pruebas, transición P07 Cloud OFF. SQL actual corroborado: controles RO/RW/evidence=false, 0 filas de claves de firma por canal (solo COUNT), 0 admisiones RO/RW vigentes, 0 roles aveliza_p06_cloud_* LOGIN. No acredita valor Edge actual. Capturas anteriores mostraban flags presentes y HMAC no observado. Data refiere auditoría aún sin atestación de valores; no asumir PASS runtime ni activar, sobrescribir o añadir secretos. Falta atestación de origen/allowlists/flags y evaluación de hallazgo TEMP/TRIGGER. Historial alojado 89 MD5 89b720a5218e6a3374cece9edd474168, P07 worker SQL false, 0 leases vigentes. Mantener bloqueada instalación; dry-run pendiente. No se ejecutaron endpoints ni escrituras productivas.

## F5B — aceptación de riesgo y evidencia previa, 28/11/2026

Data respondió afirmativamente a la propuesta de coordinación de recuperación, aceptación de riesgo sin respaldo y exclusividad, solicitando actualización final del plan; interpretación contextual comunicada por operador. No hay restauración integral acreditada. Instalador Juan Antonio; coordinación recuperación Alexis/Data-TI. El gate F3D y migration list pasaron según operador (89 remotas y única candidata 20261128194132); dry-run no ejecutado. HEAD implementación observado `9e3384cad5c50ab4f08f71ee3722a955402d1051`. Revisión manual: 139 políticas, 264 relación/rol, 558 función/rol; consulta de relaciones requirió corregir ORDER BY 1,2,8 a 1,2,9 (42883), ajuste comunicado a Codex, no candidato modificado. Dos avisos anon corresponden a funciones RETURNS trigger con un trigger no interno cada una, no RPC ordinarias. Referencia individual saneada previa a instalación: `docs/f2/net09-ro/F5B_ADVISORS_BASELINE_SANITIZED.json` (77 claves, sin datos de filas ni secretos). No existe comparación histórica individual acreditada. Capturas: 2 esquemas y 1 tabla seleccionados sin nombres visibles, 0 funciones según contador Dashboard, autoexposición off, search path public/extensions. Pendiente confirmar nombres, reconciliar contador con ACL, atestiguar P06 lectura/HMAC y orígenes/allowlists. Handler alojado P06 falla cerrado con NOT_CONFIGURED si habilitado sin HMAC; T2 fallback localhost:3000 si variable ausente, no sustituye Auth. `F5B_COLUMNAS_ADVISORS_SELECT.sql` no publicado al comprobar, no se ejecutó ese archivo exacto; consultas complementarias confirmaron ACL de columna y políticas críticas. No instalar ni activar worker hasta cerrar controles y dry-run. Si se interrumpe jornada, conservar referencias y no iniciar cambios que no puedan certificarse.

## F5B — diagnóstico previo y excepción de respaldo comunicada, 28/11/2026

- Operador comunica que Data no está realizando cambios en Supabase, que el worker está desactivado en configuración y que no dispone de respaldo, solicitando omitirlo. Registrar como excepción solicitada por Data, no como respaldo disponible ni recuperación acreditada. Responsable de recuperación y alcance de excepción ante fallo posterior al commit aún deben quedar explícitos. Ventana sin cambios Data declarada; mantener exclusividad y worker cerrado hasta cierre.
- Diagnóstico SELECT de Codex `docs/f2/net09-ro/F5B_DIAGNOSTICO_SELECT.sql` en `2572ad98751503375e97a50c87e1fb1f9e8a8729` ejecutado por ChatGPT: siete consultas favorables; PG17.6, historial 89/MD5 `89b720a5218e6a3374cece9edd474168`, 12/12 hashes de funciones previas, ausencia de colisiones NET-09, controles SQL worker cerrados, 0 leases vigentes, 0 consultas activas identificadas del worker con visibilidad de estadísticas. No acredita drenaje externo completo. RLS/FORCE RLS de las 13 tablas P07, propietarios y privilegios Auth consultados conformes. 15 hashes Edge conservados; verify_jwt excepción QA-read conocida. Advisors: 0 ERROR, 54 WARN, 23 INFO, recuentos iguales a referencia anterior, no comparación exhaustiva de hallazgos. Exposición API y configuración runtime completa pendientes.
- Codex reporta 403 administrativo y conexión CLI sin ruta IPv4; no ejecutó gate/dry-run. Recuperar acceso legítimo de instalador mediante conexión directa IPv6 o Session pooler IPv4 del dashboard, sin revelar secretos. No sustituir migrador normal por SQL manual. No aplicar candidata hasta cerrar condiciones operativas, recuperación y preflight. Recomendar respaldo lógico privado verificable si es viable; no declarar backup PASS si se omite. No se ejecutaron cambios productivos.

## C4/D2 — autorización general comunicada por el operador, 28/11/2026

Data respondió afirmativamente a la propuesta de delegación y orden NET-09 primero, PERSIST-07 después, indicando proceder directamente en producción y no repetir QA. Fuente: comunicación de Data reproducida por el operador; no se adjuntan credenciales. La autorización general no acredita por sí sola respaldo utilizable, ventana exclusiva, ausencia de ejecuciones en curso, responsables de recuperación, configuración runtime ni recursos/identidad/sitio concretos de F6. Antes de cualquier escritura, documentar estas condiciones según su alcance y detenerse si falta evidencia. D3/promoción definitiva, scheduler P07 y cambios fuera del alcance permanecen separados. Mantener NET-08-QA intacto y SP-12 NO-GO. SELECT-only reconfirmó 89 versiones, MD5 `89b720a5218e6a3374cece9edd474168`, worker_control.enabled=false, cero EXECUTE efectivos service_role sobre worker_step identificadas y cero RPC NET-09 instaladas; no se realizó el preflight integral ni dry-run. HEAD NET-09 `6b3ea827f9c473afc024e70f9bd8f0ea35b8735d` conservado. Siguiente acción: F5B, preflight conectado y dry-run de la única candidata F3D, instalación solo si todas las precondiciones de la ventana y recuperación se acreditan. P07 continúa su planning existente, con certificación final obligatoria antes de activar el worker.

## Actualización F5A — 28/11/2026

- F5A preparada localmente; D2 solicitada a Data por el operador, respuesta pendiente. No implica autorización de instalación ni consulta. HEAD NET-09 verificado `6b3ea827f9c473afc024e70f9bd8f0ea35b8735d`; [run 46187525554](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46187525554) SUCCESS, SHA `f70416f1e7416059c41a23f6c62cd91642d50f7f`, job isolated-frontend; marcadores de navegador offline y NET09_F5A_SYNTHETIC_BUNDLE_AND_HEADERS_PASS verificados en logs. Desde ese SHA solo cambiaron tres documentos.
- Candidata F3D conserva blob `10298f4b0f81c6936dc1cae17468f4962b9f423d` y SHA-256 LF certificado anterior. [Paquete operativo](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/6b3ea827f9c473afc024e70f9bd8f0ea35b8735d/docs/f2/net09-ro/F5A_PAQUETE_OPERATIVO.md), [manifiesto](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/6b3ea827f9c473afc024e70f9bd8f0ea35b8735d/docs/f2/net09-ro/F5A_MANIFIESTO_CORTE.txt), [guion F6](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/6b3ea827f9c473afc024e70f9bd8f0ea35b8735d/docs/f2/net09-ro/F6_GUION_CERTIFICACION.md) y [hosting propuesto](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/6b3ea827f9c473afc024e70f9bd8f0ea35b8735d/docs/f2/net09-ro/netlify.conectado.propuesta.toml). Corte 89+1, alta inactiva sin rol temporal, concesiones/vencimiento/revocación y rechazo de alteración: PASS local reportado; no se repitió localmente en esta revisión. Configuración aislada excluye adaptador mock. CSP efectiva y canal de alta alojado aún deben verificarse. El corte a instalar debe verificarse como 90 archivos antes de dry-run.
- Tipos Vite focalizados PASS; `tsc --noEmit` global falla en fixture Deno `scripts/qa/net09F3c3eP06.ts`, según Codex. Registrar como pendiente de integración y revisar requisitos CI antes de D3; no equivale a fallo SQL ni a PASS global. No modificar candidata por este motivo.
- Siguiente hito C4/D2: esperar respuesta de Data/TI, fijar responsables, ventana exclusiva, recuperación, alcance individual, sitio y caso real. Revalidar en ventana historial, paquetes/configuración Edge, ACL/RLS/Advisors y worker detenido sin ejecuciones activas; ningún dry-run conectado ni intervención productiva efectuados en F5A. Sin nuevo incremento de certificación si no hay cambio material. NET-08 intacto y SP-12 NO-GO.

## Actualización F3D.1 — 28/11/2026

- HEAD NET-09 verificado: `7ee8a9d0e9dd5c830b589f061a34aff283e6867d`; desde el SHA CI `f1c89524cc893d6834a1fe5363855caefb3b2234` solo cambiaron cuatro documentos. [Run 46184247816](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46184247816) SUCCESS; PG17 desechable 89→90, Auth/PostgREST y aislamiento P07. Evidencia Edge focalizada: tres archivos de barreras ensayados/cotejados y tres módulos posteriores sustituidos por espías; no acredita ejecución real del worker.
- Candidata vigente `20261128194132_net09_ro_f3d_candidate.sql`, blob `10298f4b0f81c6936dc1cae17468f4962b9f423d`, SHA-256 LF `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383` (hash comunicado y certificado por CI, blob confirmado). Fuera de migrations. [Solicitud D2 consolidada](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/7ee8a9d0e9dd5c830b589f061a34aff283e6867d/docs/f2/net09-ro/F3D1_SOLICITUD_D2.md). Historial esperado 90/MD5 `b2213366de1c171b29a4ea7e1ce423fe` solo tras instalación autorizada.
- SELECT-only reconfirmó 89 versiones y MD5 `89b720a5218e6a3374cece9edd474168`, worker_control.enabled=false, cero EXECUTE efectivos service_role sobre worker_step identificadas, cero RPC NET-09 instaladas. El cotejo Edge previo conserva 13 hashes de paquete y 6/6 archivos P07 idénticos textualmente a Git; configuración runtime y nueva comprobación en ventana obligatorias. No hubo dry-run conectado.
- Data: HEAD integrado `55aea0dcd5d8784455a7cafaf1237f998b8be01e` reconfirmado; certificación final del worker pendiente según traspaso. No implica bloqueo indefinido de Data. No se concede D2, no se instala ni activa nada; D3 promoción separada.

## Situación actual y evidencia

| Frente | Estado | Siguiente gate |
|---|---|---|
| NET-08-QA | Publicación QA sintética conservada, según operador | No modificar; no confundir con datos reales |
| NET-09-RO (rutas/compras T1) | F4 offline, F3C/F3D cerrados en alcance certificado; F5A preparada; autorización general D2 comunicada | C4/F5B: documentar ventana y recuperación, preflight conectado y dry-run; instalación condicionada |
| PERSIST-07.3B.5A | Conectividad productiva Graph Delta acreditada por Data; diagnóstico de 600 cabeceras + 600 detalles, cero errores de adaptador, 3.836 s | Conciliación tras baseline; 149 incidencias de muestra (134 detalles sin cabecera en muestra, 14 títulos duplicados, 1 cabecera sin cliente); no asumir huérfanos definitivos |
| PERSIST-07.3B.5B / 5C.1E.3 | Infraestructura productiva instalada y barrera de emergencia cerrada; 13 tablas actuales | Certificación final de concurrencia/recuperación/límites; autorización exclusiva de activación |
| PERSIST-07.3B.5C.2 / 5D / 6 / 7 | Carga histórica, conciliación, scheduler y consumo SaaS pendientes | Data/TI dirige; no anticipar consumo productivo |
| SP-12 / GO operativo general | NO-GO | Gates específicos y aceptación funcional |

### Referencias verificadas del corte previo (históricas; prevalece F3D.1)
- NET-09: rama [review/net09-ro-f3b-pg17](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/tree/review/net09-ro-f3b-pg17), HEAD observado `e69e39f0d906247d6dcab26f954842b1012bc61b`. Runs [46161274219](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46161274219) (NET09_R2_HANDLERS_REAL_SQL_PG17_PASS) y [46161274239](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46161274239) (NET09_PG17_PREFLIGHT_GATE_STOP_PASS), ambos SHA `e6375135fe01db0290671e70f262b8e594733a4d`. Piloto sintético, P06 y barreras Edge adicionales: resultados locales reportados por Codex, con reconstrucción parcial del catálogo y dependencias simuladas. [Paquete D2](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/e69e39f0d906247d6dcab26f954842b1012bc61b/docs/f2/net09-ro/F3C_D2_PENDIENTE.md).
- Data: rama [review/net09-persist07-integrated-20261128](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/tree/review/net09-persist07-integrated-20261128), HEAD observado `55aea0dcd5d8784455a7cafaf1237f998b8be01e`, [run 46179186291](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46179186291) 11/11 jobs SUCCESS. No equivale a certificar NET-09 sobre las 89 migraciones: el replay NET-09 de esa rama usa el historial antiguo y candidata anterior.
- Supabase SELECT-only: 89 migraciones, MD5 de lista ordenada `89b720a5218e6a3374cece9edd474168`; dos nuevas versiones: `20261128181532_persist07_sales_order_replica` (blob `bfbd2e9c74a90d271bf871be1144c847bf4fc06c`) y `20261128190329_persist07_worker_control` (blob `ae65c1016af944aa27e76f2a561afe877bb6bf6b`). 13 tablas en persist07_sales, worker_control.enabled=false, 0 EXECUTE efectivos service_role sobre funciones worker_step identificadas, 0 RPC NET-09 instaladas. No se verificaron valores de secretos ni se hizo ingestión.
- 15 Edge Functions activas: los 13 paquetes previamente auditados conservan ezbr_sha256 según cotejo con F3C3_EDGE_PAQUETES.txt aunque sus números de versión difieren. Dos nuevas: persist07-graph-delta-probe y persist07-sales-worker (ambas v4 en catálogo consultado, JWT=true). Inspección estática: probe exige administrador activo; worker exige flag e invoke key server-side y utiliza control SQL. No se invocaron. Verificar configuración efectiva y pruebas negativas antes de D2.
- Candidata NET-09 anterior: blob `8900aea5e0c03f9773989e853b651ba4d5e8e607`, SHA256 `1b468a923ee7811876cefb8097b13646cc40eb19b27c3c6741ff0d7bdca1382a`. Preflight solo admite 87 o un historial específico de 88: **NO-GO para instalar ese hash sobre 89**. Certificación local anterior conservada en su alcance; no es necesario repetir todos los ensayos sin cambio material.

## Decisiones y responsabilidades
- SharePoint/Power Apps fuente comercial oficial; Supabase réplica; frecuencia objetivo 5 min, antigüedad máxima 15 min antes de nuevas operaciones dependientes de ventas, QA antes de lectura productiva autorizada.
- Retención comunicada como aprobada por Data: cabeceras/detalles/versiones/correcciones/auditoría permanentes; incidencias resueltas e historial de sincronización 12 meses; recibos 90 días sujetos a recuperación segura; journal pendiente hasta procesamiento; último cursor válido por lista. Sin eliminación automática. Data conserva responsabilidad de formalizar y aplicar su política.
- Data/TI mantiene worker, migraciones productivas, ingestión y conciliación; desarrollo NET-09 mantiene interfaz, transporte, SQL de lectura acotada y certificación. Una única coordinación de ventanas y un único historial versionado, sin operaciones concurrentes de cambio en Supabase.
- NET-09 T1 no consume la réplica de ventas ni debe incorporar el umbral de frescura P07. No sustituir fuentes, no ampliar roles.
- Próximos pasos en [Roadmap](ROADMAP.md). Este corte documental no altera código, ramas activas, Supabase ni Netlify.

---

## Fotografía histórica del 26/11/2026 (no vigente para los estados anteriores)


**Corte de evidencia: 26/11/2026.** Este estado describe el candidato F2/T2 y el proyecto Supabase compartido. No equivale a GO productivo.

## Referencias de integración

- Repositorio: \`baltrekconsultoria/Aveliza-SAAS-v2\`.
- Rama candidata: \`feat/f2-t2-persistence-foundation-20261125\`.
- PR #53 permanece Draft hacia \`qa/f2-t2-standalone-consolidated-20261125\`.
- \`development\` no se modificó ni se integró esta rama.
- El SHA de evidencia SQL PERSIST-07.3B.3.1 es \`7ca5b900b3374fbb89bad4dd514ea60aeba7d76c\`; los commits documentales posteriores conservan la misma evidencia de ejecución.

## Validación CI

| Frente | Resultado | Alcance |
|---|---|---|
| PERSIST-01..05 | PASS | Contratos aislados, sin deploy |
| PERSIST-06 | PASS | PostgreSQL desechable |
| PERSIST-07.3B.2 Graph Delta | PASS offline | Módulo y contratos offline; no certifica runtime Graph conectado |
| PERSIST-07.3B.3 proyección de réplica | PASS offline | Proyección pura Graph → raw → pedidos/incidencias |
| PERSIST-07.3B.3.1 modelo SQL | **PASS** | 11 tablas, RLS/FORCE RLS, RPC, cursores, idempotencia, rollback, versiones, tombstones, overrides y auditoría en PostgreSQL 17 desechable |

Evidencia específica: [PERSIST-07.3B.3.1 SQL model](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45871680352).

## Supabase compartido — SELECT-only

Proyecto actual: \`tvwjtuotawpamkgtiote\`, PostgreSQL 17.6.1.147, estado ACTIVE_HEALTHY.

| Indicador | Observado | Interpretación |
|---|---:|---|
| Auth users / profiles | 42 / 42 | Las cuentas existen; no certifica login frontend ni permisos operativos |
| Profiles administrator / buyer / driver / qa_viewer / t1_programmer activos | 4 / 4 / 30 / 1 / 3 | Roles actuales; no conceder T2 por rol solamente |
| RPC públicas P07 preexistentes | 8 | No son las RPC de réplica de pedidos creadas en la fixture |
| Cloud read / write / evidence | OFF / OFF / OFF | Gates P06 siguen cerrados |
| P06 active bindings / admissions / write admissions | 0 / 0 / 0 | Sin admisiones vigentes |
| T2 loads / stock / demand / reservations | 2 / 0 / 0 / 0 | Las dos cargas no acreditan operación ni inventario |
| P06 Cloud loads / lots / routes | 2 / 0 / 0 | Sin lotes ni rutas operativas |
| Tablas de réplica SharePoint | Ninguna identificada | El modelo nuevo aún no está instalado en Cloud |

El modelo SQL nuevo y sus cuatro wrappers de prueba existen sólo en el entorno PostgreSQL desechable de CI. No se crearon tablas, funciones, grants, políticas, secretos ni migraciones en Supabase alojado durante PERSIST-07.3B.3.1.

## Estado por frente

| Frente | Implementación / validación | Despliegue | Bloqueo actual |
|---|---|---|---|
| SharePoint → Supabase | ADR 0008 aceptado; Delta offline PASS; réplica SQL desechable PASS | Sin worker conectado | Identidad/grant del runtime Aveliza, SLA y certificación Graph |
| Pedidos de Venta | Cabeceras, detalles, versiones, issues, cursores, overrides y RPC modelados | No migrado | Revisión funcional, retención y migración formal |
| Auth / lectura | Prueba desechable permite administrator/buyer y deniega otros perfiles | Sin E2E alojado | Ratificar matriz y validar PostgREST/Auth real |
| Despacho / recepción / reparto | Contratos P06/P07 y CI desechable PASS | Gates OFF | Fuentes operativas y permisos efectivos |
| Compras / recepción T2 | Fuente T1 no equivale a pedido de venta | No iniciado en producción | Fuente de compra/línea y vínculo a lote por confirmar |
| Reparto T2 | Rutas T1 excluidas del modelo de reparto T2 | No iniciado en producción | Fuente de rutas/paradas/destinatarios |
| Netlify / frontend | Otro programador reportó publicación Fase 2 | No verificado en este corte | URL, deploy ID, SHA y smoke test |
| GO operativo | No aprobado | No activado | Aceptación integral, respaldo, rollback y aprobación funcional |

## Guardias

- No aplicar la fixture SQL ni copiarla a \`supabase/migrations\`.
- No crear tablas, migraciones, grants o funciones en Cloud sin revisión y autorización.
- No habilitar PRODUCTIVE por sustitución masiva de literales QA.
- No reactivar duties/grants históricos.
- No exponer raw payload, cursores Graph ni credenciales Microsoft al navegador.
- No escribir cambios comerciales desde Aveliza a SharePoint.
- No inferir stock físico ni convertir rutas T1 en rutas T2.
- No activar gates hasta completar Auth, permisos, datos, pruebas integrales y reversión.
