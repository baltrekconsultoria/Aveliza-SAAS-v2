# Aprovisionamiento administrativo de usuarios

Ver también: [AUTH_BOOTSTRAP.md](AUTH_BOOTSTRAP.md) · [DATABASE.md](DATABASE.md#extensions--edge-functions) · [FLEET.md](FLEET.md)

> **Corrección (2026-08-28):** este documento decía que `admin-invite-user` estaba "sin desplegar". Confirmado vía Supabase MCP: está **desplegada (versión 7, `verify_jwt: true`)**. Existe además una segunda Edge Function desplegada, **`admin-create-driver-user` (versión 3, `verify_jwt: true`)**, no documentada aquí — su contrato exacto no se pudo confirmar en esta auditoría (no se leyó su código fuente); documentarla en una próxima revisión antes de asumir su comportamiento.

`admin-invite-user` es una Edge Function **desplegada** que permite a un administrador activo invitar usuarios operativos.

## Contrato

`POST` con JWT de usuario y JSON exacto: `{ "email": "usuario@empresa.com", "displayName": "Nombre", "role": "buyer" }`.
Solo permite `buyer`, `t1_programmer` y `driver`; no crea administradores.

La función obtiene al caller desde Auth, consulta su perfil y exige `role = administrator` e `is_active = true`. No confía en metadata ni en el cuerpo para autorizar.

## Flujo

La API administrativa de Auth envía la invitación con `display_name` como metadata de presentación. El trigger `tg_handle_new_user` crea el perfil inactivo. Con el JWT del administrador, la función invoca `admin_set_user_role` y `admin_set_user_active`; esas RPC existentes conservan la auditoría en `profile_access_audit`.

Variables de servidor requeridas: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`, `AVELIZA_APP_URL` y `AVELIZA_ALLOWED_ORIGINS`. Nunca se añaden al frontend ni a `.env.local`. El último valor es una lista separada por comas; por defecto permite solo `http://localhost:3000`. Añada los orígenes exactos de staging y producción antes de desplegar.

El redirect es `<AVELIZA_APP_URL>/accept-invite`; antes del despliegue debe configurarse explícitamente en Auth Redirect URLs para localhost, staging y producción. El enlace establece la sesión de Supabase y muestra el formulario de invitación; si expira, se muestra un mensaje genérico para solicitar otra invitación.

`verify_jwt` permanece habilitado por defecto porque no hay una sección `[functions.admin-invite-user]` que lo desactive en `supabase/config.toml`. La función también ejecuta `auth.getUser()` internamente. La respuesta incluye `correlation_id` solo tras crear la invitación, para soporte de una operación ya autorizada; coincide con ambos eventos de auditoría.

## Consistencia

Si Auth invita pero una RPC de perfil falla, la respuesta es `profile_provisioning_failed`. No se borra automáticamente la identidad: el administrador debe revisar y completar o desactivar el perfil preservando auditoría.

## Pruebas locales y despliegue

No desplegar sin revisar secretos de servidor y Redirect URLs. Tras iniciar Supabase local, servir con `supabase functions serve admin-invite-user` y probar: sin JWT/ JWT inválido = 401; perfil ausente, inactivo o buyer = 403; rol inválido/administrator/email inválido = 400; admin activo = 201 `invited`.

Desplegar posteriormente con `supabase functions deploy admin-invite-user`. Para revertir, retirar la función de tráfico o desplegar una versión que responda 410; no borre usuarios o auditoría como compensación. Falta una interfaz administrativa que invoque la función con el JWT de sesión.
