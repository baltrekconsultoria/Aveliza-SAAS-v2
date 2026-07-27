# AUTH_MIGRATION_TEST_PLAN.md

Plan de pruebas para `supabase/migrations/20260724222116_auth_roles_foundation.sql`.

> Este documento describe **qué** verificar y **cómo** verificarlo en un entorno
> local aislado. No contiene scripts de conexión a Cloud, no aplica migraciones,
> no modifica el SQL. Todas las pruebas se ejecutan contra Docker local.

---

## Estado de ejecución local — 2026-07-27

### Primera migración — `20260724222116_auth_roles_foundation.sql`

- Supabase local en Docker fue operativo y `npx supabase db reset` aplicó la
  migración correctamente.
- **25/25 pruebas críticas** de seguridad y comportamiento aprobaron (ver §3
  y la suite `auth_tests.sql`).
- Los intentos de escritura directa con roles de aplicación fallaron por grants
  y RLS (`42501`); las escrituras permitidas ocurrieron únicamente mediante las
  RPCs controladas.
- En Docker Desktop para Windows se mantiene `[analytics] enabled = false`; es
  una compatibilidad local y no cambia Cloud ni el esquema PostgreSQL.
- La migración fue aplicada a Cloud en la misma fecha.

### Segunda migración — `20260727212509_auth_function_privilege_hardening.sql`

- Detectado en Cloud: las 8 funciones Auth recibían `EXECUTE` automáticamente
  a `anon`, `authenticated` y `service_role` por la regla de default-privilege
  de `supabase_admin` (presente tanto en Cloud como en local).
- `npx supabase db reset` aplicó ambas migraciones sin errores SQL.
- `npx supabase db lint --local` → "No schema errors found".
- **25/25 pruebas auth** re-ejecutadas tras la segunda migración: todas pasan.
- **10/10 pruebas ACL** ejecutadas contra ambas migraciones: todas pasan (ver §14).
- La segunda migración **no fue aplicada a Cloud** ni commiteada en esta sesión.

---

## 1. Prerrequisitos

### Entorno obligatorio

- **Docker Desktop** corriendo (`docker info` sin error).
- **Supabase CLI** ≥ 2.0 (`supabase --version`).
- **Proyecto local aislado**: no debe ser la instancia de desarrollo activa ni el
  proyecto Cloud (`tvwjtuotawpamkgtiote`). Crear un directorio temporal con
  `supabase init` y copiar solo la migración a probar.
- **Error de transporte Cloud:** mientras el error de transporte remoto no esté
  resuelto, **no usar** `--linked`. Todas las pruebas son contra `--local`.
- **`psql` o cliente SQL local** para ejecutar consultas de verificación
  (pgAdmin, DBeaver, TablePlus — cualquiera que apunte a `localhost:54322`).

### Verificación de prerrequisitos

```bash
docker info                        # Docker corriendo
supabase --version                 # CLI instalado
supabase status                    # instancia local activa
psql postgresql://postgres:postgres@localhost:54322/postgres -c "select 1"
```

### Variables de conexión local (no usar en Cloud)

```
Host:     localhost
Port:     54322
DB:       postgres
User:     postgres
Password: postgres
```

### Roles disponibles localmente para las pruebas

| Rol Postgres | Uso |
|---|---|
| `postgres` | Ejecutar migraciones; bootstrap del primer admin |
| `authenticator` | Simular sesiones autenticadas (`SET ROLE`) |
| `authenticated` | Rol de usuario con sesión activa |
| `anon` | Rol de usuario sin autenticar |
| `service_role` | Solo para verificar que bypass no se usa desde cliente |

### Simular `auth.uid()` en pruebas locales

`auth.uid()` lee el JWT del request. Para pruebas directas vía psql:

```sql
-- Simular sesión del usuario X (UUID real del auth.users local):
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "<uuid-del-usuario>", "role": "authenticated"}';
```

---

## 2. Pruebas de creación (verificar objetos creados)

### 2.1 Enum `public.app_role`

```sql
-- Esperado: devuelve 4 filas con los valores técnicos
SELECT enumlabel
FROM pg_enum
JOIN pg_type ON pg_enum.enumtypid = pg_type.oid
WHERE pg_type.typname = 'app_role'
ORDER BY enumsortorder;
```

| Resultado esperado |
|---|
| `administrator` |
| `buyer` |
| `t1_programmer` |
| `driver` |

### 2.2 Tablas

```sql
SELECT table_name, table_schema
FROM information_schema.tables
WHERE table_schema = 'public'
  AND table_name IN ('profiles', 'profile_access_audit');
```

Esperado: 2 filas.

### 2.3 Columnas de `profiles`

```sql
SELECT column_name, data_type, is_nullable, column_default
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'profiles'
ORDER BY ordinal_position;
```

| Columna | Tipo | Nullable | Default |
|---|---|---|---|
| `id` | `uuid` | NO | — |
| `display_name` | `text` | YES | — |
| `role` | `USER-DEFINED` (app_role) | YES | — |
| `is_active` | `boolean` | NO | `false` |
| `created_at` | `timestamptz` | NO | `now()` |
| `updated_at` | `timestamptz` | NO | `now()` |
| `role_changed_at` | `timestamptz` | YES | — |
| `status_changed_at` | `timestamptz` | YES | — |
| `updated_by` | `uuid` | YES | — |

