# Continuidad por frente

[Run 46184247816](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/46184247816), SHA `f1c89524cc893d6834a1fe5363855caefb3b2234`: **PASS** del workflow diferencial en Supabase local PG17/CLI 2.117.0; confirmó SHA-256 de la candidata, 89→90, gates y Auth/PostgREST con denegación P07 y alcance T1. Se sustituyeron 14 semillas históricas por valores sintéticos en la copia temporal. Marcadores `NET09_F3D_PG17_89_TO_90_DIFFERENTIAL_PASS` y `NET09_F3D_AUTH_POSTGREST_SCOPE_AND_P07_PASS`. No verifica despliegue alojado.


## NET-09 F3D — continuidad 28/11/2026

Trabajo aislado basado en NET-09 `e69e39f0d906247d6dcab26f954842b1012bc61b` y corte Data `55aea0dcd5d8784455a7cafaf1237f998b8be01e`; 87 blobs previos idénticos y dos canónicos añadidos. Candidata F3D `20261128194132_net09_ro_f3d_candidate.sql`, SHA-256 `f8d9da2f2e171430440aa1324edeec77ed2e5c15766a36d73d88b03a10750383`, admite solo 89 versiones con MD5 `89b720a5218e6a3374cece9edd474168`; permanece fuera del flujo automático. La candidata F3C anterior no sirve para el historial de 89 y queda como evidencia histórica.

Stack local PG17: 89→90 con migrador normal, drift rechazado, worker cerrado y Auth/PostgREST sintéticos con controles P07 y ámbito NET-09. Las Edge nuevas fueron probadas offline desde Git sin red; no se pudo cotejar el despliegue/configuración actual porque el CLI administrativo devolvió 403. Dictamen **NO-GO para solicitar D2** hasta resolver esa dependencia y confirmar otra vez el historial real. Ver [matriz](f2/net09-ro/F3C_EDGE_ALCANCE.md) y [paquete D2](f2/net09-ro/F3C_D2_PENDIENTE.md). NET-08 y SP-12 no cambian; no se autoriza instalación ni despliegue.


Consulta el [roadmap](ROADMAP.md) y el [estado global](PROJECT_STATUS.md). Elige el frente de trabajo y revisa su rama, entorno y autorización antes de continuar.

| Frente | Handoff |
| --- | --- |
| F2 · SharePoint | [Diagnóstico delegado y condiciones del piloto conectado](handoff/F2_SHAREPOINT.md) |
| F2 · Almacén y despacho | [Recepción, HMI, stock y despacho](handoff/F2_WAREHOUSE_DISPATCH.md) |
| F2 · Permisos y RLS | [Permisos operativos, autorización y QA transaccional](handoff/F2_PERMISSIONS_RLS.md) |
| F2 · Balanzas | [Lectura, captura supervisada y recuperación](handoff/F2_SCALES.md) |

Cada frente actualiza su propio handoff. Para mantenimiento y operaciones remotas, aplica [AGENTS.md](../AGENTS.md).
