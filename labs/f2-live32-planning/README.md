# F32 — propuesta de programación y conflicto de capacidad

**Solo laboratorio sintético; no instalable ni conectado.** Extiende el fixture F31, no es migración ni API aprobada. No proporciona JWT, autenticación, RLS, scopes, asignaciones comerciales verificadas ni correspondencias con T1. Las referencias de zona, pedido y camión se cargan expresamente como datos ficticios. La carga T1 es capacidad de planificación, no recepción ni disponibilidad física.

En esta propuesta, una reducción operativa por debajo de los compromisos vigentes se rechaza. Una caída externa se conserva, registra un conflicto y mantiene programación, asignaciones, ledger e historia anteriores. Las operaciones de programación sobre el recurso afectado quedan bloqueadas; los otros recursos pueden continuar. **La conciliación parcial para resolver un conflicto sigue pendiente de un comando y autorización server-side acreditados**: este fixture no proporciona un camino para ir reduciendo compromisos bajo conflicto y no declara resuelto ese caso. Al recuperarse la capacidad externa por encima de los compromisos, el fixture limpia el conflicto; la semántica definitiva requiere revisión funcional y de Data.

El fixture registra snapshots por revisión y rechaza actualización/borrado directo de su historial mediante trigger. El administrador sigue pudiendo modificar la estructura o desactivar controles; no es una garantía certificada de inmutabilidad. `save_program` utiliza el cálculo de ledger de F31; llamadas directas a `f31_ledger.save` podrían omitir controles F32. **No hay frontera de privilegios** que impida ese bypass en este experimento.

Se permiten secuencias anticipadas de zonas, camiones y pedidos por camión usando referencias ficticias existentes y revisión optimista, sin requerir asignación ni recepción. Se conservan revisiones históricas. La pertenencia y unicidad comprobadas son estructurales; no acreditan permisos, zonas reales, orden definitivo ni asociación comercial.

## Reproducir

Usar únicamente PostgreSQL aislado en `127.0.0.1:58491`, base nueva con nombre `f2_ledger_f31_qa` y sufijo numérico, administrador de laboratorio y sin datos reales. Ejecutar `../f2-live31-ledger/01-schema.sql`, `01-extension.sql` y `02-test.sql`, en ese orden, con `psql -X -v ON_ERROR_STOP=1`. Para la carrera, instalar solo ambos esquemas en dos bases nuevas y ejecutar `03-race.ps1 -Database <base> -Admin <rol-local> -Psql <ruta>`, una vez normal y otra con `-WriterFirst`. El runner exige observar con `pg_blocking_pids` que la segunda sesión espera a la primera; guarda la evidencia fuera del repositorio.

## Pendiente de revisión

Identidad y sesión server-side, permisos y revocación, RLS y funciones privadas, bloqueo de cambios tras pesada, scopes de las referencias, múltiples recursos por programación, reconciliación con ledger real, gestión autorizada de conflictos y semántica de recuperación, idempotencia y carreras adicionales. Los roles, datos, comandos y secuencias de aquí no son un contrato conectado.

## Evidencia sintética local

PG17 propio `127.0.0.1:58491`: `qa33` pasó `F32_PLANNING_SEQUENTIAL_PASS`, incluyendo secuencias anticipadas, tres listas independientes, referencias existentes, secuencia obsoleta, posiciones duplicadas, dos recursos, múltiples pedidos y camiones, caída externa con programación intacta, bloqueo del recurso afectado y rollback. `qa34` y `qa35` pasaron `F32_CAPACITY_RACE_PASS` en ambos órdenes; se observó la espera mediante `pg_blocking_pids`. Si la caída gana, la escritura se rechaza; si la escritura gana, se conserva y la caída queda en conflicto. La prueba no certifica autorización, JWT o controles productivos.

SHA-256 `01-extension.sql`: `ada4a090684b1c78269399aba7e9efe6df0d59071b055229ef49e003ad5f06b6`; `02-test.sql`: `5409db364a444ea91bef15afa94738c72730ee07efcbbdf0a89278bef98852df`; `03-race.ps1`: `33f11486163f94f459851d68841d755195a2d23a302693f04cc360262407cda6`.
