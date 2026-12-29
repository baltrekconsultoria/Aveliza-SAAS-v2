# Carrera sintética de revocación

Con `01-schema.sql` actualizado, ejecutar `04-revoke.ps1` con los mismos argumentos del runner `03-race.ps1`, únicamente en clúster desechable propio. Las identidades son roles sintéticos globales: el fixture se ejecuta una sola vez por clúster. No usar el puerto 58474 ni datos reales.

El revocador llama a `revoke_scope` y mantiene su transacción abierta. El runner comprueba explícitamente que retiene el lock de la tabla de jornada y está esperando antes de iniciar al escritor; a continuación confirma mediante `pg_blocking_pids` que el escritor espera por ese revocador. Tras commit exige `42501`, scope revocado y ninguna revisión, auditoría ni recibo nuevos. Los logs se conservan en el directorio temporal indicado.

Esto solo comprueba el protocolo de fixture cuando gana el revocador. Una escritura ya confirmada antes de la revocación puede prevalecer; toda vía de revocación/escritura real tendría que compartir el protocolo. No acredita JWT, permisos productivos ni instalación en Supabase.
