# Continuidad por frente

## NET-09 / D3.1 — checkpoint de continuidad

**Corte:** 29/11/2026. D3.0 conforme para su alcance de análisis; **D3.1 es el siguiente gate**. F7 está preparado, F6 integral no aprobado y D3 bloqueado. El operador comunica una respuesta funcional aparentemente favorable como conformidad preliminar, cuyo alcance debe precisarse; aceptación técnica de seguridad Data/TI y aceptación funcional integral siguen pendientes por separado. No iniciar D3.2 o posteriores sin acordar con Data/TI decisiones pendientes y responsable del candidato integrado.

### Referencias Git y worktree

HEAD remotos cotejados antes de este checkpoint; revalidar al retomar:

| Rama | SHA | Propósito |
| --- | --- | --- |
| `development` | `c1076d0c375d8109170eaacef6d9cd8adbce23f0` | Integración general; no modificar en D3.1. |
| `review/net09-ro-f3b-pg17` | `912a1a33f3093d9519d8604487a06fc5cb768fff` | Implementación base del draft NET-09. |
| `ops/net09-identity-preflight-20261129` | `6769d602ae73d5b2ac4fbe7698279265f7881855` | Herramientas operativas y QA; desactivación del viewer preparada, no ejecutada. |
| `qa/f2-r7-netlify-standalone-20261124` | `bd68c50546b239f8acc8f5950177b058b156296a` | Rama publicadora standalone; auto publishing se comunicó ON. No modificar ni fusionar. |
| `review/net09-persist07-integrated-20261128` | `55aea0dcd5d8784455a7cafaf1237f998b8be01e` | Corte integrado Data/PERSIST-07; planificación independiente. |
| `docs/f2-net09-persist07-coordination-20261128` | `4e973e3adf451c3e3566713b0a22406db1935d74` | HEAD observado justo **antes** de publicar este handoff; obtener HEAD actual con `git ls-remote`. |

El worktree `Aveliza-SAAS-v2-net09-f3d` está en `audit/net09-f3d-20261128`, HEAD `912a1a3`, con **tres rastreados modificados**: `F5C_F6_OPERACION_PREPARADA.md`, `net09F5cProfile.mjs` y su QA offline. Hay **16 no rastreados**: seis documentos/PowerShell operativos F5C/F6, cuatro scripts de operación y seis QA. Los 19 coinciden con la rama operativa al normalizar finales de línea y espacios finales; cuatro coinciden en bytes y 15 difieren en bytes. Es una comprobación de texto, no autorización para sobrescribirlos. Revalidar `git status --short --branch`, HEAD y referencias; conservar los archivos y no hacer checkout, reset, clean, stash, merge o cherry-pick sobre este worktree. Un fetch de objetos solo cambia metadatos Git, no el worktree; usarlo únicamente si hace falta y con permisos aplicables. Cualquier futuro candidato aislado requiere antes D3.1.

### Evidencia, estado y decisiones

