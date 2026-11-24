# AVELIZA — INT-04-B · Cierre de dependencias y plan de integración segura

**Fecha:** 24/11/2026 · **Responsabilidad:** TI / Funcional Almacén T2 / Integración T1–SharePoint  
**Estado:** Evidencia remota de solo lectura + contratos auditables + pruebas aisladas. **NO GO de despliegue**, PR en borrador.  
**Fuente:** INT-02 (RF-21…31), INT-03 (inventario puro PASS), INT-04-A (PostgreSQL desechable PASS), DB-02-N (carga y permisos), `WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md` y adaptadores Graph existentes.

## Resumen ejecutivo y grados de cierre

| Dependency / gate | Lo ya acreditado | Lo que impide GO | Responsable de cierre |
| --- | --- | --- | --- |
| D1. Historia G1 y migraciones | Remoto registra las originales DB02-M `20261120234559` y DB02-N `20261120234927`. Las 3 funciones vivas tienen los MD5 corregidos y niegan EXECUTE web | **Nueva migración hacia adelante** generada por CLI, contrastada con historial completo y validada local/remoto, sin mutar aún el origen | TI / DBA |
| D2. Pedidos, lotes, cargas | T1 tiene FKs `purchase_order_items.purchase_order_id → purchase_orders.id` y `routes.purchase_order_id → purchase_orders.id` y `route_lines.purchase_order_item_id → purchase_order_items.id`; Graph aporta item ID de cabecera y detalle | No hay FK acreditada Venta SharePoint ↔ Compra T1 ni Lote/Reserva ↔ Carga; requiere asignación expresa con evidencia y test de correspondencia | Funcional y dueño de datos |
| D3. Matriz de permisos | Se verificó `public.profiles.role` = `administrator,buyer,t1_programmer,driver,qa_viewer`; `t2.operational_duties` = `AUXILIAR/CHOFER`; permisos P06 por carga ya probados | Roles de Almacén, Despacho, Supervisor y superior día cerrado **no existen como roles técnicos confirmados**. Definir grants por operación, ubicación, carga y vigencia | TI + Responsable funcional |
| D4. Seguridad API/JWT | Función `private_inventory_command` aún no desplegada, `SECURITY INVOKER`, esquema privado y cero grants web. INT04-A CI prueba Admin/denegación de Chofer sobre PG temporal | Edge debe verificar JWT con Supabase Auth, derivar sujeto de token, consultar perfil/duty/grants frescos en SQL y nunca aceptar `p_actor` de body | TI |
| D5. Almacén/devolución/stock inicial | INT03 y INT04-A prueban recepción, traslado, reserva, salida y devolución sin doble contabilización en QA | Decidir reserva sobre TEMPORAL (actual NO), devolución directa a STOCK (actual NO), inicialización con cantidades reales, precisión KG, inventario desconocido y ajustes | Funcional |
| D6. Dependencias npm | El operador reportó 17 avisos (2 low, 6 moderate, 8 high, 1 critical) en `npm ci` | Clasificar vulnerabilidades de dependencias **prod vs dev**, rutas directas/transitivas y remediación sin `--force` | TI |
| D7. Recuperación | Cambio DB02-N anterior se hizo con riesgo sin backup restaurable probado | Acordar respaldo/ensayo de reversión compatible con Base Free antes de tocar stock real | TI |

## D1 — Reconciliación de G1 sin borrar historia

**Verificación del 24/11/2026:**

| Función privada | MD5 original | MD5 LIVE corregido |
| --- | --- | --- |
| `t2.private_subject_eligible(uuid,uuid,text)` | `f867c2851477a96ea3c7b5276f95f1bb` | `1b2d4753e95df49f72d2311934e4d0f2` |
| `t2.private_permission_command(uuid,text,jsonb,uuid)` | `6533369b5ad2ecaf659683518ad841dd` | `b388a3e7a2ec4fd409988da5780a5b31` |
| `t2.private_revoke_preview(uuid,uuid,text)` | `c56b17a2d61973a6691d10682afe46dd` | `a22845dbe651358221e5cda3ad668f86` |

**Contrato de reparación propuesta:** `docs/int04b/DB02N_G1_FORWARD_RECONCILIATION_REVIEW.sql`. Sigue un flujo **forward-only**: si encuentra versión anterior exacta, aplica solo el reemplazo revisado; si ya está en versión corregida, queda en NO-OP; si detecta drift ajeno, lanza excepción y no aplica nada. Incluye revisión de privilegios web. **No es aún una migración.**

