# Carreras F2-LIVE.31 — fixtures aislados

Preparadas contra `labs/f2-live30-program/01-schema.sql` del checkpoint 14d111e. No son migraciones. Usar exclusivamente clúster propio local PG17, puerto distinto de 58474, base nueva `f2_program_f30_qa<N>` y ejecutor con privilegios sintéticos. Aplicar `01-schema.sql` y `00-seed.sql` con `psql -X -v ON_ERROR_STOP=1`; los roles son globales al clúster. Los cambios de fuente/capacidad usan administrador sintético y adquieren explícitamente el lock de jornada: **no existe todavía una API certificada que obligue a otros escritores a cumplir ese protocolo**.

Cada caso requiere dos sesiones distintas. Pasar `-v day=AAAA-MM-DD` a cada archivo y, para `08-verify.sql`, además `-v case=<caso>`. Iniciar la primera sesión y comprobar en una tercera conexión que su `application_name` figura en `pg_stat_activity` con `wait_event='PgSleep'` y que conserva `RowShareLock` concedido sobre `f30_lab.days`. Solo entonces iniciar la segunda. Antes de que termine la primera, comprobar explícitamente que el PID de la primera aparece en `pg_blocking_pids` de la segunda. Si no se observan ambos estados, descartar la ejecución; esperar un número de segundos no es evidencia. La pausa de 12 segundos solo mantiene abierta la transacción para permitir observación.

| Día | Primero | Segundo | Caso | Resultado esperado |
| --- | --- | --- | --- | --- |
| 2031-01-01 | 01-writer-first.sql | 02-revoker-second.sql | revoke_second | Escritura confirmada; revocación posterior no la cancela. |
| 2031-01-02 | 03-source-first.sql | 05-writer-second.sql | source_first | Escritor bloqueado y rechazado con `22023`, sin revisión. |
| 2031-01-03 | 01-writer-first.sql | 06-source-second.sql | source_second | Escritura confirmada; versión histórica v1 preservada, fuente actual v2. |
| 2031-01-04 | 04-capacity-first.sql | 05-writer-second.sql | capacity_first | Escritor bloqueado y rechazado con `22023`, sin revisión. |
| 2031-01-05 | 01-writer-first.sql | 07-capacity-second.sql | capacity_second | **Brecha prevista:** administrador reduce capacidad a 10 tras registrar 20; la prueba debe reportarla, no certificarla. |

El orden revocador primero ya fue ejercitado en F30 QA7 (`04-revoke.ps1`): escritor bloqueado y `42501`. Los resultados de esta carpeta deben registrarse separados por caso, incluyendo SQLSTATE, evidencia de ambos bloqueos y SHA del esquema. Verificar que ambos procesos terminaron correctamente y, en fuente/capacidad primero, que stderr contiene `F31_EXPECTED_22023`; solo después ejecutar `08-verify.sql`. La última salida `F31_GAP` representa una limitación, no una prueba de seguridad aprobada. Tras revocación posterior, una lectura nueva debe probarse por separado; no puede invalidar información previamente entregada.

También faltan expiración mientras espera, cambios concurrentes por vías sin lock, mutación de identidad, límites cruzados entre jornadas, conciliación del ledger, JWT y permisos/RLS reales. No instalar ni desplegar estos fixtures.

## Ejecución local

En `127.0.0.1:58491`, base aislada nueva `f2_program_f30_qa8`, con esquema SHA-256 `6f2b0a7f8c7e971627fb8fdd435d85efaf00cc808acb4bfd6a86104d9dd9b140`, se observaron los dos bloqueos exigidos en los cinco casos. Revocación segunda y cambio de fuente segundo preservaron la escritura anterior; fuente y capacidad primero rechazaron la escritura con `22023`. Capacidad segunda confirmó `F31_GAP`: distribución histórica 20 y capacidad reducida a 10 sin reconciliación. Datos, identidades y cambios fueron sintéticos; la prueba no certifica concurrencia productiva.
