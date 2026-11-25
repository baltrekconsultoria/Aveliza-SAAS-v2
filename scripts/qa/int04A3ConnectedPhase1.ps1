# Run in the existing authenticated PowerShell terminal.
# Requires $baseUrl, $apiKey, $session; never prints JWT or key.
# This is phase 1, not the two-person lifecycle certification.
& {
$ErrorActionPreference = 'Stop'
if (!$baseUrl -or $baseUrl.TrimEnd('/') -ne 'https://tvwjtuotawpamkgtiote.supabase.co' -or !$apiKey -or !$session.access_token) { throw 'Missing authorized QA session/configuration' }
$headers = @{ apikey=$apiKey; Authorization="Bearer $($session.access_token)"; Origin='https://qa-f2-r7-netlify-standalone-20261124--avelizafase2.netlify.app' }
function Invoke-A3([string]$op,[hashtable]$payload,[string]$key,[string]$expected='SYNTHETIC_COMMAND_OK') {
  $body = @{operation=$op;payload=$payload;request_key=$key} | ConvertTo-Json -Depth 10 -Compress
  try {
    $r=Invoke-RestMethod -ErrorAction Stop -Method Post -Uri "$baseUrl/functions/v1/t2-inventory-synthetic-pilot" -Headers $headers -ContentType 'application/json' -Body $body
  } catch {
    $status = if ($_.Exception.Response) { [int]$_.Exception.Response.StatusCode } else { 0 }
    $code = 'UNKNOWN'
    try { if ($_.ErrorDetails.Message) { $parsed = $_.ErrorDetails.Message | ConvertFrom-Json; if ($parsed.code -and [string]$parsed.code -match '^[A-Z0-9_]+
  if ($r.ok -ne $true -or $r.code -ne $expected) { throw "Unexpected response for $op" }
  Write-Host "PASS $op $($r.code) request_id=$($r.request_id)"
  return $r
}
$t='10000000-0000-4000-8000-000000000001'
$b='10000000-0000-4000-8000-000000000002'
$d='20000000-0000-4000-8000-000000000001'
$r1='30000000-0000-4000-8000-000000000001'
$r2='30000000-0000-4000-8000-000000000002'
$null=Invoke-A3 'READ' @{} ([guid]::NewGuid().ToString()) 'SYNTHETIC_READ_OK'
$null=Invoke-A3 'ARRIVAL' @{arrival_ref='QA-TRAINING-1';bucket_id=$t;lot_ref='LOT1'} '50000000-0000-4000-8000-000000000001'
$p=@{arrival_ref='QA-TRAINING-1';business_key='QA-RECEIPT-1';bucket_id=$t;quantity=100;expected_version=0}
$null=Invoke-A3 'RECEIVE' $p '50000000-0000-4000-8000-000000000002'
$null=Invoke-A3 'RECEIVE' $p '50000000-0000-4000-8000-000000000002'
$null=Invoke-A3 'MOVE' @{from_bucket_id=$t;to_bucket_id=$b;quantity=90;expected_from_version=1;expected_to_version=0} '50000000-0000-4000-8000-000000000003'
$null=Invoke-A3 'RESERVE' @{reservation_id=$r1;lines=@(@{demand_id=$d;bucket_id=$b;quantity=60;expected_demand_version=0;expected_bucket_version=1})} '50000000-0000-4000-8000-000000000004'
$null=Invoke-A3 'UNDO' @{reservation_id=$r1;expected_version=1;reason='Ejercicio QA'} '50000000-0000-4000-8000-000000000005'
$null=Invoke-A3 'RESERVE' @{reservation_id=$r2;lines=@(@{demand_id=$d;bucket_id=$b;quantity=60;expected_demand_version=2;expected_bucket_version=3})} '50000000-0000-4000-8000-000000000006'
$s=(Invoke-A3 'READ' @{} ([guid]::NewGuid().ToString()) 'SYNTHETIC_READ_OK').snapshot
$tb=$s.buckets|Where-Object id -eq $t
$sb=$s.buckets|Where-Object id -eq $b
$dm=$s.demands|Where-Object id -eq $d
if ($tb.physical_qty -ne 10 -or $sb.physical_qty -ne 90 -or $sb.reserved_qty -ne 60 -or $dm.pending_qty -ne 20 -or @($s.audit).Count -ne 6) {throw 'Persistence or idempotency mismatch'}
try {
 $null=Invoke-A3 'AUTHORIZE' @{reservation_id=$r2;expected_version=1} ([guid]::NewGuid().ToString())
 throw 'FAIL: unauthorized operation succeeded'
} catch {
 if (!$_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 403) {throw}
 Write-Host 'PASS AUTHORIZE denied HTTP 403'
}
Write-Host 'PASS persisted: temporal=10 stock=90 reserved=60 pending=20 audit=6'
Write-Host 'A3_CONNECTED_PHASE1_PASS'
) { $code = $parsed.code } } } catch {}
    Write-Host "HTTP $status $op code=$code"
    throw
  }
  if ($r.ok -ne $true -or $r.code -ne $expected) { throw "Unexpected response for $op" }
  Write-Host "PASS $op $($r.code) request_id=$($r.request_id)"
  return $r
}
$t='10000000-0000-4000-8000-000000000001'
$b='10000000-0000-4000-8000-000000000002'
$d='20000000-0000-4000-8000-000000000001'
$r1='30000000-0000-4000-8000-000000000001'
$r2='30000000-0000-4000-8000-000000000002'
$null=Invoke-A3 'READ' @{} ([guid]::NewGuid().ToString()) 'SYNTHETIC_READ_OK'
$null=Invoke-A3 'ARRIVAL' @{arrival_ref='QA-TRAINING-1';bucket_id=$t;lot_ref='LOT1'} '50000000-0000-4000-8000-000000000001'
$p=@{arrival_ref='QA-TRAINING-1';business_key='QA-RECEIPT-1';bucket_id=$t;quantity=100;expected_version=0}
$null=Invoke-A3 'RECEIVE' $p '50000000-0000-4000-8000-000000000002'
$null=Invoke-A3 'RECEIVE' $p '50000000-0000-4000-8000-000000000002'
$null=Invoke-A3 'MOVE' @{from_bucket_id=$t;to_bucket_id=$b;quantity=90;expected_from_version=1;expected_to_version=0} '50000000-0000-4000-8000-000000000003'
$null=Invoke-A3 'RESERVE' @{reservation_id=$r1;lines=@(@{demand_id=$d;bucket_id=$b;quantity=60;expected_demand_version=0;expected_bucket_version=1})} '50000000-0000-4000-8000-000000000004'
$null=Invoke-A3 'UNDO' @{reservation_id=$r1;expected_version=1;reason='Ejercicio QA'} '50000000-0000-4000-8000-000000000005'
$null=Invoke-A3 'RESERVE' @{reservation_id=$r2;lines=@(@{demand_id=$d;bucket_id=$b;quantity=60;expected_demand_version=2;expected_bucket_version=3})} '50000000-0000-4000-8000-000000000006'
$s=(Invoke-A3 'READ' @{} ([guid]::NewGuid().ToString()) 'SYNTHETIC_READ_OK').snapshot
$tb=$s.buckets|Where-Object id -eq $t
$sb=$s.buckets|Where-Object id -eq $b
$dm=$s.demands|Where-Object id -eq $d
if ($tb.physical_qty -ne 10 -or $sb.physical_qty -ne 90 -or $sb.reserved_qty -ne 60 -or $dm.pending_qty -ne 20 -or @($s.audit).Count -ne 6) {throw 'Persistence or idempotency mismatch'}
try {
 $null=Invoke-A3 'AUTHORIZE' @{reservation_id=$r2;expected_version=1} ([guid]::NewGuid().ToString())
 throw 'FAIL: unauthorized operation succeeded'
} catch {
 if (!$_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 403) {throw}
 Write-Host 'PASS AUTHORIZE denied HTTP 403'
}
Write-Host 'PASS persisted: temporal=10 stock=90 reserved=60 pending=20 audit=6'
Write-Host 'A3_CONNECTED_PHASE1_PASS'

}
