# F2-LIVE.50A — recuperación y revisiones

Base `c0b82d09f394d3e2f022f0664022e54ea871dd91`, CI 47966409203. El gestor preparado de programación rechaza una respuesta de cambio que no indique la revisión anterior solicitada o que no produzca una revisión nueva; limpia la proyección y exige consultar de nuevo. Esta comprobación utiliza el contrato propuesto existente y no demuestra atomicidad, idempotencia ni autorización del servidor. Un resultado incierto no debe reenviarse automáticamente.

Pruebas locales: carga y recuperación de revisión, rechazo de cadena inconsistente, aislamiento de sesión y recuperación de recibo de despacho después de respuesta tardía sin reenviar. El controlador de despacho y su journal son de QA y no están montados como persistencia productiva.

Data confirma que los RPC operacionales revisados están etiquetados QA y que `PRODUCTIVE` en motor/RPC/RLS y protección server-side de asignaciones pesadas no están acreditados. Falta el vínculo acreditado entre jornada, distribución, carga, asignación y pesadas, y la certificación transaccional de recibos, concurrencia e idempotencia. No habilitar escrituras ni inferir disponibilidad física. La prueba de recuperación en memoria no certifica estas garantías.

P07 y NET-09 aún no están habilitados; efectuar aceptación individual solo tras confirmación del alcance, identidad y habilitación. No se hicieron lecturas comerciales ni se modificaron servicios alojados.
