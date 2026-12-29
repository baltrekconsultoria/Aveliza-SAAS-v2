# Architecture

Ver también: [DATABASE.md](DATABASE.md) · [PWA_OFFLINE.md](PWA_OFFLINE.md) · [DEPLOYMENT.md](DEPLOYMENT.md) · [BUSINESS_RULES.md](BUSINESS_RULES.md)

## Componentes reales

- **Frontend:** React 19 + Vite 6 + TypeScript + Tailwind CSS 4 (CSS-first, sin `tailwind.config` separado). Router: `react-router-dom` 7.
- **Backend:** Supabase — Postgres, Auth, Row Level Security, RPC (`SECURITY DEFINER`), Storage, 2 Edge Functions (`admin-invite-user`, `admin-create-driver-user`).
- **PWA:** `vite-plugin-pwa` (Workbox) — precachea el bundle de la app (JS/CSS/HTML/íconos/fuentes); explícitamente **nunca** intercepta `/rest/*` ni `supabase.co` (los datos operacionales viven en IndexedDB del Chofer, no en la caché del service worker).
- **Offline (Chofer):** cola de operaciones persistida en IndexedDB vía `idb`, con ejecución "online-first, cola si falla por red" y sincronización al reconectar. Ver [PWA_OFFLINE.md](PWA_OFFLINE.md).
- **Hosting frontend:** build estático en Hostinger (`public_html/`). No hay backend Node en producción (`express`/`server.js` están en `package.json` pero no se despliegan — `npm run clean` los referencia como build artifact local, no como servicio productivo).

No existen: microservicios propios, cola de mensajería externa, CDN propio gestionado por el equipo (Hostinger puede tener su propio CDN/caché, ver [DEPLOYMENT.md](DEPLOYMENT.md)), backend Node en producción, Vercel.

## Flujo conceptual

```mermaid
flowchart LR
  Browser["Browser / PWA<br/>(React + Vite, Hostinger)"]
  Auth["Supabase Auth"]
  RPC["RPC layer<br/>(SECURITY DEFINER functions)"]
  RLS["RLS policies"]
  PG[("Postgres")]
  Storage["Supabase Storage"]
  Queue[("IndexedDB<br/>offline queue")]

  Browser -->|"sign in"| Auth
  Auth -->|"JWT"| Browser
  Browser -->|"supabase.rpc(...)"| RPC
  Browser -->|"SELECT (read-only tables)"| RLS
  RPC --> RLS
  RLS --> PG
  Browser -->|"upload evidence"| Storage
  Browser -.->|"network fails"| Queue
  Queue -.->|"reconnect: replay"| RPC
```

## Rol de cada capa

| Capa | Responsabilidad |
|---|---|
| Auth | Emite el JWT; `profiles.role` (no un claim del JWT) es la fuente del rol de negocio, leído por `current_user_role()` |
| RLS | Filtra filas por rol/propiedad en tablas de solo-lectura para el cliente; en tablas operacionales bloquea toda escritura directa |
| RPC (`SECURITY DEFINER`) | Único camino de escritura para dominios operacionales (Pedidos, Rutas, Flota, Mi Carga, Kilometraje); valida payload, aplica reglas de negocio, gestiona idempotencia |
| Postgres | Constraints, triggers de snapshot/auditoría, secuencias de código de catálogo |
| Storage | Evidencia fotográfica (referencia de granja, odómetro) |
| IndexedDB (cliente) | Cache de solo-lectura para el Chofer offline + cola de escrituras pendientes |

## Módulos de aplicación

Cada módulo de `src/config/navigation.ts` corresponde a un folder en `src/features/`. Ver [PROJECT_STATUS.md](PROJECT_STATUS.md) para el estado de cada uno y [BUSINESS_RULES.md](BUSINESS_RULES.md) para sus reglas.

## Decisiones que gobiernan esta arquitectura

Ver [docs/adr/](adr/README.md) — en particular [0001](adr/0001-route-level-logistics.md) (logística por Ruta), [0002](adr/0002-catalog-snapshots.md) (snapshots), [0005](adr/0005-rpc-rls-boundary.md) (frontera RPC/RLS).
# Warehouse T2 preview (Phase 2 foundation)

`src/features/warehouseT2/` is an isolated, feature-flagged frontend preview. It receives readings through the React-independent `ScaleProvider` contract and currently uses only `SimulatorScaleProvider`, whose deterministic sequence is in memory. The HMI captures are React session state only; there is no migration, write RPC, localStorage persistence, hardware bridge, inventory, lots, Cámara or T2 order integration. It is not production-ready.

The optional **Contexto de recepción T1** is informational and read-only: in Supabase mode it reuses the existing Purchase Order and Route repositories, adapts their public projections to a Warehouse T2-specific contract, and never represents a Pedido T2 or associates captures with the selected context. Mock mode uses explicit QA fixtures through that same adapter.

The associated **Route detail T1** is loaded on demand and is also informational and read-only. It uses only the existing `getRouteDetail()` repository projection, does not yet define a reception or weighing unit, and performs no writes. Its mock fixtures use the same Warehouse T2 adapter as Supabase mode.

When both T1 contexts are present, their comparison is a pure, read-only diagnostic derived only from those already loaded contexts. It exposes current Pedido, Route snapshot, assigned, and actual crates without defining reception eligibility or business rules.

Warehouse T2 4A.3 additionally has an isolated Supabase Edge Function connectivity spike. An authenticated active `administrator` can request a server-side OAuth 2.0 client-credentials token and a single GET of the configured SharePoint Site. It returns only status, correlation ID and latency; it does not expose Microsoft credentials/tokens, read list items, invoke the Sales Order mapper, persist any data or write to SharePoint. E2E on 2026-10-07 was **TECHNICAL PASS / E2E PASS**: a real active administrator session received `HTTP 200`, `ok: true`, `status: connected`, and `latency_ms: 447`; response-to-log correlation was verified. This is not a semantic PASS and is not a production Pedido T2 integration.
