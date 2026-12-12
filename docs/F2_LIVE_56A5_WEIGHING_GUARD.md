# F56A.5 — Referencias de pesadas y protección de asignaciones

La migración cerrada añade un registro privado e inmutable de referencias a capturas de despacho y una comprobación diferida que impide alterar o retirar una asignación con una referencia anterior, o cambiar sus vínculos de demanda y ruta. Los demás cambios compatibles continúan permitidos. La inserción exige la revisión vigente y utiliza el mismo candado transaccional que la programación.

El registro contiene referencias, no mide ni acredita existencia física, recepción o despacho. No hay escritor de capturas ni permisos de ejecución concedidos. La integración futura deberá insertar la referencia de forma atómica con el evento acreditado y respetar el protocolo común. La identidad, la cobertura comercial, la fuente T1 y el ámbito PRODUCTIVE siguen sin certificarse integralmente. No instalar ni activar esta migración.

Pruebas: regresiones F56A.1–.4, guardia y reversión completas en PostgreSQL 18 local desechable; carreras con espera observada para inserción primero y modificación primero. El workflow ejecuta el conjunto en PostgreSQL 17. La prueba de revocación cubre únicamente revocadores sintéticos cooperantes; no acredita cancelación instantánea de operaciones ya iniciadas ni el protocolo de todas las vías productivas.
