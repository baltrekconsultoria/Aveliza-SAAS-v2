# NET-09 / PERSIST-07 — corte integrado de revisión (2026-11-28)
Estado: NO-GO instalación/publicación. SP-12 NO-GO. Sin worker, cron, secretos ni operaciones remotas de negocio.

## Decisiones de diseño comunicadas por Data
- SP-D01: objetivo de sincronización cada 5 minutos.
- SP-D02: antigüedad máxima 15 minutos. Propuesta de implementación conservadora: bloquear nuevas operaciones dependientes de pedidos cuando cualquiera de las dos listas no tenga baseline válido o su última sincronización completa exitosa supere 15 minutos; no revertir movimientos comprometidos. No actualizar frescura por página parcial, intento fallido o simple arranque de worker. Mostrar antigüedad y estado.
- SP-D03: primera certificación exclusivamente QA, con identidades y listas autorizadas.
- SP-D04: producción requiere autorización separada; sin reutilizar cursores ni mezclar datos QA/productivos.
- SP-D05: retención de raw/versiones pendiente; no activar carga productiva ni purga automática.
- SharePoint fuente oficial de ventas; réplica operacional permanente en Supabase; ninguna escritura comercial de vuelta a SharePoint.

## Identidad de los cortes
- NET-09 base 98c4401030b91ae088392c14408ecb81c48cfed0; candidato SHA256 declarado 1b468a923ee7811876cefb8097b13646cc40eb19b27c3c6741ff0d7bdca1382a.
- PR #55 HEAD 3cd125b64b8a1716e48baf9fd8fcdc94bfade6cf; blob de migración bf24c34c2684e4ac99028b802c5fc86bb3a36279, copiado sin modificación a docs/persist07/integration_review/20261126205235_persist07_sales_order_replica.sql.
- Se usa base NET-09 para preservar 87 migraciones históricas y los ensayos. No se fusionan ramas divergentes (441/26 commits); copia selectiva, no merge ni modificación de development. Ambos SQL quedan fuera de instalación automática en este corte.
- Evidencia anterior: PG17 tres órdenes run 46094343348; Auth/PostgREST run 46094343396; Storage focalizado run 46094621090; PERSIST-07 rol gestionado run 45911129963. No atribuir esos resultados al nuevo SHA.

## Certificación offline requerida
1. Comparar blobs exactos; mantener 87 migraciones base; ensayar tres órdenes con réplica tomada del archivo staged (no doble aplicación).
2. Repetir PG17, Auth/PostgREST/Storage local y regresiones PERSIST-07 con rol gestionado, Graph Delta y proyección.
3. Pruebas de frescura: 0, 5, 15 y >15 minutos; ausencia de baseline; una lista atrasada; delta vacío exitoso; error 429/410; página parcial; reinicio, replay y concurrencia; timestamps futuros o inválidos; separación QA/productivo. El límite exacto se interpreta como permitido hasta 15 minutos inclusive, sujeto a ratificación funcional. No se implementa todavía el gate.
4. Cerrar Edge divergentes, Storage/R2 y alta segura net09_viewer. Confirmar denegación de lectura ventas y acciones T2 a ese perfil.
5. Entra app-only y permisos Graph efectivos, baseline/delta QA, identidad del worker, retención, dry-run CLI, autorización D2 y D3 quedan pendientes. No activar sincronización ni publicar.

## 3B.3.4C — Política de frescura
- Operador confirma 6/6 jobs del corte anterior PASS; Run ID no suministrado ni verificado independientemente.
- La réplica existente mantiene last_header_sync_at y last_detail_sync_at sólo al completar la página final; baseline_ready_at se invalida en REBASELINE.
- Se añade src/features/warehouseT2/persist07SalesFreshness.mjs y scripts/qa/persist07SalesFreshness.qa.mjs. Constantes 300000/900000 ms. Usa la menor de las dos marcas de sincronización, valida baseline, scope, coherencia temporal y fechas futuras. No usa updated_at.
- Se añade séptimo job sales-freshness-policy al workflow integrado. Resultado pendiente; no se declara PASS de este SHA.
- Política pura, aún no conectada a RPC, UI ni comandos de negocio. Para el enforcement, leer replication_state PRODUCTIVE desde servidor y verificar en la misma transacción del nuevo comando dependiente de pedidos. No confiar en reloj del navegador ni en estado enviado por el cliente. Un error o rebaseline no debe refrescar marcas por sí mismo. Evaluar publicación parcial/consistencia de las dos listas en el diseño del worker.
- Sin cambios en los blobs de migraciones candidatas, sin DDL/DML alojado, sin despliegue, cron, credenciales o acceso Graph conectado.

