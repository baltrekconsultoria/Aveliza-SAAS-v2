# Requires successful phase 1, a distinct second authorized administrator and an active window.
# $session = original operator; $approverSession = second admin session.
# Paste the complete block in the existing terminal. No credentials or JWT are printed.
& {
    $ErrorActionPreference = 'Stop'
    if ($baseUrl -ne 'https://tvwjtuotawpamkgtiote.supabase.co' -or !$apiKey -or !$session.access_token -or !$approverSession.access_token) { throw 'Missing QA configuration or second session' }
    if ($session.user.id -ne '4f30ea4b-0e22-4f34-92cb-16b93843860f' -or !$approverSession.user.id -or $session.user.id -eq $approverSession.user.id) { throw 'Distinct authorized identities required' }
    function Invoke-Phase2($who,[string]$op,[hashtable]$payload,[string]$key,[string]$expected='SYNTHETIC_COMMAND_OK') {
        $h=@{apikey=$apiKey;Authorization="Bearer $($who.access_token)";Origin='https://qa-f2-r7-netlify-standalone-20261124--avelizafase2.netlify.app'}
        $body=@{operation=$op;payload=$payload;request_key=$key}|ConvertTo-Json -Depth 10 -Compress
        $res=Invoke-RestMethod -ErrorAction Stop -Method Post -Uri "$baseUrl/functions/v1/t2-inventory-synthetic-pilot" -Headers $h -ContentType 'application/json' -Body $body
        if ($res.ok -ne $true -or $res.code -ne $expected) { throw "Unexpected $op response" }
        Write-Host "PASS $op $($res.code) request_id=$($res.request_id)"
        return $res
    }
    $t='10000000-0000-4000-8000-000000000001'
    $b='10000000-0000-4000-8000-000000000002'
    $d='20000000-0000-4000-8000-000000000001'
    $r='30000000-0000-4000-8000-000000000002'
    $u='40000000-0000-4000-8000-000000000001'
    $s=(Invoke-Phase2 $session 'READ' @{} ([guid]::NewGuid().ToString()) 'SYNTHETIC_READ_OK').snapshot
    $reservation=$s.reservations|Where-Object id -eq $r
    if (@($s.audit).Count -ne 6 -or $reservation.status -ne 'RESERVED' -or $reservation.version -ne 1) {throw 'Phase 1 evidence missing; do not continue'}
    $null=Invoke-Phase2 $approverSession 'AUTHORIZE' @{reservation_id=$r;expected_version=1} '50000000-0000-4000-8000-000000000007'
    $null=Invoke-Phase2 $session 'DEPART' @{reservation_id=$r;expected_version=2} '50000000-0000-4000-8000-000000000008'
    $null=Invoke-Phase2 $session 'RETURN_REQUEST' @{return_id=$u;reservation_id=$r;demand_id=$d;source_bucket_id=$b;destination_bucket_id=$t;quantity=20;reason='Ejercicio QA'} '50000000-0000-4000-8000-000000000009'
    try {
        $null=Invoke-Phase2 $session 'RETURN_ACCEPT' @{return_id=$u;expected_destination_version=2} ([guid]::NewGuid().ToString())
        throw 'Unexpected acceptance by operator'
    } catch {
        if (!$_.Exception.Response -or [int]$_.Exception.Response.StatusCode -ne 403) {throw}
        Write-Host 'PASS operator RETURN_ACCEPT denied HTTP 403'
    }
    $null=Invoke-Phase2 $approverSession 'RETURN_ACCEPT' @{return_id=$u;expected_destination_version=2} '50000000-0000-4000-8000-000000000010'
    $s=(Invoke-Phase2 $session 'READ' @{} ([guid]::NewGuid().ToString()) 'SYNTHETIC_READ_OK').snapshot
    $tb=$s.buckets|Where-Object id -eq $t
    $sb=$s.buckets|Where-Object id -eq $b
    $dm=$s.demands|Where-Object id -eq $d
    $ret=$s.returns|Where-Object id -eq $u
    if ($tb.physical_qty -ne 30 -or $sb.physical_qty -ne 30 -or $sb.reserved_qty -ne 0 -or $dm.pending_qty -ne 20 -or $ret.status -ne 'ACCEPTED' -or @($s.audit).Count -ne 10) {throw 'Final persistence mismatch'}
    Write-Host 'A3_CONNECTED_PHASE2_PASS: temporal=30 stock=30 reserved=0 pending=20 audit=10'
}
