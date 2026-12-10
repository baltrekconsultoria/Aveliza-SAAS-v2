# F2-LIVE.51B — preparación, 10/12/2026

Base `060123893f2098697594f033d894858d373e0692`, CI 47972714336 comunicado SUCCESS. Frente aislado `codex/f2-live-47b-offline`. No implica una habilitación alojada. CI F48B 48566019568 SUCCESS en el candidato de código 488ca367f7664f59cb75822517450c165466d44e: Deno y stack desechable PG17/Auth/PostgREST; cubrió COMMIT, before-image, rechazo por ruta inválida y reversión. No certifica durabilidad ni custodia del archivo en el equipo administrativo.

## Acción inmediata de Juan

1. En SharePoint, revisar en cada lista **Configuración de la lista → Permisos de esta lista** y las excepciones por elemento; registrar privadamente el alcance efectivo de Data BI en cabeceras y detalles. Los permisos exclusivos de lista y Control total ya comunicados no demuestran que no existan excepciones por elemento.
2. Identificar privadamente Data BI y el UUID de la cuenta individual de evaluación Supabase. Son identidades distintas: no dar por transferido el permiso de una a otra.
3. Registrar la autorización de extracción con Data BI y de transferencia del conjunto concreto hacia esa identidad individual, para 01/11–07/12/2026 inclusive, solo lectura, desarrollo/pruebas y vigencia propuesta de 24 horas desde activación. Si hay excepciones, incluir el criterio que limita el conjunto. No enviar registros, credenciales o manifiestos al chat.
4. Solo tras esa autorización y revisión, usar los comandos de [50B](F2_LIVE_50B_PROCEDIMIENTO.md), secciones 1–2, en PowerShell 7 con la sesión delegada Data BI y carpeta privada con ACL del cliente. El script marca la cobertura no verificada: revisar paginación, fechas y cada registro autorizado antes de generar el manifiesto. La aplicación usa otra identidad técnica, a verificar por separado.

## SQL candidatas

`labs/f51b/{p07,net09}-{grant,reverse}.sql` son candidatas separadas generadas por `node labs/f51b/build-sql.mjs` a partir de las plantillas 49B, con los mismos locks, validaciones de vigencia y revocación. Las concesiones escriben el before-image real desde la transacción a `before_path` antes de COMMIT; las reversiones usan `before_json`. El path debe ser absoluto, privado, nuevo, revisado y sin tuberías de shell; psql puede sobrescribirlo. Conservarlo aunque la transacción falle: su sola existencia no prueba COMMIT. Una falla o incertidumbre detiene el proceso; verificar estado efectivo antes de usar la reversión. No registrar sus contenidos en chat, Git ni logs compartidos.

El workflow prueba exclusivamente datos y servicios desechables. Hasta que pasen las nuevas pruebas y se revisen custodia, integridad y recuperación ante fallo de escritura del before-image, las candidatas no se consideran listas para intervención alojada. No cambiar los borradores originales ni quitar sus ROLLBACK. El entorno, la identidad, los lotes exactos, la caducidad y las acciones de migración/grants/deploy necesitan autorización agrupada aplicable.

## Conciliación privada de migraciones

Las versiones pendientes son `20261201154515` y `20261204190915`; los originales permanecen en `supabase_migrations.schema_migrations`, no en Git. Con una sesión administrativa autorizada, comprobar por versión que existe exactamente una fila y que `cardinality(statements)=1`. En psql `-X -v ON_ERROR_STOP=1 -At`, después de fijar y revisar una ruta privada nueva mediante `\o <ruta-privada>`, ejecutar por separado:

```sql
SELECT statements[1] FROM supabase_migrations.schema_migrations WHERE version = '20261201154515';
SELECT statements[1] FROM supabase_migrations.schema_migrations WHERE version = '20261204190915';
```

Cerrar `\o` entre archivos. No imprimir resultados en consola, chat o CI. Guardar los originales en custodia privada con ACL revisadas; comparar contenido y versión de forma privada contra el historial local, registrar solo conteos y huellas que no revelen datos. La salida de psql puede añadir un salto de línea: comparar contenido normalizado de forma explícita, no afirmar identidad byte a byte sin comprobarla. No modificar ni reparar historial y no reaplicar versiones instaladas. Construir workdir privado completo y ejecutar solo el dry-run de 50B; ante discrepancias detenerse.

NET-09 conserva su fuente independiente de siete candidatos históricos, sujeta a validación y autorización concreta; no demuestra cobertura de noviembre. Compras v2 y stock global no quedan habilitados por este frente. Persistencia PRODUCTIVE y su frontera transaccional siguen sin acreditación para activar escritura.

## Regla comunicada por Roberto el 10/12

Para la evaluacion de Bambues, los trailers de compra destinados a Trapiche o Ica no se cruzan con ventas de Bambues ni cuentan como abastecimiento de esa sede. La regla no prohibe consultar ventas de clientes o lugares con esos nombres. No se comunicaron otras exclusiones comerciales; los permisos efectivos y eventuales restricciones por elemento siguen aplicando. El periodo 01/11-07/12 y 24 horas desde habilitacion corresponden al alcance de la intervencion propuesta; registrar autorizacion administrativa expresa de extraccion, transferencia y ejecucion concreta.

La fuente de modelo T1 es routes.destination_id, UUID nullable FK a public.destinations(id), con destination_snapshot historico. La migracion 20260824210000_route_destinations_catalog.sql documenta que las rutas legacy pueden tener solo texto libre; el RPC create_route tambien admite ese legado y toma como posible fallback el destino de compra. El snapshot y routes.origin no prueban la equivalencia con una sede. El contrato NET-09 versionado examinado no devuelve destination_id. No se han acreditado UUID efectivos para Bambues, Trapiche e Ica ni la equivalencia de legacy: no inferirlos de nombres, clientes, proveedores, zonas o del seed.

