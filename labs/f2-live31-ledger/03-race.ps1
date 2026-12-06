param(
 [Parameter(Mandatory=$true)][ValidatePattern('^f2_ledger_f31_qa([0-9]+)?$')][string]$Database,
 [Parameter(Mandatory=$true)][string]$Admin,
 [Parameter(Mandatory=$true)][string]$Psql,
 [switch]$Reverse,
 [switch]$DifferentDemand
)
$ErrorActionPreference='Stop'
$Psql=(Resolve-Path -LiteralPath $Psql).Path
if ((Split-Path -Leaf $Psql) -ne 'psql.exe') { throw 'Use psql.exe.' }
$dir=$PSScriptRoot
$winnerDay='2030-01-01'; $loserDay='2030-01-02'
if ($Reverse) { $winnerDay='2030-01-02'; $loserDay='2030-01-01' }
$loserDemand='d1'; if ($DifferentDemand) { $loserDemand='d2' }
$run=Join-Path ([System.IO.Path]::GetTempPath()) ('f31-ledger-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run | Out-Null
$connection=@('-X','-h','127.0.0.1','-p','58491','-U',$Admin,'-d',$Database,'-v','ON_ERROR_STOP=1')
function Invoke-Sql([string]$file) { & $Psql @connection -f (Join-Path $dir $file); if ($LASTEXITCODE -ne 0) { throw "failed $file" } }
function Wait-Query([string]$query,[int]$seconds) {
 $deadline=[datetime]::UtcNow.AddSeconds($seconds)
 do { $result=& $Psql @connection -At -c $query; if ($LASTEXITCODE -ne 0) { throw 'status query failed' }; if (($result | Out-String).Trim() -eq '1') { return }; Start-Sleep -Milliseconds 150 } while ([datetime]::UtcNow -lt $deadline)
 throw 'lock observation timed out'
}
function Start-Race([string]$file,[string]$label) {
 $arguments=@('-X','-h','127.0.0.1','-p','58491','-U',$Admin,'-d',$Database,'-v','ON_ERROR_STOP=1','-v',"winner_day=$winnerDay",'-v',"loser_day=$loserDay",'-v',"loser_demand=$loserDemand",'-f',('"'+(Join-Path $dir $file)+'"'))
 Start-Process -FilePath $Psql -ArgumentList $arguments -WorkingDirectory $dir -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $run "$label.out") -RedirectStandardError (Join-Path $run "$label.err")
}
$winner=$null; $loser=$null
try {
 Invoke-Sql '03-seed.sql'
 $winner=Start-Race '03-winner.sql' 'winner'
 Wait-Query "SELECT count(*) FROM pg_stat_activity WHERE application_name='f31_ledger_winner' AND datname=current_database() AND wait_event='PgSleep'" 8
 $loser=Start-Race '03-loser.sql' 'loser'
 Wait-Query "SELECT count(*) FROM pg_stat_activity l JOIN pg_stat_activity w ON w.pid=ANY(pg_blocking_pids(l.pid)) WHERE l.application_name='f31_ledger_loser' AND w.application_name='f31_ledger_winner' AND l.datname=current_database()" 5
 $winner.WaitForExit(); $loser.WaitForExit()
 if ($winner.ExitCode -ne 0 -or $loser.ExitCode -ne 0) { throw "session failed; inspect $run" }
 if (-not (Select-String -LiteralPath (Join-Path $run 'loser.err') -SimpleMatch 'F31_EXPECTED_LIMIT' -Quiet)) { throw 'expected limit error absent' }
 Invoke-Sql '03-verify.sql'
 Write-Output "Evidence: $run"
} finally { foreach ($p in @($winner,$loser)) { if ($null -ne $p -and -not $p.HasExited) { Stop-Process -Id $p.Id } } }
