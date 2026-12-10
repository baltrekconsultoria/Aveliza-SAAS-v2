# F2-LIVE.53B - ejecucion por fuente, 10/12/2026

Alexis autorizo extraccion con Data BI y transferencia temporal a la identidad individual de Juan en Supabase, solo lectura/pruebas, 01/11-07/12/2026, 24 horas desde habilitacion. Roberto confirmo noviembre y regla de Bambues. No solicitar nuevamente esas decisiones. Registrar la referencia de esa autorizacion y verificar las excepciones efectivas por elemento y el conjunto antes de la transferencia.

Preflight de metadatos 10/12: tvwjtuotawpamkgtiote ACTIVE_HEALTHY; una cuenta Juan activa net09_viewer; P07 v13 y stock v2 ACTIVAS con JWT; worker P07 OFF; helper P07 y RPC NET09 v1 presentes; concesion individual base P07 no revocada (sin acreditar por si misma alcance por objeto ni vencimiento); schema/RPC P07 nuevo y RPC NET09 supply ausentes; versiones 20261207215914 y 20261210151736 ausentes. Lector NET09 NOLOGIN/NOBYPASSRLS; route_grants FORCE RLS; SELECT destination_id ausente. Juan: 0 concesiones vigentes, 21 expiradas, 1 revocada. No reactivar en bloque.

## Juan: sesion y extraccion P07

En SharePoint comprobar permisos efectivos y excepciones por elemento en TBR_CLIENTES y TBR_CLIENTES_DETALLE. Data BI y Juan son identidades distintas. En PowerShell 7, desde rama de revision, con Microsoft.Graph.Authentication ya disponible e iniciada la sesion Data BI delegada:

```powershell
$private = '<directorio absoluto existente fuera de Git>'
$graphAccount = '<cuenta Data BI>'
$graphPrincipal = '<GUID Microsoft de Data BI>'
$tenant = '<GUID tenant>'
$site = '<site-id Graph>'
$list = '<GUID lista TBR_CLIENTES>'
$approvalRef = '<referencia privada aprobacion Alexis 10/12>'
Get-Acl -LiteralPath $private | Format-List
Get-MgContext | Select-Object Account,TenantId,AuthType,Scopes
```

Confirmar ACL, identidad, tenant, AuthType Delegated y alcances efectivos. Conservar detalles en canal privado. Si falta modulo o derechos, detener y usar el proceso del cliente; no sustituir identidad. Tras revisar excepciones y autorizar conjunto:

```powershell
$export = Join-Path $private 'p07-headers-20261101-20261207.json'
& ./labs/f50b/Export-P07Headers.ps1 -ExpectedAccount $graphAccount `
  -ExpectedPrincipalId $graphPrincipal -ExpectedTenantId $tenant `
  -SiteId $site -ListId $list -PrivateOutputPath $export `
  -ApprovalReference $approvalRef -ScopeReviewed
