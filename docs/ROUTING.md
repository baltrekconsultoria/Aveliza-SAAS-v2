# Routing y guards — Aveliza SaaS

Ver también: [ARCHITECTURE.md](ARCHITECTURE.md) · [BUSINESS_RULES.md](BUSINESS_RULES.md#roles) · [DEPLOYMENT.md](DEPLOYMENT.md)

Versión de React Router: **`react-router-dom@7.18.1`** (`BrowserRouter` vía `<Routes>`/`<Route>`).

---

## Estructura de archivos

```
src/features/routing/
  AppRouter.tsx      — árbol completo de <Routes>
  guards.tsx         — componentes guard (outlet wrappers y RoleGuard)
  moduleRoutes.ts    — tabla URL ↔ moduleId, helpers de navegación
  pages.tsx          — páginas de estado auth (login, recovery, error)
  index.ts           — re-exportaciones públicas del feature
```

---

## Árbol de rutas

```
<Routes>
  <PublicOnlyRoute>               ← redirige si ya está autenticado
    /login
    /forgot-password

  /reset-password                 ← PasswordResetRoute (maneja token Supabase)

  <AuthenticatedRoute>            ← redirige a /login si anonymous
    /inactive
    /provisioning
    /unauthorized
    <ActiveUserRoute>             ← redirige según status (inactive, recovery)
      <ProvisionedUserRoute>      ← redirige a /provisioning si rol/perfil falta
        /                         ← DefaultModuleRoute → primera ruta del rol
        /*                        ← ModuleRoute → RoleGuard → <App />
```

---

## Rutas públicas

| Ruta | Componente | Descripción |
|---|---|---|
| `/login` | `LoginPage` | Formulario email/contraseña; modo mock muestra usuarios de demostración |
| `/forgot-password` | `ForgotPasswordPage` | Solicita envío de email de recuperación; respuesta genérica para no revelar existencia de cuenta |

Ambas rutas están dentro de `<PublicOnlyRoute>`. Si el usuario ya tiene `status === "authenticated"` al acceder, es redirigido a su módulo inicial (o a `location.state.from` si existe).

---

## Rutas de estado Auth

Rutas que manejan estados intermedios del ciclo de autenticación. No son módulos de negocio.

| Ruta | Guard | Comportamiento |
|---|---|---|
| `/inactive` | `AuthenticatedRoute` | Muestra mensaje; el usuario existe pero `is_active = false` |
| `/provisioning` | `AuthenticatedRoute` | Muestra mensaje; el perfil no está listo (`provisioning_pending` o `provisioning_error`) |
| `/unauthorized` | `AuthenticatedRoute` | El usuario no tiene rol para el módulo solicitado; muestra la ruta fallida y enlace al módulo inicial |
| `/reset-password` | `PasswordResetRoute` (sin guard externo) | Solo activo cuando `status === "password_recovery"`; en cualquier otro estado redirige según condición |

---

## Rutas de módulos

Todos los módulos de negocio se resuelven mediante `ModuleRoute`, que hace lookup en la tabla `moduleRoutes` y delega en `<RoleGuard>`.

### Tabla URL → moduleId → currentTab (App.tsx)

| URL | `moduleId` | `currentTab` en `App` |
|---|---|---|
| `/dashboard` | `dashboard` | `"dashboard"` |
| `/compras` | `compras` | `"compras"` |
| `/traslado` | `traslado` | `"traslado"` |
| `/programacion` | `programacion` | `"programacion"` |
| `/flota` | `administracion` | `"administracion"` |
| `/choferes` | `choferes` | `"choferes"` |
| `/unidades` | `unidades` | `"unidades"` |
| `/transportistas` | `transportistas` | `"transportistas"` |
| `/proveedores` | `proveedores` | `"proveedores"` |
| `/productos` | `productos` | `"productos"` |
| `/destinos` | `destinos` | `"destinos"` |
| `/origenes` | `origenes` | `"origenes"` |
| `/mi-carga` | `chofer-carga` | `"chofer-carga"` |
| `/kilometraje-combustible` | `kilometraje-combustible` | `"kilometraje-combustible"` |
| `/power-bi` | `powerbi` | `"powerbi"` |
| `/users` | `users` | (ruta propia con su propio `RoleGuard` en `AppRouter.tsx`, no pasa por `ModuleRoute`/`currentTab`) |

> **Corrección (2026-08-28):** esta tabla tenía solo 12 de las 16 entradas reales de `moduleRoutes.ts` — faltaban `destinos`, `origenes`, `kilometraje-combustible` y `users`. El módulo Orígenes llegó a estar sin registrar en `moduleRoutes.ts` (causaba 404 al navegar/recargar `/origenes`), ya corregido en el código; esta tabla ahora refleja las 16 entradas vigentes.

**Relación URL → currentTab:**
1. `moduleIdFromPath(location.pathname)` lee la tabla y devuelve el `moduleId`.
2. `App` inicializa `currentTab` con ese valor (`useState(() => moduleIdFromPath(...))`).
3. Un `useEffect` sincroniza `currentTab` cuando `location.pathname` cambia.
4. `App` renderiza el panel correspondiente con `{currentTab === "<id>" && ...}`.
5. Cuando el usuario navega por el sidebar, `selectTab` llama `pathForModule(tabId)` y hace `navigate(path)`, lo que actualiza `location.pathname` y vuelve a disparar el efecto.

---

## Guards

### `PublicOnlyRoute`
Envuelve rutas que solo deben ser accesibles sin sesión activa.

| `status` | Acción |
|---|---|
| `"anonymous"` | Renderiza `<Outlet>` (la ruta pública) |
| `"authenticated"` | `<Navigate to={from \|\| defaultRouteForRole(role)}>` |
| `"inactive"` | `<Navigate to="/inactive">` |
| `"provisioning_*"` | `<Navigate to="/provisioning">` |
| `"password_recovery"` | `<Navigate to="/reset-password">` |
| `loading` | Muestra pantalla de carga |

### `AuthenticatedRoute`
Exige que haya una sesión iniciada.

| `status` | Acción |
|---|---|
| `"anonymous"` | `<Navigate to="/login" state={{ from: pathname }}>` |
| Cualquier otro | Renderiza `<Outlet>` |
| `loading` | Muestra pantalla de carga |

### `ActiveUserRoute`
Exige que el usuario esté activo y sin estado pendiente.

| `status` | Acción |
|---|---|
| `"inactive"` | `<Navigate to="/inactive">` |
| `"password_recovery"` | `<Navigate to="/reset-password">` |
| `"anonymous"` | `<Navigate to="/login">` |
| `"authenticated"` | Renderiza `<Outlet>` |
| `loading` | Muestra pantalla de carga |

### `ProvisionedUserRoute`
Exige que el perfil esté completamente aprovisionado (rol y usuario presentes).

| Condición | Acción |
|---|---|
| `status === "provisioning_pending"` | `<Navigate to="/provisioning">` |
| `status === "provisioning_error"` | `<Navigate to="/provisioning">` |
| `status !== "authenticated"` \|\| `!user` \|\| `!role` | `<Navigate to="/provisioning">` |
| Todo correcto | Renderiza `<Outlet>` |
| `loading` | Muestra pantalla de carga |

### `RoleGuard`
Verifica que el rol del usuario tenga acceso al módulo concreto. Se instancia por cada `ModuleRoute`.

| Condición | Acción |
|---|---|
| `canAccessModule(role, navItem.roles) === true` | Renderiza `children` (`<App />`) |
| `canAccessModule` devuelve `false` o `navItem` no existe | `<Navigate to="/unauthorized" state={{ from: pathname }}>` |

---

## Comportamiento 401 / 403

React Router no produce errores HTTP directamente (es una SPA). Los equivalentes funcionales son:

| Equivalente | Condición | Destino |
|---|---|---|
| 401 — no autenticado | `status === "anonymous"` en `AuthenticatedRoute` | `/login` con `state.from` preservado |
| 403 — sin rol para el módulo | `canAccessModule` falla en `RoleGuard` | `/unauthorized` con `state.from` preservado |
| 403 — cuenta inactiva | `status === "inactive"` | `/inactive` |
| 403 — perfil sin provisionar | `status === "provisioning_*"` | `/provisioning` |

En `/unauthorized` el componente lee `location.state.from` para mostrar la ruta que fue denegada y ofrece un enlace al módulo inicial del rol.

---

## Recuperación de contraseña

Flujo completo:

1. Usuario accede a `/forgot-password` → `ForgotPasswordPage` llama `requestPasswordRecovery(email)`. La respuesta siempre es genérica (no revela si el correo existe).
2. Supabase envía el email con el enlace de recuperación.
3. El enlace redirige al dominio de la app con un token en el fragmento de URL (`#access_token=...&type=recovery`). Supabase JS lo intercesa en `onAuthStateChange` y transiciona `status` a `"password_recovery"`.
4. `PasswordResetRoute` (en `/reset-password`) detecta `status === "password_recovery"` y renderiza `ResetPasswordPage`.
5. El usuario introduce y confirma la nueva contraseña; `updatePassword` llama `supabase.auth.updateUser`. Tras el éxito, `status` transiciona a `"authenticated"` y `PasswordResetRoute` redirige al módulo inicial.
6. Si el usuario llega a `/reset-password` sin token válido (status diferente de `"password_recovery"`), es redirigido según su estado actual.

---

## Ruta por defecto y primer módulo del rol

`DefaultModuleRoute` (en `/`) llama `defaultRouteForRole(role)`, que recorre `navItems` y devuelve la ruta del primer módulo al que el rol tiene acceso. Si no hay ninguno, devuelve `/unauthorized`.

`navItems` y `canAccessModule` están definidos en `src/config/` y son la fuente de verdad para permisos de módulo.

---

## Fallback SPA en producción (Hostinger)

> **Corrección (2026-08-28):** esta sección describía una configuración de Vercel. El frontend productivo actual **no se despliega en Vercel** — es un build estático de Vite servido desde Hostinger (`public_html/`). Ver [DEPLOYMENT.md](DEPLOYMENT.md).

La app usa `BrowserRouter`: cuando un usuario accede directamente a una URL de módulo (por ejemplo `/compras`, o recarga la página estando ahí), el servidor debe devolver `index.html` para esa ruta en vez de un 404, ya que no existe un archivo físico `/compras`. En Hostinger esto se resuelve con una regla de reescritura en `.htaccess` que envía toda ruta no encontrada a `index.html` — ver el detalle y la trampa conocida (un ZIP mal generado puede hacer que `/assets/*` tampoco exista, y ese fallback SPA entonces enmascara el problema real sirviendo HTML donde se esperaba JS/CSS) en [DEPLOYMENT.md](DEPLOYMENT.md#lección-del-último-despliegue-zip-mal-generado-en-windows).
