# Solo clúster inventado local. Nunca aceptar parámetros de conexión externa.
$ErrorActionPreference='Stop'
$pg='C:\Program Files\PostgreSQL\18\bin'
$root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$base=Join-Path $root 'dist'
if (-not (Test-Path -LiteralPath $base)) { New-Item -ItemType Directory -Path $base | Out-Null }
$base=(Resolve-Path -LiteralPath $base).Path
$name='net09f3c3-'+[Guid]::NewGuid().ToString('N')
$cluster=Join-Path $base $name
$log=Join-Path $base ($name+'.log')
$listener=[System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,0)
$listener.Start();$port=([System.Net.IPEndPoint]$listener.LocalEndpoint).Port;$listener.Stop()
$started=$false
try {
 & (Join-Path $pg 'initdb.exe') -D $cluster --username=qa_ephemeral --auth=trust --encoding=UTF8 --locale=C --no-instructions
 if ($LASTEXITCODE -ne 0) { throw 'initdb falló' }
 & (Join-Path $pg 'pg_ctl.exe') -D $cluster -l $log -o "-h 127.0.0.1 -p $port -c max_connections=5 -c net09.local_test=yes" -w -t 15 start
 if ($LASTEXITCODE -ne 0) { throw 'No inició el clúster' };$started=$true
 Remove-Item Env:PGSERVICE,Env:PGOPTIONS -ErrorAction SilentlyContinue
 $psql=Join-Path $pg 'psql.exe'
 & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE net09_ro_disposable'
 if ($LASTEXITCODE -ne 0) { throw 'No se creó la base' }
 foreach ($file in @('fixture_local.sql','fixture_f3a.sql')) {
  & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_ro_disposable -v ON_ERROR_STOP=1 -q -f (Join-Path $PSScriptRoot $file)
  if ($LASTEXITCODE -ne 0) { throw "Falló $file" }
 }
 & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_ro_disposable -v ON_ERROR_STOP=1 -q -c 'CREATE SCHEMA supabase_migrations; CREATE TABLE supabase_migrations.schema_migrations(version text, name text);'
 if ($LASTEXITCODE -ne 0) { throw 'Falló historial sintético' }
 foreach ($file in @('inventario_solo_lectura.sql','preflight_hashes_solo_lectura.sql')) {
  & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_ro_disposable -v ON_ERROR_STOP=1 -q -o (Join-Path $base ($name+'.inventory')) -f (Join-Path $PSScriptRoot $file)
  if ($LASTEXITCODE -ne 0) { throw "Falló inventario $file" }
 }
 & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_ro_disposable -v ON_ERROR_STOP=1 -q -c 'SET ROLE postgres' -f (Join-Path $PSScriptRoot 'backend_candidate.sql')
 if ($LASTEXITCODE -ne 0) { throw 'Falló candidata fixture' }
 & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_ro_disposable -v ON_ERROR_STOP=1 -q -o (Join-Path $base ($name+'.inventory')) -f (Join-Path $PSScriptRoot 'postflight_solo_lectura.sql')
 if ($LASTEXITCODE -ne 0) { throw 'Falló postflight' }
 Write-Output 'F3C3_INVENTORY_SCRIPTS_EXECUTED_FIXTURE_PG18'
 & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_ro_disposable -v ON_ERROR_STOP=1 -q -c "UPDATE public.profiles SET role='net09_viewer' WHERE id='00000000-0000-4000-8000-000000000001'"
 if ($LASTEXITCODE -ne 0) { throw 'Falló asociación sintética' }
 & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_ro_disposable -v ON_ERROR_STOP=1 -q -f (Join-Path $PSScriptRoot 'f3c3_file_assets_fixture.sql')
 if ($LASTEXITCODE -ne 0) { throw 'Falló ensayo focalizado' }
} finally {
 if ($started) { & (Join-Path $pg 'pg_ctl.exe') -D $cluster -m fast -w -t 15 stop; if ($LASTEXITCODE -ne 0) { throw 'Servidor temporal no detenido' } }
 if (Test-Path -LiteralPath $cluster) { $resolved=(Resolve-Path -LiteralPath $cluster).Path; if (-not $resolved.Equals((Join-Path $base $name),[StringComparison]::OrdinalIgnoreCase)) { throw 'Ruta temporal inesperada' }; Remove-Item -LiteralPath $resolved -Recurse -Force }
 if (Test-Path -LiteralPath $log) { Remove-Item -LiteralPath $log -Force }
 $inventory=Join-Path $base ($name+'.inventory'); if (Test-Path -LiteralPath $inventory) { Remove-Item -LiteralPath $inventory -Force }
}
