# AI_CONTEXT.md

> **Historical document.** Written 2026-07-27, when Supabase was not yet connected and the schema was empty. It reflects an earlier implementation state — Cloud today has 25 tables, 60 RPCs and full RLS. For the current source of truth see [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md), [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) and [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md). Kept for its historical record of Phase 1 modularization and early role/module design.

## 1. Proyecto

**Nombre:** Aveliza SaaS  
**Dominio:** logística, abastecimiento, transporte T1, flota y seguimiento de carga avícola.

El proyecto empezó como diseño en Stitch, fue evolucionado en Google AI Studio y ahora se desarrolla de forma productiva en Antigravity sobre un repositorio GitHub clonado localmente.

---

## 2. Estado actual

- Existe un frontend funcional basado en React, TypeScript y Vite.
- El diseño visual contiene múltiples módulos y flujos operativos, todos funcionales.
- Los datos todavía usan `localStorage` exclusivamente — Supabase aún no está conectado.
- La **Fase 1 de modularización** fue completada: el monolito `App.tsx` fue descompuesto progresivamente sin alterar comportamiento.
- `App.tsx` continúa siendo propietario de todo el estado durante esta fase.
- Los archivos pesados se proyectan para Cloudflare R2.
- Power BI se muestra mediante un enlace público embebido, sin autenticación Microsoft.
- Se deben mantener las ramas `main`, `development` y `design`.

---

## 3. Arquitectura objetivo

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS
- Componentes estilo shadcn/ui
- Lucide React

### Backend
- Supabase
- PostgreSQL
- Supabase Auth
- Row Level Security

### Archivos
- Cloudflare R2
- URLs firmadas
- Metadatos en PostgreSQL

### Versionado
- GitHub
- `main`: estable
- `development`: integración funcional
- `design`: diseño y refinamiento visual
- `feature/*`, `fix/*`, `design/*`, `docs/*`: trabajo aislado

---

## 4. Identidad visual

- Primario: `#971D75`
- Navegación: `#76005A`
- Acentos: `#B60056`, `#E3086D`
- Fondo: `#F9F9FC`
- Cards: blanco
- Verde: correcto, activo o completado
- Rojo: error o inactivo
- Naranja: advertencia, parcial o diferencia
- Tipografía: Inter
- Radio estándar: 8 px
- Evitar azules genéricos como color principal

---

## 5. Roles

### Administrador
- Acceso total.
- Administra usuarios, catálogos, pedidos, rutas, flota y reportes.
- CRUD completo de proveedores, transportistas, productos, choferes y unidades.

### Usuario Comprador
- Crea y edita pedidos permitidos.
- Consulta productos y proveedores.
- No crea, edita, activa, desactiva ni elimina proveedores.
- No administra rutas ni flota.

### Programador T1
- Programa y edita rutas.
- Asigna choferes.
- Gestiona relación chofer–camión–carreta.
- Administra módulos operativos autorizados.
- Consulta Power BI.
- No registra ni confirma carga real (decisión confirmada — esa acción es exclusiva del Chofer).

### Chofer
- Consulta sus rutas.
- Registra carga real.
- Registra observaciones y diferencias.
- Confirma llegada.
- Marca ruta como completada.
- No modifica programación, pedido, unidad, transportista ni catálogos.
- No puede editar rutas completadas.

---

## 6. Módulos

- Login
- Panel de Control
- Compras MP
- Nuevo Pedido de Compra multiproducto
- Traslado T1
- Programación T1
- Gestión de Flota
- Choferes
- Unidades
- Transportistas
- Proveedores
- Productos
- Mi Carga
- Dashboard Power BI

---

## 7. Reglas de negocio principales

### Pedidos
- Un pedido puede contener varios productos.
- Un pedido puede requerir varias rutas.
- El pedido no se completa necesariamente en un solo traslado.
- Los productos solicitados se expresan principalmente en jabas.
- La densidad se registra manualmente por línea del pedido.
- Cada línea guarda un peso seleccionado dentro del rango del producto.
- No se solicitan documentos adjuntos en el formulario actual de nuevo pedido.

