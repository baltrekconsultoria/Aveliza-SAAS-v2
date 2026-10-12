# QA Fase 2 — Warehouse T2 de solo lectura

## Objetivo y alcance

Este build local prepara el primer QA de Roberto contra el Supabase productivo existente. El rol `qa_viewer` solo puede iniciar/cerrar sesión, recuperar contraseña y abrir el preview de Warehouse T2. Las capturas de balanza y cálculos viven exclusivamente en memoria; no existen pesadas, lotes, stock, Delta sync ni escrituras T2.

## Frontera de datos

`qa_viewer` no recibe `SELECT` directo de tablas productivas ni se añade a políticas/RPC operativas. Las únicas lecturas son RPC `SECURITY DEFINER`, con `search_path = ''`, objetos calificados y validación explícita de `auth.uid()`, `is_active_user()` y `current_user_role() = qa_viewer`:

| RPC | DTO expuesto |
| --- | --- |
| `warehouse_t2_qa_list_contexts()` | id, código, proveedor/granja, estado del pedido |
| `warehouse_t2_qa_get_context(uuid)` | cabecera mínima del pedido, proveedor/granja, destino, líneas de producto/pesos/jabas y resúmenes de ruta |
| `warehouse_t2_qa_get_route_context(uuid)` | cabecera mínima de ruta, contexto T1, placas/nombre de chofer y líneas de carga |

Quedan fuera precios, montos, versiones comerciales, actores, auditoría, eventos, payloads de eventos y cualquier RPC mutante. `administrator`, `buyer`, `t1_programmer` y `driver` no están autorizados a usar estas RPC; el flujo administrativo sigue usando sus fuentes actuales.

Los grants revocan `PUBLIC` y `anon`, y conceden ejecución solo a `authenticated`; el chequeo de rol dentro de cada función sigue siendo la autorización efectiva.

## Build QA y rutas

Configurar ambas variables, sin fusionar responsabilidades:

```env
VITE_QA_MODE=true
VITE_ENABLE_WAREHOUSE_T2_PREVIEW=true
```

`VITE_QA_MODE` centraliza una superficie de rutas mínima: `/login`, `/forgot-password`, `/reset-password`, `/inactive`, `/provisioning`, `/unauthorized` y `/almacen-t2-preview`. La última se renderiza con un shell aislado que no monta `App`, sync offline, notificaciones, uploads ni listeners de Fase 1. Toda ruta productiva, incluida una URL directa, cae en el guard y queda bloqueada. La banda permanente declara: `QA — Fase 2 — Entorno de pruebas · lectura acotada por RPC`.

`VITE_ENABLE_WAREHOUSE_T2_PREVIEW` solo habilita la feature; no relaja el router QA por sí misma.

## Aprovisionamiento local del primer `qa_viewer`

`qa_viewer` es exclusivamente para este entorno QA. No usar `admin-invite-user`, no añadirlo como opción en la UI productiva de Gestión de usuarios y no usar `/accept-invite`.

El operador crea primero la identidad en Supabase Dashboard. La trigger existente debe crear su perfil con `role = NULL` e `is_active = false`. Obtener solo el UUID técnico de esa identidad y proporcionarlo al proceso como `AVELIZA_QA_TARGET_USER_ID`.

La utilidad local `npm run qa:provision-viewer` requiere, exclusivamente en el entorno del proceso, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `AVELIZA_QA_ADMIN_EMAIL`, `AVELIZA_QA_ADMIN_PASSWORD` y `AVELIZA_QA_TARGET_USER_ID`. No registrar estos valores en archivos ni en comandos compartidos.

1. Ejecutar sin argumentos para `CHECK ONLY`.
2. Revisar los únicos datos de target impresos: UUID, role e is_active.
3. Confirmar que el target está listo (`role = null`, `is_active = false`).
4. Ejecutar `npm run qa:provision-viewer -- --apply`.
5. Verificar la post-condición `role = qa_viewer`, `is_active = true`.

La herramienta inicia sesión con un administrador activo, no persiste la sesión y siempre intenta cerrarla. Solo puede escribir mediante `admin_set_user_role` y `admin_set_user_active`, compartiendo un `correlation_id` generado por ejecución. Si el target ya está `qa_viewer` activo, es idempotente. Todo estado distinto se rechaza: nunca reasigna roles productivos, desactiva cuentas ni modifica perfiles directamente.

## Auth para el dominio QA futuro

No cambiar todavía el Site URL productivo ni `AVELIZA_APP_URL`. Cuando se conozca el dominio exacto, añadir en Supabase Auth como Additional Redirect URL:

```text
https://<QA_DOMAIN>/reset-password
```

No usar wildcard y no añadir `/accept-invite`, porque QA no usa invitaciones. No cambiar `AVELIZA_ALLOWED_ORIGINS` salvo que una dependencia real de Edge Function lo requiera; la superficie QA actual no invoca `admin-invite-user`, R2, el spike de SharePoint ni otras Edge Functions.

## Exclusiones y riesgos conocidos

No se modifica `warehouse-t2-sharepoint-spike`, que permanece administrativo e inaccesible desde el shell QA. Tampoco cambian `admin-invite-user`, `r2-upload-init`, `r2-upload-finalize` ni `r2-access`.

El ambiente consulta datos productivos; por eso los DTO permanecen deliberadamente estrechos. Antes de aplicar estas migraciones en cualquier base hay que ejecutar pruebas SQL locales con perfiles reales de cada rol y revisar el DTO contra datos reales. Este trabajo no cambia ADR 0008: 4A.6 y 4A.7 siguen pendientes.
