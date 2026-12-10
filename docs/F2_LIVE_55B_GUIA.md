# F2-LIVE.55B - seleccion parcial P07

Juan informo extraccion real desde su proceso Graph: SHA extractor 3c1b3b367a7b136922e17678544cf1ca010b2c09, 132 paginas, 10880 cabeceras, outside=0, column_format=dateOnly, coverage=unverified. El 01/12 contiene 270 cabeceras en esa extraccion, no demuestra cobertura real de la jornada. Original en AVELIZA_PRIVATE y fuera de Git; no leer ni publicar filas en este documento.

Selector labs/f55b/Select-P07Days.ps1 crea archivo nuevo con todas las filas extraidas para los dias seleccionados, nunca parte de un dia, valida originales, fechas, etags y duplicados, exige 1-5000 filas y registra SHA256 del original. No modifica ni sobrescribe la extraccion y deja coverage=unverified. New-P07ManifestInput.ps1 requiere OriginalExtractionPath para esta seleccion, verifica huella y correspondencia exacta de todas las filas extraidas de los dias elegidos; si faltan, sobran o se alteran detiene. El manifiesto conserva coverage.sourceCoverage=unverified y selectedDays; ninguno de estos controles acredita filas omitidas por origen o cambios durante recorrido Graph.

Solo despues de revisar privadamente autorizacion y paginacion, usar -EveryRowAuthorized y -PaginationReviewed; son declaraciones, no validacion de cobertura de origen. La concesion se limita a IDs seleccionados, no habilita una jornada completa automaticamente. El limite de 5000 permanece. El output no constituye recepcion fisica ni permiso conectado.

Para psql se conoce C:/Program Files/PostgreSQL/18/bin/psql.exe y servicio net09_f5b; verificar primero conexion y proyecto, despues solo privilegios SELECT sobre supabase_migrations.schema_migrations, sin compartir cadena, identificadores de acceso ni contrasenas. Los originales 20261201154515 y 20261204190915 necesitan custodia privada. No ejecutar migraciones hasta tener preflight, workdir privado con historia completa, dry-run conforme y autorizacion concreta; no reactivar todas las concesiones NET09. P07 y NET09 son independientes. Ventana 24 horas inicia en la habilitacion.
Juan intento psql -X -w service=net09_f5b: el pooler de la region del proyecto agoto conexion TCP en puerto 5432 en las direcciones resueltas. No se llego a autenticar; identidad, proyecto efectivo y privilegios del servicio siguen sin acreditar. No inferir error de password ni repetir con otro rol. P07 seleccion privada puede continuar independientemente; conciliacion y dry-run quedan pendientes de un canal administrativo autorizado y comprobado.
## Comandos de seleccion y manifiesto en terminal de Juan

Actualizar copia administrativa al commit revisado, sin tocar archivos privados ni sobrescribir cambios locales. Con el original privado ya existente:
```powershell
$private = 'C:/Users/jama2/AppData/Local/AVELIZA_PRIVATE'
$source = Join-Path $private 'p07-headers-20261101-20261207.json'
$selected = Join-Path $private 'p07-selected-20261201.json'
& ./labs/f55b/Select-P07Days.ps1 -ExtractionPath $source -PrivateOutputPath $selected -Days '2026-12-01'
```
Esperar F55B_SELECTED con 270 filas, y revisar privadamente el archivo seleccionado y autorizacion. La seleccion es completa solo respecto a los registros de ese dia en el archivo, no de todo SharePoint. No continuar si el resultado cambia inesperadamente, excede 5000 o existe un error.

Confirmada ausencia actual de p07_verified_scope.order_grants por preflight: crear existing.json nuevo con [] solo si sigue ausente; si ya existe, detener y usar el inventario privado. Crear con FileMode.CreateNew y ACL privada heredada. Tras revision expresa:
```powershell
$existing = Join-Path $private 'existing.json'
$inputFile = Join-Path $private 'p07-input-20261201.json'
$manifest = Join-Path $private 'p07-manifest-20261201.json'
& ./labs/f50b/New-P07ManifestInput.ps1 -ExtractionPath $selected -OriginalExtractionPath $source -ExistingGrantsPath $existing -PrivateOutputPath $inputFile -EveryRowAuthorized -PaginationReviewed
node ./labs/f45b-p07/manifest-cli.mjs $inputFile $manifest
```
Verificar solo conteos y coverage.sourceCoverage=unverified sin publicar IDs. No afirmar coverage=complete; no activar el lector ni conceder automaticamente. La autorizacion de extraccion y transferencia fue comunicada por Alexis, pero la intervencion administrativa concreta requiere dry-run, revision de lote, before-image y autorizacion aplicable.