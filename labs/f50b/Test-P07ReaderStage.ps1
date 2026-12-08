[CmdletBinding()]
param([Parameter(Mandatory)][string]$StagePath)
$ErrorActionPreference='Stop'
try {
 if(-not [IO.Path]::IsPathFullyQualified($StagePath) -or -not (Test-Path -LiteralPath $StagePath -PathType Container)){throw 'INVALID_STAGE'}
 $root=[IO.Path]::GetFullPath($StagePath)
 $manifest=Get-Content -LiteralPath (Join-Path $root 'f50b-manifest.json') -Raw | ConvertFrom-Json -AsHashtable
 $mapping=[ordered]@{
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
 $expected=@($mapping.Keys)+@('supabase/config.toml')
 if($manifest.version -ne 1 -or $manifest.source_clean -ne $true -or $manifest.verify_jwt -ne $true -or $manifest.function -ne 'p07-verified-order-read' -or $manifest.source_commit -notmatch '^[a-f0-9]{40}$' -or $manifest.files.Count -ne $expected.Count){throw 'STAGE_MANIFEST_INVALID'}
 foreach($rel in $expected){
  if(-not $manifest.files.ContainsKey($rel)){throw 'STAGE_MANIFEST_INVALID'}
  $path=Join-Path $root $rel
  if(-not (Test-Path -LiteralPath $path -PathType Leaf) -or (Get-Item -LiteralPath $path -Force).Attributes -band [IO.FileAttributes]::ReparsePoint -or (Get-FileHash -LiteralPath $path -Algorithm SHA256).Hash -ine $manifest.files[$rel]){throw 'STAGE_HASH_MISMATCH'}
 }
 $repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
 $commit=(& git -C $repo rev-parse HEAD 2>$null);if($LASTEXITCODE -ne 0 -or $commit -ne $manifest.source_commit){throw 'SOURCE_REVISION_MISMATCH'}
 $dirty=@(& git -C $repo status --porcelain -- labs/f45b-p07 2>$null);if($LASTEXITCODE -ne 0 -or $dirty.Count -ne 0){throw 'SOURCE_DIRTY'}
 foreach($rel in $mapping.Keys){
  $source=Join-Path (Join-Path $repo 'labs/f45b-p07') $mapping[$rel]
  if(-not (Test-Path -LiteralPath $source -PathType Leaf) -or (Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ine $manifest.files[$rel]){throw 'SOURCE_HASH_MISMATCH'}
 }
 $all=@(Get-ChildItem -LiteralPath $root -Force -Recurse)
 if(@($all | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }).Count){throw 'STAGE_LINK_FORBIDDEN'}
 foreach($file in @($all | Where-Object { -not $_.PSIsContainer })){
  $rel=[IO.Path]::GetRelativePath($root,$file.FullName).Replace('\','/')
  if($rel -ne 'f50b-manifest.json' -and $rel -notin $expected){throw 'STAGE_EXTRA_FILE'}
 }
 $config=[IO.File]::ReadAllText((Join-Path $root 'supabase/config.toml')).Replace("`r`n","`n")
 if($config -ne "project_id = `"f50b-p07-review`"`n[functions.p07-verified-order-read]`nverify_jwt = true`n"){throw 'STAGE_CONFIG_INVALID'}
 Write-Output "F50B_STAGE_VERIFIED sha=$($manifest.source_commit) verify_jwt=true"
}catch{
 $code=if($_.Exception.Message -cmatch '^[A-Z_]+$'){$_.Exception.Message}else{'STAGE_ERROR'}
 Write-Error "F50B_STAGE_INVALID $code" -ErrorAction Continue
 exit 1
}
