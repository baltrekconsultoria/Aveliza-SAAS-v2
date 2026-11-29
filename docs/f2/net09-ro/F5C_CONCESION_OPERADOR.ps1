# Ejecutar solo después de seleccionar y autorizar identidad, ruta, compra y negativo.
# Solicita UUID y contraseña de forma oculta; nunca los pasa como argumentos de proceso.
$ErrorActionPreference = 'Stop'
$taskPsql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
if (-not (Test-Path -LiteralPath $taskPsql -PathType Leaf)) { throw 'F5C_PSQL_NO_DISPONIBLE' }
if (Test-Path Env:PGPASSWORD) { throw 'F5C_PGPASSWORD_YA_EXISTE' }
function Read-PrivateValue([string]$label) {
  $secret = Read-Host $label -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secret)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
function Read-PrivateUuid([string]$label) {
  $value = Read-PrivateValue $label
  $parsed = [guid]::Empty
  if (-not [guid]::TryParseExact($value,'D',[ref]$parsed)) { throw 'F5C_UUID_INVALIDO' }
  return $parsed.ToString('D')
}
$action = Read-Host 'Escriba CONCEDER o REVOCAR'
if ($action -cnotin @('CONCEDER','REVOCAR')) { throw 'F5C_ACCION_INVALIDA' }
$profile = Read-PrivateUuid 'UUID perfil autorizado (oculto)'
$route = Read-PrivateUuid 'UUID ruta autorizada (oculto)'
if ($action -ceq 'CONCEDER') {
  $order = Read-PrivateUuid 'UUID compra asociada autorizada (oculto)'
  $negative = Read-PrivateUuid 'UUID ruta negativa sin concesion (oculto)'
  if ($negative -ceq $route) { throw 'F5C_NEGATIVO_NO_DIFERENTE' }
}
$taskSecure = Read-Host 'Contraseña de base de datos (oculta, no se guarda)' -AsSecureString
if ($taskSecure.Length -eq 0) { throw 'F5C_CONTRASENA_VACIA' }
$taskBstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($taskSecure)
try {
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($taskBstr)
  $template = if ($action -ceq 'CONCEDER') { 'f5a_concesion_plantilla.sql' } else { 'f5a_revocacion_plantilla.sql' }
  $templatePath = (Join-Path $PSScriptRoot $template).Replace('\','/')
  if ($templatePath.Contains("'")) { throw 'F5C_RUTA_NO_ADMITIDA' }
  $sql = @"
\set ON_ERROR_STOP on
\set profile_id '$profile'
\set route_id '$route'
"@
  if ($action -ceq 'CONCEDER') {
    $sql += @"

\set purchase_order_id '$order'
DO `$gate`$ BEGIN
 IF current_user <> 'postgres' OR NOT EXISTS(SELECT 1 FROM persist07_sales.worker_control WHERE singleton AND NOT enabled) THEN RAISE EXCEPTION 'F5C_GATE'; END IF;
 IF EXISTS(SELECT 1 FROM net09_t1_private.route_grants WHERE profile_id='$profile'::uuid AND route_id='$negative'::uuid AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>statement_timestamp())) THEN RAISE EXCEPTION 'F5C_NEGATIVO_CONCEDIDO'; END IF;
END `$gate`$;
SELECT (clock_timestamp()+interval '2 hours')::text AS expires_at \gset
"@
  }
  $sql += "`n\i '$templatePath'`n"
  $sql | & $taskPsql -X -w -q -v ON_ERROR_STOP=1 'service=net09_f5b' -f -
  $taskExit = $LASTEXITCODE
  Write-Host ('F5C_PLANTILLA_EXIT='+$taskExit)
  if ($taskExit -ne 0) { throw 'F5C_RESULTADO_DETENER_REVISAR_SIN_REINTENTAR' }
  Write-Host ('F5C_'+$action+'_PASS')
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($taskBstr)
  Remove-Variable taskSecure,sql,profile,route,order,negative -ErrorAction SilentlyContinue
}
