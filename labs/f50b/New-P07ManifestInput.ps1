[CmdletBinding()]
param(
 [Parameter(Mandatory)][string]$ExtractionPath,
 [Parameter(Mandatory)][string]$ExistingGrantsPath,
 [Parameter(Mandatory)][string]$PrivateOutputPath,
 [string]$OriginalExtractionPath,
 [Parameter(Mandatory)][switch]$EveryRowAuthorized,
 [Parameter(Mandatory)][switch]$PaginationReviewed
)
$ErrorActionPreference='Stop'
$tempPath=$null
try {
 if(-not $EveryRowAuthorized -or -not $PaginationReviewed){throw 'REVIEW_REQUIRED'}
 foreach($p in @($ExtractionPath,$ExistingGrantsPath,$PrivateOutputPath)){if(-not [IO.Path]::IsPathFullyQualified($p)){throw 'INVALID_PATH'}}
 if(Test-Path -LiteralPath $PrivateOutputPath){throw 'INVALID_PATH'}
 $output=[IO.Path]::GetFullPath($PrivateOutputPath)
 $repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..')).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
 if($output.StartsWith($repo,[StringComparison]::OrdinalIgnoreCase)){throw 'OUTPUT_INSIDE_REPOSITORY'}
 $export=Get-Content -LiteralPath $ExtractionPath -Raw | ConvertFrom-Json -DateKind String
 if($export.source -ne 'TBR_CLIENTES' -or $export.from -ne '2026-11-01' -or $export.through -ne '2026-12-07' -or $export.fetch_complete -ne $true -or $export.pages -lt 1 -or [string]::IsNullOrWhiteSpace($export.approval_reference)){throw 'EXPORT_NOT_REVIEWABLE'}
 $coverage=@{source='TBR_CLIENTES';complete=$true}
 if($null -ne $export.selection){
  if(-not [IO.Path]::IsPathFullyQualified($OriginalExtractionPath) -or -not (Test-Path -LiteralPath $OriginalExtractionPath -PathType Leaf) -or $export.coverage_verified -ne $false -or $export.selection.scope -ne 'all_extracted_rows_for_selected_days' -or $export.selection.coverage -ne 'unverified' -or "$($export.selection.source_sha256)" -cnotmatch '^[a-f0-9]{64}$'){throw 'SELECTION_UNVERIFIED'}
  $sourceHash=(Get-FileHash -LiteralPath $OriginalExtractionPath -Algorithm SHA256).Hash.ToLowerInvariant()
  if($sourceHash -ne $export.selection.source_sha256){throw 'SOURCE_CHANGED'}
  $original=Get-Content -LiteralPath $OriginalExtractionPath -Raw | ConvertFrom-Json -DateKind String
  if($original.source -ne 'TBR_CLIENTES' -or $original.from -ne $export.from -or $original.through -ne $export.through -or $original.fetch_complete -ne $true -or $original.coverage_verified -ne $false){throw 'SOURCE_CHANGED'}
  $days=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
  foreach($day in @($export.selection.days)){
   if($day -isnot [string] -or $day -cnotmatch '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' -or $day -lt $original.from -or $day -gt $original.through -or -not $days.Add($day)){throw 'SELECTION_UNVERIFIED'}
  }
  if($days.Count -eq 0){throw 'SELECTION_UNVERIFIED'}
  $expected=[Collections.Generic.Dictionary[string,object]]::new([StringComparer]::Ordinal)
  foreach($row in $original.rows){if($days.Contains([string]$row.day)){if(-not $expected.TryAdd([string]$row.id,$row)){throw 'SELECTION_UNVERIFIED'}}}
  if($expected.Count -eq 0 -or $expected.Count -gt 5000){throw 'SELECTION_OVER_LIMIT'}
  if($expected.Count -ne @($export.rows).Count){throw 'SELECTION_CHANGED'}
  foreach($row in $export.rows){
   $id=[string]$row.id
   if(-not $expected.ContainsKey($id) -or ([string]($expected[$id].day)) -cne ([string]$row.day) -or ([string]($expected[$id].etag)) -cne ([string]$row.etag)){throw 'SELECTION_CHANGED'}
   $expected.Remove($id)|Out-Null
  }
  if($expected.Count -ne 0){throw 'SELECTION_CHANGED'}
  if((Get-FileHash -LiteralPath $OriginalExtractionPath -Algorithm SHA256).Hash.ToLowerInvariant() -ne $sourceHash){throw 'SOURCE_CHANGED'}
  $coverage=@{source='TBR_CLIENTES';complete=$false;mode='selected_days_from_unverified_export';selectionReviewed=$true;sourceCoverage='unverified';selectedDays=@($days|Sort-Object);sourceSha256=$sourceHash}
 }
 $existing=@(Get-Content -LiteralPath $ExistingGrantsPath -Raw | ConvertFrom-Json)
 $input=[ordered]@{from=$export.from;through=$export.through;rows=@($export.rows);existing=$existing;coverage=$coverage;approval=@{everyExportedRowAuthorized=$true}}
 $json=$input | ConvertTo-Json -Depth 10 -Compress
 $parent=[IO.Path]::GetDirectoryName($output)
 if(-not (Test-Path -LiteralPath $parent -PathType Container)){throw 'INVALID_PATH'}
 $tempPath=Join-Path $parent ('.f50b-'+[guid]::NewGuid().ToString('N')+'.tmp')
 $stream=[IO.File]::Open($tempPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
 try{$bytes=[Text.UTF8Encoding]::new($false).GetBytes($json);$stream.Write($bytes,0,$bytes.Length)}finally{$stream.Dispose()}
 [IO.File]::Move($tempPath,$output);$tempPath=$null
 Write-Output 'F50B_INPUT_CREATED_REVIEW_REQUIRED'
}catch{
 if($tempPath -and (Test-Path -LiteralPath $tempPath)){Remove-Item -LiteralPath $tempPath -Force -ErrorAction SilentlyContinue}
 $code=if($_.Exception.Message -cmatch '^[A-Z_]+$'){$_.Exception.Message}else{'IO_OR_INPUT_ERROR'}
 Write-Error "F50B_INPUT_FAILED $code" -ErrorAction Continue
 exit 1
}