**Procedimiento de cierre, sin aplicar remoto:**

1. Obtener una carpeta de trabajo que incluya **todo el historial de migraciones canónico**, particularmente DB02-M/N, no los fixtures `int04Reference*.disposable.sql` del CI. No sobrescribir ni reescribir migraciones previas.
2. Instalar/pin Supabase CLI y revisar `supabase --version`, `supabase migration --help`, `supabase migration new --help` y `supabase migration list --help`. **CLI v3 usa local por defecto**; para remoto requiere `--remote` y toda mutación hospedada también `--yes`.
3. En la copia íntegra, crear **nuevo fichero** exclusivamente mediante `supabase migration new db02n_g1_forward_reconciliation`. Copiar contenido SQL revisado al archivo generado; no bautizar el timestamp manualmente.
4. Validar en PostgreSQL desechable: desde DB02-M/N originales aplica cambios exactamente una vez; al repetir es NO-OP y no varían privilegios ni saldo. CI INT04-B lo simula sin escribir en `supabase_migrations`.
5. Ejecutar `supabase migration list` local y `supabase migration list --remote` con proyecto enlazado correcto para detectar huecos y bifurcaciones; **no usar `migration repair` para inventar una ejecución inexistente**.
6. Obtener revisión TI funcional, ventana y plan de recuperación, y solo entonces aplicar migration plan de manera expresamente autorizada. El remoto tiene funciones corregidas: la nueva migración actuaría como NO-OP semántico, pero registraría su versión en `supabase_migrations.schema_migrations`.

**STOP:** No `db push` desde PR #39/#40, ni `migration repair` directo, ni ejecutar los archivos de revisión en el Supabase compartido. Estos PR no contienen todavía todo el historial consolidado.

## D2 — Correspondencias verificables y las que NO existen

**T1, esquema live solo metadata:**

- `public.purchase_orders.id` → `public.purchase_order_items.purchase_order_id`.
- `public.purchase_orders.id` → `public.routes.purchase_order_id`.
- `public.purchase_order_items.id` → `public.route_lines.purchase_order_item_id`.
- Se pueden usar estas FKs explícitas para verificar la procedencia de **Compras/Rutas T1**, no para afirmar una relación comercial T1↔SharePoint.
- `t2.loads` guarda ciclo logístico con `fleet_unit_id` y Chofer; todavía no tiene vínculo acreditado a `inventory_reservations`, ticket, lote o pedido de venta.

**SharePoint (fuente documentada 4A.7-A):**

- `TBR_CLIENTES` cabecera y `TBR_CLIENTES_DETALLE` líneas. Identidad por item `id` de Microsoft Graph. `Title` es etiqueta comercial, no PK ni JOIN robusto si está duplicado.
- `Estado_venta=Confirmado` es condición de elegibilidad. Su lectura y filtro en el adaptador conectado siguen pendientes; `PREVENTA` no se usa como demanda confirmada.
- Las columnas internas `cantidad,cantidadhembra,cantidadmacho` representan confirmadas; `Cantidad_confirmada,Hembra_Confirmado,Macho_confirmado` representan preventa (nombres internos contraintuitivos).

**Contrato nuevo de evidencia:** `int04bSourceBindingGate.ts`: para proponer enlace Venta→T1/Lote exige ID de cabecera/detalle y revisiones, estado Confirmado, verificación exacta de pertenencia de línea a cabecera, FK T1 artículo→compra acreditada, lote→artículo acreditado, cantidad y evidencia de revisión de Supervisor. El resultado máximo en TypeScript es `PENDING_SERVER_ATTESTATION`: **nunca concede aprobación automática**. El servidor debe volver a comprobar la revisión Graph, permisos y entidades T1 bajo identidad autenticada. Sin relación probada, no se incorpora saldo ni se genera reserva. Datos historiales duplicados/huérfanos quedan en cola de conciliación manual.

## D3/D4 — Matriz de seguridad sugerida para validación funcional

La BD actual conserva cinco `app_role`: `administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer`. Solo dos deberes T2 reconocidos: `AUXILIAR` y `CHOFER`. Ni `Supervisor Logístico` ni `Jefe de Despacho` pueden inferirse del enum ni de los grants de carga.

