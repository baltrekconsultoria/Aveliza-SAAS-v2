# F56B.1B.1 — restauración del rol NET-09

Base `36d9914be114ab46690b6d1d49a7915260bbaf06`; candidato y migración `20261210151736` conservan la misma versión y contenido. La migración anterior restauraba `RESET ROLE`, que devuelve al usuario de conexión o al rol configurado al conectarse, no necesariamente al `current_user` administrativo previo. En PostgreSQL 17 aislado se reprodujo `42501` al revocar CREATE cuando login y administrador eran distintos.

La corrección guarda `current_user` en una variable local a la transacción y lo restaura explícitamente con `set_config('role', ..., true)`. La migración continúa retirando CREATE temporal y deshabilitando SET/INHERIT de la membresía temporal; conserva el propietario restringido de la función y la concesión de columna prevista. El SQL y la migración formal deben ser idénticos.

La regresión `labs/f52b/managed-role-regression.mjs` ejecuta el candidato real con login y rol efectivo distintos: reproduce el error anterior, fuerza un fallo intermedio y comprueba rollback sin función ni privilegios parciales, y prueba la restauración, propiedad y limpieza de privilegios. El workflow F48B también ejecuta las pruebas existentes de PG17, Auth y PostgREST en stack desechable; el estado de CI debe verificarse sobre el SHA exacto.

No se ejecutó SQL remoto, migration repair, concesión comercial ni despliegue. La ausencia remota de la versión y el rollback fueron informados por el responsable; una futura instalación requiere la autorización y precondiciones pertinentes. La huella SHA-256 y el SHA de código se obtienen de Git y del informe de entrega.

## Evidencia certificada

Código probado: `3e9ea3dbe64f579a21ce34f161caf2830b73d302`; CI F48B `48872650536` SUCCESS. Marcadores: F56B_ROLE_SWITCH_ROLLBACK_PASS, NET09_F3D_PG17_89_TO_90_DIFFERENTIAL_PASS, NET09_F3D_AUTH_POSTGREST_SCOPE_AND_P07_PASS, F52B_NET09_ROUTE_SUPPLY_AUTH_PASS y F48B_LOCAL_AUTH_POSTGREST_SCOPE_PASS. Los dos archivos SQL en Git tienen SHA-256 `19920f091f78f5362de95b1d05715e9cb88705757203bfdf20e8c0782f2990a4`; la conversión de finales de línea en Windows puede producir otra huella del archivo de trabajo.