## 3B.3.4C.2 / 3B.4A — Server guard and worker review
- Operator reports previous seven jobs PASS; exact run ID not supplied. New run pending.
- FRESHNESS_SERVER_DISPOSABLE.sql is restricted to net09_ro_disposable and net09.local_test=yes. It preserves certified migration blobs, replaces shared P06 command bodies and serializes sync_start/apply_page/fail and freshness checks under transaction advisory lock (260625,7347). Existing P06 lock order is retained. READ COMMITTED required. QA scope is fixed, not supplied by browser. Reject incomplete baseline, invalid/future timestamps, >15 minutes, incomplete cursors or RUNNING sync. This deliberately blocks during a partial or active sync, even before 15 minutes. Scope-global lock is conservative and may reduce concurrency.
- Guard after authorized receipt replay in ASSIGN/REASSIGN/RELOCATE, before mutations. Cancellation and existing physical movements remain unaffected; functional approval of this operation classification pending. Existing SQL supports only SYNTHETIC_QA. No production command is opened. Production needs trusted mapping of demand/order/revision, per-order eligibility and checks of alternate reservation paths; freshness alone cannot prove order coherence.
- scripts/qa/persist07ServerFreshness.disposable.sql tests the guard under writer role, rollback, stale and partial cursors and QA isolation. Added to both integrated PG17 orders. Does not yet prove full business command positive/negative paths or multi-session SQL concurrency.
- Worker review core: supabase/functions/_shared/persist07SalesWorker.review.mjs. Requires injected server ports, durable journal and fenced distributed lease per scope/list, checks cursor endpoint, stores exact payload/key before apply, retries ambiguous acknowledgement without changing key. No live adapter, scheduling or credentials. Test mocks demonstrate replay and local concurrent exclusion, not distributed fencing. Need actual persistent journal, lease ownership/recovery, RPC adapter, page projector, explicit 410/rebaseline approval and failure policy; endpoint configuration bound to scope; no production enablement.
- Added eighth job sales-worker-review and extended two chain jobs. No new run independently confirmed. No hosted changes, no merge or release.

## 3B.4B — Productive target and durable recovery
- Operator reports all eight preceding jobs passed; exact run ID not independently verified. Target existing productive Supabase and original SharePoint lists; no further expansion of hosted QA. Disposable CI remains required. This changes the target strategy, not authorization to install, read commercial rows or activate production. Prior Entra/Graph effective grants, retention, dry-run and explicit activation gates remain.
- WORKER_RECOVERY_DISPOSABLE.sql adds a private FORCE RLS recovery table (12th proposed table), service-role-only RPC, two-minute fenced lease per scope/list, durable pending request, resume/start and committed-receipt acknowledgment. Candidate guarded to disposable database; no change to certified replica SQL. Existing raw service_role RPCs remain a bypass to be reviewed/restricted before activation. Lease expiry and release preserve pending requests. No automatic rebaseline; explicit 410 recording/handling still needed.
- persist07SalesWorkerRpc.review.mjs connects injected RPC transport to journal and worker port; no live credentials. Graph one-page transport/projector, tenant/list binding, distributed concurrent-session tests, and end-to-end adapter tests remain. Production eligibility mapping and freshness enforcement remain pending; existing P06 commands still synthetic only. SQL recovery tests exercise busy/fencing/replay/ACL and scope separation in both install orders, not real concurrent sessions. New CI pending. No installation, hosted data writes, deployment, cron or live worker activation.