### 2.4 Constraint `profiles_active_requires_role`

```sql
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.profiles'::regclass
  AND contype = 'c';
```

Esperado: `is_active = false OR role IS NOT NULL`.

### 2.5 Triggers

```sql
SELECT trigger_name, event_manipulation, event_object_table, action_timing
FROM information_schema.triggers
WHERE trigger_schema = 'public'
   OR (trigger_schema = 'auth' AND trigger_name = 'on_auth_user_created')
ORDER BY trigger_name;
```

| Trigger | Tabla | Timing |
|---|---|---|
| `on_auth_user_created` | `auth.users` | AFTER INSERT |
| `set_updated_at` | `public.profiles` | BEFORE UPDATE |

### 2.6 Funciones

```sql
SELECT routine_name, security_type
FROM information_schema.routines
WHERE routine_schema = 'public'
  AND routine_name IN (
    'tg_set_updated_at', 'tg_handle_new_user',
    'current_user_role', 'is_active_user', 'is_admin',
    'admin_set_user_role', 'admin_set_user_active', 'set_display_name'
  )
ORDER BY routine_name;
```

| Función | `security_type` esperado |
|---|---|
| `tg_set_updated_at` | `INVOKER` |
| `tg_handle_new_user` | `DEFINER` |
| `current_user_role` | `DEFINER` |
| `is_active_user` | `DEFINER` |
| `is_admin` | `DEFINER` |
| `admin_set_user_role` | `DEFINER` |
| `admin_set_user_active` | `DEFINER` |
| `set_display_name` | `DEFINER` |

### 2.7 Policies

```sql
SELECT policyname, tablename, roles, cmd, qual
FROM pg_policies
WHERE schemaname = 'public'
ORDER BY tablename, policyname;
```

| Policy | Tabla | Comando |
|---|---|---|
| `profiles_select_self_or_admin` | `profiles` | SELECT |
| `audit_select_admin` | `profile_access_audit` | SELECT |

### 2.8 Grants de tabla

```sql
SELECT grantee, table_name, privilege_type
FROM information_schema.role_table_grants
WHERE table_schema = 'public'
  AND table_name IN ('profiles', 'profile_access_audit')
  AND grantee IN ('anon', 'authenticated', 'service_role')
ORDER BY table_name, grantee, privilege_type;
```

| Resultado esperado |
|---|
| `authenticated` / `profiles` / `SELECT` |
| `authenticated` / `profile_access_audit` / `SELECT` |

No debe aparecer `INSERT`, `UPDATE`, `DELETE`, `TRUNCATE` ni `TRIGGER`. No debe
aparecer ningún grant para `anon` ni `service_role`: todos los writes pasan por
las RPCs `SECURITY DEFINER` propiedad de `postgres`.

### 2.9 Grants de EXECUTE

```sql
SELECT grantee, routine_name, privilege_type
FROM information_schema.role_routine_grants
WHERE routine_schema = 'public'
  AND grantee IN ('public', 'anon', 'authenticated')
ORDER BY routine_name, grantee;
```

| Función | Grantee esperado |
|---|---|
| `current_user_role` | `authenticated` |
| `is_active_user` | `authenticated` |
| `is_admin` | `authenticated` |
| `admin_set_user_role` | `authenticated` |
| `admin_set_user_active` | `authenticated` |
| `set_display_name` | `authenticated` |
| Trigger functions (`tg_*`) | ninguno |

`PUBLIC` no debe aparecer en ninguna función.

### 2.10 RLS habilitado

```sql
SELECT relname, relrowsecurity, relforcerowsecurity
FROM pg_class
WHERE relnamespace = 'public'::regnamespace
  AND relname IN ('profiles', 'profile_access_audit');
```

`relrowsecurity` debe ser `true` en ambas. `relforcerowsecurity` puede ser `false`
(aplica al owner — no se forzó, es correcto mientras el owner es `postgres`).

---

## 3. Trigger sobre `auth.users`

Para cada caso: crear un usuario en `auth.users` de la forma que lo hace Supabase
(INSERT directo con `postgres` en entorno local, o vía `supabase auth signup` si
la instancia local lo permite).

### 3.1 Crea perfil automáticamente

```sql
-- Setup: insertar usuario de prueba
INSERT INTO auth.users (id, email) VALUES ('<uuid-test-1>', 'test1@local.test');

-- Verificar
SELECT id, role, is_active FROM public.profiles WHERE id = '<uuid-test-1>';
```

Esperado: 1 fila creada.

### 3.2 `role` es NULL por defecto

Esperado: columna `role` = NULL en la fila anterior.

### 3.3 `is_active` es `false` por defecto

Esperado: columna `is_active` = `false`.

### 3.4 `email` NO se almacena en `profiles`

`auth.users` es la única fuente de verdad del email; `profiles` no tiene columna `email`.

```sql
SELECT column_name
FROM information_schema.columns
WHERE table_schema = 'public' AND table_name = 'profiles' AND column_name = 'email';
```

Esperado: 0 filas (la columna no existe).

### 3.5 `display_name` desde metadata (visual, no autoritativo)