| Operación INT04 | Responsabilidad funcional a validar | Chequeo mínimo futuro |
| --- | --- | --- |
| ARRIVAL / RECEIVE | Recepción/Almacén | Acción y ubicación aprobadas; lote T1 y recibo de negocio |
| MOVE | Almacén | Acceso a ubicación origen Y destino; lote y unidad idénticos |
| RESERVE / UNDO | Despacho/Planificación | Pedido Confirmado, línea y versión vigentes, stock elegible |
| AUTHORIZE | Supervisor/Jefatura de despacho | Autorización separada de quien prepara reserva; carga/capacidad/cliente |
| DEPART | Despacho/Chofer según proceso aprobado | Certificación de partida, permiso efectivo sobre carga y doble verificación del saldo |
| RETURN_REQUEST | Chofer/Auxiliar según proceso aprobado | Relación con salida/lote, motivo y límite de la devolución |
| RETURN_ACCEPT | Recepción/Almacén | Evidencia física en TEMPORAL, revisión y separación de solicitante |

**Esta tabla es una propuesta de segregación, no una aprobación funcional.** Hasta que exista rol/grant/ámbito aprobado por negocio y verificado por el backend, la operación permanece **DENEGADA**. Ni `public.profiles.role=administrator` por sí solo, ni un JWT firmante, ni el `t2.action_grants` de P06/DB02-N son autorizaciones suficientes para un movimiento físico final. La función Admin-only en INT04-A es una herramienta de laboratorio y permanece inaccesible desde frontend.

**Contrato de API posterior:** endpoint no privilegiado desde navegador con JWT Supabase, Edge valida firma/usuario/sesión; recupera `profile.id` autenticado (NO del payload ni de `user_metadata`), comprueba grant de acción/ámbito y su revocación en el mismo punto transaccional que bloquea inventario. Repetir idempotencia con el mismo usuario; rechazar token revocado o cuenta inactiva. Sin `SECURITY DEFINER` pública ni grants web sobre esquema T2.

## D5 — Políticas aún no aprobadas

- Almacén TEMPORAL: no reservable; podría aprobarse solo tras reglas de certificación, no desde UI.
- Devoluciones: `RETURN_REQUEST` sin ingreso; `RETURN_ACCEPT` a TEMPORAL; STOCK directo bloqueado.
- `KG_MILLI` y densidad: representación técnica de milésimas KG en SQL; sin aceptación de tare/precisión de balanza. Evitar dobles contabilizaciones por cambio de unidad.
- Stock inicial: debe provenir de reconciliación física trazada y certificada, nunca de cantidad de venta o compra prevista.
- Movimiento por carga: `t2.loads` no se une automáticamente a `inventory_reservations`; faltan reglas de corte entre C-001/C-002, lista/Ticket y ruta.
- `ADJUST`, cancelación de recibo, peso HMI y merma: fuera de las nueve operaciones actuales.

## D6 — Cadena npm: plan de cierre

En instalación local TI reportó 17 vulnerabilidades (1 crítica). Este PR añade una ejecución diagnóstica en CI: `npm audit --json` y `npm audit --omit=dev --json` sobre **el lockfile exacto**, sin `npm audit fix`. Debe clasificar qué advisories afectan despliegue versus herramientas de desarrollo, paquetes directos/transitivos y remediaciones compatibles. Luego formular PR exclusivo para cambios de dependencias con `npm ci`, build frontend, tests INT02/03/04 y despliegue QA. Hasta ese resultado, **no se puede declarar remediada ninguna vulnerabilidad**.

## Evidencias, entregables y próximos gates

