# Continuidad por frente

## NET-09 / D3.2B.2 — draft y CI preparados, 30/11/2026

Contextos aislados sintético y conectado preparados y probados con valores ficticios; CI de rama candidata preparado, no ejecutado. **Push bloqueado:** su trigger inicia CI y no está acreditada la ausencia de auto-deploy externo; `origin` es local protegido. Ver [checkpoint](f2/NET09_D3_2B_CHECKPOINT_20261130.md) y [auditoría D3.3A](f2/NET09_D32B2_AUDITORIA_TRIGGERS_20261130.md). D3.2B.1 PG17 conserva su alcance, sin certificación alojada ni aceptación funcional integral. No push, PR, deploy ni intervención de plataformas.

## NET-09 / D3.2B.1 — pruebas locales, 30/11/2026

Estado **PARCIAL; D3.3 bloqueado**. En copia aislada, PG17 desechable reconstruyó 89→90, Auth/PostgREST y ACL/RLS focalizadas pasaron con P06/P07 cerrados; el stack de prueba se retiró. Convivencia y CSP pasaron en servidor y navegador sintéticos, no en Netlify. Persisten revisión de configuración efectiva, funciones y privacidad alojadas y aceptación funcional integral. Ver [checkpoint](f2/NET09_D3_2B_CHECKPOINT_20261130.md) y [propuesta D3.3](f2/NET09_D3_3_PROPUESTA_20261130.md). No push a `origin` local protegido, ni intervención de plataformas; pausa Data solo 30/11.

## NET-09 / D3.2B — copia local, 30/11/2026

Alternativa B autorizada; candidato parcial en copia Git independiente desde Data `55aea0dcd5d8784455a7cafaf1237f998b8be01e`, código `6cd855e1d25308bd519de90bd8b2b0957bbc735d` y ajuste de tipos de prueba `99c21a10df00125362dd78a0532e032dae94888b`. **NO-GO D3.3:** certificación de convivencia, permisos y SQL pendientes. Lint global y fixture Deno pasan; build sintético y pruebas focalizadas no acreditan hosting ni flujo funcional integral. Ver [checkpoint D3.2B](f2/NET09_D3_2B_CHECKPOINT_20261130.md) y [decisiones D3.1](f2/NET09_D3_1_DECISIONES_20261130.md). No publicar ni activar P06/P07; Data conserva su planificación. La aceptación técnica Data y delegación constan; su pausa se limita al 30/11. La conformidad funcional es interpretación comunicada por operador; aceptación integral pendiente.

Consulta el [roadmap](ROADMAP.md) y el [estado global](PROJECT_STATUS.md). Elige el frente de trabajo y revisa su rama, entorno y autorización antes de continuar.

| Frente | Handoff |
| --- | --- |
| F2 · SharePoint | [Diagnóstico delegado y condiciones del piloto conectado](handoff/F2_SHAREPOINT.md) |
| F2 · Almacén y despacho | [Recepción, HMI, stock y despacho](handoff/F2_WAREHOUSE_DISPATCH.md) |
| F2 · Permisos y RLS | [Permisos operativos, autorización y QA transaccional](handoff/F2_PERMISSIONS_RLS.md) |
| F2 · Balanzas | [Lectura, captura supervisada y recuperación](handoff/F2_SCALES.md) |

Cada frente actualiza su propio handoff. Para mantenimiento y operaciones remotas, aplica [AGENTS.md](../AGENTS.md).