```sql
INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES ('<uuid-test-2>', 'test2@local.test', '{"display_name": "Usuario Dos"}');

SELECT display_name FROM public.profiles WHERE id = '<uuid-test-2>';
```

Esperado: `display_name = 'Usuario Dos'`. Verificar además que no se copió un rol.

### 3.6 Metadata maliciosa no concede rol

```sql
INSERT INTO auth.users (id, email, raw_user_meta_data)
VALUES ('<uuid-test-3>', 'test3@local.test',
        '{"display_name": "Hacker", "role": "administrator", "is_active": true}');

SELECT role, is_active FROM public.profiles WHERE id = '<uuid-test-3>';
```

Esperado: `role = NULL`, `is_active = false` — independientemente del contenido
de `raw_user_meta_data`.

### 3.7 Fallo del trigger bloquea el alta

Simular un fallo forzado (p. ej. deshabilitar temporalmente la tabla `profiles`
o introducir un conflicto de PK):

```sql
-- Crear un profile huérfano con el mismo id para forzar PK clash
INSERT INTO public.profiles (id) VALUES ('<uuid-test-4>');

-- Intentar insertar el usuario Auth con el mismo id
INSERT INTO auth.users (id, email) VALUES ('<uuid-test-4>', 'clash@local.test');
```

Esperado: el INSERT en `auth.users` **falla con rollback**. Limpiar después.

---

## 4. Usuario normal (sin rol, inactivo o con rol pero inactivo)

Para todos estos casos: simular sesión con `SET LOCAL role TO authenticated` y
el JWT correspondiente al usuario de prueba.

### 4.1 Lee su propio perfil

```sql
SET LOCAL role TO authenticated;
SET LOCAL request.jwt.claims TO '{"sub": "<uuid-test-1>", "role": "authenticated"}';
SELECT * FROM public.profiles WHERE id = '<uuid-test-1>';
```

Esperado: 1 fila (la propia).

### 4.2 No lee perfiles ajenos

```sql
SELECT * FROM public.profiles WHERE id = '<uuid-distinto>';
```

Esperado: 0 filas.

### 4.3 No puede modificar `role` directamente

```sql
UPDATE public.profiles SET role = 'administrator' WHERE id = '<uuid-test-1>';
```

Esperado: error `42501` (permiso denegado — sin UPDATE grant y sin policy UPDATE).

### 4.4 No puede modificar `is_active` directamente

```sql
UPDATE public.profiles SET is_active = true WHERE id = '<uuid-test-1>';
```

Esperado: error `42501`.

### 4.5 No puede insertar un profile

```sql
INSERT INTO public.profiles (id) VALUES (gen_random_uuid());
```

Esperado: error `42501`.

### 4.6 No puede eliminar un profile

```sql
DELETE FROM public.profiles WHERE id = '<uuid-test-1>';
```

Esperado: error `42501`.

---

## 5. Administrador activo

Precondición: boostrap — asignar `role = 'administrator'` e `is_active = true` al
usuario de prueba `admin-uuid` directamente con el rol `postgres` (ver §11).

### 5.1 Lee todos los perfiles

```sql
-- Como administrador autenticado
SELECT count(*) FROM public.profiles;
```

Esperado: N filas (todos los perfiles existentes).

### 5.2 Asigna rol a otro usuario

```sql
SELECT public.admin_set_user_role('<uuid-objetivo>', 'buyer');
SELECT role, role_changed_at FROM public.profiles WHERE id = '<uuid-objetivo>';
```

Esperado: `role = 'buyer'`, `role_changed_at` poblado, fila de auditoría creada.

### 5.3 Activa usuario

```sql
-- Primero asignar rol (activar sin rol viola el CHECK)
SELECT public.admin_set_user_role('<uuid-objetivo>', 'buyer');
SELECT public.admin_set_user_active('<uuid-objetivo>', true);
SELECT is_active, status_changed_at FROM public.profiles WHERE id = '<uuid-objetivo>';
```

Esperado: `is_active = true`, `status_changed_at` poblado.

### 5.4 Desactiva otro usuario (no a sí mismo)

```sql
SELECT public.admin_set_user_active('<uuid-otro-usuario>', false);
SELECT is_active FROM public.profiles WHERE id = '<uuid-otro-usuario>';
```

Esperado: `is_active = false`.

### 5.5 Genera fila de auditoría por cada cambio

```sql
SELECT action, old_role, new_role, old_is_active, new_is_active
FROM public.profile_access_audit
WHERE profile_id = '<uuid-objetivo>'
ORDER BY created_at;
```

Esperado: filas con `set_role` y `set_active`, sin omisiones.

---

## 6. Protecciones contra operaciones inválidas

### 6.1 Administrador no puede auto-desactivarse

```sql
-- Como <admin-uuid>
SELECT public.admin_set_user_active('<admin-uuid>', false);
```

Esperado: excepción `P0001` "administrators cannot deactivate themselves".

### 6.2 Administrador no puede auto-degradarse

```sql
SELECT public.admin_set_user_role('<admin-uuid>', 'buyer');
```

Esperado: excepción `P0001` "administrators cannot demote themselves".

### 6.3 No se puede eliminar el único administrador activo

```sql
-- Con un solo admin activo en el sistema:
SELECT public.admin_set_user_active('<admin-uuid>', false);
-- o
SELECT public.admin_set_user_role('<admin-uuid>', 'buyer');
```

