param(
 [Parameter(Mandatory=$true)][ValidateRange(1024,65535)][int]$Port,
 [Parameter(Mandatory=$true)][ValidatePattern('^f2_program_f30_qa([0-9]+)?$')][string]$Database,
 [Parameter(Mandatory=$true)][string]$Admin,
 [Parameter(Mandatory=$true)][string]$Psql
)
$ErrorActionPreference='Stop'
if ($Port -eq 58474) { throw 'Data cluster port is forbidden' }
$Psql=(Resolve-Path -LiteralPath $Psql).Path
if ((Split-Path -Leaf $Psql) -ne 'psql.exe') { throw 'Expected psql.exe' }
$dir=$PSScriptRoot
$run=Join-Path ([IO.Path]::GetTempPath()) ('f31-races-'+[guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $run | Out-Null
$conn=@('-X','-h','127.0.0.1','-p',"$Port",'-U',$Admin,'-d',$Database,'-v','ON_ERROR_STOP=1')
function Wait-Query([string]$q,[int]$seconds) {
 $end=[datetime]::UtcNow.AddSeconds($seconds)
 do { $v=& $Psql @conn -At -c $q; if ($LASTEXITCODE -ne 0) {throw 'status query failed'}; if (($v | Out-String).Trim() -eq '1') {return}; Start-Sleep -Milliseconds 100 } while ([datetime]::UtcNow -lt $end)
 throw 'lock observation timed out; do not count as pass'
}
function Start-Sql([string]$file,[string]$day,[string]$label) {
 $args=@('-X','-h','127.0.0.1','-p',"$Port",'-U',$Admin,'-d',$Database,'-v','ON_ERROR_STOP=1','-v',"day=$day",'-f',('"'+(Join-Path $dir $file)+'"'))
 Start-Process -FilePath $Psql -ArgumentList $args -WorkingDirectory $dir -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $run "$label.out") -RedirectStandardError (Join-Path $run "$label.err")
}
$cases=@(
 @{day='2031-01-01';name='revoke_second';first='01-writer-first.sql';firstApp='f31_first_writer';second='02-revoker-second.sql';secondApp='f31_second_revoker'},
 @{day='2031-01-02';name='source_first';first='03-source-first.sql';firstApp='f31_first_source';second='05-writer-second.sql';secondApp='f31_second_writer'},
 @{day='2031-01-03';name='source_second';first='01-writer-first.sql';firstApp='f31_first_writer';second='06-source-second.sql';secondApp='f31_second_source'},
 @{day='2031-01-04';name='capacity_first';first='04-capacity-first.sql';firstApp='f31_first_capacity';second='05-writer-second.sql';secondApp='f31_second_writer'},
 @{day='2031-01-05';name='capacity_second';first='01-writer-first.sql';firstApp='f31_first_writer';second='07-capacity-second.sql';secondApp='f31_second_capacity'}
)
foreach ($c in $cases) {
 $first=$null; $second=$null
 try {
  $first=Start-Sql $c.first $c.day ($c.name+'-first')
  Wait-Query "SELECT count(*) FROM pg_stat_activity a WHERE a.application_name='$($c.firstApp)' AND a.datname=current_database() AND a.wait_event='PgSleep' AND EXISTS (SELECT 1 FROM pg_locks l WHERE l.pid=a.pid AND l.relation='f30_lab.days'::regclass AND l.granted AND l.mode='RowShareLock')" 8
  $second=Start-Sql $c.second $c.day ($c.name+'-second')
  Wait-Query "SELECT count(*) FROM pg_stat_activity s JOIN pg_stat_activity f ON f.application_name='$($c.firstApp)' AND f.pid=ANY(pg_blocking_pids(s.pid)) WHERE s.application_name='$($c.secondApp)' AND s.datname=current_database() AND s.wait_event_type='Lock'" 6
  $first.WaitForExit(); $second.WaitForExit()
  if ($first.ExitCode -ne 0 -or $second.ExitCode -ne 0) {throw "session failed: $($c.name)"}
  if ($c.name -in @('source_first','capacity_first') -and -not (Select-String -LiteralPath (Join-Path $run ($c.name+'-second.err')) -SimpleMatch 'F31_EXPECTED_22023' -Quiet)) {throw "expected 22023 missing: $($c.name)"}
  & $Psql @conn -v "day=$($c.day)" -v "case=$($c.name)" -f (Join-Path $dir '08-verify.sql')
  if ($LASTEXITCODE -ne 0) {throw "verification failed: $($c.name)"}
  Write-Output "OBSERVED $($c.name)"
 } finally { foreach ($p in @($first,$second)) {if ($null -ne $p -and -not $p.HasExited) {Stop-Process -Id $p.Id}} }
}
Write-Output "Logs: $run"
