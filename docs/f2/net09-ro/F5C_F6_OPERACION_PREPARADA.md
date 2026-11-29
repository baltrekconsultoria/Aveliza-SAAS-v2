# NET-09 F5C/F6 — procedimiento preparado, sin ejecutar

F5B técnico PASS en el alcance comunicado: instalación única mediante CLI y dos postflight PASS; SELECT independiente y Advisors 77/77 claves sin altas ni bajas. No acredita valores runtime que no fueron observados ni una certificación funcional real. La versión `20261128194132` se conserva byte por byte en `supabase/migrations` tras su instalación. No repetir el gate preinstalación ni el verificador histórico F5A de 89 versiones sobre este nuevo HEAD: esperan el corte anterior. Una nueva intervención exige verificar el estado actual y su propio alcance, no modificar historial con repair.

## Una sola delimitación previa

**Propuesta comunicada por el operador, pendiente de confirmación definitiva:** identidad individual nueva, canal Auth administrativo, asignación directa y activación por RPC con sesión de administrador; una fecha y un par ruta/compra previamente inspeccionado, recurso negativo sin concesión, vencimiento dos horas desde la concesión y revocación al finalizar; sitio Netlify independiente y protegido, con operador como responsable técnico/hosting sujeto a permisos, y Data/TI para coordinación y recuperación. La propuesta requiere autorización expresa de certificación conectada y confirmación definitiva de los identificadores, canal y sitio en el canal privado. No crear identidades, conceder, consultar ni desplegar hasta entonces.

Data/TI y responsables funcional/técnico acuerdan por canal privado: persona y medio de identificación individual nuevos; responsable y canal Auth administrativo que cree la identidad sin asignar rol ni activarla; administrador autenticado y canal de invocación de las dos RPC administrativas; fecha y ruta, su compra asociada, recurso negativo, vencimiento finito con zona horaria y responsable de concesión/revocación; sitio Netlify separado, acceso protegido para la prueba, responsable de hosting, origen y destinatarios; ventana y criterio de cierre. Guardar identificadores reales y aprobaciones fuera de Git/chat público. Confirmar que la identidad no tiene asociaciones, grants ni URLs históricas. Si no existe canal que ejecute la secuencia exacta, detener y decidir el cambio mínimo por separado. No usar `admin-invite-user`: su validador no admite `net09_viewer` y asigna/activa roles operativos.

## Identidad y concesión, solo tras delimitación

1. Mediante canal Supabase Auth administrativo autorizado, crear o invitar **una identidad nueva** y entregar su acceso sin revelar credenciales. El trigger `tg_handle_new_user` versionado crea `profiles.role=NULL` e `is_active=false`; comprobarlo en privado antes de continuar. Una invitación Auth no es por sí misma asignación de rol ni activación. Detener si falta perfil o hay asociación histórica. No crearla con un rol operativo temporal.
2. Desde un cliente administrativo autorizado con **sesión de administrador activo**, invocar `admin_set_user_role(target_user_id, 'net09_viewer', correlation_id)` y comprobar rol e inactividad. Invocar luego `admin_set_user_active(target_user_id, true, correlation_id)` y comprobar perfil activo. Son RPC que comprueban `auth.uid()` e `is_admin()`; una sesión psql postgres desnuda o una service key sin sesión individual no sustituye ese actor. Ejemplos de invocación a través de un cliente ya autenticado, con valores custodiados fuera de Git:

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

```sql
\set profile_id 'UUID_PERFIL_AUTORIZADO'
\set route_id 'UUID_RUTA_AUTORIZADA'
\i docs/f2/net09-ro/f5a_revocacion_plantilla.sql
```

Esta plantilla exige exactamente un grant sin revocar; si falla, parar y revisar por lectura. Desactivar el perfil mediante `admin_set_user_active(..., false, ...)` si el cierre acordado lo requiere; revocar concesión y terminar sesión son controles distintos.

## Hosting aislado y F6, solo tras delimitación

Usar un proyecto Netlify independiente y acceso protegido acordado; `noindex` no es control de acceso y una URL de draft no demuestra privacidad. El archivo [netlify.conectado.propuesta.toml](netlify.conectado.propuesta.toml) es propuesta, no configuración activa: verificar que se usa en el contexto de despliegue y que redirecciones y cabeceras realmente llegan al sitio. `ignore = "exit 0"` evita build automático; no convertirlo en un pipeline activo sin decisión. Establecer exclusivamente variables públicas aprobadas `VITE_AUTH_MODE=supabase`, `VITE_QA_MODE=false`, `VITE_ENABLE_T1_PURCHASE_READ=true`, `VITE_ENABLE_NET09_MINIMAL_READ=true`, `VITE_ENABLE_T2_PRODUCTIVE_RPC=false`, `VITE_ENABLE_WAREHOUSE_T2_PREVIEW=false`, `VITE_SUPABASE_URL` del proyecto y `VITE_SUPABASE_PUBLISHABLE_KEY` pública; nunca keys privilegiadas. Tras autorización, build local acotado desde raíz:

```powershell
npx vite build --config vite.t1-local.config.ts
```

Inspeccionar el bundle concreto sin publicar tokens ni datos. El escáner F5A existente analiza un directorio sintético y rechaza deliberadamente el origen real: su PASS no certifica el bundle conectado; hacer revisión específica del artefacto futuro antes de subirlo. Para un draft, el operador debe usar un directorio de trabajo aislado con la propuesta como `netlify.toml`, confirmar `--help` de su CLI y destino exacto, e invocar desde ese directorio `netlify deploy --site <SITIO_INDEPENDIENTE_AUTORIZADO> --dir <RUTA_ABSOLUTA_DIST_T1_LOCAL> --no-build`. La CLI describe ese comando como draft por defecto; no usar `--prod`, `--prod-if-unlocked`, `--allow-anonymous` ni creación implícita de sitio. Verificar protección y respuestas HTTP reales: CSP restrictiva, no-store, noindex, nosniff, DENY, no-referrer y redirección a `t1-read-local.html`; parar si configuración propuesta no se aplica. Fuente: [Netlify CLI deploy](https://cli.netlify.com/commands/deploy/).

Ejecutar [F6_GUION_CERTIFICACION.md](F6_GUION_CERTIFICACION.md): sesión individual en memoria; fecha y primera página autorizadas; una RPC de negocio por fecha/página y una por ruta; compra y siete columnas, versiones, ceros/null y límites; denegación del recurso negativo sin escrituras; revocación y nueva denegación; logout y descarte de respuestas tardías. Escenarios de ceros/null/truncación no presentes se registran no observados; no consultar otros datos para buscarlos. No publicar respuestas, UUID, JWT o secretos. No declarar PASS funcional hasta evidencia real, ni promoción D3 por completar F6. Worker P07 y P06 siguen cerrados; NET-08 y SP-12 no se modifican.
