# F2-LIVE.51A: persistencia experimental de despacho

Solo laboratorio sintético; NO es migración, API instalable ni contrato productivo. Extiende F31/F32 sin modificar sus archivos: día, demanda, recurso, programación, asignaciones, capturas y recibos. La operación conserva asignaciones con captura y permite ajustar otra sin captura. Recuperación, replay con la misma petición, revisión obsoleta, exceso y rollback se ejercitaron secuencialmente.

Prueba `F51_DISPATCH_SYNTHETIC_PASS` en PostgreSQL 18 local 127.0.0.1:58491, bases f2_ledger_f31_qa51 y qa52, esta última con las funciones de lectura. Sin datos reales. Se detuvo el servidor al concluir. La prueba no acredita JWT, autorización, RLS, idempotencia por actor, revocación ni carreras concurrentes. La clave de recibo es global de fixture y debe revisarse para identidad y ámbitos reales.

Bloqueante crítico: las funciones anteriores de F31/F32 pueden invocarse directamente y eludir la protección de capturas. No existe frontera de privilegios que haga obligatoria la nueva ruta. La captura de fixture tampoco acredita disponibilidad física, escala ni recepción. No habilitar operaciones ni instalar. Coordinar con Data la propiedad de la frontera server-side, contrato de PRODUCTIVE y pruebas Auth/RLS, ledger, concurrencia, lectura histórica y revocación. P07 y NET09 siguen sujetos a habilitación y aceptación individual.

Reproducir solo sobre un clúster aislado propio en 127.0.0.1:58491 y base nueva `f2_ledger_f31_qa` con sufijo numérico: ejecutar con `psql -X -v ON_ERROR_STOP=1` los archivos `../f2-live31-ledger/01-schema.sql`, `../f2-live32-planning/01-extension.sql`, `01-extension.sql`, `02-test.sql`, en ese orden. No usar el puerto 58474 ni servicios alojados.

## Frontera experimental adicional

`03-boundary-fixture.sql` y `04-boundary-test.sql` crean roles exclusivos del fixture. El cliente no puede invocar F31/F32/F51 directamente; una función con propietario sin LOGIN ni BYPASSRLS verifica identidad simulada por `session_user`, alcance de jornada y destino de recurso sintético antes de cada operación, y aísla claves de solicitud por actor. Esto no implementa JWT de Supabase, permisos por operación, RLS, ámbito de cada referencia ni una separación PRODUCTIVE real. La revocación concurrente, carreras entre jornadas, idempotencia ante fallos y lecturas históricas requieren pruebas adicionales. El owner del fixture tiene privilegios amplios internos: antes de instalar, Data debe revisar mínimos privilegios, pertenencias, permisos efectivos y rutas alternativas.

Roberto confirmó que Bambúes no debe cruzarse con compras destinadas a Trapiche o Ica. Data identificó `routes.destination_id` como FK T1, pero NET-09 no lo expone y faltan correspondencias de catálogo e históricos. La tabla `resource_destination` solo usa UUID ficticios; no acredita una relación real de compra/ruta/recurso ni autoriza filtros por nombres de cliente. Destino desconocido se rechaza en el fixture. La regla real requiere vínculo autoritativo por ruta y control transaccional en abastecimiento, distribución y asignación.

La ejecución local de frontera en PostgreSQL 18 pasó antes de añadir el último caso de identidad. El workflow `f51-isolated-pg17.yml` intenta probar ambas suites en PG17 separado; consultar el CI del SHA exacto. Nunca interpretar su éxito como autorización o certificación de instalación.

## Carreras en PG17

En CI 48572441257, `05-capture-race.sh` observó con `pg_blocking_pids` una modificación que esperaba a una captura; al confirmar la captura, la modificación fue rechazada. `06-scope-races.sh` observó una lectura esperando al cambio de destino y otra esperando a la revocación; ambas fueron denegadas después de confirmar el cambio. Solo cubren esos órdenes, con identidades, recursos y protocolo de revocación sintéticos. No acreditan el orden inverso, el gateway JWT, revocación del proveedor real, ni que todos los escritores compartan los locks.

## F52A: permisos por referencia, aún sintéticos

La frontera del fixture verifica permisos diferenciados `read`, `save` y `capture` para programa, demanda, recurso, pedido y camión. Antes de reemplazar una programación también comprueba los ámbitos de sus referencias anteriores, para impedir que se retiren por omisión. La prueba deniega una captura con permiso de camión revocado y un reemplazo que eliminaría un pedido fuera del alcance. Cada fila de permiso se bloquea en la transacción. Estos permisos usan `session_user`, no validan JWT ni representan el catálogo de permisos P06/P07; la creación de scopes y el orden global de locks siguen sin contrato productivo. La frontera aún no demuestra una separación PRODUCTIVE/QA más allá de que este laboratorio no está instalado ni montado.

Data anunció un DTO NET09 por ruta con `routeId`, `purchaseOrderId`, `destinationId` nullable y líneas con `routeLineId` y `purchaseOrderItemId`; aún no certificado ni habilitado. `resource_destination` no acredita ese vínculo. Los UUID reales de destinos fueron informados por el operador y permanecen fuera de las semillas del fixture.