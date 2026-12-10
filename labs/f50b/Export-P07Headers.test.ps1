$ErrorActionPreference='Stop'
$qaRoot=Join-Path ([IO.Path]::GetTempPath()) ('f50b-test-'+[guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($qaRoot) | Out-Null
$principal='00000000-0000-4000-8000-000000000001';$tenant='00000000-0000-4000-8000-000000000002';$list='00000000-0000-4000-8000-000000000003'
$global:F50BTestMode='good';$global:F50BTestReads=0;$global:F50BTestContexts=0
function Get-MgContext { $global:F50BTestContexts++;[pscustomobject]@{AuthType=$(if($global:F50BTestMode -eq 'app'){'AppOnly'}else{'Delegated'});TenantId=$tenant;Account=$(if($global:F50BTestMode -eq 'identity' -and $global:F50BTestContexts -gt 1){'other@example.invalid'}else{'qa@example.invalid'})} }
function Invoke-MgGraphRequest {
 param($Method,$Uri,$OutputType)
 if($Method -ne 'GET'){throw 'Unexpected method'}
 if($Uri -like '*/me?*'){return [pscustomobject]@{id=$principal}}
 if($Uri -like '*?*displayName*'){return [pscustomobject]@{id=$list;displayName='TBR_CLIENTES'}}
 if($Uri -like '*/columns?*'){
  if($global:F50BTestMode -eq 'columns' -and $Uri -notlike '*skiptoken*'){return [pscustomobject]@{value=@([pscustomobject]@{name='Other';indexed=$true});'@odata.nextLink'=($Uri+'&$skiptoken=2')}}
  $format=if($global:F50BTestMode -eq 'dateonly'){'dateOnly'}else{'dateTime'}; return [pscustomobject]@{value=@([pscustomobject]@{name='FechaEntrega';indexed=$true;dateTime=[pscustomobject]@{format=$format}})}
 }
 if($Uri -like '*/items?*'){
  if($OutputType -ne 'Json'){throw 'JSON_OUTPUT_REQUIRED'}
  $global:F50BTestReads++
  if($global:F50BTestMode -eq 'empty23' -and $global:F50BTestReads -le 23){
   return ([pscustomobject]@{value=@();'@odata.nextLink'=($Uri+'&$skiptoken='+$global:F50BTestReads)} | ConvertTo-Json -Depth 8 -Compress)
  }
  $value=switch($global:F50BTestMode){
   'ambiguous' {'2026-12-02T00:00:00Z'}
   'ambiguous_offset' {'2026-12-02T01:00:00+00:00'}
   'invalid_date' {'2026-12-02T05:00:00'}
   'bad_date' {'2026-02-30'}
   'dateonly' {'2026-12-02'}
   'typed_utc' {[DateTime]::SpecifyKind([DateTime]::ParseExact('2026-12-02T05:00:00','yyyy-MM-ddTHH:mm:ss',[Globalization.CultureInfo]::InvariantCulture),[DateTimeKind]::Utc)}
   'offset' {'2026-12-02T07:00:00.1234567+02:00'}
   'start' {'2026-11-01T05:00:00Z'}
   'end' {'2026-12-07T23:59:59.9999999Z'}
   'outside' {'2026-12-08T05:00:00Z'}
   default {'2026-12-02T05:00:00Z'}
  }
  $id=if($global:F50BTestMode -eq 'multipage' -and $global:F50BTestReads -gt 1){'102'}else{'101'}
  $link=if($global:F50BTestMode -eq 'badlink'){'https://attacker.invalid/items'}elseif($global:F50BTestMode -in @('multipage','dupe') -and $global:F50BTestReads -eq 1){$Uri+'&$skiptoken=2'}else{$null}
  $items=if($global:F50BTestMode -eq 'empty23'){@(1..100 | ForEach-Object {[pscustomobject]@{id="$_";fields=[pscustomobject]@{FechaEntrega=$value};eTag='synthetic'}})}else{@([pscustomobject]@{id=$id;fields=[pscustomobject]@{FechaEntrega=$value};eTag='synthetic'})}
  return ([pscustomobject]@{value=$items;'@odata.nextLink'=$link} | ConvertTo-Json -Depth 8 -Compress)
 }
 throw 'Unexpected URI'
}
try {
 $oldCulture=[System.Globalization.CultureInfo]::CurrentCulture; [System.Globalization.CultureInfo]::CurrentCulture=[System.Globalization.CultureInfo]::GetCultureInfo('es-PE')
 $target=Join-Path $PSScriptRoot 'Export-P07Headers.ps1'
 $common=@{ExpectedAccount='qa@example.invalid';ExpectedPrincipalId=$principal;ExpectedTenantId=$tenant;SiteId='example.sharepoint.com,site,web';ListId=$list;ApprovalReference='synthetic-review';ScopeReviewed=$true}
 $good=Join-Path $qaRoot 'good.json'; & $target @common -PrivateOutputPath $good | Out-Null
 if(-not (Test-Path -LiteralPath $good)){throw 'SUCCESS_OUTPUT_MISSING'}
 $doc=Get-Content -LiteralPath $good -Raw | ConvertFrom-Json
 if($doc.rows.Count -ne 1 -or $doc.rows[0].day -ne '2026-12-02' -or $doc.coverage_verified -ne $false){throw 'SUCCESS_OUTPUT_INVALID'}
 $existing=Join-Path $qaRoot 'existing.json';[IO.File]::WriteAllText($existing,'[]')
 $prepared=Join-Path $qaRoot 'input.json';$manifest=Join-Path $qaRoot 'manifest.json'
 & (Join-Path $PSScriptRoot 'New-P07ManifestInput.ps1') -ExtractionPath $good -ExistingGrantsPath $existing -PrivateOutputPath $prepared -EveryRowAuthorized -PaginationReviewed | Out-Null
 & node (Join-Path $PSScriptRoot '../f45b-p07/manifest-cli.mjs') $prepared $manifest | Out-Null
 if($LASTEXITCODE -ne 0){throw 'MANIFEST_FAILED'}
 $built=Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
 if($built.eligible -ne 1 -or $built.manifest[0].header_id -ne '101'){throw 'MANIFEST_INVALID'}
 $stage=Join-Path $qaRoot 'stage'
 & (Join-Path $PSScriptRoot 'New-P07ReaderStage.ps1') -StagePath $stage | Out-Null
 $stageInfo=Get-Content -LiteralPath (Join-Path $stage 'f50b-manifest.json') -Raw | ConvertFrom-Json
 if($stageInfo.verify_jwt -ne $true -or @($stageInfo.files.PSObject.Properties).Count -ne 10 -or -not (Test-Path -LiteralPath (Join-Path $stage 'supabase/functions/p07-verified-order-read/index.ts'))){throw 'STAGE_INVALID'}
 $verified=(& (Join-Path $PSScriptRoot 'Test-P07ReaderStage.ps1') -StagePath $stage -ErrorAction Continue 2>&1 | Out-String)
 if(($stageInfo.source_clean -and $verified -notmatch 'F50B_STAGE_VERIFIED') -or (-not $stageInfo.source_clean -and $verified -notmatch 'F50B_STAGE_INVALID')){throw 'STAGE_VERIFICATION_MISMATCH'}
 if($stageInfo.source_clean){
  Add-Content -LiteralPath (Join-Path $stage 'supabase/functions/p07-verified-order-read/handler.ts') -Value '// synthetic tamper'
  $tampered=(& (Join-Path $PSScriptRoot 'Test-P07ReaderStage.ps1') -StagePath $stage -ErrorAction Continue 2>&1 | Out-String)
  if($tampered -notmatch 'F50B_STAGE_INVALID'){throw 'STAGE_TAMPER_ACCEPTED'}
 }
 foreach($mode in @('columns','multipage','dateonly','typed_utc','offset','start','end','outside','empty23')){
  $global:F50BTestMode=$mode;$global:F50BTestReads=0;$global:F50BTestContexts=0;$file=Join-Path $qaRoot ($mode+'.json')
  & $target @common -PrivateOutputPath $file | Out-Null
  $page=Get-Content -LiteralPath $file -Raw | ConvertFrom-Json
  $expectedCount=if($mode -eq 'multipage'){2}elseif($mode -eq 'outside'){0}elseif($mode -eq 'empty23'){100}else{1}
  if(@($page.rows).Count -ne $expectedCount){throw "SUCCESS_COUNT_FAILED_$mode"}
  $expectedDay=switch($mode){'start'{'2026-11-01'} 'end'{'2026-12-07'} default{'2026-12-02'}}
  if($expectedCount -gt 0 -and $page.rows[0].day -ne $expectedDay){throw "SUCCESS_DATE_FAILED_$mode"}
  if($mode -eq 'dateonly' -and $page.column_date_format -ne 'dateOnly'){throw 'DATEONLY_FORMAT_FAILED'}
  if($mode -eq 'typed_utc' -and $page.column_date_format -ne 'dateTime'){throw 'DATETIME_FORMAT_FAILED'}
  if($mode -eq 'outside' -and $page.outside -ne 1){throw 'OUTSIDE_COUNT_FAILED'}
  if($mode -eq 'empty23' -and ($page.pages -ne 24 -or $global:F50BTestReads -ne 24)){throw 'EMPTY_PAGE_PAGINATION_FAILED'}
 }
 foreach($mode in @('app','badlink','ambiguous','ambiguous_offset','invalid_date','bad_date','dupe','identity')){
  $global:F50BTestMode=$mode;$global:F50BTestReads=0;$global:F50BTestContexts=0;$bad=Join-Path $qaRoot ($mode+'.json')
  $message=(& $target @common -PrivateOutputPath $bad -ErrorAction Continue 2>&1 | Out-String)
  if($message -notmatch 'F50B_EXTRACTION_FAILED' -or (Test-Path -LiteralPath $bad)){throw "FAIL_CLOSED_MISMATCH_${mode}:$message"}
  $expectedError=switch($mode){
   'app' {'IDENTITY_MISMATCH'}
   'badlink' {'UNTRUSTED_CONTINUATION'}
   'ambiguous' {'AMBIGUOUS_DATE'}
   'ambiguous_offset' {'AMBIGUOUS_DATE'}
   'invalid_date' {'INVALID_DATE'}
   'bad_date' {'INVALID_DATE'}
   'dupe' {'INVALID_OR_DUPLICATE_HEADER'}
   'identity' {'IDENTITY_CHANGED'}
  }
  if($message -notmatch [regex]::Escape($expectedError)){throw "WRONG_ERROR_$mode"}
  if($mode -eq 'app' -and $global:F50BTestReads -ne 0){throw 'APP_ONLY_ACCEPTED'}
 }
 Write-Output 'F50B_EXPORT_SYNTHETIC_PASS'
 $global:LASTEXITCODE=0
} finally {
 if($oldCulture){[System.Globalization.CultureInfo]::CurrentCulture=$oldCulture}
 $targetPath=[IO.Path]::GetFullPath($qaRoot);$tempRoot=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
 if(-not $targetPath.StartsWith($tempRoot,[StringComparison]::OrdinalIgnoreCase)){throw 'INVALID_CLEANUP_PATH'}
 Remove-Item -LiteralPath $targetPath -Recurse -Force
}
