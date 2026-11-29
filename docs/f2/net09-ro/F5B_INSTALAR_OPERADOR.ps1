# Intervención productiva: solo el operador, con ventana exclusiva y D2 vigentes.
# Una vez iniciado el push, cualquier error o interrupción tiene resultado incierto.
$ErrorActionPreference = 'Stop'
$taskRoot = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$taskCut = Join-Path $taskRoot 'dist/net09-f5a-install-cut'
$taskCA = Join-Path $env:APPDATA 'postgresql/net09_f5b_root.crt'
$taskPsql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
$taskCandidate = '20261128194132_net09_ro_f3d_candidate.sql'
$taskTemp = Join-Path $taskCut 'supabase/.temp'
if (Test-Path Env:PGPASSWORD) { throw 'F5B_PGPASSWORD_YA_EXISTE' }
if (-not (Test-Path -LiteralPath $taskCA -PathType Leaf) -or -not (Test-Path -LiteralPath $taskPsql -PathType Leaf)) { throw 'F5B_CA_O_PSQL_NO_DISPONIBLE' }

function Clear-ReviewedCliMetadata {
  if (-not (Test-Path -LiteralPath $taskTemp)) { return }
  $folder = Get-Item -LiteralPath $taskTemp -Force
  if (-not $folder.PSIsContainer -or ($folder.Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'F5B_TEMP_REQUIERE_REVISION' }
  $items = @(Get-ChildItem -LiteralPath $folder.FullName -Force)
  if ($items.Count -gt 1) { throw 'F5B_TEMP_REQUIERE_REVISION' }
  if ($items.Count -eq 1) {
    if ($items[0].Name -cne 'cli-latest' -or $items[0].PSIsContainer -or ($items[0].Attributes -band [IO.FileAttributes]::ReparsePoint)) { throw 'F5B_TEMP_REQUIERE_REVISION' }
    Remove-Item -LiteralPath $items[0].FullName
  }
  Remove-Item -LiteralPath $folder.FullName
}
function Assert-ExactCut {
  Clear-ReviewedCliMetadata
  $result = @(node scripts/qa/net09F5aInstallCut.mjs verify)
  if ($LASTEXITCODE -ne 0 -or $result.Count -ne 1 -or $result[0].Trim() -cne 'NET09_F5A_CUT_VERIFIED_PASS count=90') { throw 'F5B_CORTE_INVALIDO' }
  Write-Host 'NET09_F5A_CUT_VERIFIED_PASS count=90'
}
function Assert-DatabaseGate {
  $gateResult = @(& $taskPsql -X -w -q -t -A -v ON_ERROR_STOP=1 --dbname=$taskUrl -f (Join-Path $PSScriptRoot 'preflight_f3d_gate_solo_lectura.sql'))
  if ($LASTEXITCODE -ne 0 -or $gateResult.Count -ne 1 -or $gateResult[0].Trim() -cne 'NET09_PREFLIGHT_GATE_PASS') { throw 'F5B_PREFLIGHT_FAILED_NO_APLICAR' }
  Write-Host 'NET09_PREFLIGHT_GATE_PASS'
  $leaseResult = @(& $taskPsql -X -w -t -A -v ON_ERROR_STOP=1 --dbname=$taskUrl -c "SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM persist07_sales.worker_recovery WHERE expires_at > statement_timestamp()) THEN 'F5B_NO_LEASES_PASS' ELSE 'F5B_LEASES_ACTIVOS' END")
  if ($LASTEXITCODE -ne 0 -or $leaseResult.Count -ne 1 -or $leaseResult[0].Trim() -cne 'F5B_NO_LEASES_PASS') { throw 'F5B_LEASES_O_CONSULTA_FALLIDA' }
  Write-Host 'F5B_NO_LEASES_PASS'
}

Push-Location $taskRoot
$taskBstr = [IntPtr]::Zero
try {
  $cliVersion = @(& supabase --version 2>$null)
  if ($LASTEXITCODE -ne 0 -or $cliVersion.Count -ne 1 -or $cliVersion[0].Trim() -cne '2.117.0') { throw 'F5B_CLI_VERSION_INESPERADA' }
  Assert-ExactCut
  if ((Read-Host 'Confirma ventana exclusiva, worker cerrado y drenado; escribe VENTANA') -cne 'VENTANA') { throw 'F5B_VENTANA_NO_CONFIRMADA' }
  $taskSecure = Read-Host 'Contraseña de base de datos (entrada oculta, no se guarda)' -AsSecureString
  if ($taskSecure.Length -eq 0) { throw 'F5B_CONTRASENA_VACIA' }
  $taskBstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($taskSecure)
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($taskBstr)
  $taskCAEncoded = [Uri]::EscapeDataString($taskCA.Replace('\','/'))
  $taskUrl = 'postgresql://postgres.tvwjtuotawpamkgtiote@aws-1-us-west-2.pooler.supabase.com:5432/postgres?sslmode=verify-full&sslrootcert='+$taskCAEncoded

  # La misma URL, proyecto, CA y contraseña se usan en psql y el migrador.
  Assert-DatabaseGate

  # Captura ambas salidas de la CLI sin interpretar un código 0 como prueba de lista única.
  $savedPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try { $dryOutput = @(& supabase db push --dry-run --skip-vault --db-url $taskUrl --workdir $taskCut 2>&1); $dryExit = $LASTEXITCODE }
  finally { $ErrorActionPreference = $savedPreference }
  $dryLines = @($dryOutput | ForEach-Object { $_.ToString().Trim() })
  $migrationLines = @([regex]::Matches(($dryLines -join "`n"), '\d{14}_[^\s]*\.sql') | ForEach-Object { $_.Value })
  if ($dryExit -ne 0 -or $dryLines -cnotcontains 'Would push these migrations:' -or $migrationLines.Count -ne 1 -or $migrationLines[0] -cne $taskCandidate) { throw 'F5B_DRY_RUN_NO_CONCLUYENTE_NO_APLICAR' }
  Write-Host ('F5B_DRY_RUN_UNICA='+$migrationLines[0])
  Assert-ExactCut
  Assert-DatabaseGate
  Write-Host 'F5B_INICIO_APLICACION: no reintentar ante fallo o interrupción.'
  & supabase db push --skip-vault --db-url $taskUrl --workdir $taskCut
  $pushExit = $LASTEXITCODE
  Write-Host ('F5B_APLICACION_EXIT='+$pushExit)
  if ($pushExit -ne 0) { throw 'F5B_RESULTADO_INCIERTO_DETENER_NO_REINTENTAR' }
  Write-Host 'F5B_APLICACION_CLI_OK_POSTFLIGHT_OBLIGATORIO'
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  if ($taskBstr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($taskBstr) }
  Remove-Variable taskSecure -ErrorAction SilentlyContinue
  Pop-Location
}