### Productos
Campos principales:
- `id_producto`
- `producto`
- `descripcion`
- `peso_min`
- `peso_max`
- `estado`

Productos iniciales:
- Pollo Hembra
- Pollo Macho
- Doble
- Roja
- Brasa
- Brasa Hembra
- Brasa Macho

Rangos iniciales de referencia:
- Pollo Hembra: 2.60–3.00 kg
- Pollo Macho: 2.70–3.10 kg
- Doble: 2.80–3.20 kg
- Roja: 2.40–2.90 kg
- Brasa: 1.80–2.30 kg
- Brasa Hembra: 1.70–2.20 kg
- Brasa Macho: 1.90–2.40 kg

### Proveedores
Campos:
- `id_proveedor`
- `nombre`
- `granja`
- `zona`
- `estado`

Al seleccionar proveedor en un pedido:
- se autocompleta granja;
- se autocompleta zona.

El comprador puede consultar proveedores, pero no administrar el catálogo.

### Transportistas
Campos:
- `id_transportista`
- `nombre`
- `estado`

Estado:
- Activo: verde
- Inactivo: rojo

Un chofer se relaciona con un transportista.

### Choferes
- El chofer se crea manualmente en el maestro.
- No se selecciona de una lista previa al registrarlo.
- La creación del chofer no asigna unidad.
- La asignación de unidad ocurre en Gestión de Flota.

### Gestión de Flota
Relaciona:
- chofer
- camión
- carreta
- transportista
- vigencia
- estado
- asignación predeterminada

Al seleccionar un chofer al programar una ruta:
- el camión se autocompleta;
- la carreta se autocompleta;
- el transportista se autocompleta;
- se usa la asignación activa y predeterminada.

### Rutas
Flujo:
`origen → punto de carga → destino`

Una ruta:
- pertenece a un pedido;
- puede transportar varios productos;
- puede cubrir solo parte del pedido;
- tiene Categoría Precio de 1 a 4;
- conserva carga programada y carga real por separado.

Por producto deben existir:
- solicitado;
- ya asignado;
- pendiente;
- programado en esta ruta;
- real recogido;
- diferencia;
- unidad;
- densidad;
- peso seleccionado;
- precio por kg cuando corresponda;
- observación.

Si lo real es menor que lo programado:
- se registra la diferencia;
- el saldo vuelve a quedar pendiente para otra ruta.

Cuando la ruta llega al destino y se completa:
- queda bloqueada;
- no puede editarse;
- pasa al historial;
- si tiene diferencia, queda como cerrada con diferencia.

---

## 8. Estados orientativos

### Pedido
- Borrador
- Sin ruta
- Parcial
- Programado
- En curso
- Completado
- Con diferencia
- Anulado

### Ruta
- Programada
- En movimiento
- En granja
- En carga
- En despacho
- Retraso
- Completada
- Cerrada con diferencia
- Cancelada

---

## 9. Power BI

URL pública embebida:

```text
https://app.powerbi.com/view?r=eyJrIjoiZDQ3M2IxNzEtZjIwZS00NDJhLTlmY2EtNzJiMGU3Nzk2NWU3IiwidCI6ImUyM2QxMDNmLWExYjAtNGUyOS1iZGU0LTQ5ZDFkNzU0NzAyMiJ9
```

Reglas:
- No debe pedir inicio de sesión.
- No debe existir botón "Abrir en nueva pestaña".
- Se mantiene el botón Actualizar.
- Debe mostrarse embebido mediante `iframe`.
- La URL pública vive en `src/config/powerBi.ts` como constante `PUBLIC_POWER_BI_URL`.

---

## 10. Arquitectura de datos objetivo

Entidades previstas:

- users
- profiles
- products
- suppliers
- carriers
- drivers
- vehicles
- trailers
- driver_vehicle_assignments
- purchase_orders
- purchase_order_lines
- routes
- route_load_lines
- route_events
- route_evidence
- audit_logs

Relaciones relevantes:
- proveedor → granja y zona
- transportista → chofer
- chofer → asignación activa de unidad
- pedido → muchas líneas
- pedido → muchas rutas
- ruta → muchas líneas de carga
- ruta → muchos eventos
- ruta → evidencias en R2

