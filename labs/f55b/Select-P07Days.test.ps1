$ErrorActionPreference='Stop'
$root=Join-Path ([IO.Path]::GetTempPath()) ('f55b-test-'+[guid]::NewGuid().ToString('N'))
[IO.Directory]::CreateDirectory($root)|Out-Null
$target=Join-Path $PSScriptRoot 'Select-P07Days.ps1'
try {
 $rows=[Collections.Generic.List[object]]::new()
 foreach($n in 1..5271){
  $day=if($n -le 270){'2026-12-01'}else{'2026-12-02'}
  $rows.Add([pscustomobject]@{id="$n";day=$day;etag='synthetic'})
 }
 $source=Join-Path $root 'source.json'
 $doc=[ordered]@{source='TBR_CLIENTES';from='2026-11-01';through='2026-12-07';started_at='2026-12-10T00:00:00Z';completed_at='2026-12-10T01:00:00Z';pages=132;outside=0;fetch_complete=$true;coverage_verified=$false;column_date_format='dateOnly';approval_reference='fixture';rows=@($rows.ToArray())}
 [IO.File]::WriteAllText($source,($doc|ConvertTo-Json -Depth 10 -Compress),[Text.UTF8Encoding]::new($false))
 $before=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash
 $output=Join-Path $root 'selection.json'
 & $target -ExtractionPath $source -PrivateOutputPath $output -Days '2026-12-01' | Out-Null
 $selected=Get-Content -LiteralPath $output -Raw | ConvertFrom-Json -DateKind String
 if(@($selected.rows).Count -ne 270 -or $selected.coverage_verified -ne $false -or $selected.selection.source_rows -ne 5271 -or $selected.selection.source_sha256 -ne $before.ToLowerInvariant() -or @($selected.rows|Where-Object {$_.day -ne '2026-12-01'}).Count -ne 0){throw 'SELECTION_INVALID'}
 if((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ne $before){throw 'SOURCE_CHANGED'}
 $existing=Join-Path $root 'existing.json';[IO.File]::WriteAllText($existing,'[]')
 $inputFile=Join-Path $root 'input.json';$manifest=Join-Path $root 'manifest.json'
 & (Join-Path $PSScriptRoot '../f50b/New-P07ManifestInput.ps1') -ExtractionPath $output -OriginalExtractionPath $source -ExistingGrantsPath $existing -PrivateOutputPath $inputFile -EveryRowAuthorized -PaginationReviewed | Out-Null
 & node (Join-Path $PSScriptRoot '../f45b-p07/manifest-cli.mjs') $inputFile $manifest | Out-Null
  $built=Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
 if($LASTEXITCODE -ne 0 -or $built.eligible -ne 270 -or $built.coverage.sourceCoverage -ne 'unverified' -or @($built.coverage.selectedDays).Count -ne 1 -or $built.coverage.selectedDays[0] -ne '2026-12-01'){throw 'MANIFEST_FAILED'}
 $tampered=Join-Path $root 'tampered.json';$badInput=Join-Path $root 'tampered-input.json'
 $selected.rows=@($selected.rows | Select-Object -Skip 1)
 [IO.File]::WriteAllText($tampered,($selected|ConvertTo-Json -Depth 10 -Compress),[Text.UTF8Encoding]::new($false))
 $denied=(& (Join-Path $PSScriptRoot '../f50b/New-P07ManifestInput.ps1') -ExtractionPath $tampered -OriginalExtractionPath $source -ExistingGrantsPath $existing -PrivateOutputPath $badInput -EveryRowAuthorized -PaginationReviewed -ErrorAction Continue 2>&1|Out-String)
 if($denied -notmatch 'SELECTION_CHANGED' -or (Test-Path -LiteralPath $badInput)){throw 'TAMPER_NOT_REJECTED'}
 foreach($case in @('over','empty','invalid','overwrite','samepath','duplicate')){
  $destination=if($case -eq 'overwrite'){$output}elseif($case -eq 'samepath'){$source}else{Join-Path $root ($case+'.json')}
  $day=switch($case){'over'{'2026-12-02'} 'empty'{'2026-12-03'} 'invalid'{'2026-02-30'} default{'2026-12-01'}}
  $testSource=$source
  if($case -eq 'duplicate'){
   $testSource=Join-Path $root 'duplicate-source.json';$copy=$doc;$copy.rows=@($doc.rows)+@($doc.rows[0])
   [IO.File]::WriteAllText($testSource,($copy|ConvertTo-Json -Depth 10 -Compress),[Text.UTF8Encoding]::new($false))
  }
  $out=(& $target -ExtractionPath $testSource -PrivateOutputPath $destination -Days $day -ErrorAction Continue 2>&1|Out-String)
  if($out -notmatch 'F55B_SELECTION_FAILED'){throw "EXPECTED_REJECTION_$case"}
  if($case -notin @('overwrite','samepath') -and (Test-Path -LiteralPath $destination)){throw "UNEXPECTED_OUTPUT_$case"}
 }
 if((Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash -ne $before){throw 'SOURCE_MUTATED'}
 Write-Output 'F55B_SELECT_SYNTHETIC_PASS'
 $global:LASTEXITCODE=0
}finally{
 $resolved=[IO.Path]::GetFullPath($root);$temp=[IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
 if(-not $resolved.StartsWith($temp,[StringComparison]::OrdinalIgnoreCase)){throw 'INVALID_CLEANUP_PATH'}
 Remove-Item -LiteralPath $resolved -Recurse -Force
}