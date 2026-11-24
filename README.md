# Aveliza SaaS

ERP operativo para la cadena Compras → Traslado T1 → Programación de Rutas → Chofer (Mi Carga) → Kilometraje y Combustible, con catálogos maestros (proveedores, granjas, productos, transportistas, choferes, unidades, carretas, destinos, orígenes) y aislamiento financiero por rol.

## Stack

- **Frontend:** React 19 + Vite 6 + TypeScript + Tailwind CSS 4, PWA (vite-plugin-pwa / Workbox)
- **Backend:** Supabase (Postgres + Auth + RLS + RPC + Storage)
- **Hosting frontend:** build estático (`npm run build` → `dist/`) con Hostinger como destino
- **Offline:** cola de operaciones del Chofer persistida en IndexedDB (`idb`), sincronización al reconectar

## Módulos actuales

Panel de Control · Compras MP · Traslado T1 · Programación T1 · Gestión de Flota · Choferes · Unidades · Carretas · Transportistas · Destinos · Orígenes · Proveedores/Granjas · Productos · Mi Carga (Chofer) · Kilometraje y Combustible · Usuarios · Power BI (embebido)

Ver la lista completa con roles habilitados en [`src/config/navigation.ts`](src/config/navigation.ts) y el detalle funcional en [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md).

## Roles

`administrator` · `buyer` · `t1_programmer` · `driver`

Matriz completa de capacidades en [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md#roles).

## Quick start local

```bash
npm install
cp .env.example .env.local   # completar con tus valores, ver abajo
npm run dev                  # http://localhost:3000
```

Otros scripts: `npm run build` (compilación estándar para desarrollo y despliegues no Hostinger), `npm run build:hostinger` (valida Supabase + PostHog y genera el ZIP), `npm run build:qa` (alias para compilación local), `npm run qa:hostinger-config` (pruebas de preflight), `npm run preview` y `npm run lint` (typecheck).

### Variables de entorno

Ver `.env.example` para los nombres de configuración.

| Variable | Propósito |
|---|---|
| `VITE_SUPABASE_URL` | URL del proyecto Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Clave pública (publishable) de Supabase, segura para el cliente |
| `VITE_AUTH_MODE` | `mock` (solo local) o `supabase` (obligatorio en Hostinger) |
| `VITE_POSTHOG_PROJECT_TOKEN` | Token público de proyecto PostHog, obligatorio en Hostinger |
| `VITE_POSTHOG_HOST` | Host de ingesta de PostHog |


Nunca commitear `service_role` keys, contraseñas ni `.mcp.json` (configuración local de MCP, permanece fuera del repo).

## Supabase

El esquema versionado vive en `supabase/migrations/` (histórico incremental, nunca se edita una migración ya aplicada). Ver:

- [docs/DATABASE.md](docs/DATABASE.md) — tablas, RPCs, RLS
- [docs/AUTH_BOOTSTRAP.md](docs/AUTH_BOOTSTRAP.md) — cómo se provisiona el primer administrador
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) — flujo real de `supabase db push` y verificación post-deploy

## Estructura del repositorio

```
src/
  App.tsx              # shell + render por currentTab
  config/navigation.ts # módulos y roles habilitados
  features/            # un folder por dominio (routes, fleet, drivers, offline, ...)
  types/                # tipos por dominio + database.ts (tipos generados del schema)
  components/           # UI compartida (SearchableSelect, etc.)
supabase/
  migrations/           # historial de schema/RPC/RLS, nunca se edita retroactivamente
docs/
  *.md                  # documentación canónica (ver enlaces abajo)
  specs/                 # specs de dominio (Spec Driven Development)
  adr/                    # decisiones arquitectónicas registradas
```

## Documentación canónica

| Documento | Contenido |
|---|---|
| [docs/BUSINESS_RULES.md](docs/BUSINESS_RULES.md) | Roles, capacidad vehicular, Pedidos, Rutas, catálogos, categoría de precio, flota, Chofer, kilometraje |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Arquitectura general, diagramas Mermaid |
| [docs/DATABASE.md](docs/DATABASE.md) | Referencia técnica de tablas, RPCs y RLS |
| [docs/ROUTES_AND_LOGISTICS.md](docs/ROUTES_AND_LOGISTICS.md) | Pedido vs. Ruta, logística por Ruta, lifecycle, capacidad, notificaciones |
| [docs/PURCHASE_ORDERS.md](docs/PURCHASE_ORDERS.md) | Pedidos de Compra: líneas, precios, bloqueo comercial |
| [docs/FLEET.md](docs/FLEET.md) | Choferes, Unidades, Carretas, asignaciones, reactivación |
| [docs/DRIVER_APP.md](docs/DRIVER_APP.md) | Mi Carga: login, detalle de Ruta, registro de carga, Peso Bruto |
| [docs/MILEAGE_FUEL.md](docs/MILEAGE_FUEL.md) | Kilometraje y combustible del Chofer |
| [docs/CATALOGS.md](docs/CATALOGS.md) | Proveedores, Granjas, Productos, Transportistas, Destinos, Orígenes |
| [docs/PWA_OFFLINE.md](docs/PWA_OFFLINE.md) | Service worker, cola offline del Chofer, sincronización |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Supabase (migraciones) + Hostinger (frontend estático) |
| [AGENTS.md](AGENTS.md) | Inicio de sesión de trabajo y mantenimiento documental |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Fases, dependencias y criterios de cierre |
| [docs/PROJECT_STATUS.md](docs/PROJECT_STATUS.md) | Estado verificable por rama, entorno y alcance |
| [docs/HANDOFF.md](docs/HANDOFF.md) | Índice de continuidad, checkpoints y autorizaciones por frente |
| [docs/FUNCTIONAL_DECISIONS.md](docs/FUNCTIONAL_DECISIONS.md) | Acuerdos y decisiones que requieren confirmación |
| [docs/qa/](docs/qa/README.md) | Criterios de aceptación y registro de evidencia saneada |
| [docs/specs/](docs/specs/README.md) | Specs por dominio (Spec Driven Development) |
| [docs/adr/](docs/adr/README.md) | Decisiones arquitectónicas registradas |

## Fuentes de verdad

GitHub conserva el contexto, las decisiones, el planning y los checkpoints. La rama `development` es la referencia de integración. Las ramas de trabajo y los commits fijados permiten consultar la evidencia dentro de su alcance.

- Las reglas aprobadas se consultan en [reglas de negocio](docs/BUSINESS_RULES.md), [decisiones funcionales](docs/FUNCTIONAL_DECISIONS.md) y [especificaciones](docs/specs/README.md).
- El código y las migraciones del commit acreditan implementación versionada. El estado desplegado se acredita por entorno con evidencia autorizada de la versión, el esquema aplicado y las verificaciones posteriores.
- Cuando el código difiere de una regla aprobada, se registra la discrepancia en [estado del proyecto](docs/PROJECT_STATUS.md).

## Estado general

En desarrollo activo sobre la rama `development`. Consulta el [estado verificable](docs/PROJECT_STATUS.md) y el [handoff de tu frente](docs/HANDOFF.md) para retomar el trabajo.

La compilación productiva y la generación del ZIP están documentadas en [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md#frontend-hostinger). Las variables reales se configuran fuera de Git.
