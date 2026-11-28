# F5B: DRY-RUN, NO EJECUTAR hasta completar preflight, exposición y condiciones de ventana.
# PGPASSWORD existe solo en este proceso PowerShell y en la CLI hija, y se elimina al salir.
# Si la CLI no lo admite o pide autenticación adicional inesperada, detener; no usar --password,
# no insertar la contraseña en la URL y no copiar el error completo al chat.
$ErrorActionPreference = 'Stop'
$taskRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$taskCut = Join-Path $taskRoot 'dist/net09-f5a-install-cut'
$taskCA = Join-Path $env:APPDATA 'postgresql/net09_f5b_root.crt'
if (Test-Path Env:PGPASSWORD) { throw 'F5B_PGPASSWORD_YA_EXISTE' }
if (-not (Test-Path -LiteralPath $taskCA -PathType Leaf)) { throw 'F5B_CA_NO_DISPONIBLE' }
Push-Location $taskRoot
$taskBstr = [IntPtr]::Zero
try {
  $taskVerification = @(node scripts/qa/net09F5aInstallCut.mjs verify)
  if ($LASTEXITCODE -ne 0 -or $taskVerification.Count -ne 1 -or $taskVerification[0].Trim() -cne 'NET09_F5A_CUT_VERIFIED_PASS count=90') { throw 'F5B_CORTE_INVALIDO' }
  Write-Host 'NET09_F5A_CUT_VERIFIED_PASS count=90'
  $taskSecure = Read-Host 'Contraseña de base de datos (entrada oculta, no se guarda)' -AsSecureString
  if ($taskSecure.Length -eq 0) { throw 'F5B_CONTRASENA_VACIA' }
  $taskBstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($taskSecure)
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($taskBstr)
  $taskCAEncoded = [Uri]::EscapeDataString($taskCA.Replace('\','/'))
  $taskUrl = 'postgresql://postgres.tvwjtuotawpamkgtiote@aws-1-us-west-2.pooler.supabase.com:5432/postgres?sslmode=verify-full&sslrootcert='+$taskCAEncoded
  # Solo lista la migración pendiente; no validar SQL ni aplicar. No pasar --debug ni --password.
  & supabase db push --dry-run --skip-vault --db-url $taskUrl --workdir $taskCut
  $taskExit = $LASTEXITCODE
  Write-Host ('F5B_DRY_RUN_EXIT='+$taskExit)
  if ($taskExit -ne 0) { throw 'F5B_DRY_RUN_FAILED' }
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  if ($taskBstr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($taskBstr) }
  Remove-Variable taskSecure -ErrorAction SilentlyContinue
  Pop-Location
}
