# F2-LIVE.38 — protección de pesadas de evaluación

Fecha: 07/12/2026, hora de Perú. Base publicada: `cb769917ebe6443e85a64dac6bd9b8be50d8478d`, CI `47726134652` y deployment `dpl_Ecw9jJ7uzDmeTHEA41gzPAspxjSs`, según evidencia del operador. Este incremento requiere su propio CI y no está publicado.

## Implementación

En el perfil conectado de evaluación, una asignación que ya tiene al menos una pesada simulada asociada no puede cambiar su cantidad, desglose M/H ni tráiler, retirarse o deshacerse por las acciones ordinarias. Las restricciones se verifican en los manejadores y la matriz deshabilita los controles afectados. Las demás asignaciones sin pesada pueden editarse y retirarse. Las capturas y tickets permanecen en memoria con la identidad y el tráiler originales; cierre de sesión y pérdida de autorización siguen limpiando el estado. Esto es una protección de evaluación, no un permiso ni un procedimiento de corrección productivo. La reordenación visual no modifica cantidad ni identidad de una asignación.

La prueba `f2IntegratedOrders` incorpora dos asignaciones, captura una pesada, verifica que cantidad/M/H/retiro quedan bloqueados en la fila pesada, comprueba que la fila sin pesar puede editarse, intenta traslado y retiro de la fila pesada y confirma que su tráiler y ticket se conservan. También conserva las pruebas de alcance, sesión y denegación. Pasaron las pruebas focalizadas de continuidad, carga, comercial, navegación y conciliación, TypeScript, las 28 pruebas del modelo y 14 de comandos sintéticos, el build conectado con respuestas sintéticas y las pruebas de navegador 1366×768 y 1920×1080. Se comprobó el bundle sin lectores generales; no se hicieron lecturas reales.

## Diferencias pendientes entre demo y conectado

- **Compras:** demo con guía, ajustes, recepción simulada y relaciones sintéticas; en conectado no hay compras consolidadas autorizadas para la jornada ni recepción acreditada. Las rutas dependen de concesiones vigentes.
- **Grilla:** demo distribuye sobre vínculos y equivalencias sintéticas con revisiones; conectado conserva demanda verificada y componentes originales, sin distribución ni equivalencias productivas. No se convierten UND a JABAS sin regla acreditada.
- **Asignación:** la demo tiene saldo y revisiones de planificación sintéticos; conectado permite asignación parcial manual en memoria solo para sus líneas actualmente elegibles, sin acreditar disponibilidad o capacidad. Las cantidades comerciales M/H no se equiparan a las jabas M/H de evaluación.
- **Pesadas:** ambas usan simulación; conectado conserva los tickets en sesión y ahora bloquea modificaciones ordinarias sobre asignaciones con pesadas. Anulación, corrección, devolución, historial productivo y disponibilidad física requieren contratos y permisos acreditados.

Data.38 informó que no existe aún un contrato selectivo certificado que limite el detalle P07 antes de leerlo, que compras v2 permanece bloqueada y que el reporte de stock es global. Su fixture es únicamente sintético. No se conectó ni se amplió el alcance. Persisten la definición y certificación de reconciliación, historial, saldos, autorización y disponibilidad física antes de habilitar operaciones persistentes. No se publica ni se modifican servicios sin autorización expresa.
