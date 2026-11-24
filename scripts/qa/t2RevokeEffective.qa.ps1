# DB-02-N: manually approved revocation verification, ONLY synthetic C-002 grants.
# Node never receives credentials on command line. Requires authorized Admin
# and assigned QA driver accounts; never share passwords/JWT with a chat.
param(
  [switch]$PreflightOnly,
  [switch]$Execute,
  [string]$C002Id = "",
  [string]$TransferGrantId = "",
  [string]$EmptyGrantId = ""
)

$ErrorActionPreference = "Stop"
$project = "https://tvwjtuotawpamkgtiote.supabase.co"
$nodeRunner = Join-Path $PSScriptRoot "t2RevokeEffective.qa.mjs"
$uuid = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$'
$exitCode = 2
$stage = "CONFIG"

function Get-QaJwt {
    param([string]$Email,[string]$Key,[string]$Project,[string]$AccountLabel)
    $secret = Read-Host "Contrasena de $AccountLabel (oculta)" -AsSecureString
    $cred = [pscredential]::new($Email, $secret)
    $payload = @{ email = $Email; password = $cred.GetNetworkCredential().Password } | ConvertTo-Json -Compress
    try {
        $result = Invoke-RestMethod -Uri "$Project/auth/v1/token?grant_type=password" -Method Post -Headers @{apikey=$Key} -ContentType 'application/json' -Body $payload -TimeoutSec 30
        if ([string]::IsNullOrWhiteSpace([string]$result.access_token)) { throw "AUTH_TOKEN_MISSING" }
        return [string]$result.access_token
    } finally {
        Remove-Variable secret,cred,payload,result -ErrorAction SilentlyContinue
    }
}

try {
    if ([bool]$PreflightOnly -eq [bool]$Execute) { throw "CHOOSE_PREFLIGHT_OR_EXECUTE" }
    if (-not (Test-Path -LiteralPath $nodeRunner -PathType Leaf)) { throw "NODE_RUNNER_MISSING" }

    if (-not $C002Id) { $C002Id = Read-Host "UUID C-002 sintetica" }
    if (-not $TransferGrantId) { $TransferGrantId = Read-Host "UUID del grant HEREDADO transfer.record en C-002" }
    if (-not $EmptyGrantId) { $EmptyGrantId = Read-Host "UUID del grant HEREDADO empty.record en C-002" }
    if ($C002Id -notmatch $uuid -or $TransferGrantId -notmatch $uuid -or $EmptyGrantId -notmatch $uuid -or
        $C002Id -eq '10608e68-cd0d-4add-9979-44853e427d6d' -or $TransferGrantId -eq $EmptyGrantId) {
        throw "FIXTURE_ID_INVALID_OR_UNSAFE"
    }

    if ($Execute) {
        Write-Host "ADVERTENCIA: esta prueba REVOCA permanentemente 2 permisos sinteticos HEREDADOS de C-002."
        Write-Host "No revoca grants de C-001; no reejecutar en caso de fallo parcial sin reconciliacion."
        Write-Host "RIESGO: la base es compartida con T1 y, sin backup, las mutaciones pueden no recuperarse completamente."
        $backupAck = Read-Host "Escribe BACKUP_VERIFIED_T2_QA o SIN_RESPALDO_RIESGO_ACEPTADO_T2_QA"
        if ($backupAck -cne 'BACKUP_VERIFIED_T2_QA' -and $backupAck -cne 'SIN_RESPALDO_RIESGO_ACEPTADO_T2_QA') { throw 'RISK_ACK_NOT_CONFIRMED' }
        $ack = Read-Host "Autoriza revocar solo los 2 grants QA de C-002. Escribe REVOKE_C002_INHERITED_QA_GRANTS"
        if ($ack -cne 'REVOKE_C002_INHERITED_QA_GRANTS') { throw "REVOCATION_NOT_APPROVED" }
        $env:T2_QA_REVOCATION_ACK = $ack
    }

    $key = Read-Host "Supabase publishable key del proyecto autorizado"
    if (-not $key.StartsWith('sb_publishable_')) { throw "INVALID_PUBLISHABLE_KEY" }
    $adminEmail = Read-Host "Email de Administrador QA autorizado"
    $driverEmail = Read-Host "Email de Chofer QA asignado a C-001 y C-002"
    if (-not $adminEmail -or -not $driverEmail -or $adminEmail -eq $driverEmail) {
        throw "DISTINCT_QA_IDENTITIES_REQUIRED"
    }

    $stage = "AUTH"
    $adminJwt = Get-QaJwt -Email $adminEmail -Key $key -Project $project -AccountLabel 'Administrador QA'
    $driverJwt = Get-QaJwt -Email $driverEmail -Key $key -Project $project -AccountLabel 'Chofer QA'

    $stage = "NODE_CHECK"
    & node --check $nodeRunner
    if ($LASTEXITCODE -ne 0) { throw "JS_SYNTAX_INVALID" }

    $stage = "REMOTE_QA"
    $env:SUPABASE_URL = $project
    $env:SUPABASE_PUBLISHABLE_KEY = $key
    $env:T2_QA_ADMIN_JWT = $adminJwt
    $env:T2_QA_DRIVER_JWT = $driverJwt
    $env:T2_QA_C002_ID = $C002Id
    $env:T2_QA_C002_TRANSFER_GRANT = $TransferGrantId
    $env:T2_QA_C002_EMPTY_GRANT = $EmptyGrantId

    if ($PreflightOnly) {
        & node --dns-result-order=ipv4first $nodeRunner --preflight-only
    } else {
        & node --dns-result-order=ipv4first $nodeRunner --execute
    }
    $exitCode = [int]$LASTEXITCODE
}
catch {
    Write-Host ("NOT EXECUTED / NEEDS REVIEW: " + $stage)
    if ($null -ne $_.Exception.Response) {
        Write-Host ("HTTP_ERROR: " + [string][int]$_.Exception.Response.StatusCode)
    } else {
        Write-Host ("ERROR_TYPE: " + $_.Exception.GetType().Name)
    }
    $exitCode = 2
}
finally {
    Remove-Item Env:\T2_QA_ADMIN_JWT,Env:\T2_QA_DRIVER_JWT,Env:\SUPABASE_URL,Env:\SUPABASE_PUBLISHABLE_KEY,Env:\T2_QA_C002_ID,Env:\T2_QA_C002_TRANSFER_GRANT,Env:\T2_QA_C002_EMPTY_GRANT,Env:\T2_QA_REVOCATION_ACK -ErrorAction SilentlyContinue
    Remove-Variable adminJwt,driverJwt,key,adminEmail,driverEmail,backupAck,ack -ErrorAction SilentlyContinue
}
if ($exitCode -ne 0) { exit $exitCode }
