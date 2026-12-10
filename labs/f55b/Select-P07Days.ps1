[CmdletBinding()]
param(
 [Parameter(Mandatory)][string]$ExtractionPath,
 [Parameter(Mandatory)][string]$PrivateOutputPath,
 [Parameter(Mandatory)][string[]]$Days
)
$ErrorActionPreference='Stop'
$tempPath=$null
try {
 foreach($p in @($ExtractionPath,$PrivateOutputPath)){
  if(-not [IO.Path]::IsPathFullyQualified($p)){throw 'INVALID_PATH'}
 }
 $source=[IO.Path]::GetFullPath($ExtractionPath);$output=[IO.Path]::GetFullPath($PrivateOutputPath)
 $repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..')).TrimEnd([IO.Path]::DirectorySeparatorChar)+[IO.Path]::DirectorySeparatorChar
 if($output.StartsWith($repo,[StringComparison]::OrdinalIgnoreCase) -or $source -ieq $output -or (Test-Path -LiteralPath $output)){throw 'INVALID_OUTPUT'}
 if(-not (Test-Path -LiteralPath $source -PathType Leaf) -or -not (Test-Path -LiteralPath ([IO.Path]::GetDirectoryName($output)) -PathType Container)){throw 'INVALID_PATH'}
 if(-not (Get-Command ConvertFrom-Json).Parameters.ContainsKey('DateKind')){throw 'POWERSHELL_VERSION_UNSUPPORTED'}
 $wanted=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
 foreach($day in $Days){
  $parsed=[datetime]::MinValue
  if($day -cnotmatch '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' -or -not [datetime]::TryParseExact($day,'yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::None,[ref]$parsed) -or $day -lt '2026-11-01' -or $day -gt '2026-12-07' -or -not $wanted.Add($day)){throw 'INVALID_DAY'}
 }
 if($wanted.Count -eq 0){throw 'INVALID_DAY'}
 $bytes=[IO.File]::ReadAllBytes($source)
 $sourceHash=[Convert]::ToHexString([Security.Cryptography.SHA256]::HashData($bytes)).ToLowerInvariant()
 $doc=ConvertFrom-Json -InputObject ([Text.Encoding]::UTF8.GetString($bytes)) -DateKind String
 if($doc.source -ne 'TBR_CLIENTES' -or $doc.from -ne '2026-11-01' -or $doc.through -ne '2026-12-07' -or $doc.fetch_complete -ne $true -or $doc.coverage_verified -ne $false -or $doc.pages -lt 1 -or [string]::IsNullOrWhiteSpace($doc.approval_reference) -or $null -eq $doc.rows){throw 'INVALID_EXTRACTION'}
 $seen=[Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
 $selected=[Collections.Generic.List[object]]::new()
 foreach($row in $doc.rows){
  $id=$row.id;$day=$row.day;$date=[datetime]::MinValue
  if($id -isnot [string] -or $id -cnotmatch '^[1-9][0-9]{0,9}$' -or -not $seen.Add($id) -or $day -isnot [string] -or $day -cnotmatch '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' -or -not [datetime]::TryParseExact($day,'yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::None,[ref]$date) -or $day -lt $doc.from -or $day -gt $doc.through -or $row.etag -isnot [string] -or [string]::IsNullOrWhiteSpace($row.etag) -or $row.etag.Length -gt 200){throw 'INVALID_SOURCE_ROW'}
  if($wanted.Contains($day)){$selected.Add([pscustomobject]@{id=$id;day=$day;etag=$row.etag})}
 }
 if($selected.Count -eq 0){throw 'EMPTY_SELECTION'}
 if($selected.Count -gt 5000){throw 'SELECTION_OVER_LIMIT'}
 $currentHash=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()
 if($currentHash -ne $sourceHash){throw 'SOURCE_CHANGED'}
 $selectedDays=@($wanted | Sort-Object)
 $result=[ordered]@{
  source=$doc.source;from=$doc.from;through=$doc.through;started_at=$doc.started_at;completed_at=$doc.completed_at;
  pages=$doc.pages;outside=$doc.outside;fetch_complete=$true;coverage_verified=$false;
  column_date_format=$doc.column_date_format;approval_reference=$doc.approval_reference;
  selection=[ordered]@{days=$selectedDays;source_sha256=$sourceHash;source_rows=$seen.Count;scope='all_extracted_rows_for_selected_days';coverage='unverified'};
  rows=@($selected.ToArray())
 }
 $parent=[IO.Path]::GetDirectoryName($output);$tempPath=Join-Path $parent ('.f55b-'+[guid]::NewGuid().ToString('N')+'.tmp')
 $stream=[IO.File]::Open($tempPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
 try{$out=[Text.UTF8Encoding]::new($false).GetBytes(($result | ConvertTo-Json -Depth 10 -Compress));$stream.Write($out,0,$out.Length)}finally{$stream.Dispose()}
 [IO.File]::Move($tempPath,$output);$tempPath=$null
 Write-Output "F55B_SELECTED days=$($wanted.Count) rows=$($selected.Count) source_rows=$($seen.Count) coverage=unverified"
}catch{
 if($tempPath -and (Test-Path -LiteralPath $tempPath)){Remove-Item -LiteralPath $tempPath -Force -ErrorAction SilentlyContinue}
 $code=if($_.Exception.Message -cmatch '^[A-Z_]+$'){$_.Exception.Message}else{'IO_OR_INPUT_ERROR'}
 Write-Error "F55B_SELECTION_FAILED $code" -ErrorAction Continue
 exit 1
}