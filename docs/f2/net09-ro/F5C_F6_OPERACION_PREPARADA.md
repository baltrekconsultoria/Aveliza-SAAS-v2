# NET-09 F5C/F6 — procedimiento preparado, sin ejecutar

F5B técnico PASS en el alcance comunicado: instalación única mediante CLI y dos postflight PASS; SELECT independiente y Advisors 77/77 claves sin altas ni bajas. No acredita valores runtime que no fueron observados ni una certificación funcional real. La versión `20261128194132` se conserva byte por byte en `supabase/migrations` tras su instalación. No repetir el gate preinstalación ni el verificador histórico F5A de 89 versiones sobre este nuevo HEAD: esperan el corte anterior. Una nueva intervención exige verificar el estado actual y su propio alcance, no modificar historial con repair.

## Una sola delimitación previa

**Decisión comunicada por el operador:** Data respondió «Ok procede» a F5C/F6 y pidió utilizar el sitio Netlify existente y su staging, no crear sitio nuevo. Autoriza certificación conectada en el alcance propuesto: identidad individual nueva, canal Auth administrativo, asignación directa y activación por RPC con sesión de administrador; una fecha y un par ruta/compra previamente inspeccionado, recurso negativo sin concesión, vencimiento dos horas desde la concesión y revocación al finalizar. Juan Antonio es responsable técnico/hosting sujeto a permisos; Alexis coordina Data/TI y recuperación. Los identificadores y el contexto de staging no se han seleccionado ni acreditado. La publicación posterior en el mismo sitio queda condicionada a F6 y al gate D3 de convivencia; no reemplazar el deploy actual con el standalone.

Seleccionar en canal privado persona nueva, administrador activo, fecha, ruta y compra asociada y negativo; verificar una sola concesión y sin asociaciones o URLs históricas. Cotejar el sitio `avelizafase2.netlify.app`, ID `f75f1430-911a-4376-9ed2-bfda2fdf50f2`, equipo, modalidad y protección efectiva del staging, deploy publicado y referencia de recuperación, variables públicas de contexto y ausencia de publicación automática. El ID no se ha verificado administrativamente desde este entorno. Si no hay staging protegido y aislado que conserve el deploy actual, detener el despliegue y acordar alternativa en el mismo sitio sin debilitar seguridad. Guardar identificadores reales fuera de Git/chat público. No usar `admin-invite-user`: no admite `net09_viewer` y asigna/activa roles operativos.

**Cotejo posterior comunicado por el operador:** `npx netlify` autenticado en keychain, CLI 27.20.1 y Node 24.13.1; único proyecto visible `avelizafase2`, ID `f75f1430-911a-4376-9ed2-bfda2fdf50f2`, equipo Baltrek, repositorio `baltrekconsultoria/Aveliza-SAAS-v2`, dominio `avelizafase2.netlify.app`; Dashboard muestra NET-08-QA publicado y previews anteriores. Sitio marcado **Public**. Referencia histórica de recuperación comunicada: deploy `6b09a92c27f5016e74ad7399`, código `7ec4db68f95bf0f91184b16fe74bc7d61a3d7205`; no se ha acreditado que sea el deploy actualmente publicado ni que se pueda recuperar sin efectos. Pendiente verificar protección específica del preview/staging, modalidad, publicación automática, variables y deploy actual. La configuración `ignore = "exit 0"` versionada no acredita su aplicación efectiva en alojamiento. La identidad y la correspondencia del proyecto son evidencia comunicada, no inspección directa de Codex.

**Dashboard adicional comunicado por el operador:** Production visibility `Public`, Deploy Preview visibility `Private`; build global activo con base `/`, `npm run build:qa-standalone`, publicación `dist-qa-standalone` y funciones `netlify/functions`; todos los métodos de deploy permitidos. Auto publishing está ON para `qa/f2-r7-netlify-standalone-20261124`. NET-08-QA INT-F03.5C.6/código `7ec4db6` figura publicado el 27/11 11:00; confirmar el Deploy ID exacto, sin asumir que coincide con la referencia histórica. No modificar ni fusionar la rama publicadora ni cambiar configuración global. Confirmar con Data una congelación efectiva de la rama publicadora durante F6; evaluar conjuntamente bloquear temporalmente auto publishing solo si es necesario y se acuerda su alcance y posterior restauración. No activar o desactivar ese control automáticamente. Si no se puede garantizar que el deploy actual permanezca estable, detener.

`Deploy Preview visibility=Private` es evidencia favorable de configuración, pero una subida CLI draft no queda automáticamente acreditada como ese tipo de preview. Antes de cualquier despliegue identificar modalidad y protección aplicable; después comprobar desde una sesión sin Netlify que el nuevo draft no permite acceso y antes de introducir credenciales o consultar datos. Verificar que el contexto aislado y el comando no empaquetan funciones ni Edge Functions ajenas: la configuración global referencia `netlify/functions`, por lo que no basta elegir `--no-build`. No continuar si la CLI/configuración aplicable no permite acreditar exclusión. No cambiar variables globales ni protección del sitio completo.

