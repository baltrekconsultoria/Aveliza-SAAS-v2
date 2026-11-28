# Solo PostgreSQL local desechable. Reproduce dos migraciones versionadas de Data.
$ErrorActionPreference='Stop'
$pgBin='C:\Program Files\PostgreSQL\18\bin'
$root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
$dist=Join-Path $root 'dist'
if (-not (Test-Path -LiteralPath $dist)) { New-Item -ItemType Directory -Path $dist | Out-Null }
$base=(Resolve-Path -LiteralPath $dist).Path
$name='net09f3c-' + [Guid]::NewGuid().ToString('N')
$cluster=Join-Path $base $name
$log=Join-Path $base ($name+'.log')
$pass=Join-Path $base ($name+'.empty')
if ((Test-Path -LiteralPath $cluster) -or (Test-Path -LiteralPath $log) -or (Test-Path -LiteralPath $pass)) { throw 'Destino temporal ocupado' }
$listener=[System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,0)
$listener.Start();$port=([System.Net.IPEndPoint]$listener.LocalEndpoint).Port;$listener.Stop()
$started=$false
try {
 [System.IO.File]::WriteAllText($pass,'')
 & (Join-Path $pgBin 'initdb.exe') -D $cluster --username=qa_ephemeral --auth=trust --encoding=UTF8 --locale=C --no-instructions
 if ($LASTEXITCODE -ne 0) { throw 'initdb falló' }
 & (Join-Path $pgBin 'pg_ctl.exe') -D $cluster -l $log -o "-h 127.0.0.1 -p $port -c max_connections=5 -c net09.local_test=yes" -w -t 15 start
 if ($LASTEXITCODE -ne 0) { throw 'No inició el clúster' };$started=$true
 $env:PGPASSFILE=$pass;$env:PGSERVICEFILE=$pass
 Remove-Item Env:PGSERVICE -ErrorAction SilentlyContinue
 Remove-Item Env:PGOPTIONS -ErrorAction SilentlyContinue
 $psql=Join-Path $pgBin 'psql.exe'
 & $psql --no-psqlrc --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE net09_f3c_disposable'
 if ($LASTEXITCODE -ne 0) { throw 'No se creó la base temporal' }
 $files=@('scripts/qa/int04Bootstrap.disposable.sql','supabase/migrations/20261120234559_t2_private_permissions_foundation_db02m.sql','supabase/migrations/20261120234927_t2_p06_private_commands_inheritance_revocation_db02n.sql','supabase/migrations/20261124181213_db02n_g1_forward_reconciliation.sql','docs/f2/net09-ro/f3c_t2_exposicion.sql','docs/f2/net09-ro/f3c_t2_correccion_local.sql','docs/f2/net09-ro/f3c_t2_regresion.sql')
 foreach($file in $files) {
  & $psql --no-psqlrc --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_f3c_disposable -v ON_ERROR_STOP=1 -q -f (Join-Path $root $file)
  if ($LASTEXITCODE -ne 0) { throw "Falló $file" }
 }
} finally {
 if ($started) { & (Join-Path $pgBin 'pg_ctl.exe') -D $cluster -m fast -w -t 15 stop; if ($LASTEXITCODE -ne 0) { throw 'Servidor temporal no detenido' } }
 if (Test-Path -LiteralPath $cluster) { $resolved=(Resolve-Path -LiteralPath $cluster).Path; if (-not $resolved.Equals((Join-Path $base $name),[StringComparison]::OrdinalIgnoreCase)) { throw 'Ruta temporal inesperada' }; Remove-Item -LiteralPath $resolved -Recurse -Force }
 foreach($file in @($log,$pass)){if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file -Force}}
}
