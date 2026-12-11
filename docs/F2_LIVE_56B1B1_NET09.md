# F56B.1B.1 — restauración del rol NET-09

Base `36d9914be114ab46690b6d1d49a7915260bbaf06`; candidato y migración `20261210151736` conservan la misma versión y contenido. La migración anterior restauraba `RESET ROLE`, que devuelve al usuario de conexión o al rol configurado al conectarse, no necesariamente al `current_user` administrativo previo. En PostgreSQL 17 aislado se reprodujo `42501` al revocar CREATE cuando login y administrador eran distintos.

La corrección guarda `current_user` en una variable local a la transacción y lo restaura explícitamente con `set_config('role', ..., true)`. La migración continúa retirando CREATE temporal y deshabilitando SET/INHERIT de la membresía temporal; conserva el propietario restringido de la función y la concesión de columna prevista. El SQL y la migración formal deben ser idénticos.

La regresión `labs/f52b/managed-role-regression.mjs` ejecuta el candidato real con login y rol efectivo distintos: reproduce el error anterior, fuerza un fallo intermedio y comprueba rollback sin función ni privilegios parciales, y prueba la restauración, propiedad y limpieza de privilegios. El workflow F48B también ejecuta las pruebas existentes de PG17, Auth y PostgREST en stack desechable; el estado de CI debe verificarse sobre el SHA exacto.

No se ejecutó SQL remoto, migration repair, concesión comercial ni despliegue. La ausencia remota de la versión y el rollback fueron informados por el responsable; una futura instalación requiere la autorización y precondiciones pertinentes. La huella SHA-256 y el SHA de código se obtienen de Git y del informe de entrega.
