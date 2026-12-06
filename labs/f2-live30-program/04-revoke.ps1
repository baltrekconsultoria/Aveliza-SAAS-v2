param(
  [Parameter(Mandatory=$true)][ValidateRange(1024,65535)][int]$Port,
  [Parameter(Mandatory=$true)][ValidatePattern('^f2_program_f30_qa([0-9]+)?$')][string]$Database,
  [Parameter(Mandatory=$true)][string]$Admin,
  [Parameter(Mandatory=$true)][string]$Psql
)
$ErrorActionPreference = 'Stop'
if ($Port -eq 58474) { throw 'The Data cluster port is forbidden.' }
$Psql = (Resolve-Path -LiteralPath $Psql).Path
if ((Split-Path -Leaf $Psql) -ne 'psql.exe') { throw 'Pass the path of psql.exe.' }
$dir = $PSScriptRoot
$run = Join-Path ([System.IO.Path]::GetTempPath()) ('f30-revoke-output-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run | Out-Null
$connection = @('-X','-h','127.0.0.1','-p',"$Port",'-U',$Admin,'-d',$Database,'-v','ON_ERROR_STOP=1')
function Invoke-SqlFile([string]$file) {
  & $Psql @connection -f (Join-Path $dir $file)
  if ($LASTEXITCODE -ne 0) { throw "psql failed: $file" }
}
function Get-Scalar([string]$query) {
  $result = & $Psql @connection -At -c $query
  if ($LASTEXITCODE -ne 0) { throw 'psql status query failed.' }
  return ($result | Out-String).Trim()
}
function Wait-Query([string]$query,[int]$seconds) {
  $deadline = [datetime]::UtcNow.AddSeconds($seconds)
  do {
    if ((Get-Scalar $query) -eq '1') { return }
    Start-Sleep -Milliseconds 150
  } while ([datetime]::UtcNow -lt $deadline)
  throw 'Revocation race coordination timed out; no passing result was recorded.'
}
function Start-Race([string]$file,[string]$label) {
  $arguments = @('-X','-h','127.0.0.1','-p',"$Port",'-U',$Admin,'-d',$Database,'-v','ON_ERROR_STOP=1','-f',('"' + (Join-Path $dir $file) + '"'))
  Start-Process -FilePath $Psql -ArgumentList $arguments -WorkingDirectory $dir -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $run "$label.out") -RedirectStandardError (Join-Path $run "$label.err")
}
$revoker = $null
$writer = $null
try {
  Invoke-SqlFile '04-revoke-seed.sql'
  $revoker = Start-Race '04-revoke-admin.sql' 'revoker'
  # The function has finished and is sleeping while its transaction retains the days lock.
  Wait-Query "SELECT count(*) FROM pg_stat_activity a WHERE a.application_name='f30_revoke_admin' AND a.datname=current_database() AND a.wait_event='PgSleep' AND EXISTS (SELECT 1 FROM pg_locks l WHERE l.pid=a.pid AND l.relation='f30_lab.days'::regclass AND l.granted AND l.mode='RowShareLock')" 8
  $writer = Start-Race '04-revoke-writer.sql' 'writer'
  # Confirm the writer is actually blocked by this revoker, not merely by some lock.
  Wait-Query "SELECT count(*) FROM pg_stat_activity w JOIN pg_stat_activity r ON r.application_name='f30_revoke_admin' AND r.pid=ANY(pg_blocking_pids(w.pid)) WHERE w.application_name='f30_revoke_writer' AND w.datname=current_database() AND w.wait_event_type='Lock'" 5
  $revoker.WaitForExit()
  $writer.WaitForExit()
  if ($revoker.ExitCode -ne 0 -or $writer.ExitCode -ne 0) { throw 'A race session failed; inspect output files.' }
  if (-not (Select-String -LiteralPath (Join-Path $run 'writer.err') -SimpleMatch 'F30_EXPECTED_42501' -Quiet)) { throw 'Expected SQLSTATE 42501 was not observed.' }
  Invoke-SqlFile '04-revoke-verify.sql'
  Write-Output "Revocation race output: $run"
} finally {
  foreach ($process in @($revoker,$writer)) { if ($null -ne $process -and -not $process.HasExited) { Stop-Process -Id $process.Id } }
}