El modelo offline labs/f51b/bambues-supply.mjs recibe mapeo de IDs revisado y clasifica por ruta como bambues, excluded (Trapiche/Ica) o unknown; otras sedes, ID faltante o sin equivalencia quedan unknown y no alimentan abastecimiento conocido. Una compra puede vincular rutas con clasificaciones diferentes; no descartar la compra entera ni contar su cantidad completa por cada ruta. El clasificador no aplica cambios a NET-09 ni compras, no acredita permisos y no habilita datos conectados; integrar solamente tras acreditar el campo, catalogo, sus IDs y asignacion de cantidades por ruta.
## Evidencia adicional de reversibilidad

CI 48570678616 SUCCESS sobre 66de11bed46ac141172b7bb9c33e39e18ca64f43: P07 aborta la transaccion cuando falla escritura de before-image hacia /dev/full en Linux desechable; ademas pasaron las pruebas previas de P07/NET09 y la clasificacion sintetica de destino. La preparacion local del before-image propuesto se refuerza con creacion exclusiva, fsync y lectura de verificacion; su prueba usa exclusivamente datos sinteticos. El before-image calculado debe conservarse antes de iniciar la concesion y cotejarse privadamente con el capturado bajo locks; una ruta valida o la existencia del archivo no acreditan confirmacion de la transaccion. La prueba no certifica ACL Windows, respaldos, fallos del dispositivo, cierre inesperado de directorio ni el entorno alojado. No afirmar integridad o reversibilidad operativa sin revisar custodia privada, condiciones de la cuenta y estado tras error.
## Ejecucion administrativa agrupada: instrucciones para revision, no ejecutar aun

Condiciones comunes: ACL y alcance de transferencia documentados; IDs efectivos del destinatario; manifiestos privados revisados; before-image previo verificado; originales de migracion en custodia privada; dry-run exclusivo de la migracion candidata; CI del SHA exacto; autorizacion expresa del paquete y ruta de recuperacion de la funcion. Configurar conexion psql mediante servicio y archivo de contrasenas del cliente, nunca mediante argumentos o logs. Verificar proyecto tvwjtuotawpamkgtiote y entorno por canal administrativo. Ejecutar cada fuente independientemente: NET09 no espera el manifiesto P07 si sus pares autorizados estan listos.

En una carpeta privada con ACL restrictivas y ruta sencilla sin espacios ni caracteres especiales, preparar manualmente un archivo psql privado por lote, con las variables revisadas. No incluir estos archivos ni sus valores en Git o chat:
```text
\set actor_id 'UUID_INDIVIDUAL_SUPABASE'
\set expiry 'FECHA_UTC_FUTURA_MENOR_O_IGUAL_A_24_HORAS'
\set approved_md5 'HUELLA_MANIFIESTO_P07'
\set manifest_json 'ARRAY_JSON_P07_REVISADO'
\set before_path 'RUTA_ABSOLUTA_PRIVADA_NUEVA_P07'
```
El JSON se obtiene del manifiesto producido por manifest-cli; los campos son ID numerico, fecha, accion y vencimiento anterior. Confirmar que no contiene comillas simples ni saltos no escapados antes de introducirlo en psql. Fijar fecha de vencimiento al activar, no al preparar. Para NET09 usar:
```text
\set actor_id 'UUID_INDIVIDUAL_SUPABASE'
\set expires_at 'FECHA_UTC_FUTURA_MENOR_O_IGUAL_A_24_HORAS'
\set pairs_json 'ARRAY_JSON_DE_PARES_REVISADOS'
\set before_path 'RUTA_ABSOLUTA_PRIVADA_NUEVA_NET09'
```
En PowerShell 7, desde la raiz de la rama revisada, tras la autorizacion y con servicio de conexion previamente configurado, la secuencia candidata es:
```powershell
$env:PGSERVICE = '<servicio administrativo del proyecto verificado>'
psql -X -v ON_ERROR_STOP=1 -f "$private/p07-params.psql" -f "labs/f51b/p07-grant.sql"
psql -X -v ON_ERROR_STOP=1 -f "$private/net09-params.psql" -f "labs/f51b/net09-grant.sql"
```
No ejecutar ambas automaticamente: validar resultado, before-image bajo lock y estado efectivo tras cada comando. Una salida incierta o un error detiene el procedimiento. Las concesiones son transacciones separadas: si falla la segunda, la primera no se revierte automaticamente. P07 necesita que la migracion y su postflight se hayan completado primero; NET09 no. El despliegue selectivo y postflight de Edge se detallan en 50B y requieren autorizacion agrupada. No ejecutar si la validacion de custodia, historial o entorno no esta completa.

Para una reversion autorizada y despues de verificar el estado efectivo, preparar archivo psql privado distinto con `\set before_json 'ARRAY_BEFORE_IMAGE_REAL'`; ejecutar por separado el correspondiente:
```powershell
psql -X -v ON_ERROR_STOP=1 -f "$private/p07-reverse-params.psql" -f "labs/f51b/p07-reverse.sql"
psql -X -v ON_ERROR_STOP=1 -f "$private/net09-reverse-params.psql" -f "labs/f51b/net09-reverse.sql"
```
Los SQL bloquean y rechazan revocacion o cambios concurrentes del estado esperado. Sus comentarios de borrador se heredaron de las plantillas; las versiones f51b terminan en COMMIT. Confirmar por separado el resultado de cada fuente y no reactivar revocadas.