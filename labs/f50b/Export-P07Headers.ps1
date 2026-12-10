[CmdletBinding()]
param(
  [Parameter(Mandatory)][string]$ExpectedAccount,
  [Parameter(Mandatory)][guid]$ExpectedPrincipalId,
  [Parameter(Mandatory)][guid]$ExpectedTenantId,
  [Parameter(Mandatory)][string]$SiteId,
  [Parameter(Mandatory)][guid]$ListId,
  [Parameter(Mandatory)][string]$PrivateOutputPath,
  [Parameter(Mandatory)][string]$ApprovalReference,
  [Parameter(Mandatory)][switch]$ScopeReviewed
)
$ErrorActionPreference = 'Stop'
$tempPath = $null
try {
  if (-not $ScopeReviewed -or [string]::IsNullOrWhiteSpace($ApprovalReference) -or $ApprovalReference.Length -gt 120) { throw 'SCOPE_NOT_REVIEWED' }
  if (-not [IO.Path]::IsPathFullyQualified($PrivateOutputPath) -or (Test-Path -LiteralPath $PrivateOutputPath)) { throw 'INVALID_OUTPUT' }
  $output = [IO.Path]::GetFullPath($PrivateOutputPath)
  $parent = [IO.Path]::GetDirectoryName($output)
  if (-not (Test-Path -LiteralPath $parent -PathType Container)) { throw 'INVALID_OUTPUT' }
  $repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..')).TrimEnd([IO.Path]::DirectorySeparatorChar) + [IO.Path]::DirectorySeparatorChar
  if ($output.StartsWith($repo,[StringComparison]::OrdinalIgnoreCase)) { throw 'OUTPUT_INSIDE_REPOSITORY' }
  if ($SiteId -notmatch '^[A-Za-z0-9.,_-]{1,250}$') { throw 'INVALID_SITE' }
  if (-not (Get-Command Get-MgContext -ErrorAction SilentlyContinue) -or -not (Get-Command Invoke-MgGraphRequest -ErrorAction SilentlyContinue)) { throw 'GRAPH_MODULE_UNAVAILABLE' }
  if (-not (Get-Command ConvertFrom-Json).Parameters.ContainsKey('DateKind')) { throw 'POWERSHELL_VERSION_UNSUPPORTED' }
  $ctx = Get-MgContext
  if ($null -eq $ctx -or "$($ctx.AuthType)" -ne 'Delegated' -or "$($ctx.TenantId)" -ne "$ExpectedTenantId" -or "$($ctx.Account)" -ine $ExpectedAccount) { throw 'IDENTITY_MISMATCH' }
  $me = Invoke-MgGraphRequest -Method GET -Uri 'https://graph.microsoft.com/v1.0/me?$select=id' -OutputType PSObject
  if ("$($me.id)" -ine "$ExpectedPrincipalId") { throw 'IDENTITY_MISMATCH' }
  $escapedSite = [Uri]::EscapeDataString($SiteId)
  $base = "https://graph.microsoft.com/v1.0/sites/$escapedSite/lists/$ListId"
  $list = Invoke-MgGraphRequest -Method GET -Uri ($base + '?$select=id,displayName') -OutputType PSObject
  if ("$($list.id)" -ine "$ListId" -or "$($list.displayName)" -ne 'TBR_CLIENTES') { throw 'LIST_MISMATCH' }
  $columnsBase=$base+'/columns';$columnPath=[Uri]::UnescapeDataString(([Uri]$columnsBase).AbsolutePath)
  $columnNext=$columnsBase+'?$select=name,indexed,dateTime';$columnPages=0;$dateCount=0;$dateFormat='unverified'
  while($columnNext){
    $columnUri=[Uri]$columnNext
    if($columnUri.Scheme -ne 'https' -or $columnUri.Host -ne 'graph.microsoft.com' -or $columnUri.Port -ne 443 -or $columnUri.UserInfo -or $columnUri.Fragment -or [Uri]::UnescapeDataString($columnUri.AbsolutePath) -ne $columnPath -or ++$columnPages -gt 50){throw 'DATE_INDEX_UNVERIFIED'}
    $cols=Invoke-MgGraphRequest -Method GET -Uri $columnUri.AbsoluteUri -OutputType PSObject
    if($null -eq $cols.value){throw 'DATE_INDEX_UNVERIFIED'}
    foreach($col in @($cols.value | Where-Object { $_.name -eq 'FechaEntrega' -and $_.indexed -eq $true })) {
      $dateCount++
      # Graph format describes presentation only; it does not establish the
      # timezone interpretation of the stored value or override ambiguity checks.
      if ("$($col.dateTime.format)" -in @('dateOnly','dateTime')) { $dateFormat="$($col.dateTime.format)" }
    }
    $columnNext=$cols.'@odata.nextLink'
  }
  if($dateCount -ne 1){throw 'DATE_INDEX_UNVERIFIED'}
  try { $lima = [TimeZoneInfo]::FindSystemTimeZoneById('SA Pacific Standard Time') }
  catch { $lima = [TimeZoneInfo]::FindSystemTimeZoneById('America/Lima') }
  $items = $base + '/items'
  $filter = "fields/FechaEntrega ge '2026-11-01T00:00:00Z' and fields/FechaEntrega lt '2026-12-08T05:00:00Z'"
  $next = $items + '?$expand=' + [Uri]::EscapeDataString('fields($select=FechaEntrega)') + '&$filter=' + [Uri]::EscapeDataString($filter) + '&$top=100'
  $expectedPath = [Uri]::UnescapeDataString(([Uri]$items).AbsolutePath)
  $seen = [Collections.Generic.HashSet[string]]::new([StringComparer]::Ordinal)
  $rows = [Collections.Generic.List[object]]::new()
  $pages = 0; $outside = 0; $started = [DateTimeOffset]::UtcNow.ToString('o')
  while ($next) {
    $current=Get-MgContext
    if($null -eq $current -or "$($current.AuthType)" -ne 'Delegated' -or "$($current.TenantId)" -ne "$ExpectedTenantId" -or "$($current.Account)" -ine $ExpectedAccount){throw 'IDENTITY_CHANGED'}
    $uri = [Uri]$next
    if ($uri.Scheme -ne 'https' -or $uri.Host -ne 'graph.microsoft.com' -or $uri.Port -ne 443 -or $uri.UserInfo -or $uri.Fragment -or [Uri]::UnescapeDataString($uri.AbsolutePath) -ne $expectedPath) { throw 'UNTRUSTED_CONTINUATION' }
    if (++$pages -gt 500) { throw 'PAGE_LIMIT' }
    # Preserve JSON date strings: PSObject output may coerce timestamps to DateTime
    # and a subsequent interpolation depends on the Windows regional culture.
    $pageJson = Invoke-MgGraphRequest -Method GET -Uri $uri.AbsoluteUri -OutputType Json
    if ($pageJson -isnot [string]) { throw 'INVALID_JSON_RESPONSE' }
    $page = ConvertFrom-Json -InputObject $pageJson -DateKind String
    if ($null -eq $page.value) { throw 'INVALID_PAGE' }
    foreach ($item in $page.value) {
      $id = "$($item.id)"; $value = $item.fields.FechaEntrega
      $etag="$($item.eTag)"
      if ($id -notmatch '^[1-9][0-9]{0,9}$' -or -not $seen.Add($id) -or $null -eq $value -or [string]::IsNullOrWhiteSpace($etag) -or $etag.Length -gt 200) { throw 'INVALID_OR_DUPLICATE_HEADER' }
      if ($value -isnot [string]) { throw 'INVALID_DATE' }; $raw = $value; $day = $null; $parsed = [DateTime]::MinValue
      if ($raw -cmatch '^\d{4}-\d{2}-\d{2}$') {
        if (-not [DateTime]::TryParseExact($raw,'yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::None,[ref]$parsed)) { throw 'INVALID_DATE' }
        $day = $raw
      } elseif ($raw -cmatch '^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,7})?(?:Z|[+-]\d{2}:\d{2})$') {
        $stamp = [DateTimeOffset]::MinValue
        if (-not [DateTimeOffset]::TryParse($raw,[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::None,[ref]$stamp)) { throw 'INVALID_DATE' }
        $utcDay = $stamp.UtcDateTime.ToString('yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture)
        $localDay = [TimeZoneInfo]::ConvertTime($stamp,$lima).ToString('yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture)
        if ($utcDay -ne $localDay) { throw 'AMBIGUOUS_DATE' }
        $day = $localDay
      } else { throw 'INVALID_DATE' }
      if ($day -lt '2026-11-01' -or $day -gt '2026-12-07') { $outside++; continue }
      if ($rows.Count -ge 50000) { throw 'ROW_LIMIT' }
      $rows.Add([pscustomobject]@{ id=$id; day=$day; etag=$etag })
    }
    $next = $page.'@odata.nextLink'
  }
  $me=Invoke-MgGraphRequest -Method GET -Uri 'https://graph.microsoft.com/v1.0/me?$select=id' -OutputType PSObject
  if("$($me.id)" -ine "$ExpectedPrincipalId"){throw 'IDENTITY_CHANGED'}
  $result = [ordered]@{ source='TBR_CLIENTES'; from='2026-11-01'; through='2026-12-07'; started_at=$started; completed_at=[DateTimeOffset]::UtcNow.ToString('o'); pages=$pages; outside=$outside; fetch_complete=$true; coverage_verified=$false; column_date_format=$dateFormat; approval_reference=$ApprovalReference; rows=@($rows.ToArray()) }
  $tempPath = Join-Path $parent ('.f50b-' + [guid]::NewGuid().ToString('N') + '.tmp')
  $stream = [IO.File]::Open($tempPath,[IO.FileMode]::CreateNew,[IO.FileAccess]::Write,[IO.FileShare]::None)
  try { $bytes = [Text.UTF8Encoding]::new($false).GetBytes(($result | ConvertTo-Json -Depth 8 -Compress)); $stream.Write($bytes,0,$bytes.Length) } finally { $stream.Dispose() }
  [IO.File]::Move($tempPath,$output); $tempPath = $null
  Write-Output "F50B_EXTRACTED pages=$pages rows=$($rows.Count) outside=$outside column_format=$dateFormat coverage=unverified"
} catch {
  if ($tempPath -and (Test-Path -LiteralPath $tempPath)) { Remove-Item -LiteralPath $tempPath -Force -ErrorAction SilentlyContinue }
  $code = if ($_.Exception.Message -cmatch '^[A-Z_]+$') { $_.Exception.Message } else { 'GRAPH_OR_IO_ERROR' }
  Write-Error "F50B_EXTRACTION_FAILED $code" -ErrorAction Continue
  exit 1
}