---

## 11. Seguridad

- Supabase Auth será la identidad productiva.
- Los roles no deben depender de `localStorage`.
- RLS debe aplicarse por defecto.
- El frontend nunca usa `SUPABASE_SERVICE_ROLE_KEY`.
- Las acciones críticas se validan en base de datos/backend.
- R2 debe usar acceso privado y URLs firmadas.
- Las rutas completadas deben bloquearse también a nivel de backend, no solo en UI.
- Los archivos `.env` no se suben a Git.

---

## 12. Fase 1 de modularización — Resultado real

**Estado:** Completada. Build sin errores. TypeScript sin errores.  
**Principio:** `App.tsx` conserva todo el estado. Solo se extrae presentación y configuración pura.

---

### 12.1 Estructura de carpetas creada

```
src/
  components/
    layout/
      AppHeader.tsx         ← barra superior con búsqueda, avatar y dropdown
      AppSidebar.tsx        ← menú de navegación lateral
      AppShell.tsx          ← contenedor global (header + sidebar + main + footer)
      index.ts
    common/                 ← vacío, pendiente
    ui/                     ← vacío, pendiente
  config/
    constants.ts            ← re-exporta PUBLIC_POWER_BI_URL desde powerBi.ts
    navigation.ts           ← configuración de navItems (id, label, icon, roles)
    powerBi.ts              ← constante PUBLIC_POWER_BI_URL
    roles.ts                ← helpers de rol: isAdmin, isBuyer, isProgrammer, isDriver,
                               canAccessModule, canManageSuppliers, canManageProducts,
                               canManageRoutes, canSyncLoad
    storageKeys.ts          ← constantes STORAGE_KEYS con todas las claves de localStorage
    index.ts
  features/
    auth/                   ← vacío, pendiente
    carriers/               ← vacío, pendiente (próxima fase)
    driver-load/            ← vacío, pendiente
    drivers/                ← vacío, pendiente (próxima fase)
    fleet/                  ← vacío, pendiente (próxima fase)
    orders/                 ← vacío, pendiente
    power-bi/
      PowerBIDashboard.tsx  ← iframe, botón Actualizar, diagnóstico secundario
      index.ts
    products/
      ProductList.tsx        ← tabla con KPIs, búsqueda, filtro, acciones por rol
      ProductFormModal.tsx   ← modal crear/editar con validaciones de peso
      productPermissions.ts  ← canViewProducts, canManageProducts, isProductAdmin
      index.ts
    routes/                 ← vacío, pendiente
    suppliers/              ← vacío, pendiente (próxima fase)
  hooks/                    ← vacío, pendiente
  lib/                      ← vacío, pendiente
  services/                 ← vacío, pendiente
  types/
    auth.ts
    carriers.ts
    drivers.ts
    fleet.ts
    index.ts
    orders.ts
    products.ts
    routes.ts
    suppliers.ts
  utils/
    calculations.ts         ← re-exporta funciones de dominio
    fleet.ts                ← normalizeDriverAssignments
    formatters.ts           ← extractTruckPlate, extractTrailerPlate
    index.ts
    orders.ts               ← getOrderTotalJabas, getOrderAssignedJabasGlobal,
                               getOrderPendingJabasGlobal
    products.ts             ← normalizeProductCatalog, normalizeProductLine,
                               generateWeightOptions
    routes.ts               ← getRouteTotalProgrammed, getRouteTotalReal,
                               getRouteDifference, isRouteLocked, normalizeRoutes,
                               normalizeRouteDriverReferences,
                               normalizeRouteProductReferences
    storage.ts              ← readStorage<T>, writeStorage<T>, removeStorage (safe JSON)
```

---

### 12.2 Tipos extraídos (`src/types/`)