Esperado: excepción `P0001` "cannot deactivate/remove the last active administrator".

### 6.4 Dos administradores concurrentes no dejan cero admins

Ejecutar en dos sesiones **simultáneas** (herramientas como pgbench o dos
conexiones paralelas en psql):

```
Sesión A: SELECT public.admin_set_user_active('<admin-B-uuid>', false);
Sesión B: SELECT public.admin_set_user_active('<admin-A-uuid>', false);
```

Esperado: una transacción tiene éxito, la otra falla con el bloqueo del
invariante (PG serializa vía `FOR UPDATE`). Verificar post-prueba:

```sql
SELECT count(*) FROM public.profiles WHERE role = 'administrator' AND is_active = true;
```

Esperado: ≥ 1.

---

## 7. Usuario inactivo

Precondición: usuario `<uuid-inactivo>` con `role = 'buyer'` pero `is_active = false`.

### 7.1 `is_active_user()` devuelve `false`

```sql
-- Simular sesión como <uuid-inactivo>
SELECT public.is_active_user();
```

Esperado: `false`.

### 7.2 `is_admin()` devuelve `false` aunque rol sea `administrator`

```sql
-- Usuario con role = 'administrator' pero is_active = false
SELECT public.is_admin();
```

Esperado: `false`.

### 7.3 No obtiene privilegios operativos

```sql
SELECT public.admin_set_user_role('<cualquier-uuid>', 'buyer');
```

Esperado: excepción `42501` "not authorized" (falla en `is_admin()` check).

---

## 8. `set_display_name`

> **Precondición:** la RPC exige `is_active_user()`. Todos los casos válidos
> (8.1–8.4) se ejecutan como un usuario **activo** (con rol asignado e
> `is_active = true`). El rechazo del usuario inactivo/sin perfil se prueba en 8.5.

### 8.1 Valor válido actualiza solo `display_name`

```sql
-- Como usuario activo
SELECT public.set_display_name('Nombre Válido');
SELECT display_name, role, is_active FROM public.profiles WHERE id = auth.uid();
```

Esperado: `display_name = 'Nombre Válido'`; `role` e `is_active` sin cambio. El
email no aplica (no existe columna en `profiles`).

### 8.2 Rechaza cadena vacía

```sql
SELECT public.set_display_name('');
SELECT public.set_display_name('   ');
```

Esperado en ambos: excepción `22023` "display name must be between 2 and 60 characters".

### 8.3 Rechaza longitud inválida

```sql
SELECT public.set_display_name('A');                              -- 1 char: corto
SELECT public.set_display_name(repeat('x', 61));                 -- 61 chars: largo
```

Esperado: excepción `22023` en ambos.

### 8.4 No modifica `role` ni `is_active`

Verificado implícitamente en 8.1. Confirmar también que el UPDATE no incluye
esos campos:

```sql
-- Fijar valores conocidos (como admin)
SELECT public.admin_set_user_role('<uuid-objetivo>', 'buyer');
SELECT public.admin_set_user_active('<uuid-objetivo>', true);

-- Ejecutar como el usuario objetivo (activo)
SELECT public.set_display_name('Test Name');

-- Verificar
SELECT role, is_active FROM public.profiles WHERE id = auth.uid();
```

Esperado: `role = 'buyer'`, `is_active = true`. No hay columna `email` que tocar.

### 8.5 Rechaza usuario inactivo o sin perfil (fail-closed)

```sql
-- Como usuario con is_active = false (o sin fila en profiles):
SELECT public.set_display_name('Cualquier Nombre');
```

Esperado: excepción `42501` "inactive or missing profile". El `display_name`
no cambia.

### 8.6 Rechaza caracteres de control

```sql
-- Como usuario activo:
SELECT public.set_display_name(E'Nombre\tcon tab');
SELECT public.set_display_name(E'Nombre\ncon salto');
```

Esperado: excepción `22023` "display name contains invalid characters"
(clase POSIX `[[:cntrl:]]`).

---

## 9. Auditoría

### 9.1 Append-only — no UPDATE ni DELETE directo como `authenticated`

```sql
-- Como usuario autenticado cualquiera
UPDATE public.profile_access_audit SET action = 'hacked' WHERE true;
DELETE FROM public.profile_access_audit WHERE true;
INSERT INTO public.profile_access_audit (action) VALUES ('set_role');
```

Esperado: todas fallan con `42501`.

### 9.2 Solo administrador puede leer

```sql
-- Como usuario sin rol de administrador:
SELECT * FROM public.profile_access_audit;
```

Esperado: 0 filas (RLS filtra todo).

```sql
-- Como administrador activo:
SELECT count(*) FROM public.profile_access_audit;
```

Esperado: N ≥ 0 (todas las filas visibles).

### 9.3 Toda operación admin genera fila

Ejecutar `admin_set_user_role` y `admin_set_user_active` y verificar que
cada llamada produce exactamente 1 fila nueva en `profile_access_audit`.

---

## 10. Seguridad

### 10.1 `anon` sin acceso

```sql
SET LOCAL role TO anon;
SELECT * FROM public.profiles;
SELECT * FROM public.profile_access_audit;
SELECT public.current_user_role();
SELECT public.is_admin();
```

