# Solo PostgreSQL 17 efímero; la imagen y el puerto se limitan a este ensayo.
$ErrorActionPreference='Stop'
$root=(Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../..')).Path
if (-not $env:NET09_EDGE_AUDIT -or -not $env:NET09_EDGE_HANDOFF) { throw 'Faltan directorios privados verificados' }
$docker='C:\Users\jama2\AppData\Local\Programs\DockerDesktop\resources\bin\docker.exe'
$psql='C:\Program Files\PostgreSQL\18\bin\psql.exe'
$base=Join-Path $root 'dist';if (-not (Test-Path -LiteralPath $base)) { New-Item -ItemType Directory -Path $base | Out-Null };$base=(Resolve-Path -LiteralPath $base).Path
$name='net09-f3c3e-'+[guid]::NewGuid().ToString('N');$correction=Join-Path $base ($name+'.sql');$seed=Join-Path $base ($name+'.seed.sql');$empty=Join-Path $base ($name+'.empty')
$listener=[System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback,0);$listener.Start();$port=([System.Net.IPEndPoint]$listener.LocalEndpoint).Port;$listener.Stop()
$candidate=Join-Path $PSScriptRoot 'migracion_revision/20261128011605_net09_ro_integrated_candidate.sql'
if ((Get-FileHash -LiteralPath $candidate -Algorithm SHA256).Hash.ToLowerInvariant() -ne '1b468a923ee7811876cefb8097b13646cc40eb19b27c3c6741ff0d7bdca1382a') { throw 'CANDIDATE_HASH' }
$raw=[System.IO.File]::ReadAllText($candidate);$start=$raw.IndexOf('CREATE OR REPLACE FUNCTION t2.private_subject_eligible(');$end=$raw.IndexOf('END $command$;', $start)
if ($start -lt 0 -or $end -le $start) { throw 'T2_FUNCTIONS_MISSING' }
[System.IO.File]::WriteAllText($correction,'begin;'+[Environment]::NewLine+$raw.Substring($start,$end-$start+14)+[Environment]::NewLine+'commit;',[System.Text.UTF8Encoding]::new($false))
[System.IO.File]::WriteAllText($empty,'')
$started=$false;$normalizedFiles=@()
try {
 $image=(& $docker image inspect postgres:17 --format '{{.Id}}').Trim()
 if ($LASTEXITCODE -ne 0 -or $image -ne 'sha256:97fb53376be3e4fb1a8a61421daa69dcc3bf2fa39bda3259f5245f9a455af1a9') { throw 'PG17_IMAGE_MISMATCH' }
 $container=(& $docker run -d --rm --pull=never --name $name --publish "127.0.0.1:${port}:5432" -e POSTGRES_USER=qa_ephemeral -e POSTGRES_HOST_AUTH_METHOD=trust postgres:17 -c net09.local_test=yes).Trim()
 if ($LASTEXITCODE -ne 0 -or $container -notmatch '^[a-f0-9]{64}$') { throw 'PG17_START_FAILED' };$started=$true
 $ready=$false;for($i=0;$i -lt 90;$i++){ & $docker exec $name pg_isready -h 127.0.0.1 -U qa_ephemeral *> $null;if($LASTEXITCODE -eq 0){$ready=$true;break};Start-Sleep -Milliseconds 500 }
 if(-not $ready){throw 'PG17_NOT_READY'}
 $env:PGPASSFILE=$empty;$env:PGSERVICEFILE=$empty;Remove-Item Env:PGSERVICE,Env:PGOPTIONS,Env:PGPASSWORD -ErrorAction SilentlyContinue
 & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE net09_f3c_disposable'
 if($LASTEXITCODE -ne 0){throw 'PG17_DATABASE_FAILED'}
 $version=& $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_f3c_disposable -v ON_ERROR_STOP=1 -Atq -c 'show server_version'
 if($LASTEXITCODE -ne 0 -or $version -notmatch '^17\.') {throw 'PG17_VERSION_FAILED'};Write-Output "NET09_PRIVATE_POSTGRES_VERSION $version"
 $files=@('scripts/qa/int04Bootstrap.disposable.sql','supabase/migrations/20261120234559_t2_private_permissions_foundation_db02m.sql','supabase/migrations/20261120234927_t2_p06_private_commands_inheritance_revocation_db02n.sql','supabase/migrations/20261124181213_db02n_g1_forward_reconciliation.sql',$correction,'docs/f2/net09-ro/f3c3_t2_fixture.sql')
 foreach($file in $files){
  $path=if([System.IO.Path]::IsPathRooted($file)){$file}else{Join-Path $root $file}
  if(-not [System.IO.Path]::IsPathRooted($file)){
   # La definición PostgreSQL conserva CRLF dentro de los cuerpos: reconstruir
   # los bytes LF del blob Git y comprobar identidad antes de aplicar el fixture.
   $normalized=Join-Path $base ($name+'.'+$normalizedFiles.Count+'.sql');$normalizedFiles+=@($normalized)
   $text=[System.IO.File]::ReadAllText($path).Replace("`r`n","`n");[System.IO.File]::WriteAllText($normalized,$text,[System.Text.UTF8Encoding]::new($false))
   $expected=(& git -c "safe.directory=$($root.Replace('\','/'))" rev-parse "HEAD:$file").Trim();if($LASTEXITCODE -ne 0){throw 'PG17_GIT_BLOB_MISSING'}
   $actual=(& git -c "safe.directory=$($root.Replace('\','/'))" hash-object --no-filters $normalized).Trim();if($LASTEXITCODE -ne 0 -or $actual -ne $expected){throw "PG17_GIT_BLOB_MISMATCH $file"};$path=$normalized
  }
  & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_f3c_disposable -v ON_ERROR_STOP=1 -q -f $path;if($LASTEXITCODE -ne 0){throw "PG17_FIXTURE_FAILED $file"}
 }
 $fixture=[System.IO.File]::ReadAllText((Join-Path $PSScriptRoot 'f3c3_t2_fixture.sql'));$cut=$fixture.IndexOf('do $$ declare a uuid:');if($cut -lt 0){throw 'PG17_SEED_LAYOUT'}
 [System.IO.File]::WriteAllText($seed,$fixture.Substring(0,$cut)+"`ncommit;`n",[System.Text.UTF8Encoding]::new($false))
 & $psql -X --no-password -h 127.0.0.1 -p $port -U qa_ephemeral -d net09_f3c_disposable -v ON_ERROR_STOP=1 -q -f $seed;if($LASTEXITCODE -ne 0){throw 'PG17_SEED_FAILED'}
 $env:NET09_EDGE_LOCAL='yes';$env:NET09_DOCKER_PG17='yes';$env:NET09_EDGE_PORT="$port"
 & node (Join-Path $root 'scripts/qa/net09F3c3eEdge.cjs');if($LASTEXITCODE -ne 0){throw 'PG17_EDGE_FAILED'}
} finally {
 if($started){$actual=(& $docker inspect --format '{{.Name}}' $name).Trim();if($LASTEXITCODE -ne 0 -or $actual -ne '/'+$name){throw 'PG17_CONTAINER_IDENTITY'};& $docker stop $name *> $null;if($LASTEXITCODE -ne 0){throw 'PG17_STOP_FAILED'}}
 foreach($file in @($correction,$seed,$empty)+$normalizedFiles){if(Test-Path -LiteralPath $file){Remove-Item -LiteralPath $file -Force}}
 Remove-Item Env:NET09_DOCKER_PG17 -ErrorAction SilentlyContinue
}
