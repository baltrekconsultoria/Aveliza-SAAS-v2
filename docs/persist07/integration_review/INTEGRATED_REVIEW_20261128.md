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
