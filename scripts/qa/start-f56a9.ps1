param([string]$PgBin='C:\Program Files\PostgreSQL\18\bin')
$ErrorActionPreference='Stop'
$repo=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
Set-Location -LiteralPath $repo
$pg=Join-Path $PgBin 'pg_ctl.exe';$psql=Join-Path $PgBin 'psql.exe';$init=Join-Path $PgBin 'initdb.exe';$createdb=Join-Path $PgBin 'createdb.exe';$ready=Join-Path $PgBin 'pg_isready.exe'
foreach($f in @($pg,$psql,$init,$createdb,$ready)){if(!(Test-Path -LiteralPath $f)){throw "Falta PostgreSQL: $f"}}
if(!(Test-Path -LiteralPath (Join-Path $repo 'node_modules/.bin/vite.cmd'))){throw 'Faltan dependencias locales fijadas; consulte el handoff.'}
& $ready -h 127.0.0.1 -p 58492 | Out-Null
if($LASTEXITCODE -eq 0){throw 'Puerto QA 58492 ocupado; no se modificó ninguna base.'}
$run=Join-Path $repo ('.f56a9-qa-'+[DateTime]::UtcNow.ToString('yyyyMMddTHHmmssfffZ'))
if(Test-Path -LiteralPath $run){throw 'El directorio QA ya existe.'}
New-Item -ItemType Directory -Path $run | Out-Null
$data=Join-Path $run 'pg';$site=Join-Path $run 'site';$log=Join-Path $run 'postgres.log';$started=$false
try {
 & $init -D $data -U f56_local --auth=trust --no-locale | Out-Null;if($LASTEXITCODE -ne 0){throw 'initdb QA falló'}
 & $pg -D $data -l $log -o '-p 58492 -h 127.0.0.1' start;if($LASTEXITCODE -ne 0){throw 'No se inició PostgreSQL QA'};$started=$true
 & $createdb -h 127.0.0.1 -p 58492 -U f56_local f56a7qa;if($LASTEXITCODE -ne 0){throw 'No se creó base QA'}
 $files=@('tests/f56a1/setup.sql','supabase/migrations/20261211170414_f56a1_planning_foundation.sql','tests/f56a1/model.sql','tests/f56a1/writer_setup.sql','supabase/migrations/20261211171851_f56a2_planning_writer.sql','tests/f56a1/guards_setup.sql','supabase/migrations/20261211173127_f56a3_planning_guards.sql','supabase/migrations/20261212143817_f56a4_planning_authorization.sql','supabase/migrations/20261212145543_f56a5_dispatch_weighing_guard.sql','supabase/migrations/20261212193156_f56a6_authorized_planning_boundary.sql','tests/f56a1/mounted_qa_setup.sql','tests/f56a1/mounted_qa_limits.sql','tests/f56a1/mounted_qa_captures.sql')
 foreach($f in $files){& $psql -h 127.0.0.1 -p 58492 -U f56_local -d f56a7qa -X -v ON_ERROR_STOP=1 -q -f $f;if($LASTEXITCODE -ne 0){throw "Falló fixture QA: $f"}}
 & npx vite build --config vite.f2-live22-demo.config.ts --outDir $site --emptyOutDir;if($LASTEXITCODE -ne 0){throw 'Build QA falló'}
 $env:F56_QA_PSQL=$psql
 Write-Host 'DEMO SINTÉTICA: http://127.0.0.1:4186/ — Ctrl+C para terminar. No usar datos reales.'
 & node scripts/qa/f56a7LocalServer.mjs $site
} finally {if($started){& $pg -D $data stop -m fast};Write-Host "Evidencia QA conservada en $run"}