- **Alojado comunicado por operador:** F5C identidad y perfil viewer activos; recorrido positivo, siete columnas, denegaciones posterior a revocación y persistencia/logout en Chrome PASS. Última comprobación privada: grant revocado conservado, cero grants activos y cero sesiones Auth; identidad sigue activa. No se desactivó ni se debe reactivar la concesión. Los guiones T. Pedido/Jaba/Ave son campos no acreditados según componente versionado.
- **Sintético:** F3D/F4/F5 cubren aislamiento positivo/negativo con grant vigente, expiración, límites, ceros/null, no mutación y respuesta tardía en los alcances de la matriz; no equivalen automáticamente a evidencia del bundle o entorno alojado.
- **Pendiente:** negativo alojado durante grant vigente fue no concluyente por CORS; limpieza de datos comerciales previos y descarte de respuesta tardía real no observados. HTTP 400 Auth previos sin causa acreditada. Data/TI debe decidir expresamente equivalencias de seguridad y funcional debe precisar y aceptar el alcance. No inferir aceptación por silencio. Desactivación auditada del viewer queda preparada, no ejecutar todavía.
- **Hosting:** último cotejo NET-08 publicado `6b09a92c27f5016e74ad7399`; draft NET-09 privado `6b0c34ba75d27b0ac55bbd36`, no promovido. La comprobación en Chrome y la referencia de deploy son cortes anteriores, no garantía de estado actual. No tocar Netlify ni crear ambientes.
- **Riesgos D3:** inventario completo 669 rutas development→NET-09 y 475 publicadora→NET-09; cuatro rutas divergentes en ambos lados incluyen `netlify.toml` y tres componentes T2/reparto. NET-09/Data comparten dos blobs de migraciones P07 idénticos; candidata NET-09 ya instalada según F5B. No tratar diferencias heurísticas como conflictos confirmados ni copiar 471 commits sin revisar dependencias. Entradas, redirects, Auth, CSP, Vite/assets y Functions requieren diseño y certificación conjunta NET-08/NET-09.
- **Roadmap:** PERSIST-07 mantiene coordinación y planificación independiente; P07 cerrado, P06 OFF y SEC-01 independiente. Después corresponden, según decisiones de responsables, certificación/carga y conciliación P07, contratos de compras/recepción, pesadas/despacho y reparto T2, seguridad y GO integral. No anticipar activación ni confundir ventas, compras T1 y stock.

### Lectura prioritaria y reanudación

1. Este handoff y [AGENTS.md](../AGENTS.md); después [estado](PROJECT_STATUS.md) y [roadmap](ROADMAP.md).
2. [Matriz F6](f2/NET09_F6_MATRIZ_Y_F7_20261129.md) y [checkpoint de artefacto](f2/NET09_F5C_REFERENCIA_ARTEFACTO_20261129.md).
3. [Entrega F7](f2/NET09_F7_ENTREGA_INTEGRACION_20261129.md) y [D3.0 con inventario completo](f2/NET09_D3_0_PREFLIGHT_20261129.md).

Prompt compacto para una nueva sesión de Codex:

```text
Retoma AVELIZA NET-09 en D3.1 desde docs/HANDOFF.md de la rama docs/f2-net09-persist07-coordination-20261128. Lee AGENTS.md, estado/roadmap, matriz F6, F7 y D3.0 en el orden indicado. Revalida HEAD y worktree sin sobrescribir cambios. D3.0 está conforme solo como análisis; precisa la conformidad funcional preliminar y registra por separado las decisiones técnica/seguridad y funcional, y el responsable del candidato con Data/TI. No inicies D3.2 ni posteriores antes de acordarlos. Reutiliza evidencias; no repitas F5B/F5C/F6, no abras concesiones, no desactives el viewer, no modifiques P06/P07/Supabase/Netlify ni fusiones o despliegues. Mantén D3 y PERSIST-07 separados y conserva secretos, UUID y datos comerciales fuera del chat/Git.
```

Consulta el [roadmap](ROADMAP.md) y el [estado global](PROJECT_STATUS.md). Elige el frente de trabajo y revisa su rama, entorno y autorización antes de continuar.

| Frente | Handoff |
| --- | --- |
| F2 · SharePoint | [Diagnóstico delegado y condiciones del piloto conectado](handoff/F2_SHAREPOINT.md) |
| F2 · Almacén y despacho | [Recepción, HMI, stock y despacho](handoff/F2_WAREHOUSE_DISPATCH.md) |
| F2 · Permisos y RLS | [Permisos operativos, autorización y QA transaccional](handoff/F2_PERMISSIONS_RLS.md) |
| F2 · Balanzas | [Lectura, captura supervisada y recuperación](handoff/F2_SCALES.md) |

Cada frente actualiza su propio handoff. Para mantenimiento y operaciones remotas, aplica [AGENTS.md](../AGENTS.md).
