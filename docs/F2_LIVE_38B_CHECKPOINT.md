# F2-LIVE.38B — avance de pesadas en evaluación

Base: `1a519cc3b1fdb250c928f0357edbf21c074b043f`, CI `47844073411` aprobado. Publicado: `cb769917ebe6443e85a64dac6bd9b8be50d8478d`. Este incremento no está publicado y requiere CI para su propio SHA.

La Grilla, las tarjetas de Asignación y el HMI comparan jabas programadas, pesadas simuladas y pendientes de pesar a partir de las asignaciones y capturas de la sesión. El resumen por pedido agrupa únicamente sus asignaciones de evaluación. Los estados son sin pesada, parcial, completa o revisión necesaria; valores inválidos, incidencia o capturas superiores a la asignación no se presentan como pendiente cero. La comparación no acredita cierre, stock, saldo comercial ni disponibilidad física.

El historial de programación y los tickets exponen la misma referencia estable de asignación; el detalle del ticket conserva las referencias y horas de sus capturas. No se modifican registros de pesada ni se habilitan persistencia, devoluciones o correcciones conectadas. La prueba sintética de devolución ahora comprueba que una anulación por error conserva la pesada original, no genera devolución y no permite tratar la pesada anulada como retorno físico.

Pruebas locales: asignación sin pesada, parcial y completa con capturas acumuladas, rechazo de exceso, estados por pedido y asignación, trazabilidad de referencias, conservación de ticket tras modificar otra asignación y limpieza tras denegación y cambio de identidad. También pasaron continuidad y alcance, 14 pruebas de comandos y seis de flujo físico sintéticos, TypeScript, build aislado y navegador sintético en 1366×768 y 1920×1080. El build no incluye los lectores generales bloqueados ni fixtures de demo. No se consultaron servicios reales.

Pendiente: contratos y permisos de ejecución, anulaciones, correcciones y devoluciones productivas; disponibilidad física y cobertura comercial; concesiones e infraestructura coordinadas por Alexis y Roberto. Los valores de evaluación y pendientes de pesada no sustituyen estos contratos.

El CI `47849108107` del primer commit `ed715c6` falló en `f2LiveWeighingLists.qa.mjs`: la prueba esperaba la etiqueta anterior «Pendiente provisional». Se actualizó para comprobar «Pendiente de pesar» y el estado parcial, conservando la verificación de cantidad, ticket y paginación. Esa prueba pasó localmente; el resultado anterior no certifica este ajuste.
