# Prepara solo archivos locales y muestra el comando; NO despliega ni vincula el worktree.
# Ejecutar después del build PASS y de cerrar los controles de hosting con Data/TI.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$artifact = Join-Path $root 'dist/t1-local'
if (-not (Test-Path -LiteralPath (Join-Path $artifact 't1-read-local.html') -PathType Leaf)) { throw 'F5C_BUILD_AUSENTE' }
Push-Location $root
try { & node scripts/ops/net09F5cScan.mjs; if ($LASTEXITCODE -ne 0) { throw 'F5C_SCAN_FALLIDO' } }
finally { Pop-Location }
$source = Join-Path $PSScriptRoot 'netlify.conectado.propuesta.toml'
$config = [IO.File]::ReadAllText($source)
if (([regex]::Matches($config,'(?m)^\[build\]\s*$')).Count -ne 1 -or $config -match '(?m)^\[functions\]') { throw 'F5C_CONFIG_INESPERADA' }
$config = [regex]::Replace($config,'(?m)^\[build\]\s*$',"[build]`n  edge_functions = `"netlify/edge-functions`"",1)
$config += "`n[functions]`n  directory = `"netlify/functions`"`n"
$context = Join-Path $env:TEMP ('net09-f5c-context-'+[guid]::NewGuid().ToString('N'))
$functions = Join-Path $context 'netlify/functions'
$edges = Join-Path $context 'netlify/edge-functions'
New-Item -ItemType Directory -Path $functions,$edges -Force | Out-Null
[IO.File]::WriteAllText((Join-Path $context 'netlify.toml'),$config,[Text.UTF8Encoding]::new($false))
if (@(Get-ChildItem -LiteralPath $functions -Force).Count -ne 0 -or @(Get-ChildItem -LiteralPath $edges -Force).Count -ne 0) { throw 'F5C_DIRECTORIOS_NO_VACIOS' }
Write-Host 'F5C_CONTEXTO_LOCAL_PREPARADO_NO_DEPLOY'
Write-Host ('Contexto local: '+$context)
Write-Host 'Ejecutar solo tras acreditar modalidad, aislamiento, proteccion y estabilidad del deploy publicado:'
Write-Host ('Set-Location -LiteralPath '''+$context+'''')
Write-Host ('npx netlify deploy --site f75f1430-911a-4376-9ed2-bfda2fdf50f2 --dir '''+$artifact+''' --functions '''+$functions+''' --no-build --context deploy-preview')
Write-Host 'El contexto deploy-preview no garantiza que el draft sea privado. Verificar funciones, Edge y proteccion despues.'