```

El extractor escribe ID, jornada y ETag sin mostrar registros; coverage_verified=false exige revision privada de paginas y autorizacion de cada fila; no acredita snapshot atomico. La tabla p07_verified_scope aun no existe segun preflight; si esto sigue confirmado, crear fuera de Git el fichero existing.json con [] y permisos ACL restringidos. Despues de revisar conjunto y paginacion:

```powershell
$existing = Join-Path $private 'existing.json'
$inputFile = Join-Path $private 'p07-input.json'
$manifest = Join-Path $private 'p07-manifest.json'
& ./labs/f50b/New-P07ManifestInput.ps1 -ExtractionPath $export -ExistingGrantsPath $existing -PrivateOutputPath $inputFile -EveryRowAuthorized -PaginationReviewed
node ./labs/f45b-p07/manifest-cli.mjs $inputFile $manifest
```

No publicar archivos ni IDs; informar solo conteos, cobertura y errores saneados. El lote SQL admite maximo 5000 filas; no dividir ni ampliar sin revisar atomicidad y autorizacion. El manifiesto no autoriza reactivar revocados. La ventana se fija al activar, no al extraer.

## Migraciones y dry-run privados

Versiones originales sensibles 20261201154515 y 20261204190915 siguen en historia alojada, una sentencia cada una; no se han copiado a custodia privada. Con sesion psql administrativa individual del proyecto verificado, redactar salida al archivo privado nuevo con psql \o, ejecutar SELECT statements[1] para una version por archivo y cerrar \o. Comandos y medidas en F2_LIVE_51B_CONTINUIDAD.md. No imprimir originales ni modificar historia. Comparar privadamente los originales y trabajar en workdir privado con historial completo; no usar migration repair ni include-all. Mientras falten originales o el dry-run no coincida, no aplicar DDL.

P07 y F52B son independientes. El dry-run en workdir de P07 debe proponer solo 20261207215914 si esta ausente; si se aprueban ambas migraciones, exactamente 20261207215914 y 20261210151736 en orden. Cambios inesperados detienen. Preparar antes la contingencia: before-image privado exclusivo con fsync y lectura; F51B grant y reverse validan locks, expiracion y revocacion. Despliegue P07 solo funcion p07-verified-order-read JWT, sin prune ni worker; ver F2_LIVE_50B_PROCEDIMIENTO.md y autorizacion concreta de la intervencion. F52B agrega SELECT destination_id para lector y RPC t1_ro_route_supply_v1; parada selectiva independiente en labs/f52b/net09-route-supply-disable.sql.

NET09: los siete pares historicos 01/12 son candidatos revisables por separado, no noviembre completo; F50B NET09-Seven-Candidates-Readonly.sql se ejecuta solo a archivo privado y no reactiva. Revisar exactamente los pares autorizados y sus destinos; excluir Ica/Trapiche del cruce y abastecimiento Bambues, sin prohibir lectura de ventas. Destino null u otro no acreditado queda desconocido. No ejecutar concesion ni publicacion hasta manifest, before-image, vigencia y verificaciones concretos.

Compras v2 permanece congelada por certificacion de seguridad; stock v2 es global sin seleccion de jornada acreditada. No inferir disponibilidad fisica ni repetir lectura global.
## Evidencia comunicada por Juan en la continuacion

PowerShell 7.6.11, Microsoft.Graph.Authentication instalado, Data BI con sesion Delegated y Sites.Read.All/User.Read, ContextScope Process. Directorio privado C:/Users/jama2/AppData/Local/AVELIZA_PRIVATE con ACL protegidas: usuario de Windows y SYSTEM FullControl segun revision de Juan. Ambas listas con permisos exclusivos, Data BI Control total, configuracion avanzada Leer todos y Crear y editar todos; no aparecen advertencias visibles de excepciones por elemento. No se modificaron permisos. La evidencia no es auditoria exhaustiva de ACL individuales. Extraccion autorizada en terminal de Juan, no realizada por Codex; requiere revision de conjunto y paginacion antes del manifiesto. La tabla p07_verified_scope.order_grants fue confirmada ausente en metadatos antes de orientar existing.json=[].
## Correccion de fecha Graph

Juan informo ejecucion autorizada sin archivo parcial: 23 paginas vacias con continuacion, pagina 24 con 100 valores FechaEntrega DateTime_Utc, error INVALID_DATE por deserializacion y conversion regional. El extractor pide JSON y usa ConvertFrom-Json -DateKind String (PowerShell 7.5 o superior), conserva controles de identidad, continuacion, duplicados, limite y UTC/Lima, y registra column_date_format cuando Graph lo declara. El atributo Graph dateOnly/dateTime describe presentacion y no autoriza por si solo a tratar una fecha ambigua como jornada. Fecha timestamp cuya fecha UTC y de Lima difieren sigue rechazandose AMBIGUOUS_DATE; no se genera archivo parcial. Coverage sigue sin verificarse automaticamente. Las pruebas son sinteticas; el resultado conectado queda pendiente.

Juan encontro psql 18 en C:/Program Files/PostgreSQL/18/bin/psql.exe y servicio net09_f5b, cuyos privilegios administrativos no estan acreditados. No asumir que permite extraer originales privados ni activar migraciones.