| Archivo | Tipos |
|---|---|
| `auth.ts` | `AppUser`, `UserRole` |
| `products.ts` | `ProductMaster` |
| `suppliers.ts` | `Supplier` |
| `carriers.ts` | `Carrier` |
| `drivers.ts` | `Driver`, `DriverAssignment` |
| `fleet.ts` | `Unidad` |
| `orders.ts` | `PurchaseOrder`, `OrderProduct` |
| `routes.ts` | `Route`, `RouteLoadLine`, `RouteStatus` |

---

### 12.3 Configuración de roles y navegación extraída

- `src/config/roles.ts`: Contiene todos los helpers de autorización como funciones puras. No depende de React ni hooks.
- `src/config/navigation.ts`: Contiene el array `navItems` con `id`, `label`, `icon` y `allowedRoles`. El filtrado sigue ocurriendo en `App.tsx` al pasar items ya filtrados a `AppSidebar`.

---

### 12.4 `localStorage` centralizado

- **Claves:** Definidas en `src/config/storageKeys.ts` como `STORAGE_KEYS` (`as const`). No se inventaron claves nuevas.
- **Helpers:** `readStorage<T>(key, fallback)`, `writeStorage<T>(key, value)`, `removeStorage(key)` en `src/utils/storage.ts`. Manejan JSON inválido sin lanzar excepciones.
- Todas las llamadas directas a `localStorage` dentro de `App()` fueron reemplazadas por estos helpers.

---

### 12.5 Layout global extraído

| Componente | Responsabilidad |
|---|---|
| `AppShell` | Contenedor: recibe `header`, `sidebar` y `children` como props |
| `AppHeader` | Barra superior: búsqueda global, avatar, dropdown de perfil |
| `AppSidebar` | Menú lateral: navItems filtrados (recibidos por props), botón nuevo pedido, estado online |

El bloque `return` de `App.tsx` fue reducido a `<AppShell>` + modales externos al shell.

---

### 12.6 Módulo Power BI extraído

- `src/config/powerBi.ts` → constante `PUBLIC_POWER_BI_URL`
- `src/features/power-bi/PowerBIDashboard.tsx` → gestiona su propio estado local (`pbiRefreshKey`, `showPbiFallback`, `pbiLoading`)
- `App.tsx` renderiza `<PowerBIDashboard />` cuando `currentTab === "powerbi"`, sin pasar props.

---

### 12.7 Módulo Productos — patrón piloto

El módulo Productos es el patrón de referencia para extraer los demás módulos de catálogo.

**Componentes creados:**
- `ProductList.tsx`: recibe todos los datos y handlers por props; contiene KPIs, búsqueda, filtro de estado y tabla con acciones diferenciadas por rol.
- `ProductFormModal.tsx`: recibe valores de formulario, errores y handlers por props; no accede a estado global.
- `productPermissions.ts`: helpers `canViewProducts`, `canManageProducts`, `isProductAdmin`.

**Estado que permanece en `App.tsx`:**
- `productCatalog`, `editingProduct`, `showProductModal`
- `productFormId`, `productFormName`, `productFormDescription`, `productFormPesoMin`, `productFormPesoMax`, `productFormActive`, `productFormError`
- `productSearch`, `productStatusFilter`, `productFeedback`
- Handlers: `openCreateProductModal`, `openEditProductModal`, `handleSaveProduct`, `handleToggleProductStatus`, `handleDeleteProduct`, `showProductFeedback`
- Función `isProductUsed` (depende de `orders` y `routes`)

---

### 12.8 Elementos que todavía permanecen en `App.tsx`

Los siguientes módulos todavía tienen su JSX completo en `App.tsx`:

- **Proveedores** (`currentTab === "proveedores"`) — pendiente extracción
- **Transportistas** (`currentTab === "transportistas"`) — pendiente extracción
- **Choferes** (`currentTab === "choferes"`) — pendiente extracción
- **Flota / Unidades** (`currentTab === "flota"`, `"unidades"`) — pendiente extracción
- **Pedidos / Compras** (`currentTab === "compras"`, nuevo pedido) — pendiente extracción
- **Rutas / Programación T1** (`currentTab === "programacion"`, `"traslado"`) — pendiente extracción
- **Mi Carga (Chofer)** (`currentTab === "chofer-carga"`) — pendiente extracción
- **Dashboard** (`currentTab === "dashboard"`) — pendiente extracción

