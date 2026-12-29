# Solo PostgreSQL local previamente instalado. Crea y destruye un clúster inventado.
# No usar con un servidor existente ni aportar credenciales reales.
$ErrorActionPreference='Stop'
$pgBin='C:\Program Files\PostgreSQL\18\bin'
$root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../../..')).Path
$dist=Join-Path $root 'dist'
if (-not (Test-Path -LiteralPath $dist)) { New-Item -ItemType Directory -Path $dist | Out-Null }
$base=(Resolve-Path -LiteralPath $dist).Path
$name='intf037a1-' + [Guid]::NewGuid().ToString('N')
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
 & (Join-Path $pgBin 'pg_ctl.exe') -D $cluster -l $log -o "-h 127.0.0.1 -p $port -c max_connections=5 -c intf037a1.disposable=yes" -w -t 15 start
 if ($LASTEXITCODE -ne 0) { throw 'No inició el clúster' };$started=$true
 $env:PGPASSFILE=$pass;$env:PGSERVICEFILE=$pass
 Remove-Item Env:PGSERVICE -ErrorAction SilentlyContinue
 Remove-Item Env:PGOPTIONS -ErrorAction SilentlyContinue
 $psql=Join-Path $pgBin 'psql.exe'
 & $psql --no-psqlrc --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE intf037a1_ephemeral'
 if ($LASTEXITCODE -ne 0) { throw 'No se creó la base temporal' }
 & $psql --no-psqlrc --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d intf037a1_ephemeral -v ON_ERROR_STOP=1 -q -f (Join-Path $PSScriptRoot 'prototipo.sql') -f (Join-Path $PSScriptRoot 'pruebas.sql')
 if ($LASTEXITCODE -ne 0) { throw 'Pruebas SQL fallaron' }
} finally {
 if ($started) { & (Join-Path $pgBin 'pg_ctl.exe') -D $cluster -m fast -w -t 15 stop; if ($LASTEXITCODE -ne 0) { throw 'Servidor temporal no detenido: conservar archivos y revisar' } }
 if (Test-Path -LiteralPath $cluster) { $resolved=(Resolve-Path -LiteralPath $cluster).Path; if (-not $resolved.Equals((Join-Path $base $name),[StringComparison]::OrdinalIgnoreCase)) { throw 'Ruta temporal inesperada' }; Remove-Item -LiteralPath $resolved -Recurse -Force }
 foreach($file in @($log,$pass)){if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file -Force}}
}
