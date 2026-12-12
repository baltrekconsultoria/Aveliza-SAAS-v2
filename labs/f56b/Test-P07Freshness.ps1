[CmdletBinding()]
param(
 [Parameter(Mandatory)][string]$ExpectedAccount,
 [Parameter(Mandatory)][guid]$ExpectedPrincipalId,
 [Parameter(Mandatory)][guid]$ExpectedTenantId,
 [Parameter(Mandatory)][string]$SiteId,
 [Parameter(Mandatory)][guid]$ListId,
 [Parameter(Mandatory)][string]$OriginalPath,
 [Parameter(Mandatory)][string]$SelectionPath,
 [Parameter(Mandatory)][string]$ManifestPath,
 [Parameter(Mandatory)][string]$ReceiptPath
)
$ErrorActionPreference='Stop'
$tempPath=$null
try {
 foreach($p in @($OriginalPath,$SelectionPath,$ManifestPath,$ReceiptPath)){if(-not [IO.Path]::IsPathFullyQualified($p)){throw 'INVALID_PATH'}}
 $receipt=[IO.Path]::GetFullPath($ReceiptPath)
 $repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..')).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
 if($receipt.StartsWith($repo,[StringComparison]::OrdinalIgnoreCase) -or (Test-Path -LiteralPath $receipt) -or -not (Test-Path -LiteralPath ([IO.Path]::GetDirectoryName($receipt)) -PathType Container)){throw 'INVALID_RECEIPT'}
 if($SiteId -notmatch '^[A-Za-z0-9.,_-]{1,250}$'){throw 'INVALID_SITE'}
 if(-not (Get-Command ConvertFrom-Json).Parameters.ContainsKey('DateKind')){throw 'POWERSHELL_VERSION_UNSUPPORTED'}
 function Assert-Identity {
  $ctx=Get-MgContext
  if($null -eq $ctx -or "$($ctx.AuthType)" -ne 'Delegated' -or "$($ctx.TenantId)" -ne "$ExpectedTenantId" -or "$($ctx.Account)" -ine $ExpectedAccount){throw 'IDENTITY_CHANGED'}
 }
 Assert-Identity
 $me=Invoke-MgGraphRequest -Method GET -Uri 'https://graph.microsoft.com/v1.0/me?$select=id' -OutputType PSObject
 if("$($me.id)" -ine "$ExpectedPrincipalId"){throw 'IDENTITY_MISMATCH'}
 $sitePart=[Uri]::EscapeDataString($SiteId)
 $listInfo=Invoke-MgGraphRequest -Method GET -Uri ("https://graph.microsoft.com/v1.0/sites/$sitePart/lists/$ListId"+'?$select=id,displayName') -OutputType PSObject
 if("$($listInfo.id)" -ine "$ListId" -or "$($listInfo.displayName)" -cne 'TBR_CLIENTES'){throw 'LIST_MISMATCH'}
 $sel=Get-Content -LiteralPath $SelectionPath -Raw|ConvertFrom-Json -DateKind String
 $m=Get-Content -LiteralPath $ManifestPath -Raw|ConvertFrom-Json -DateKind String
 if($sel.coverage_verified -ne $false -or $sel.selection.coverage -ne 'unverified' -or $m.coverage.sourceCoverage -ne 'unverified' -or "$($sel.selection.source_sha256)" -cnotmatch '^[a-f0-9]{64}$' -or $sel.selection.source_sha256 -cne $m.coverage.sourceSha256 -or @($m.coverage.selectedDays).Count -ne 1 -or $m.coverage.selectedDays[0] -cne '2026-12-01' -or $m.withheld_revoked -ne 0){throw 'SCOPE_MISMATCH'}
 $originalHash=(Get-FileHash -LiteralPath $OriginalPath -Algorithm SHA256).Hash.ToLowerInvariant()
 if($originalHash -cne $sel.selection.source_sha256){throw 'SOURCE_CHANGED'}
 $original=Get-Content -LiteralPath $OriginalPath -Raw|ConvertFrom-Json -DateKind String
 if($original.source -ne 'TBR_CLIENTES' -or $original.coverage_verified -ne $false -or $original.fetch_complete -ne $true){throw 'SOURCE_CHANGED'}
 $sourceRows=@($original.rows|Where-Object {$_.day -ceq '2026-12-01'})
 $rows=@($sel.rows);$entries=@($m.manifest)
 if($rows.Count -ne 270 -or $entries.Count -ne 270 -or $m.eligible -ne 270){throw 'SCOPE_MISMATCH'}
 $expected=[Collections.Generic.Dictionary[string,string]]::new([StringComparer]::Ordinal)
 foreach($r in $rows){
  if($r.id -isnot [string] -or $r.id -cnotmatch '^[1-9][0-9]{0,9}$' -or $r.day -cne '2026-12-01' -or $r.etag -isnot [string] -or [string]::IsNullOrWhiteSpace($r.etag) -or -not $expected.TryAdd($r.id,$r.etag)){throw 'SCOPE_MISMATCH'}
 }
 if($sourceRows.Count -ne $rows.Count){throw 'SOURCE_CHANGED'}
 $sourceSeen=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
 foreach($r in $sourceRows){
  if($r.id -isnot [string] -or -not $sourceSeen.Add($r.id) -or -not $expected.ContainsKey($r.id) -or [string]$r.etag -cne $expected[$r.id]){throw 'SOURCE_CHANGED'}
 }
 $ids=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
 foreach($r in $entries){
  if($r.header_id -isnot [string] -or -not $expected.ContainsKey($r.header_id) -or -not $ids.Add($r.header_id) -or $r.delivery_date -cne '2026-12-01' -or $r.action -cne 'create'){throw 'SCOPE_MISMATCH'}
 }
 $manifestHash=(Get-FileHash -LiteralPath $ManifestPath -Algorithm SHA256).Hash.ToLowerInvariant()
 $selectionHash=(Get-FileHash -LiteralPath $SelectionPath -Algorithm SHA256).Hash.ToLowerInvariant()
 $values=@($entries);$checked=0;$started=[DateTimeOffset]::UtcNow.ToString('o')
 $escaped=[Uri]::EscapeDataString($SiteId)
 for($offset=0;$offset -lt $values.Count;$offset+=20){
  Assert-Identity
  $limit=[Math]::Min(20,$values.Count-$offset)
  $requests=@(for($i=0;$i -lt $limit;$i++){
   $id=$values[$offset+$i].header_id
   @{id=[string]($i+1);method='GET';url="/sites/$escaped/lists/$ListId/items/$id"+'?$select=id,eTag'}
  })
  $body=@{requests=$requests}|ConvertTo-Json -Depth 8 -Compress
  $raw=Invoke-MgGraphRequest -Method POST -Uri 'https://graph.microsoft.com/v1.0/$batch' -Body $body -ContentType 'application/json' -OutputType Json
  if($raw -isnot [string]){throw 'GRAPH_BATCH_INVALID'}
  $response=ConvertFrom-Json -InputObject $raw -DateKind String
  if(@($response.responses).Count -ne $limit){throw 'GRAPH_BATCH_INCOMPLETE'}
  $received=[Collections.Generic.HashSet[int]]::new()
  foreach($x in $response.responses){
   $idx=0
   if(-not [int]::TryParse([string]$x.id,[ref]$idx) -or $idx -lt 1 -or $idx -gt $limit -or -not $received.Add($idx) -or $x.status -ne 200){throw 'GRAPH_BATCH_INCOMPLETE'}
   $originalId=$values[$offset+$idx-1].header_id
   if([string]$x.body.id -cne $originalId -or [string]$x.body.eTag -cne $expected[$originalId]){throw 'ITEM_CHANGED'}
   $checked++
  }
 }
 Assert-Identity
 $me=Invoke-MgGraphRequest -Method GET -Uri 'https://graph.microsoft.com/v1.0/me?$select=id' -OutputType PSObject
 if("$($me.id)" -ine "$ExpectedPrincipalId"){throw 'IDENTITY_CHANGED'}
 if((Get-FileHash -LiteralPath $ManifestPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $manifestHash -or (Get-FileHash -LiteralPath $SelectionPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $selectionHash -or (Get-FileHash -LiteralPath $OriginalPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $originalHash){throw 'LOCAL_INPUT_CHANGED'}
 $result=[ordered]@{version=1;day='2026-12-01';count=$checked;unchanged=$checked;coverage='unverified';manifest_sha256=$manifestHash;selection_sha256=$selectionHash;started_at=$started;completed_at=[DateTimeOffset]::UtcNow.ToString('o')}
 $tempPath=Join-Path ([IO.Path]::GetDirectoryName($receipt)) ('.f56b-'+[guid]::NewGuid().ToString('N')+'.tmp')
 $stream=[IO.File]::Open($tempPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
 try{$bytes=[Text.UTF8Encoding]::new($false).GetBytes(($result|ConvertTo-Json -Compress));$stream.Write($bytes,0,$bytes.Length);$stream.Flush($true)}finally{$stream.Dispose()}
 [IO.File]::Move($tempPath,$receipt);$tempPath=$null
 Write-Output "F56B_P07_REVALIDATED count=$checked unchanged=$checked coverage=unverified"
}catch{
 if($tempPath -and (Test-Path -LiteralPath $tempPath)){Remove-Item -LiteralPath $tempPath -Force -ErrorAction SilentlyContinue}
 $code=if($_.Exception.Message -cmatch '^[A-Z_]+$'){$_.Exception.Message}else{'GRAPH_OR_IO_ERROR'}
 Write-Error "F56B_P07_REVALIDATION_FAILED $code" -ErrorAction Continue
 exit 1
}