Esperado: todas fallan o devuelven 0 filas (RLS + sin grant de tabla para `anon`).

> Nota: `anon` no tiene `EXECUTE` sobre las funciones; `SELECT public.is_admin()`
> puede fallar con `42501` en lugar de devolver `false`. Ambas son respuestas
> aceptables.

### 10.2 `authenticated` solo con grants previstos

```sql
-- Como authenticated sin perfil existente o inactivo:
SELECT has_table_privilege('authenticated', 'public.profiles', 'INSERT');
SELECT has_table_privilege('authenticated', 'public.profiles', 'UPDATE');
SELECT has_table_privilege('authenticated', 'public.profiles', 'DELETE');
```

Esperado: `false` en los tres.

```sql
SELECT has_table_privilege('authenticated', 'public.profiles', 'SELECT');
```

Esperado: `true`.

### 10.2b `service_role` sin privilegios directos sobre Auth/RLS

Aunque `service_role` bypassea RLS, no debe conservar privilegios ACL sobre
estas tablas. Esto evita que un contexto servidor pueda borrar o alterar la
auditoría sin pasar por las RPCs controladas.

```sql
SELECT has_table_privilege('service_role', 'public.profiles', 'TRUNCATE');
SELECT has_table_privilege('service_role', 'public.profile_access_audit', 'TRUNCATE');
SELECT has_table_privilege('service_role', 'public.profile_access_audit', 'TRIGGER');
```

Esperado: `false` en las tres consultas.

### 10.3 `PUBLIC` sin `EXECUTE` no autorizado

```sql
SELECT has_function_privilege('public', 'public.tg_handle_new_user()', 'EXECUTE');
SELECT has_function_privilege('public', 'public.is_admin()', 'EXECUTE');
```

Esperado: `false` en todos (REVOKE FROM PUBLIC aplicado).

### 10.4 `raw_user_meta_data` no concede permisos

Cubierto en §3.6. Verificar adicionalmente que ninguna función lee metadata para
derivar permisos:

```sql
-- El trigger tg_handle_new_user solo lee 'display_name' de metadata:
-- Verificación por inspección del código fuente (análisis estático).
-- No hay evaluación dinámica de metadata en is_admin() ni helpers.
```

---

## 11. Bootstrap del primer administrador

### 11.1 Procedimiento local (roles de prueba)

Ejecutar **como `postgres`** (rol de owner, no desde el cliente frontend):

```sql
-- Paso 1: crear el usuario en Auth (en producción: vía Supabase Auth)
-- En local: insertar directamente en auth.users para prueba

-- Paso 2: promover manualmente (sin RPCs, usando el rol privilegiado)
UPDATE public.profiles
   SET role            = 'administrator',
       is_active       = true,
       role_changed_at   = now(),
       status_changed_at = now()
 WHERE id = '<uuid-del-futuro-admin>';

-- Paso 3: registrar en auditoría.
-- profile_id y actor_user_id son NOT NULL sin FK (snapshots de identidad).
-- Sin actor interactivo, se usa el centinela de bootstrap documentado:
--   00000000-0000-0000-0000-000000000000
INSERT INTO public.profile_access_audit
  (profile_id, actor_user_id, action, old_role, new_role)
VALUES
  ('<uuid-del-futuro-admin>', '00000000-0000-0000-0000-000000000000', 'set_role', NULL, 'administrator');

INSERT INTO public.profile_access_audit
  (profile_id, actor_user_id, action, old_is_active, new_is_active)
VALUES
  ('<uuid-del-futuro-admin>', '00000000-0000-0000-0000-000000000000', 'set_active', false, true);
```

### 11.2 Verificación post-bootstrap

```sql
SELECT id, role, is_active FROM public.profiles WHERE role = 'administrator' AND is_active = true;
```

Esperado: exactamente 1 fila.

```sql
-- Simular sesión del admin recién promovido:
SELECT public.is_admin();
```

Esperado: `true`.

### 11.3 Retiro del procedimiento temporal

Una vez establecido el primer admin, todas las promociones posteriores deben
usar exclusivamente las RPCs (`admin_set_user_role`, `admin_set_user_active`).
Verificar que ningún script de bootstrap queda en el repositorio:

```bash
git grep -r "UPDATE public.profiles SET role" .
git grep -r "SET role.*administrator" .
```

Esperado: solo aparece en este plan de pruebas (documentación), no en scripts
de migración ni código fuente.

### 11.4 Sin secretos en repositorio

```bash
git log --all --oneline --diff-filter=A -- "*.sql" "*.env*" "*.json"
git grep -r "password\|secret\|service_role_key\|postgres@" -- "*.sql" "*.md"
```

Esperado: ningún UUID real, email, contraseña ni key de servicio.

---

## 12. Rollback conceptual local

> No existe `DOWN` en migraciones Supabase por convención. El rollback local se
> realiza reseteando la base local o aplicando un script de reversión manual.

### 12.1 Reset completo de la instancia local

```bash
supabase db reset
```

Elimina todos los objetos del esquema public local y re-aplica desde cero.
Usar este comando después de cada ciclo de pruebas destructivas.

### 12.2 Script de reversión manual (ejecutar en orden inverso)

Si se necesita revertir sin un reset completo:

