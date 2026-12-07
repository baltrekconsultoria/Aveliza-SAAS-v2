# F2-LIVE.41B — selectividad y revocación offline

Fecha: 07/12/2026. Worktree independiente en HEAD `5da26e29db70d67cf3a75d1becccf5745765357e`; candidata de Codex 1 `19b3022835cf119e4a0ac691c496f11d37e20461` y CI `47860487033` comunicados por el operador. Los archivos P07, NET-09 y PERSIST-07 revisados en 40B no difieren entre ambos commits; esto no convierte el worktree en la candidata ni acredita todos sus demás archivos. El dictamen 40B permanece intacto.

## P07: decisión necesaria antes del parche

El lector existente separa candidatos por jornada de detalle por ID. La autorización documentada es por rol o concesión individual de lectura; no se ha acreditado una concesión que vincule identidad, jornada y pedido. La comprobación de la fecha después de obtener el detalle no evita consultar fuera de alcance. La comprobación previa de cabecera tampoco garantiza por sí sola que cabecera y detalle permanezcan en la misma jornada durante la lectura de listas separadas. La verificación posterior de versión puede evitar devolver un resultado inconsistente, pero no demuestra que el detalle nunca se haya consultado.

**Pregunta a Data/Alexis:** ¿cuál es la fuente autoritativa de las concesiones vigentes que relaciona cada identidad con la jornada y los pedidos o líneas permitidos, quién la administra y qué semántica exige la autorización: impedir también toda consulta interna de un detalle fuera de jornada, incluso ante cambios concurrentes de cabecera, o permitir consultar y denegar la respuesta cuando la fecha o versión no coincidan? Si se exige impedir la consulta, ¿qué operación o instantánea atómica del origen acredita esa relación antes y durante la lectura?

Sin esta decisión y mecanismo no hay parche de autorización completo que pueda prepararse sin inventar reglas. Para aceptar el adaptador se deben probar por separado pedido permitido, fecha distinta, ID conocido fuera de alcance, ausencia o expiración de concesión, revocación/cambio de autorización, fecha no acreditada y ausencia de detalle en respuestas y registros. Si el requisito incluye no leer internamente, la prueba debe observar también llamadas al origen, no solo la respuesta. Estos casos quedan **pendientes para el adaptador aprobado**; no se presentan los fixtures anteriores como certificación P07. Las lecturas históricas positivas y los límites de cobertura constan en 40B/DATA.36A.

## Carrera probada en PostgreSQL 17 desechable

Archivos nuevos `scripts/qa/f41b-revocation-fixture.sql` y `scripts/qa/f41b-revocation-race.mjs`. Se creó un clúster nuevo local 17.6 en `127.0.0.1:58643`, ajeno al laboratorio congelado; al terminar se detuvo y se retiraron sus archivos temporales. No hubo conexiones alojadas. Resultado:

`F41B_REVOCATION_RACE_PASS old_snapshot=1 new_snapshot=0 cross_actor=0`

Una primera sesión, con rol y actor sintéticos, inicia `REPEATABLE READ` y observa una concesión; una segunda la revoca y confirma; la primera conserva la fila en su instantánea anterior, confirma y una consulta posterior con la misma identidad ya no la ve. Una sesión nueva después de la revocación tampoco la ve; otro actor no ve la concesión inicial. El orden se asegura mediante barreras de salida de las sesiones. La conclusión es limitada a MVCC y la política sintética de ese fixture: una transacción con instantánea anterior puede seguir viendo una concesión revocada y una instantánea nueva observa la revocación confirmada. No prueba cancelación de peticiones en curso, expiración concurrente, JWT, proveedor externo, ni el contrato instalado de NET-09/P07. No demuestra serialización de escrituras T2.

El fixture usa rol `NOLOGIN NOBYPASSRLS`, tabla con RLS FORCE y valores ficticios; el actor se fija deliberadamente con una variable local para el experimento, no representa una autenticación segura. Para reproducir solo en un clúster propio desechable: crear la base `aveliza_f41b_disposable` en el puerto local 58643 con usuario `codex41b`, aplicar el fixture únicamente allí y ejecutar `node scripts/qa/f41b-revocation-race.mjs` con `F41B_PSQL` apuntando a psql y `F41B_TEST_CONFIRM=local-disposable-58643`. No ejecutar contra infraestructura compartida o alojada.

No se agregó prueba de concurrencia T2: las pruebas históricas y el modelo operativo tienen límites de alcance, mientras la frontera autorizada y el adaptador efectivo siguen sin certificación. Una prueba de otro modelo sintético no probaría la garantía del comando real; ejecutar migraciones o activar P06 queda fuera de autorización.

## Ruta de integración

1. Alexis/Data responde la pregunta de alcance y acredita la capacidad del origen; Roberto decide únicamente la semántica comercial de jornada o estados que Data no pueda acreditar en el contrato existente.
2. Data prepara el adaptador mínimo sobre la candidata acordada y las pruebas señaladas, incluidas revocación y carrera sobre el mecanismo efectivo; luego Codex 1 integra por coordinación expresa y ejecuta CI. Ningún resultado de este checkpoint habilita lecturas reales ni cambios de permisos.
3. Alexis trata por separado el fallo de conexión P06 según `F2_LIVE_41B_FICHA_ALEXIS.md`. No se propone utilizar un rol privilegiado, cambiar infraestructura ni reabrir laboratorios.

**GO offline:** prueba sintética limitada y entrega de la pregunta. **NO-GO:** P07 selectivo certificado, T2 conectado y cualquier activación alojada. Sin parche funcional ni integración, commit, push o despliegue.