**Cierre adicional comunicado por el operador:** producción `qa/f2-r7-netlify-standalone-20261124`; branch deploys únicamente esa rama; Deploy Previews para PR hacia producción/rama de branch deploy; no hay rama staging permanente adicional. Deploy NET-08-QA publicado confirmado como `6b09a92c27f5016e74ad7399`, código `7ec4db6`, [detalle administrativo](https://app.netlify.com/projects/avelizafase2/deploys/6b09a92c27f5016e74ad7399); no se probó restauración real. Preview anterior en incógnito, sin sesión Netlify: «This site is private. Sign in with an invited Netlify account to view it.» PASS para ese preview, no para el nuevo draft manual. Dashboard informa cero variables del proyecto. Auto publishing sigue ON; acordar estabilidad de la rama con Data y comprobar el deploy publicado antes y después del draft. No cambiar settings globales.

## Identidad y concesión, solo tras delimitación

1. En Dashboard del proyecto autorizado, Authentication → Users → Add user, elegir el alta/invitación administrativa disponible y crear **una identidad nueva** con datos introducidos localmente; compartir acceso por el canal privado acordado. No seleccionar ni pasar rol operativo. El trigger `tg_handle_new_user` crea `profiles.role=NULL` e `is_active=false`; comprobarlo antes de continuar. Una invitación Auth no es asignación de rol ni activación. Detener si falta perfil o hay asociación histórica. No publicar el UUID ni datos personales.
2. Desde un cliente administrativo autorizado con **sesión de administrador activo**, invocar `admin_set_user_role(target_user_id, 'net09_viewer', correlation_id)` y comprobar rol e inactividad. Invocar luego `admin_set_user_active(target_user_id, true, correlation_id)` y comprobar perfil activo. Son RPC que comprueban `auth.uid()` e `is_admin()`; una sesión psql postgres desnuda o una service key sin sesión individual no sustituye ese actor. Ejemplos de invocación a través de un cliente ya autenticado, con valores custodiados fuera de Git:

El operador puede usar `node scripts/ops/net09F5cProfile.mjs` desde la raíz: solicita clave publicable, correo/contraseña del administrador y UUID del perfil mediante entrada oculta; autentica con Supabase Auth real, verifica administrador activo y perfil nuevo inactivo/sin rol, y exige confirmación local antes de las RPC. No guarda tokens o datos ni usa service_role. Si falla o interrumpe tras una RPC, consultar el estado antes de decidir; no reintentar a ciegas. Requiere Node con `fetch` y terminal interactiva. AAL/MFA o políticas del proyecto pueden requerir otro canal Auth aprobado: detener si login o RPC fallan.

```js
await caller.rpc('admin_set_user_role', { target_user_id: profileId, new_role: 'net09_viewer', correlation_id: correlationId }).throwOnError()
await caller.rpc('admin_set_user_active', { target_user_id: profileId, active: true, correlation_id: correlationId }).throwOnError()
```

Detener en cualquier error y revisar estado antes de reintentar: son operaciones separadas, no atómicas conjuntamente. La clave de servicio, de ser necesaria para el alta Auth, permanece en el canal administrativo; nunca en frontend ni en comandos/logs compartidos. No introducir directamente filas en `auth.users` ni simular claims para saltar los controles.
3. En sesión privada psql del mantenedor autorizado, definir parámetros por canal protegido e invocar la plantilla existente. Ejemplo de comandos **para la futura ventana**, con placeholders reemplazados privadamente, nunca ejecutar literales ni guardar sesión en Git:

```sql
\set profile_id 'UUID_PERFIL_AUTORIZADO'
\set route_id 'UUID_RUTA_AUTORIZADA'
\set purchase_order_id 'UUID_COMPRA_ASOCIADA'
\set expires_at 'FECHA_HORA_FUTURA_CON_ZONA'
\i docs/f2/net09-ro/f5a_concesion_plantilla.sql
```

La plantilla exige perfil activo, correspondencia ruta/compra, vencimiento finito futuro y ausencia de grant duplicado; aborta transaccionalmente en error. Registrar aprobación y resultado sin publicar valores. Conservar el identificador privado para revocación. En una sesión psql iniciada desde la raíz del worktree y con `ON_ERROR_STOP` habilitado, invocar:

Como alternativa, `docs/f2/net09-ro/F5C_CONCESION_OPERADOR.ps1` solicita UUID en entrada oculta, verifica que la ruta negativa sea distinta y no esté concedida, calcula el vencimiento en el servidor justo antes de llamar a la plantilla y ofrece CONCEDER o REVOCAR. La selección de recurso autorizado y su inspección permanecen a cargo del operador; el script no selecciona ni valida contenido comercial. Usa el servicio `net09_f5b`, contraseña local oculta y no guarda valores en Git. Un fallo o conexión incierta exige leer el estado antes de reintentar.

Orden operativo: completar primero el build y su revisión, cerrar controles de hosting y preparar el acceso; conceder las dos horas solo inmediatamente antes del recorrido F6, y revocar al terminar. No consumir la vigencia mientras se resuelven build, staging o protección.

```sql
\set profile_id 'UUID_PERFIL_AUTORIZADO'
\set route_id 'UUID_RUTA_AUTORIZADA'
\i docs/f2/net09-ro/f5a_revocacion_plantilla.sql
```

Esta plantilla exige exactamente un grant sin revocar; si falla, parar y revisar por lectura. Desactivar el perfil mediante `admin_set_user_active(..., false, ...)` si el cierre acordado lo requiere; revocar concesión y terminar sesión son controles distintos.

## Hosting aislado y F6, solo tras delimitación

Usar el sitio Netlify existente con staging protegido y aislado: `noindex` no es control de acceso y una URL de draft no demuestra privacidad. [netlify.conectado.propuesta.toml](netlify.conectado.propuesta.toml) es propuesta de contexto, no configuración activa: no sustituir el `netlify.toml` ni variables globales del sitio. Acreditar que redirecciones y cabeceras se aplican solo al staging y que el deploy actual permanece recuperable. La verificación de Netlify está pendiente: no había CLI disponible ni navegador accesible en este entorno. El build usa únicamente variables públicas y clave publicable, no service_role. Con dependencias instaladas desde el lockfile, el operador puede ejecutar desde la raíz:

```powershell
& 'docs/f2/net09-ro/F5C_BUILD_LOCAL.ps1'
```

El script solicita una clave publicable, compila e inspecciona el artefacto concreto con `scripts/ops/net09F5cScan.mjs`; sus patrones son una revisión focalizada, no una garantía universal de ausencia de secretos. El escáner F5A anterior solo cubre un build sintético. Tras el PASS del build, `& 'docs/f2/net09-ro/F5C_PREPARAR_DRAFT.ps1'` vuelve a pasar el escáner y prepara exclusivamente un contexto **local temporal** con copia adaptada de la propuesta, directorios vacíos explícitos para Functions/Edge Functions, y muestra el comando exacto; no despliega ni enlaza el worktree. Verificar que la CLI 27.20.1 admite `--functions`, que los directorios siguen vacíos, que no se añaden funciones por configuración efectiva y que la modalidad draft queda protegida. El comando mostrado, desde ese contexto aislado, tiene esta forma:

```powershell
npx netlify deploy --site f75f1430-911a-4376-9ed2-bfda2fdf50f2 --dir '<RUTA_ABSOLUTA_DIST_T1_LOCAL>' --functions '<DIRECTORIO_LOCAL_FUNCIONES_VACIO>' --no-build --context deploy-preview
```

Usar `--context deploy-preview` solo si se acredita que esa es la modalidad autorizada; este flag selecciona contexto de variables y no acredita protección, privacidad ni equivalencia con un PR preview. No desplegar hasta cerrar controles de hosting y acordar estabilidad de publicación. Tras deploy comprobar de inmediato, en incógnito sin sesión, protección del nuevo draft y ausencia de Functions/Edge ajenas; no introducir credenciales ni consultar datos si falla. Verificar HTTP reales: CSP, no-store, noindex, nosniff, DENY, no-referrer y redirección; cotejar que el deploy publicado sigue siendo `6b09a92c27f5016e74ad7399`. No usar `--prod`, `--prod-if-unlocked`, `--allow-anonymous`, vinculación automática ni creación de sitio. No promover el standalone sobre el sitio completo sin certificar convivencia de NET-08 y demás funcionalidades y pasar D3. Fuentes: [Netlify CLI deploy](https://cli.netlify.com/commands/deploy/), [configuración de Functions](https://docs.netlify.com/build/functions/configuration/), [directorio Edge](https://docs.netlify.com/build/edge-functions/optional-configuration/).

**Verificación local de este corte:** dependencias instaladas mediante `npm ci --no-audit --no-fund`; sintaxis PowerShell y Node PASS. `node scripts/qa/net09F5cProfileOffline.qa.mjs` y el mismo comando con `deny` pasaron con transporte totalmente simulado, comprobando el orden de asignación/activación y cero RPC para actor no administrador; no prueban Auth alojado. El escáner aceptó un fixture sintético y rechazó un patrón de clave secreta. No se ejecutaron los scripts de operación contra producción ni se hizo build conectado o deploy.

Ejecutar [F6_GUION_CERTIFICACION.md](F6_GUION_CERTIFICACION.md): sesión individual en memoria; fecha y primera página autorizadas; una RPC de negocio por fecha/página y una por ruta; compra y siete columnas, versiones, ceros/null y límites; denegación del recurso negativo sin escrituras; revocación y nueva denegación; logout y descarte de respuestas tardías. Escenarios de ceros/null/truncación no presentes se registran no observados; no consultar otros datos para buscarlos. No publicar respuestas, UUID, JWT o secretos. No declarar PASS funcional hasta evidencia real, ni promoción D3 por completar F6. Worker P07 y P06 siguen cerrados; NET-08 y SP-12 no se modifican.