Todo el estado de la aplicación (usuarios, pedidos, rutas, flota, catálogos) sigue viviendo en `App.tsx` como `useState`.

---

### 12.9 `localStorage` — estado vigente

Las siguientes claves están activas y centralizadas en `STORAGE_KEYS`:

```typescript
CURRENT_USER        // sesión de usuario activo
PRODUCTS            // catálogo de productos
SUPPLIERS           // catálogo de proveedores
CARRIERS            // catálogo de transportistas
DRIVERS             // catálogo de choferes
VEHICLES            // unidades (camiones + carretas)
ASSIGNMENTS         // asignaciones flota chofer–unidad
ORDERS              // pedidos de compra
ROUTES              // rutas de traslado
```

No se modificarán claves ni se migrarán datos hasta que Supabase esté listo.

---

### 12.10 Supabase — Fase 2 cerrada

**Proyecto vinculado:** configurado localmente (no registrar project-ref, URL ni keys en este archivo).
**Paquetes:** `@supabase/supabase-js` (dep) y CLI `supabase` (devDep) instalados.
**`supabase/config.toml`**: existe.
**`.env.local`**: existe, git-ignorado. Contiene `VITE_SUPABASE_URL` y `VITE_SUPABASE_PUBLISHABLE_KEY`. No exponer en ningún archivo versionado.
**`.env.example`**: existe, sin valores reales.
**`supabase/.temp`**: git-ignorado.
**`src/lib/supabase.ts`**: instancia centralizada del cliente Supabase creada.

**Validación local Auth (2026-07-27):** la migración
`20260724222116_auth_roles_foundation.sql` fue aprobada mediante
`npx supabase db reset`; las 25/25 pruebas críticas de seguridad y
comportamiento pasaron. Docker/Supabase local está operativo. Para
compatibilidad con Docker Desktop en Windows, `[analytics] enabled = false` en
`supabase/config.toml`; esto solo afecta el entorno local, no Cloud ni el
esquema PostgreSQL.

**Esquema remoto `public`:** continúa vacío. La migración Auth aún no fue
aplicada remotamente; `db push` sigue prohibido hasta resolver el transporte y
autorizar explícitamente el despliegue.

**Error de transporte pendiente:** `supabase migration list --linked` falla al iniciar la conexión PostgreSQL remota. Debe resolverse antes de la primera migración y antes de cualquier `db push` a Cloud.

**Arquitectura de BD:** aprobada (post-auditoría crítica). Documento completo en [`docs/SUPABASE_ARCHITECTURE.md`](docs/SUPABASE_ARCHITECTURE.md). Cubre 12 tablas, enums, índices, triggers, RPCs, RLS y orden de migraciones por fase.

**`localStorage`:** continúa activo temporalmente para datos mock. No se eliminará hasta que Supabase Auth y las tablas estén validadas.

**Fase 3 — Auth y roles:** validada localmente y pendiente de aplicación Cloud.
Su alcance exclusivo es `public.app_role`, `public.profiles` (`role app_role NULL`,
`is_active false`), `public.profile_access_audit`, triggers, helpers
`SECURITY DEFINER`, RPCs, RLS y grants mínimos. No existe tabla `user_roles`.
Las tablas operativas se crean en Fases 4–6. Prerrequisito: resolver el error
de transporte remoto, las Decisiones A–E y autorizar expresamente cualquier
`db push`.

---

## 13. Deuda técnica conocida (actualizada)

- ~~Posible concentración excesiva de lógica en `App.tsx`~~ → En progreso: modularización activa.
- `App.tsx` todavía contiene ~8 000 líneas; los módulos restantes aún no fueron extraídos.
- Uso temporal de `localStorage` — permanecerá hasta migración a Supabase.
- Los mocks de usuarios de prueba deben eliminarse cuando se conecte Supabase Auth.
- ~~Debe diseñarse el esquema Supabase y sus políticas RLS.~~ → Arquitectura aprobada en `docs/SUPABASE_ARCHITECTURE.md`.
- Error de transporte al conectar PostgreSQL remoto (`migration list --linked`) — pendiente de diagnóstico antes de `db push`.
- Falta implementar R2 para archivos de evidencia.
- Falta definir pruebas automatizadas.
- Se debe revisar si proveedor puede tener varias granjas en el futuro.
- Los módulos `src/features/auth`, `carriers`, `drivers`, `fleet`, `orders`, `routes`, `supplier`, `driver-load` están creados como carpetas vacías — se poblarán en fases siguientes.

