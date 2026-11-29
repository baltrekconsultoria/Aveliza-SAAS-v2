# Solo construye e inspecciona dist/t1-local; no despliega ni configura Netlify.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$vite = Join-Path $root 'node_modules/vite/bin/vite.js'
if (-not (Test-Path -LiteralPath $vite -PathType Leaf)) { throw 'F5C_DEPENDENCIAS_AUSENTES_EJECUTAR_NPM_CI' }
$secure = Read-Host 'Clave publicable Supabase del proyecto (entrada oculta)' -AsSecureString
$ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
$names = @('VITE_AUTH_MODE','VITE_QA_MODE','VITE_ENABLE_T1_PURCHASE_READ','VITE_ENABLE_NET09_MINIMAL_READ','VITE_ENABLE_T2_PRODUCTIVE_RPC','VITE_ENABLE_WAREHOUSE_T2_PREVIEW','VITE_SUPABASE_URL','VITE_SUPABASE_PUBLISHABLE_KEY')
$previous = @{}
foreach ($name in $names) { $previous[$name] = [Environment]::GetEnvironmentVariable($name,'Process') }
Push-Location $root
try {
  $key = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  if ($key -cnotmatch '^sb_publishable_[A-Za-z0-9_-]+$') { throw 'F5C_CLAVE_PUBLICABLE_INVALIDA' }
  $env:VITE_AUTH_MODE='supabase'; $env:VITE_QA_MODE='false'
  $env:VITE_ENABLE_T1_PURCHASE_READ='true'; $env:VITE_ENABLE_NET09_MINIMAL_READ='true'
  $env:VITE_ENABLE_T2_PRODUCTIVE_RPC='false'; $env:VITE_ENABLE_WAREHOUSE_T2_PREVIEW='false'
  $env:VITE_SUPABASE_URL='https://tvwjtuotawpamkgtiote.supabase.co'; $env:VITE_SUPABASE_PUBLISHABLE_KEY=$key
  & node $vite build --config vite.t1-local.config.ts
  if ($LASTEXITCODE -ne 0) { throw 'F5C_BUILD_FAILED' }
  & node scripts/ops/net09F5cScan.mjs
  if ($LASTEXITCODE -ne 0) { throw 'F5C_SCAN_FAILED_NO_DEPLOY' }
  Write-Host 'F5C_BUILD_LOCAL_PASS_NO_DEPLOY'
} finally {
  foreach ($name in $names) { [Environment]::SetEnvironmentVariable($name,$previous[$name],'Process') }
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr)
  Remove-Variable secure,key -ErrorAction SilentlyContinue
  Pop-Location
}