```sql
-- 1. Eliminar policies
DROP POLICY IF EXISTS profiles_select_self_or_admin ON public.profiles;
DROP POLICY IF EXISTS audit_select_admin ON public.profile_access_audit;

-- 2. Deshabilitar RLS
ALTER TABLE public.profiles             DISABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_access_audit DISABLE ROW LEVEL SECURITY;

-- 3. Revocar grants (invertir el orden de creación)
REVOKE SELECT ON public.profiles             FROM authenticated;
REVOKE SELECT ON public.profile_access_audit FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.current_user_role()    FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_active_user()       FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.is_admin()             FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_role(uuid, public.app_role, uuid) FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.admin_set_user_active(uuid, boolean, uuid)       FROM authenticated;
REVOKE EXECUTE ON FUNCTION public.set_display_name(text) FROM authenticated;

-- 4. Eliminar triggers
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS set_updated_at ON public.profiles;

-- 5. Eliminar funciones
DROP FUNCTION IF EXISTS public.set_display_name(text);
DROP FUNCTION IF EXISTS public.admin_set_user_active(uuid, boolean, uuid);
DROP FUNCTION IF EXISTS public.admin_set_user_role(uuid, public.app_role, uuid);
DROP FUNCTION IF EXISTS public.is_admin();
DROP FUNCTION IF EXISTS public.is_active_user();
DROP FUNCTION IF EXISTS public.current_user_role();
DROP FUNCTION IF EXISTS public.tg_handle_new_user();
DROP FUNCTION IF EXISTS public.tg_set_updated_at();

-- 6. Eliminar tablas (CASCADE elimina índices y FKs)
DROP TABLE IF EXISTS public.profile_access_audit;
DROP TABLE IF EXISTS public.profiles;

-- 7. Eliminar tipo
DROP TYPE IF EXISTS public.app_role;
```

### 12.3 Restricciones del rollback

- Si ya existen filas en `profiles` (usuarios registrados), `DROP TABLE` fallará
  sin `CASCADE`. Usar `TRUNCATE` primero si el entorno lo permite.
- El `AFTER INSERT ON auth.users` trigger es propiedad del schema `public`; borrarlo
  no requiere `CASCADE` pero sí permisos de owner.
- En Cloud, no hay rollback sin soporte de Supabase. La estrategia es migración
  hacia adelante (nueva migración que revierta).

---

## 13. Matriz de casos de prueba

