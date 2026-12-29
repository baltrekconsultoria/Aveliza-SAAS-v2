#Requires -Version 7.0
# Manual TI-only probe of the deployed HARD OFF v1; never use production credentials.
# No token in arguments, repository, CI, logs or result. Do not run with transcription/debug enabled.
param([Parameter(Mandatory=$true)][ValidatePattern('^https://[a-zA-Z0-9.-]+(?::[0-9]+)?$')][string]$QaOrigin)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$base = 'https://tvwjtuotawpamkgtiote.supabase.co/functions/v1/persist06-qa'
$secure = Read-Host 'JWT access_token de la sesion QA autorizada (oculto)' -AsSecureString
$ptr = [IntPtr]::Zero
try {
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  $jwt = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
  if ($jwt -notmatch '^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$') { throw 'P06_TOKEN_FORMAT' }
  $headers = @{ Authorization = "Bearer $jwt"; Origin = $QaOrigin }
  foreach ($channel in @('read','write')) {
    $r = Invoke-WebRequest -Uri "$base/$channel" -Method Post -Headers $headers -ContentType 'application/json' -Body '{}' -TimeoutSec 25 -MaximumRedirection 0 -SkipHttpErrorCheck
    $status = [int]$r.StatusCode
    $off = $false
    try { $body = $r.Content | ConvertFrom-Json; $off = $body.ok -eq $false -and $body.code -ceq 'PILOT_DISABLED' } catch {}
    Write-Output "P06_REMOTE_HARD_OFF channel=$channel status=$status disabled=$off"
    if ($status -ne 404 -or -not $off) { throw 'P06_REMOTE_HARD_OFF_NOT_CERTIFIED' }
  }
  Write-Output 'P06_REMOTE_AUTH_HARD_OFF_PASS'
} finally {
  if ($ptr -ne [IntPtr]::Zero) { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
  $jwt = $null; $headers = $null; $r = $null; $body = $null
  $secure.Dispose()
}
