# F2-LIVE.50B — comandos para la intervención agrupada

Documento de preparación; **ninguno de los comandos de lectura comercial, migración, grants o despliegue se ejecutó en 50B**. Proyecto Supabase `tvwjtuotawpamkgtiote`; frontend Vercel. El destinatario de la concesión es la identidad individual aprobada de Juan; la identidad de extracción se distingue más abajo. Periodo propuesto de entrega 01/11–07/12/2026 y vigencia propuesta de 24 horas desde habilitación. La ejecución requiere la autorización agrupada de la intervención concreta; la confirmación del periodo ya existe y no se solicita otra vez.

**Aclaración de identidades para continuidad:** Juan informó que la cuenta Microsoft Data BI facilitada para el proyecto tiene Control total y Editar en `TBR_CLIENTES` y `TBR_CLIENTES_DETALLE`, ambas con permisos exclusivos; la denegación visible afecta a agregar y personalizar páginas. Su cuenta individual de trabajo es distinta y no tiene esos permisos administrativos de SharePoint. La identidad individual de evaluación en Supabase conserva el perfil `net09_viewer`. Esto es evidencia administrativa comunicada, no demuestra ausencia de restricciones por elemento ni equivale a autorización de transferencia. No se asocian automáticamente las identidades.

Puede prepararse una extracción administrativa delegada con Data BI **solo cuando se autoricen expresamente la extracción y la transferencia del conjunto concreto** hacia la concesión individual de evaluación en Supabase, y se revisen los permisos y restricciones efectivos por elemento. El manifiesto privado debe identificar por separado la identidad fuente, la identidad destinataria, el periodo, el alcance aprobado, la finalidad, la vigencia y su referencia de autorización. Si no se acredita esa transferencia, detener la extracción y la concesión; conservar la opción de que Juan complete la revisión. No usar el privilegio de Data BI para inferir que Juan puede recibir todo lo visible por esa cuenta.

## 1. Parámetros y verificaciones previas

Trabajar en PowerShell 7 desde la raíz de una copia limpia de la rama de revisión. Comprobar SHA y CI del commit exacto con `git rev-parse HEAD` y `git status --short`. Preparar **fuera de Git** un directorio privado existente, con ACL revisadas y custodia del cliente; en Windows `mode 0600` de Node no sustituye las ACL. El operador completa en su sesión privada:

```powershell
$private = '<ruta absoluta a directorio privado existente>'
$graphAccount = '<cuenta M365 Data BI autorizada para la extracción administrativa>'
$graphPrincipal = '<GUID de Data BI, verificado>'
$tenant = '<GUID del tenant autorizado>'
$site = '<site-id de Graph autorizado>'
$list = '<GUID de TBR_CLIENTES verificado>'
$approvalRef = '<referencia privada de autorización agrupada>'
Get-Acl -LiteralPath $private | Format-List
Get-MgContext | Select-Object Account,TenantId,AuthType,Scopes
```

