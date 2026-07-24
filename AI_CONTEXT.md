# AI_CONTEXT.md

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

#### Campos que el Comprador NO captura en Nuevo Pedido
Los siguientes datos no aparecen en el formulario de creación de pedido:
- granja
- zona
- transportista
- destino

Esos cuatro campos se completan en **Programación T1** al crear o editar la ruta asociada.

#### Campos por línea de pedido
Cada línea del pedido contiene:
- producto
- jabas (cantidad)
- densidad (aves por jaba; entero entre 1 y 15)
- peso mínimo (kg)
- peso máximo (kg)
- precio por kg

El comprador selecciona un rango de peso; el sistema guarda `selectedWeightMin` y `selectedWeightMax` como snapshot.

#### Densidad
- Representa la cantidad de aves por jaba.
- Debe ser un número entero.
- Rango válido: 1 a 15.
- Se valida en el formulario antes de guardar.

#### Monto referencial
El monto de cada línea es estimado, no contractual. Fórmula confirmada:

```
Monto referencial = Jabas × Densidad × Peso mínimo × Precio por kg
```

Implementado en `src/utils/orders.ts → calculateReferenceAmount()`.

#### Precio por kg
- Lo define el Usuario Comprador al crear o editar el pedido.
- No se calcula automáticamente; se ingresa manualmente por línea.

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

### Mensaje para la granja
- Se genera desde una **Ruta Programada** cuando la ruta cumple la condición `canGenerate`:
  - loadPoint asignado
  - driverName distinto de "Sin asignar"
  - truckPlate asignado
  - trailerPlate asignado
  - al menos una línea de carga
- Solo pueden verlo y gestionarlo **Programador T1** y **Administrador**.
- El texto se genera automáticamente desde `buildFarmMessage()` y puede editarse manualmente antes de copiarlo.
- Por ahora **solo se copia**; no existe envío automático al sistema ni notificación externa.
- `farmMessageUserEditedRef` (useRef) protege la edición manual: si el usuario editó el texto y los datos de la ruta cambian, aparece un banner azul con botón "Regenerar" — el texto manual no se sobreescribe sin acción explícita.
- Permisos: Comprador y Chofer no tienen acceso a rutas ni al mensaje.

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
https://app.powerbi.com/view?r=eyJrIjoiMGMxNjAzYjctMzk1OC00MGFhLWFiZTMtZDQzMmI0NGJjNWMyIiwidCI6ImUyM2QxMDNmLWExYjAtNGUyOS1iZGU0LTQ5ZDFkNzU0NzAyMiJ9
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
- roles
- user_roles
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

### 12.0 Correcciones implementadas en App.tsx (mobile-first, QA)

Las siguientes correcciones fueron aplicadas sobre `App.tsx` durante la rama `feature/mobile-first-foundation`:

| Área | Corrección | Estado |
|---|---|---|
| Nuevo Pedido — densidad inicial | Líneas plantilla inicializadas con `density: 10` (era `0.85`, inválido) | Aplicado |
| Nuevo Pedido — validación | Reemplazados todos los `window.alert()` por `orderFormError` (banner inline) | Aplicado |
| Nuevo Pedido — botón info | `min-h-[44px]` en botón de tooltip "Monto Referencial" (desktop y mobile) | Aplicado |
| Formulario — estado error | `orderFormError: useState<string>("")` + reset al abrir modal | Aplicado |
| Mensaje para la granja | `buildFarmMessage()`: función pura con parámetros explícitos | Existente y verificado |
| Mensaje para la granja | `farmMessageUserEditedRef` (useRef): protege edición manual | Existente y verificado |
| Mensaje para la granja | `canGenerate` guard: requiere loadPoint, driver, truck, trailer, carga | Existente y verificado |
| Mensaje para la granja | `navigator.clipboard.writeText` con feedback visual 3s | Existente y verificado |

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

### 12.10 Supabase — estado actual

**No conectado.** No existe ningún archivo `.env`, cliente Supabase ni llamada a Supabase en el código fuente. La conexión se realizará en una fase posterior dedicada.

---

## 13. Deuda técnica conocida (actualizada)

- ~~Posible concentración excesiva de lógica en `App.tsx`~~ → En progreso: modularización activa.
- `App.tsx` todavía contiene ~8 600 líneas; los módulos restantes aún no fueron extraídos.
- Uso temporal de `localStorage` — permanecerá hasta migración a Supabase.
- Los mocks de usuarios de prueba deben eliminarse cuando se conecte Supabase Auth.
- Debe diseñarse el esquema Supabase y sus políticas RLS.
- Falta implementar R2 para archivos de evidencia.
- Falta definir pruebas automatizadas.
- Se debe revisar si proveedor puede tener varias granjas en el futuro.
- Los módulos `src/features/auth`, `carriers`, `drivers`, `fleet`, `orders`, `routes`, `supplier`, `driver-load` están creados como carpetas vacías — se poblarán en fases siguientes.
- **Mensaje para la granja — envío automático**: por ahora solo se copia manualmente; el envío automático (WhatsApp, email u otro canal) no está implementado.
- **Mensaje para la granja — registro**: el sistema no registra si el mensaje fue enviado ni a quién; queda como deuda para la fase de trazabilidad.
- **Supabase**: no conectado. No existe ningún archivo `.env`, cliente ni llamada a Supabase en el código. La conexión se realizará en fase posterior.
- **PurchaseOrderLine — modelo de datos**: el campo `selectedWeightMin`/`selectedWeightMax` aún no está separado explícitamente en el modelo conceptual de Supabase — debe alinearse al migrar.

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

1. Completar extracción de catálogos (Proveedores, Transportistas, Choferes, Flota).
2. Extraer módulos de operación (Pedidos, Rutas, Mi Carga).
3. Diseñar esquema Supabase y políticas RLS.
4. Crear migraciones de base de datos.
5. Implementar Supabase Auth y reemplazar mocks de usuario.
6. Migrar catálogos de `localStorage` a Supabase.
7. Migrar pedidos y rutas.
8. Implementar R2 para evidencias fotográficas.
9. Validar en staging.
10. Integrar a `main` únicamente después de QA.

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
