$ErrorActionPreference='Stop'
$root=Join-Path ([IO.Path]::GetTempPath()) ('f56b-test-'+[guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($root)|Out-Null
$principal='00000000-0000-4000-8000-000000000001';$tenant='00000000-0000-4000-8000-000000000002';$list='00000000-0000-4000-8000-000000000003'
$global:F56Mode='ok';$global:F56Contexts=0;$global:F56Batches=0
function Get-MgContext {
 $global:F56Contexts++
 [pscustomobject]@{AuthType='Delegated';TenantId=$tenant;Account=$(if($global:F56Mode -eq 'identity' -and $global:F56Contexts -gt 2){'other@example.invalid'}else{'qa@example.invalid'})}
}
function Invoke-MgGraphRequest {
 param($Method,$Uri,$OutputType,$Body,$ContentType)
 if($Uri -like '*/me?*'){return [pscustomobject]@{id=$principal}}
 if($Uri -like '*?*displayName*'){return [pscustomobject]@{id=$list;displayName='TBR_CLIENTES'}}
 if($Uri -like '*/$batch'){
  if($Method -ne 'POST' -or $OutputType -ne 'Json'){throw 'UNEXPECTED_REQUEST'}
  $global:F56Batches++;$requests=(ConvertFrom-Json -InputObject $Body -DateKind String).requests
  $responses=@(foreach($request in $requests){
   if($request.url -notmatch '/items/([0-9]+)[?]'){throw 'UNEXPECTED_REQUEST'}
   $id=$Matches[1];$etag=if($global:F56Mode -eq 'changed' -and $global:F56Batches -eq 1){'changed'}else{'synthetic'}
   [pscustomobject]@{id=$request.id;status=$(if($global:F56Mode -eq 'http' -and $global:F56Batches -eq 1){403}else{200});body=[pscustomobject]@{id=$id;eTag=$etag}}
  })
  if($global:F56Mode -eq 'duplicate' -and $global:F56Batches -eq 1){$responses[1].id=$responses[0].id}
  return ([pscustomobject]@{responses=$responses}|ConvertTo-Json -Depth 8 -Compress)
 }
 throw 'UNEXPECTED_URI'
}
try{
 $rows=@(1..270|ForEach-Object{[pscustomobject]@{id="$_";day='2026-12-01';etag='synthetic'}})
 $entries=@($rows|ForEach-Object{[pscustomobject]@{header_id=$_.id;delivery_date=$_.day;action='create'}})
 $originalPath=Join-Path $root 'original.json'
 $original=[ordered]@{source='TBR_CLIENTES';fetch_complete=$true;coverage_verified=$false;rows=$rows}
 [IO.File]::WriteAllText($originalPath,($original|ConvertTo-Json -Depth 10 -Compress))
 $sourceHash=(Get-FileHash -LiteralPath $originalPath -Algorithm SHA256).Hash.ToLowerInvariant()
 $sel=[ordered]@{coverage_verified=$false;selection=@{coverage='unverified';source_sha256=$sourceHash};rows=$rows}
 $manifest=[ordered]@{eligible=270;withheld_revoked=0;coverage=@{sourceCoverage='unverified';sourceSha256=$sourceHash;selectedDays=@('2026-12-01')};manifest=$entries}
 $s=Join-Path $root 'selection.json';$m=Join-Path $root 'manifest.json'
 [IO.File]::WriteAllText($s,($sel|ConvertTo-Json -Depth 10 -Compress))
 [IO.File]::WriteAllText($m,($manifest|ConvertTo-Json -Depth 10 -Compress))
 $target=Join-Path $PSScriptRoot 'Test-P07Freshness.ps1'
 $args=@{ExpectedAccount='qa@example.invalid';ExpectedPrincipalId=$principal;ExpectedTenantId=$tenant;SiteId='example.sharepoint.com,site,web';ListId=$list;OriginalPath=$originalPath;SelectionPath=$s;ManifestPath=$m}
 $receipt=Join-Path $root 'receipt.json'
 & $target @args -ReceiptPath $receipt | Out-Null
 $out=Get-Content -LiteralPath $receipt -Raw|ConvertFrom-Json -DateKind String
 if($out.count -ne 270 -or $out.unchanged -ne 270 -or $out.coverage -ne 'unverified' -or $global:F56Batches -ne 14){throw 'SUCCESS_FAILED'}
 foreach($mode in @('changed','http','duplicate','identity','overwrite','scope')){
  $global:F56Mode=$mode;$global:F56Contexts=0;$global:F56Batches=0
  $dest=if($mode -eq 'overwrite'){$receipt}else{Join-Path $root ($mode+'.json')}
  if($mode -eq 'scope'){$manifest.manifest[0].delivery_date='2026-12-02';[IO.File]::WriteAllText($m,($manifest|ConvertTo-Json -Depth 10 -Compress))}
  $message=(& $target @args -ReceiptPath $dest -ErrorAction Continue 2>&1|Out-String)
  if($message -notmatch 'F56B_P07_REVALIDATION_FAILED'){throw "DENIAL_FAILED_$mode"}
  if($mode -ne 'overwrite' -and (Test-Path -LiteralPath $dest)){throw "PARTIAL_RECEIPT_$mode"}
 }
 Write-Output 'F56B_P07_FRESHNESS_SYNTHETIC_PASS'
 $global:LASTEXITCODE=0
}finally{
 $resolved=[IO.Path]::GetFullPath($root);$temp=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
 if(-not $resolved.StartsWith($temp,[StringComparison]::OrdinalIgnoreCase)){throw 'INVALID_CLEANUP_PATH'}
 Remove-Item -LiteralPath $resolved -Recurse -Force
}