# F31 — lectura histórica y replay, propuesta de laboratorio

Se ejecuta exclusivamente sobre una base F30 desechable en el clúster propio 58491, después de `labs/f2-live30-program/01-schema.sql`. No es migración ni API instalable. El cambio conserva el snapshot de la revisión y exige los ámbitos actuales de jornada, demanda y recurso para leerlo, sin volver a cotejar la versión actual de la fuente. La validación de la escritura y del replay permanece estricta: no rehabilita una revisión anterior.

En `f2_program_f30_qa40`, `01-history.sql` y `02-test.sql` terminaron con `f31 history fixture passed`: al cambiar la versión de fuente se puede leer la revisión anterior, el replay anterior es denegado sin duplicar efectos y una revocación posterior impide la lectura. Son actores y fuentes sintéticos; no se probó gateway JWT, mutación concurrente de fuente ni autenticación productiva.

La repetición ampliada en `f2_program_f30_qa41` también rechazó el replay con el ámbito revocado y conservó un único registro de historia, recibo y auditoría.

La comprobación de integridad se limita a estructura, día, identificadores de ámbito y privilegios del fixture; no acredita protección frente a un administrador de base de datos, firma criptográfica ni referencias de camión, zona o pedido. Faltan acordar con Data todos los ámbitos que deben exigirse, lectura tras retirada de recursos, conservación y validación de demanda sin distribuir y garantías de inmutabilidad. No aplicar en remoto.
