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
$run = Join-Path ([System.IO.Path]::GetTempPath()) ('f30-race-output-' + [guid]::NewGuid().ToString('N'))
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
  throw 'Race coordination timed out; no passing result was recorded.'
}
function Start-Race([string]$file,[string]$label) {
  $arguments = @('-X','-h','127.0.0.1','-p',"$Port",'-U',$Admin,'-d',$Database,'-v','ON_ERROR_STOP=1','-f',('"' + (Join-Path $dir $file) + '"'))
  Start-Process -FilePath $Psql -ArgumentList $arguments -WorkingDirectory $dir -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $run "$label.out") -RedirectStandardError (Join-Path $run "$label.err")
}
$winner = $null
$loser = $null
try {
  Invoke-SqlFile '03-race-seed.sql'
  $winner = Start-Race '03-race-winner.sql' 'winner'
  Wait-Query "SELECT count(*) FROM pg_stat_activity WHERE application_name='f30_race_winner' AND datname=current_database() AND wait_event='PgSleep'" 8
  $loser = Start-Race '03-race-loser.sql' 'loser'
  Wait-Query "SELECT count(*) FROM pg_stat_activity WHERE application_name='f30_race_loser' AND datname=current_database() AND wait_event_type='Lock'" 5
  $winner.WaitForExit()
  $loser.WaitForExit()
  if ($winner.ExitCode -ne 0 -or $loser.ExitCode -ne 0) { throw 'A race session failed; inspect output files.' }
  if (-not (Select-String -LiteralPath (Join-Path $run 'loser.err') -SimpleMatch 'F30_EXPECTED_40001' -Quiet)) { throw 'Expected SQLSTATE 40001 was not observed.' }
  Invoke-SqlFile '03-race-verify.sql'
  Write-Output "Race output: $run"
} finally {
  foreach ($process in @($winner,$loser)) { if ($null -ne $process -and -not $process.HasExited) { Stop-Process -Id $process.Id } }
}
