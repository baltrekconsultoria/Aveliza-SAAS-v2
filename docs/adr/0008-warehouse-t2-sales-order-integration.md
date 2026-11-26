# 0008 — Integración de Pedidos de Venta de SharePoint para Warehouse T2

**Estado:** Aceptada como decisión arquitectónica de fuente y réplica operacional; la certificación del conector Graph, la frescura y el rollout productivo mantienen gates independientes.

## Decisión

1. SharePoint Lists alimentadas por Power Apps son la fuente oficial de los Pedidos de Venta: \`TBR_CLIENTES\` (cabeceras) y \`TBR_CLIENTES_DETALLE\` (líneas).
2. Supabase conserva una copia operacional permanente, sincronizada server-side, para que Aveliza consulte los pedidos sin depender de Graph en cada interacción.
3. El navegador nunca consume Graph directamente ni recibe tokens Microsoft, credenciales app-only o cursores Delta.
4. Las modificaciones comerciales continúan en SharePoint. Aveliza no sobrescribe el origen.
5. Las correcciones operativas locales, cuando se autoricen, se guardan como overrides separados, con actor, fecha, motivo, valor de origen y valor corregido.
6. Los movimientos de despacho, recepción/pesadas, asignaciones, reservas y reparto son operaciones propias de Aveliza; no se confunden con la réplica comercial.
7. Compras T1 no es el origen del Pedido de Venta ni se crea FK directa Pedido de Venta -> purchase_order T1.

## Identidad y mapping

- Cabecera: Graph item ID / TBR_CLIENTES.ID como \`externalId\`.
- Detalle: Graph item ID como \`externalLineId\`.
- \`Title\` es referencia funcional literal y opaca; la asociación detalle/cabecera exige coincidencia exacta con una única cabecera.
- No deduplicar por Title, cliente, producto o cantidades.
- Conservar la semántica de cantidades confirmadas y preventa según la lógica de Power Apps/Data; no inferirla por nombres de columnas ni aplicar fallback.
- \`Estado_venta=Confirmado\` satisface el criterio comercial de estado, pero no concede autorización logística, permiso de carga ni salida.

## Arquitectura y límites

La arquitectura objetivo es:

\`SharePoint Graph (server-side, read-only) -> raw source snapshot -> mapper -> orders + issues -> Supabase -> Aveliza\`

El sync es incremental por Graph Delta después del baseline. Cada lista mantiene su propio cursor opaco. La persistencia de página, raw, proyección, incidencias y avance de cursor debe ser atómica. Una falla revierte el lote y conserva el cursor anterior.

Los tombstones marcan eliminación en origen sin borrar snapshots, auditoría, overrides ni movimientos ya comprometidos. La fuente de verdad comercial sigue siendo SharePoint; la copia de Supabase es la lectura operacional de Aveliza.

La copia puede estar temporalmente desactualizada. Aveliza debe exponer estado y antigüedad de la sincronización y aplicar una política de frescura acordada; no debe afirmar que un pedido no existe solo porque aún no llegó a la réplica.

## Consecuencias y gates no resueltos

- El diseño lógico de tablas, retención de raw/revisiones, RLS/RPC, permisos del worker y reconciliación se especifica en PERSIST-07.3B.3; todavía no autoriza DDL ni DML alojado.
- El código Delta offline de Aveliza pasa CI, pero no certifica por sí solo el tenant ni la identidad del runtime. El reporte del otro programador confirma autenticación de una aplicación independiente, permisos read-only en las dos listas QA, metadatos y primera lectura de un pedido. La certificación de búsqueda/asociación y Delta completo sigue bajo su responsabilidad hasta que entregue SHA, pruebas y contrato.
- La identidad app-only y grant de la aplicación independiente no se consideran automáticamente identidad o permiso de las Edge Functions Aveliza.
- El SLA de frescura, política de pedido nuevo no sincronizado, retención y workflow de override requieren definición funcional.
- No se persisten pedidos reales ni se habilitan permisos productivos hasta aprobar el modelo, seguridad, separación SYNTHETIC_QA/PRODUCTIVE y aceptación integral.

## Historial de decisión

- La opción Browser -> Graph queda descartada para producción.
- La opción de lectura server-side por consulta se conserva para diagnóstico/transición, no como arquitectura objetivo de planta.
- La sincronización server-side hacia Supabase queda aceptada como arquitectura operacional.
