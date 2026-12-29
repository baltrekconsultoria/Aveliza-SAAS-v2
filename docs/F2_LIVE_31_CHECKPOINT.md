# F2-LIVE.31 — checkpoint de laboratorio

Fecha: 06/12/2026. Rama `integration/f2-net09-persist07-candidate-20261130`; base `14d111ead68ac2aba0835e328e00add9aefa1900`. Versión publicada comunicada: `4b32538`. Esta intervención es local, sin instalación ni despliegue y no convierte los prototipos en un contrato productivo.

## Alcance y resultados

- `labs/f2-live31-identity`: políticas RLS y roles de conexión sintéticos; pruebas secuenciales en `f2_identity_f31_qa` y dos conexiones reales locales. No hay JWT ni gateway Supabase en este ensayo.
- `labs/f2-live31-history`: propuesta de lectura histórica bajo ámbitos vigentes sin reinterpretar la fuente actual. `f2_program_f30_qa41` conserva el snapshot tras cambiar la fuente, rechaza el replay obsoleto y deniega lectura y replay tras revocación. La integridad solo comprueba estructura y privilegios del fixture.
- `labs/f2-live31-races`: cinco carreras en `f2_program_f30_qa8`, con bloqueo observado. La reducción de capacidad posterior a una escritura reproduce una brecha: la programación puede quedar por encima de la capacidad. Los cambios de fuente son operaciones administrativas sintéticas, no una API.
- `labs/f2-live31-references`: comprobaciones sintéticas de referencias y ámbitos en `f2_refs_f31_qa`. La regla que vincula secuencias a asignaciones es conservadora y requiere decisión de Data para programación anticipada.
- `labs/f2-live31-ledger`: ensayo independiente de límites compartidos entre programaciones y jornadas. Pruebas secuenciales con rollback en `f2_ledger_f31_qa5`, y carreras en qa2, qa3 y qa4; no incorpora autorización ni define identidad de fuente real.

Cada directorio contiene el alcance preciso y sus pruebas. Las salidas de las carreras se conservaron fuera del repositorio. Ninguna prueba certifica acceso remoto, equivalencias comerciales, recepción o disponibilidad física.

## Bloqueantes y siguiente incremento

El borrador 14d111e sigue bloqueado: falta integrar una identidad validada por el servidor y la sesión real de Supabase, probar JWT válidos, ajenos, manipulados, caducados y revocados, y revisar RLS/membresías efectivas. El ledger experimental debe conciliarse con el modelo y las identidades estables de Data; faltan gobernanza de cambios de fuente/capacidad, reconciliación y garantía de integridad histórica. Las pruebas de carreras no acreditan vías externas que no compartan el mismo protocolo de bloqueo. Se mantienen las operaciones conectadas no certificadas deshabilitadas.

Data propuso leer historial bajo alcance actual manteniendo el snapshot y exigir fuentes vigentes para escrituras/replay. Debe revisar el experimento, determinar todos los ámbitos de referencias y acordar reglas de secuencias anticipadas y capacidad reducida. Tras esa revisión, integrar las piezas en una única unidad, ejecutar pruebas adversarias y de concurrencia sobre ella, preparar preflight y reversión y solo entonces solicitar certificación. No aplicar SQL en Supabase ni publicar sin autorización expresa.