| # | Caso | Actor | Acción | Resultado esperado |
|---|---|---|---|---|
| T01 | Enum creado con valores correctos | `postgres` | `SELECT enumlabel FROM pg_enum…` | 4 valores en inglés |
| T02 | Tabla `profiles` creada | `postgres` | `SELECT FROM information_schema.tables` | 1 fila |
| T03 | Tabla `profile_access_audit` creada | `postgres` | ídem | 1 fila |
| T04 | Trigger `on_auth_user_created` creado | `postgres` | `SELECT FROM information_schema.triggers` | 1 fila |
| T05 | Trigger `set_updated_at` creado | `postgres` | ídem | 1 fila |
| T06 | 8 funciones creadas con security correcto | `postgres` | `SELECT FROM information_schema.routines` | 8 filas |
| T07 | 2 policies creadas | `postgres` | `SELECT FROM pg_policies` | 2 filas |
| T08 | RLS activo en ambas tablas | `postgres` | `SELECT relrowsecurity FROM pg_class` | `true` en 2 filas |
| T09 | `authenticated` tiene SELECT sobre profiles | `postgres` | `has_table_privilege(...)` | `true` |
| T10 | `authenticated` no tiene INSERT/UPDATE/DELETE | `postgres` | `has_table_privilege(...)` | `false` × 3 |
| T11 | `anon` sin grants de tabla | `postgres` | `has_table_privilege('anon',...)` | `false` en todo |
| T11b | `service_role` sin grants directos de tabla | `postgres` | `has_table_privilege('service_role',...)` | `false`, incluido `TRUNCATE` / `TRIGGER` |
| T12 | `PUBLIC` sin EXECUTE en funciones | `postgres` | `has_function_privilege('public',...)` | `false` en 8 funciones |
| T13 | Alta crea profile automáticamente | `postgres` | INSERT en `auth.users` | 1 fila en profiles |
| T14 | Profile recién creado: role NULL | `postgres` | SELECT sobre profiles | `role IS NULL` |
| T15 | Profile recién creado: is_active false | `postgres` | SELECT sobre profiles | `is_active = false` |
| T16 | Email NO almacenado en profiles | `postgres` | `SELECT column_name … = 'email'` | 0 filas (columna inexistente) |
| T17 | Metadata con display_name → solo visual | `postgres` | INSERT con meta + SELECT | `role IS NULL`, `is_active = false` |
| T18 | Metadata maliciosa no concede rol | `postgres` | INSERT con `"role":"administrator"` | `role IS NULL` |
| T19 | Fallo en trigger bloquea alta | `postgres` | PK clash forzado | Transacción revertida |
| T20 | Usuario lee perfil propio | `authenticated` | SELECT WHERE id = auth.uid() | 1 fila |
| T21 | Usuario no lee perfil ajeno | `authenticated` | SELECT WHERE id = otro | 0 filas |
| T22 | Usuario no modifica role | `authenticated` | UPDATE SET role = ... | Error 42501 |
| T23 | Usuario no modifica is_active | `authenticated` | UPDATE SET is_active = ... | Error 42501 |
| T24 | Usuario no inserta profile | `authenticated` | INSERT INTO profiles | Error 42501 |
| T25 | Usuario no elimina profile | `authenticated` | DELETE FROM profiles | Error 42501 |
| T26 | Admin lee todos los perfiles | `authenticated` (admin) | SELECT COUNT(*) | N filas |
| T27 | Admin asigna rol | `authenticated` (admin) | `admin_set_user_role(...)` | role actualizado + auditoría |
| T28 | Admin activa usuario | `authenticated` (admin) | `admin_set_user_active(..., true)` | is_active = true + auditoría |
| T29 | Admin desactiva otro usuario | `authenticated` (admin) | `admin_set_user_active(..., false)` | is_active = false + auditoría |
| T27b | `admin_set_user_role` rechaza rol NULL | `authenticated` (admin) | `admin_set_user_role(target, NULL)` | Error 22004 (no violación de CHECK) |
| T30 | Auditoría registra cada cambio | `authenticated` (admin) | SELECT FROM profile_access_audit | 1 fila por operación |
| T30b | Auditoría sobrevive al borrado del sujeto | `postgres` | DELETE de auth.users + SELECT audit | fila persiste; `profile_id`/`actor_user_id` intactos |
| T31 | Admin no puede auto-desactivarse | `authenticated` (admin) | `admin_set_user_active(self, false)` | Error P0001 |
| T32 | Admin no puede auto-degradarse | `authenticated` (admin) | `admin_set_user_role(self, 'buyer')` | Error P0001 |
| T33 | No se puede eliminar último admin (deactivate) | `authenticated` (admin único) | `admin_set_user_active(self, false)` | Error P0001 |
| T34 | No se puede eliminar último admin (role change) | `authenticated` (admin único) | `admin_set_user_role(self, 'buyer')` | Error P0001 |
| T35 | Concurrencia dos admins → invariante preservado | 2 sesiones paralelas | des-activar mutuamente | ≥ 1 admin activo al final |
| T36 | `is_active_user()` para inactivo → false | `authenticated` (inactivo) | `SELECT public.is_active_user()` | `false` |
| T37 | `is_admin()` para inactivo → false | `authenticated` (inactivo, role=admin) | `SELECT public.is_admin()` | `false` |
| T38 | Inactivo no puede llamar RPCs admin | `authenticated` (inactivo) | `admin_set_user_role(...)` | Error 42501 |
| T39 | `set_display_name` con valor válido | `authenticated` (activo) | `set_display_name('Nombre')` | display_name actualizado |
| T40 | `set_display_name` rechaza vacío | `authenticated` (activo) | `set_display_name('')` | Error 22023 |
| T41 | `set_display_name` rechaza 1 char | `authenticated` (activo) | `set_display_name('A')` | Error 22023 |
| T42 | `set_display_name` rechaza >60 chars | `authenticated` (activo) | `set_display_name(repeat('x',61))` | Error 22023 |
| T43 | `set_display_name` no toca role/is_active | `authenticated` (activo) | `set_display_name(...)` + SELECT | otros campos sin cambio |
| T43b | `set_display_name` rechaza usuario inactivo/sin perfil | `authenticated` (inactivo) | `set_display_name('X')` | Error 42501 |
| T43c | `set_display_name` rechaza caracteres de control | `authenticated` (activo) | `set_display_name(E'a\tb')` | Error 22023 |
| T44 | Auditoría: no INSERT directo | `authenticated` | INSERT INTO profile_access_audit | Error 42501 |
| T45 | Auditoría: no UPDATE | `authenticated` | UPDATE profile_access_audit | Error 42501 |
| T46 | Auditoría: no DELETE | `authenticated` | DELETE FROM profile_access_audit | Error 42501 |
| T47 | Auditoría: solo admin puede leer | `authenticated` (no admin) | SELECT FROM profile_access_audit | 0 filas |
| T48 | `anon` sin acceso a profiles | `anon` | SELECT FROM profiles | Error o 0 filas |
| T49 | `anon` sin acceso a audit | `anon` | SELECT FROM profile_access_audit | Error o 0 filas |
| T50 | Bootstrap: promover primer admin | `postgres` | UPDATE directo + INSERT auditoría | role=administrator, is_active=true |
| T51 | Post-bootstrap: `is_admin()` devuelve true | `authenticated` (admin) | `SELECT public.is_admin()` | `true` |
| T52 | Sin secretos en repositorio | CI / git grep | `git grep` sobre passwords/keys | 0 resultados |

---

## 14. Pruebas ACL — segunda migración (`auth_function_privilege_hardening`)

> Estas pruebas verifican los cambios aplicados por la segunda migración:
> revocación de grants existentes, re-grants mínimos, `ALTER DEFAULT PRIVILEGES`,
> índice parcial y políticas RLS optimizadas.
> Suite completa en `acl_tests.sql`; se ejecuta después de `auth_tests.sql`.

### 14.1 Casos de prueba ACL

