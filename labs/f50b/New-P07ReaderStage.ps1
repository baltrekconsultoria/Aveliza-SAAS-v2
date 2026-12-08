[CmdletBinding()]
param([Parameter(Mandatory)][string]$StagePath)
$ErrorActionPreference='Stop'
try {
 if(-not [IO.Path]::IsPathFullyQualified($StagePath) -or (Test-Path -LiteralPath $StagePath)){throw 'INVALID_STAGE'}
 $target=[IO.Path]::GetFullPath($StagePath)
 $repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..')).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
 if($target.StartsWith($repo,[StringComparison]::OrdinalIgnoreCase)){throw 'STAGE_INSIDE_REPOSITORY'}
 $parent=[IO.Path]::GetDirectoryName($target)
 if(-not (Test-Path -LiteralPath $parent -PathType Container)){throw 'INVALID_STAGE'}
 $source=Join-Path $PSScriptRoot '../f45b-p07'
 $files=[ordered]@{
  'supabase/functions/p07-verified-order-read/index.ts'='supabase/functions/warehouse-t2-sharepoint-qa-read/index.ts'
  'supabase/functions/p07-verified-order-read/handler.ts'='supabase/functions/warehouse-t2-sharepoint-qa-read/handler.ts'
  'supabase/functions/p07-verified-order-read/scope-provider.ts'='supabase/functions/warehouse-t2-sharepoint-qa-read/scope-provider.ts'
  'supabase/functions/p07-verified-order-read/deno.json'='supabase/functions/warehouse-t2-sharepoint-qa-read/deno.json'
  'supabase/functions/_shared/warehouseT2SharePointSpike.ts'='supabase/functions/_shared/warehouseT2SharePointSpike.ts'
  'src/features/warehouseT2/warehouseT2SalesRecordAdapter.ts'='src/features/warehouseT2/warehouseT2SalesRecordAdapter.ts'
  'src/features/warehouseT2/warehouseT2SalesOrderMapping.ts'='src/features/warehouseT2/warehouseT2SalesOrderMapping.ts'
  'src/features/warehouseT2/warehouseT2SalesOrderSource.ts'='src/features/warehouseT2/warehouseT2SalesOrderSource.ts'
  'src/qaSharePoint/snapshot.ts'='src/qaSharePoint/snapshot.ts'
 }
 foreach($rel in $files.Values){if(-not (Test-Path -LiteralPath (Join-Path $source $rel) -PathType Leaf)){throw 'SOURCE_MISSING'}}
 [IO.Directory]::CreateDirectory($target) | Out-Null
 $hashes=[ordered]@{}
 foreach($rel in $files.Keys){
  $dst=Join-Path $target $rel;[IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dst)) | Out-Null
  Copy-Item -LiteralPath (Join-Path $source $files[$rel]) -Destination $dst
  $hashes[$rel]=(Get-FileHash -LiteralPath $dst -Algorithm SHA256).Hash.ToLowerInvariant()
 }
 $config="project_id = `"f50b-p07-review`"`n[functions.p07-verified-order-read]`nverify_jwt = true`n"
 [IO.File]::WriteAllText((Join-Path $target 'supabase/config.toml'),$config,[Text.UTF8Encoding]::new($false))
 $hashes['supabase/config.toml']=(Get-FileHash -LiteralPath (Join-Path $target 'supabase/config.toml') -Algorithm SHA256).Hash.ToLowerInvariant()
 $commit=(& git -C $repo rev-parse HEAD 2>$null);if($LASTEXITCODE -ne 0){throw 'GIT_REVISION_UNAVAILABLE'}
 $dirty=@(& git -C $repo status --porcelain -- labs/f45b-p07 2>$null);if($LASTEXITCODE -ne 0){throw 'GIT_STATUS_UNAVAILABLE'}
 $manifest=[ordered]@{version=1;source_commit=$commit;source_clean=($dirty.Count -eq 0);function='p07-verified-order-read';verify_jwt=$true;files=$hashes}
 [IO.File]::WriteAllText((Join-Path $target 'f50b-manifest.json'),($manifest | ConvertTo-Json -Depth 5),[Text.UTF8Encoding]::new($false))
 Write-Output "F50B_STAGE_PREPARED files=$($hashes.Count) verify_jwt=true source_clean=$($dirty.Count -eq 0)"
}catch{
 $code=if($_.Exception.Message -cmatch '^[A-Z_]+$'){$_.Exception.Message}else{'STAGE_ERROR'}
 Write-Error "F50B_STAGE_FAILED $code" -ErrorAction Continue
 exit 1
}