---

## 14. Próximos módulos a extraer (Fase 2)

Siguiendo exactamente el patrón de `src/features/products/`:

1. `src/features/suppliers/` → `SupplierList.tsx`, `SupplierFormModal.tsx`, `supplierPermissions.ts`
2. `src/features/carriers/` → `CarrierList.tsx`, `CarrierFormModal.tsx`, `carrierPermissions.ts`
3. `src/features/drivers/` → `DriverList.tsx`, `DriverFormModal.tsx`, `driverPermissions.ts`
4. `src/features/fleet/` → `FleetList.tsx`, `FleetFormModal.tsx`, `fleetPermissions.ts`

Después de catálogos:
5. `src/features/orders/` → módulo de pedidos y nuevo pedido
6. `src/features/routes/` → módulo de programación T1 y traslado
7. `src/features/driver-load/` → módulo Mi Carga para el rol Chofer

---

## 15. Próximos pasos globales

1. ~~Diseñar esquema Supabase y políticas RLS.~~ → **Completado.** Ver `docs/SUPABASE_ARCHITECTURE.md`.
2. **Resolver error de transporte remoto** (`migration list --linked`) antes de cualquier `db push`.
3. **Resolver Decisiones A–E** del documento de arquitectura — bloquean la escritura del primer SQL.
4. **Fase 3 — Auth y roles:** validada en Supabase local (25/25 pruebas críticas); pendiente de aplicar a Cloud. No ejecutar `db push` sin autorización explícita.
5. Continuar extracción de catálogos (Proveedores, Transportistas, Choferes, Flota) en paralelo a Fase 3.
6. **Fases 4–6:** escribir migraciones de tablas operativas (maestros → pedidos → rutas) una vez validadas localmente con Docker.
7. Extraer módulos de operación (Pedidos, Rutas, Mi Carga) y conectar a Supabase.
8. Migrar datos de `localStorage` a Supabase (requiere Decisión E resuelta).
9. Implementar R2 para evidencias fotográficas (Fase 9).
10. Validar en staging → integrar a `main` únicamente después de QA.

---

## 16. Reglas para asistentes de IA

Antes de modificar código:
1. Leer este archivo.
2. Leer `DEVELOPMENT_RULES.md`.
3. Leer `PROJECT_SPEC.md`.
4. Revisar rama actual y estado de Git.
5. Revisar el código real.

No hacer:
- inventar archivos;
- borrar funcionalidades sin aprobación;
- modificar `main` directamente;
- introducir secretos;
- abrir RLS;
- usar mocks nuevos como solución productiva;
- reemplazar grandes módulos sin plan;
- asumir que una pantalla visual ya tiene lógica productiva;
- crear estados duplicados en componentes extraídos (el estado vive en `App.tsx` durante esta fase);
- conectar Supabase sin instrucción explícita;
- modificar claves de `localStorage` ni renombrarlas.

Después de una decisión nueva:
- actualizar este archivo;
- registrar el cambio en `PROJECT_SPEC.md` si afecta alcance;
- crear un commit documental cuando corresponda.

### Patrón establecido para extracción de módulos de catálogo

Cada módulo de catálogo debe seguir exactamente este patrón:

```
src/features/<nombre>/
  <Nombre>List.tsx          ← recibe datos + handlers por props, no accede a estado global
  <Nombre>FormModal.tsx     ← recibe valores de formulario + handlers por props
  <nombre>Permissions.ts   ← helpers puros de autorización (sin React, sin hooks)
  index.ts                  ← re-exporta los tres anteriores
```

`App.tsx` permanece propietario del estado y pasa todo por props.