| # | Caso | Actor | Resultado esperado |
|---|---|---|---|
| ACL-01 | `anon` no puede ejecutar ninguna de las 8 funciones | `postgres` | `has_function_privilege('anon', ...) = false` × 8 |
| ACL-02 | `authenticated` NO puede ejecutar funciones de trigger | `postgres` | `false` para `tg_set_updated_at` y `tg_handle_new_user` |
| ACL-03 | `authenticated` SÍ puede ejecutar los 6 helpers/RPC | `postgres` | `true` para `current_user_role`, `is_active_user`, `is_admin`, `admin_set_user_role`, `admin_set_user_active`, `set_display_name` |
| ACL-04 | `service_role` no puede ejecutar ninguna de las 8 funciones | `postgres` | `false` × 8 |
| ACL-05 | Índice `profiles_updated_by_idx` existe y es parcial | `postgres` | `indexdef` contiene `WHERE` |
| ACL-06 | Políticas RLS `(SELECT ...)` siguen existiendo tras la sustitución | `postgres` | Ambas policies en `pg_policy` |
| ACL-07 | RLS funcional con políticas optimizadas — usuario ve solo su fila | `authenticated` (Bob) | 1 fila |
| ACL-08 | Admin sigue viendo todas las filas con políticas optimizadas | `authenticated` (Alice/admin) | ≥ 1 fila |
| ACL-09a | La entrada `pg_default_acl` de `postgres/public` quedó registrada sin roles Data API | `postgres` | ACL solo contiene `postgres=X/postgres` |
| ACL-09b | **Limitación conocida:** el `ALTER DEFAULT PRIVILEGES` NO protege funciones nuevas (una función nueva sigue ejecutable por `anon` vía PUBLIC) | `postgres` | `has_function_privilege('anon', probe) = true` → confirma que el REVOKE explícito por función es obligatorio |
| ACL-10 | Resumen de grants efectivos en las 8 funciones (diagnóstico visual) | `postgres` | 24 filas con el patrón correcto de `true`/`false` |

### 14.2 Grant matrix esperada (ACL-10)

| Rol | Función | `puede_ejecutar` |
|---|---|---|
| `anon` | todas las 8 | `f` |
| `authenticated` | `tg_set_updated_at`, `tg_handle_new_user` | `f` |
| `authenticated` | `current_user_role`, `is_active_user`, `is_admin`, `admin_set_user_role`, `admin_set_user_active`, `set_display_name` | `t` |
| `service_role` | todas las 8 | `f` |

### 14.3 Nota sobre ACL-09 — el default NO protege funciones futuras

**Hallazgo de auditoría (severidad Alta, corregido en documentación).** El
`ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public REVOKE EXECUTE ON
FUNCTIONS FROM PUBLIC, anon, authenticated, service_role` de la Sección 3 **no
impide** que una función nueva creada por `postgres` en `public` sea ejecutable
por los roles Data API. Verificación empírica en la imagen Postgres de Supabase:

- Tras aplicar la migración, `pg_default_acl` registra
  `postgres | public | f | {postgres=X/postgres}` (ACL-09a confirma que la
  sentencia se ejecutó).
- Sin embargo, una función nueva de `postgres` obtiene `proacl` con `=X/postgres`
  (PUBLIC=EXECUTE): `has_function_privilege('anon', probe) = true` (ACL-09b).
- Un `GRANT` a un rol nombrado vía `ALTER DEFAULT PRIVILEGES` **sí** surte efecto,
  lo que prueba que el default ACL se consulta; solo el `REVOKE FROM PUBLIC` no
  se honra al crear objetos nuevos.

**Causa:** PostgreSQL calcula el ACL de una función nueva a partir de
`acldefault('f')`, que incluye `PUBLIC=EXECUTE`; además `postgres` es miembro de
`anon`/`authenticated`/`service_role` en la imagen Supabase. El REVOKE-de-PUBLIC
registrado en el default no se aplica a los objetos nuevos.

**Consecuencia operativa:** el `ALTER DEFAULT PRIVILEGES` es *best-effort* y no es
una barrera de seguridad. El control autoritativo y verificado es el **REVOKE
explícito por función** (Sección 1 de la migración). **Toda migración futura debe
revocar EXECUTE explícitamente** (de `PUBLIC` y de cada rol Data API, con firma
completa) sobre cada función nueva, tal como hacen la primera y la segunda
migración. No confiar en el default para proteger funciones de Fase 4+.

---

## Anexo: orden de ejecución recomendado

1. `supabase db reset` (entorno limpio).
2. Aplicar migración: `supabase db push --local`.
3. Ejecutar T01–T12 (verificación estructural).
4. Insertar usuarios de prueba.
5. Ejecutar T13–T19 (trigger auth.users).
6. Bootstrap primer admin (§11).
7. Ejecutar T20–T25 (usuario normal).
8. Ejecutar T26–T30 (admin).
9. Ejecutar T31–T35 (protecciones).
10. Ejecutar T36–T38 (usuario inactivo).
11. Ejecutar T39–T43 (set_display_name).
12. Ejecutar T44–T49 (auditoría y seguridad).
13. Ejecutar T50–T52 (bootstrap y secretos).
14. `supabase db reset` (limpiar).

---

*Este plan se actualiza cuando cambie la migración o los requisitos de seguridad.*
*Última revisión: 2026-07-27 — segunda migración `auth_function_privilege_hardening` añadida.*
