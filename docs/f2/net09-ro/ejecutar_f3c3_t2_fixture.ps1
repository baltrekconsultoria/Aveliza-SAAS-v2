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
$correction=Join-Path $base ($name+'.sql')
$raw=[System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'migracion_revision/20261128011605_net09_ro_integrated_candidate.sql'))
$start=$raw.IndexOf('CREATE OR REPLACE FUNCTION t2.private_subject_eligible(')
$end=$raw.IndexOf('END $command$;', $start)
if ($start -lt 0 -or $end -le $start) { throw 'Cuerpos T2 no encontrados' }
[System.IO.File]::WriteAllText($correction, 'begin;' + [Environment]::NewLine + $raw.Substring($start,$end-$start+14) + [Environment]::NewLine + 'commit;', [System.Text.UTF8Encoding]::new($false))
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
 # PG18 no reproduce hashes pg_get_functiondef de G1/PG17. Reproducir solo su
 # sustitución de preview, verificando una coincidencia; las otras dos funciones
 # se reemplazan con los cuerpos exactos extraídos de la candidata integrada.
 $preview=Join-Path $base ($name+'.preview.sql')
 $previewSql=@'
do $$ declare old text:='IF p_mode NOT IN (''LOAD_ONLY'',''SUBTREE'')'; new text:='IF p_mode IS NULL OR p_mode NOT IN (''LOAD_ONLY'',''SUBTREE'')'; src text; begin
 src:=pg_get_functiondef('t2.private_revoke_preview(uuid,uuid,text)'::regprocedure);
 if (length(src)-length(replace(src,old,'')))/length(old)<>1 then raise exception 'PREVIEW_FRAGMENT_DRIFT';end if;
 execute replace(src,old,new);
end $$;
'@
 [System.IO.File]::WriteAllText($preview,$previewSql,[System.Text.UTF8Encoding]::new($false))
 $files=@('scripts/qa/int04Bootstrap.disposable.sql','supabase/migrations/20261120234559_t2_private_permissions_foundation_db02m.sql','supabase/migrations/20261120234927_t2_p06_private_commands_inheritance_revocation_db02n.sql',$preview,$correction,'docs/f2/net09-ro/f3c3_t2_fixture.sql')
 foreach($file in $files) {
  & $psql --no-psqlrc --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_f3c_disposable -v ON_ERROR_STOP=1 -q -f $(if ([System.IO.Path]::IsPathRooted($file)) {$file} else {Join-Path $root $file})
  if ($LASTEXITCODE -ne 0) { throw "Falló $file" }
 }
 # El mismo fixture, sin el bloque de aserciones con ROLLBACK, deja solo
 # identidades, asociaciones y recibo sintéticos para ejecutar el handler real.
 $seed=Join-Path $base ($name+'.seed.sql')
 $fixture=[System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'f3c3_t2_fixture.sql'))
 $cut=$fixture.IndexOf('do $$ declare a uuid:')
 if ($cut -lt 0) { throw 'Fixture T2 inesperado' }
 [System.IO.File]::WriteAllText($seed,$fixture.Substring(0,$cut)+"`ncommit;`n",[System.Text.UTF8Encoding]::new($false))
 & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_f3c_disposable -v ON_ERROR_STOP=1 -q -f $seed
 if ($LASTEXITCODE -ne 0) { throw 'Falló semilla Edge' }
 $env:NET09_EDGE_LOCAL='yes';$env:NET09_EDGE_PORT="$port"
 if (-not $env:NET09_EDGE_AUDIT) { throw 'Definir NET09_EDGE_AUDIT con el directorio privado de cortes descargados' }
 & node (Join-Path $root 'scripts/qa/net09F3c3eEdge.cjs')
 if ($LASTEXITCODE -ne 0) { throw 'Falló handler Edge' }
} finally {
 if ($started) { & (Join-Path $pgBin 'pg_ctl.exe') -D $cluster -m fast -w -t 15 stop; if ($LASTEXITCODE -ne 0) { throw 'Servidor temporal no detenido' } }
 if (Test-Path -LiteralPath $cluster) { $resolved=(Resolve-Path -LiteralPath $cluster).Path; if (-not $resolved.Equals((Join-Path $base $name),[StringComparison]::OrdinalIgnoreCase)) { throw 'Ruta temporal inesperada' }; Remove-Item -LiteralPath $resolved -Recurse -Force }
 foreach($file in @($log,$pass,$correction,$preview,$seed)){if($file -and (Test-Path -LiteralPath $file)){Remove-Item -LiteralPath $file -Force}}
}