No usar cuenta de aplicación ni la cuenta Data BI para ampliar el conjunto autorizado para el destinatario. Microsoft Graph PowerShell debe estar ya disponible y autenticado con sesión **delegada** de Data BI; el script no instala módulos, inicia sesión ni solicita consentimientos. Si el módulo o una concesión requerida no existen, detener esa parte y gestionar el acceso conforme al proceso del cliente. `Get-MgContext` y `Invoke-MgGraphRequest` son comandos de [Microsoft Graph PowerShell](https://learn.microsoft.com/powershell/microsoftgraph/authentication-commands). Verificar derechos efectivos, herencia y eventuales excepciones de lista/elemento y las restricciones comerciales antes de tratar la exportación como autorizada. La aplicación Graph P07 usa otra identidad técnica; verificarla por separado. El script valida la identidad fuente, pero no acredita por sí mismo el derecho de transferencia a la identidad Supabase.

## 2. Extracción privada y lote P07

Tras revisar alcance y autorizar la lectura privada, en la misma sesión delegada:

```powershell
$export = Join-Path $private 'p07-headers-20261101-20261207.json'
& ./labs/f50b/Export-P07Headers.ps1 -ExpectedAccount $graphAccount `
  -ExpectedPrincipalId $graphPrincipal -ExpectedTenantId $tenant `
  -SiteId $site -ListId $list -PrivateOutputPath $export `
  -ApprovalReference $approvalRef -ScopeReviewed
```

El script comprueba cuenta/tenant/`/me`, que la lista se llame `TBR_CLIENTES`, el índice y las continuaciones; usa GET delegados y exporta solo ID, fecha de entrega y ETag. No imprime filas ni tokens y no sobreescribe el archivo. Se detiene ante fecha ambigua, cambio de identidad, continuación extraña, duplicados, error o límite. Usa un filtro UTC amplio y comprueba las fechas conservadoramente; no convertir silenciosamente `fecha_registro_pedido` en fecha de entrega. El resultado marca `coverage_verified:false`: revisar completitud de páginas, fechas, cambios y permisos antes de afirmar que cada fila está autorizada. Graph no ofrece un snapshot transaccional por este recorrido. Un resultado vacío no demuestra ausencia de pedidos.

Ejecutar solo el [preflight SQL de metadatos](../labs/f48b-migration/F48B_PREFLIGHT_READONLY.sql) en Supabase SQL Editor del proyecto correcto. Si confirma que **la tabla nueva de concesiones por objeto no existe**, preparar un archivo privado `existing.json` que contenga `[]` y no confundir esa ausencia con la concesión individual P07 anterior. Si ya existe, detener la instalación y revisar su origen; para una operación posterior autorizada puede obtenerse su inventario privado con `labs/f50b/P07-Existing-Grants-Readonly.sql` y `actor_id` en una sesión psql privada, con `\pset format unaligned`, `\pset tuples_only on` y `\o '<ruta privada>'` antes de `\ir '<ruta SQL>'`; cerrar redirección con `\o`. No poner IDs o datos comerciales en Git o chat.

Después de revisar expresamente que **cada fila exportada** pertenece al alcance autorizado y de validar la paginación:

```powershell
$existing = Join-Path $private 'existing.json'
$inputFile = Join-Path $private 'p07-input.json'
$manifest = Join-Path $private 'p07-manifest.json'
& ./labs/f50b/New-P07ManifestInput.ps1 -ExtractionPath $export `
  -ExistingGrantsPath $existing -PrivateOutputPath $inputFile `
  -EveryRowAuthorized -PaginationReviewed
node ./labs/f45b-p07/manifest-cli.mjs $inputFile $manifest
```

Las dos opciones son declaraciones del responsable, no una comprobación automática de permisos. El transformador conserva revocados y produce creación/renovación y conteos; el MD5 detecta errores accidentales, no es firma ni aprobación. No usar esos comandos si falta cobertura o existe un filtro comercial no aplicado.

## 3. Fuente independiente NET-09

La fuente disponible es `net09_t1_private.route_grants`, con la relación vigente a `routes` y `purchase_orders`; una concesión histórica expirada no autoriza renovarla automáticamente. La selección privada de siete pares del 01/12 fue contrastada anteriormente; no representa todo noviembre. En psql privado, fijar `actor_id` de Juan, redirigir con `\o` a un archivo privado y ejecutar `\ir '<ruta absoluta>/labs/f50b/NET09-Seven-Candidates-Readonly.sql'`. Devuelve los siete candidatos solo si cantidades, revocación, fecha, expiración histórica y huella siguen coincidiendo; en caso contrario `pairs:null` y se detiene. Revisar y aprobar exactamente ese conjunto. Para más fechas se necesita una fuente/regla aprobada de pares adicionales; no reactivar las demás concesiones por estar en la tabla.

## 4. Preparar before-image y bundle del lector

Con ambas selecciones privadas y expiración acordada, crear en el directorio privado un JSON único con `{actor,expiry,approvalReference,orders,routes}`: `orders` es el array `manifest` del lote P07 y `routes` es el array `pairs` revisado de NET-09. No transcribir individualmente los IDs ni ponerlos en línea de comandos. Crear el before-image, sin tocar la base:

```powershell
$beforeInput = Join-Path $private 'before-input.json'
$beforeImage = Join-Path $private 'before-image.json'
node ./labs/f50b/before-image-cli.mjs $beforeInput $beforeImage
```

Revisar/custodiar el before-image. Los SQL de escritura vuelven a comparar estado bajo locks: cambios concurrentes o concesiones revocadas deben abortar. El archivo privado contiene IDs y no debe compartirse fuera del canal aprobado. La caducidad debe ser futura y no mayor de 24 horas.

Preparar la función sin cambiar servicios:

```powershell
$stage = Join-Path $private 'p07-reader-stage-50b'
& ./labs/f50b/New-P07ReaderStage.ps1 -StagePath $stage
& ./labs/f50b/Test-P07ReaderStage.ps1 -StagePath $stage
```

El verificador exige fuente limpia, SHA coincidente, hashes por archivo, ausencia de archivos extra y `verify_jwt=true`. Se consultó administrativamente v13: los seis archivos recuperados en `F2-LIVE-DATA/p07-v13-referencia` coincidieron byte a byte con el código alojado a la fecha de esta revisión. **Restaurar v13 no es una reversión de seguridad automática**: no aplica las nuevas concesiones por pedido. Antes de cualquier despliegue, definir versión de recuperación y cerrar el transporte frontend si fuera necesario.

## 5. Migración, concesiones y despliegue: solo tras aprobación agrupada

La migración candidata creada por CLI está en `labs/f48b-migration/supabase/migrations/20261207215914_f48b_p07_scoped_read.sql`; el archivo y los SQL de lote/reversión no se aplican al preparar el stage. Para un `supabase db push`, construir primero un **workdir privado** con el historial original completo y la migración candidata; faltan dos originales sensibles por custodiar/conciliar privadamente. Nunca usar `migration repair`, `--include-all`, `--include-seed`, `--include-roles` ni reaplicar una versión alojada. Confirmar que el vínculo local corresponde al proyecto indicado y que CLI 2.117.0 está autenticada sin pasar contraseñas en argumentos. En ese workdir:

```powershell
supabase migration list --linked --workdir $migrationWorkdir
supabase db push --linked --skip-vault --dry-run --workdir $migrationWorkdir
```

Continuar únicamente si el dry-run propone **solo** `20261207215914_f48b_p07_scoped_read.sql`, el preflight confirma objetos ausentes y el backup/reversión están revisados. La acción de escritura a autorizar en el paquete es:

```powershell
supabase db push --linked --skip-vault --workdir $migrationWorkdir
```

Ejecutar `labs/f50b/P07-Postflight-Readonly.sql` y confirmar FORCE RLS, denegación a anon y acceso directo a tabla denegado, solo RPC para authenticated, owner revisado, 0 grants iniciales y worker OFF. Las plantillas `P07_LOTE_AUTORIZADO_BORRADOR.sql` y `NET09_RENOVACION_BORRADOR.sql`, y las reversiones `P07_REVERSION_LOTE_BORRADOR.sql` y `NET09_REVERSION_BORRADOR.sql`, se probaron en stack desechable y **terminan en ROLLBACK**. Aún hace falta producir y revisar la versión final que conserve todos los guards, capture el before-image y haga COMMIT tras aprobación; no presentar el borrador como concesión ejecutable ni quitar el guard sin esa revisión. No usar `--include-all` ni reactivar una concesión revocada.

Cuando migración/grants y el paquete de recuperación estén aprobados y el CI del SHA exacto pase, la acción selectiva de despliegue a incluir en la misma autorización es:

```powershell
& ./labs/f50b/Test-P07ReaderStage.ps1 -StagePath $stage
supabase functions deploy p07-verified-order-read --project-ref tvwjtuotawpamkgtiote --workdir $stage
supabase functions list --project-ref tvwjtuotawpamkgtiote
```

No usar `--no-verify-jwt`, `--prune` ni omitir el nombre de función. Comprobar `verify_jwt`, versión y huella; validar con la sesión de Juan una página y detalle autorizado, fecha/ID fuera de alcance, revocación, caducidad y cobertura, sin divulgar registros. Un error o alcance incierto detiene la aceptación. En contingencia, mantener cerrada la activación frontend, aplicar las reversiones certificadas con before-image solo tras su aprobación y decidir recuperación de Edge con pleno conocimiento de que v13 no impone el nuevo scope. No habilitar el worker ni escrituras T2.

## Pendientes reales antes de ejecución

Alcance de transferencia Data BI → identidad individual de evaluación y excepciones por elemento; manifiesto privado autorizado; confirmar la ventana de 24 h en la aprobación agrupada; conciliar/custodiar privadamente las dos migraciones históricas restantes; versiones finales ejecutables de concesión y reversión con captura de before-image; empaquetado y autorización del despliegue; habilitación y aceptación conectada. Para el código `8d43ea6b82f1ae8921bcee7d17343c37d7e1d8fd`, ChatGPT comunicó CI `47972000736` SUCCESS. La preparación no implica que cualquiera de esas acciones haya ocurrido.
