[CmdletBinding()]
param(
 [Parameter(Mandatory)][string]$ExtractionPath,
 [Parameter(Mandatory)][string]$ExistingGrantsPath,
 [Parameter(Mandatory)][string]$PrivateOutputPath,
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
 $export=Get-Content -LiteralPath $ExtractionPath -Raw | ConvertFrom-Json
 if($export.source -ne 'TBR_CLIENTES' -or $export.from -ne '2026-11-01' -or $export.through -ne '2026-12-07' -or $export.fetch_complete -ne $true -or $export.pages -lt 1 -or [string]::IsNullOrWhiteSpace($export.approval_reference)){throw 'EXPORT_NOT_REVIEWABLE'}
 $existing=@(Get-Content -LiteralPath $ExistingGrantsPath -Raw | ConvertFrom-Json)
 $input=[ordered]@{from=$export.from;through=$export.through;rows=@($export.rows);existing=$existing;coverage=@{source='TBR_CLIENTES';complete=$true};approval=@{everyExportedRowAuthorized=$true}}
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
