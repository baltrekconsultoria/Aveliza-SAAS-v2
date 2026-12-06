# F33: conciliación sintética

Modelo puro de evaluación, sin API conectada, persistencia, inventario ni autorización real. Las cantidades son jabas sintéticas. La capacidad de prueba corresponde a un solo recurso/unidad, incluye las jabas ya pesadas y presupone que no existen otros compromisos. No usarla como disponibilidad física.

`projectCoverage({assigned,weighed,capacity,scope:FIXTURE_SCOPE})` calcula `pending`, `covered`, `uncovered` solo para asignaciones elegibles bajo ese supuesto explícito. Sin ese alcance, con datos ausentes, pesada superior a la asignación o capacidad inferior a lo pesado, retorna cobertura desconocida (`null`). Los controles y permisos en `model.mjs` son exclusivamente simulados: `mode:'synthetic_evaluation'` no constituye prueba de autorización.

El modelo registra lecturas simuladas incluso cuando superan la asignación y conserva la incidencia. Un ajuste de la parte no pesada requiere permiso simulado y respeta bloqueos independientes por asignación, día cerrado, lista cerrada y movimientos posteriores. Capacidad inferior a lo pesado genera inconsistencia. La recuperación queda pendiente de confirmación sintética, no restaura cantidades previas y no elimina los bloqueos. Los snapshots y eventos se conservan como valores inmutables en memoria; cerrar o recargar la sesión los elimina. Los bloqueos sintéticos no representan una autorización real ni un flujo de aprobación de supervisor.

Ejecutar `node --test labs/f2-live32a-conciliation/model.test.mjs` desde el worktree. Las pruebas no certifican el comportamiento conectado, la elegibilidad comercial, la capacidad real ni el contrato de Data.