- [DB02-N G1 aplicado](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/blob/qa/db02n-concurrency-revocation-closure-20261124/docs/db02n/DB02N_G1_APLICADO_20261124.md) — en PR #36, no necesariamente dentro de esta rama.
- `scripts/qa/int04bReadOnlyRemoteGates.sql` — repetir comparación remota solo con SELECT.
- `docs/int04b/DB02N_G1_FORWARD_RECONCILIATION_REVIEW.sql` — forward fix auditado, **no deploy**.
- `src/features/warehouseT2/operational/int04bSourceBindingGate.ts` + `.qa.ts` — bloqueo de enlaces no acreditados.
- `.github/workflows/f2-t2-int04b-dependency-gates.yml` — PG17 descartable + TypeScript y npm audit sin fixes.
- INT04-A pruebas reales SQL y doble conexión ya PASS: [GitHub Actions #45448004124](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45448004124).
- INT04-B **NO GO aún** hasta migración formal, mapeo efectivo, RBAC firmado, resolución vulnerabilidades y E2E JWT con el proyecto autorizado.

**No hay migraciones, nuevas tablas, grants ni funciones INT04-B desplegadas en el proyecto Supabase compartido.**

## Evidencias verificadas del pipeline — 24/11/2026

**[GitHub Actions #45449535637](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45449535637): SUCCESS.**

- **Migración G1 PG17 temporal:** funciones originales DB02-M/N levantadas, forward fix alcanzó exactamente los tres hashes live y una segunda aplicación fue 3/3 NO-OP. Esto prueba compatibilidad técnica, **no registra una versión nueva remota**.
- **Preflight Supabase real read-only:** `db02_original_versions_recorded=true`, `g1_functions_match_reviewed_versions=true`, `t2_private_functions_denied_to_data_api_roles=true`, 6 tablas T2, 0 inventario, `inventory_command_not_deployed=true`, FKs purchase item/order y routes/order verificadas. **Cero DDL/DML remoto.**
- **INT04-B fuente:** TypeScript y validador de propuesta `int04bSourceBindingGate.qa.ts` PASS. El resultado exitoso es **PENDING_SERVER_ATTESTATION**, NO permiso de escritura. INT03 también PASS.
- **Seguridad npm — resultado reproducido sobre el mismo lockfile:**
  - `npm audit --json`: **17** (2 low, 6 moderate, 8 high, 1 critical).
  - `npm audit --omit=dev --json`: **10** (1 low, 2 moderate, 6 high, 1 critical).
  - Directas señaladas en el conjunto completo: `react-router-dom`, `vite`, `vite-plugin-pwa`; transitivas incl. `proxy-addr` (critical), `body-parser`, `nanoid`, `postcss`, `qs` y `react-router`.
  - **Importante:** `--omit=dev` clasifica según árbol de paquetes, no demuestra por sí solo que una vulnerabilidad sea explotable en el bundle ni en servidor. `vite` aparece como dependencia de producción en package.json; requiere auditoría de build y uso real.
  - No se ejecutó `npm audit fix`, no se modificó el lockfile y no se aplicó un parche de seguridad. **D6 queda ABIERTO, prioritario**.

### Priorización TI sugerida para cierre

1. **P0:** localizar la cadena exacta `express → proxy-addr` (por confirmar vía `npm ls`) y determinar si se ejecuta Express del lado servidor o solamente herramientas de desarrollo. Actualizar versiones seguras compatibles, con test de rutas/redirecciones y CI; no inferir mitigación sin reproducir `npm audit --omit=dev`.
2. **P1:** actualizar `react-router-dom` y `vite` dentro de ramas de seguridad aisladas; comprobar regresiones UX, bundle QA, CSP y dependencia transitoria. No usar `--force` sobre la rama INT04B.
3. **P2:** `vite-plugin-pwa`, `dompurify`, `postcss`, `nanoid` y transitivas según ruta/alcance del advisory. Registrar decisión o mitigación por paquete.
4. **Gate final:** cero vulnerabilidades críticas de runtime realmente afectado, observaciones altas justificadas o corregidas y QA funcional + seguridad firmado. No confundir el hecho de que el CI **PASS** con que el audit haya pasado un umbral de seguridad: la fase fue diagnóstica.


### Referencias públicas de corrección — sin cambios de paquetes todavía

- **`proxy-addr` crítico:** el equipo oficial de Express publicó el 30/09/2026 que `proxy-addr` **2.0.8** corrige CVE-2026-90711, un caso de suplantación de IP cuando `trust proxy` se configura con ciertos prefijos IPv4-mapped IPv6. Fuente: [Express Security Releases](https://expressjs.com/en/blog/2026-09-30-security-releases/). **No es correcto afirmar que la app es vulnerable a suplantación sin revisar su configuración Express y el árbol npm**; el paquete vulnerable sí está presente según el audit.
- **`react-router-dom` directo:** el `package.json` fija `7.18.1`. Netlify publicó el 18/11/2026 un resumen de fallas de React Router y mitigaciones: `react-router` 7.18.5 arregla DoS SSR y prototype pollution reportados, y 7.18.6 arregla paquetes de servidor en la misma línea. Una actualización candidata acotada es **7.18.6** tras pruebas de rutas, formularios, Auth y publicación QA. Fuente: [Netlify React Router Security](https://www.netlify.com/changelog/2026-11-18-react-router-security-vulnerabilities/).
- **Pauta:** crear un PR exclusivo de seguridad sobre el árbol funcional validado, cambiar paquetes dentro de rangos aprobados y actualizar el lockfile de forma reproducible; exigir cero crítica en `npm audit --omit=dev`, comparar bundle y smoke tests contra la rama anterior. **No aplicar `npm audit fix --force` sin revisión de breaking changes.**
