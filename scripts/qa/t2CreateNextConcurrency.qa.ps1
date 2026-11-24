# DB-02-N: Windows PowerShell wrapper for the existing concurrent HTTP/JWT runner.
# PowerShell performs Auth; Node receives the JWT only in process environment, never argv or output.
# Run -PreflightOnly first (read-only), then -Execute only after a PASS and reconciliation.
param(
    [switch]$PreflightOnly,
    [switch]$Execute
)

$ErrorActionPreference = "Stop"
$project = "https://tvwjtuotawpamkgtiote.supabase.co"
$adminEmail = ""
$nodeRunner = Join-Path $PSScriptRoot "t2CreateNextConcurrency.qa.mjs"
$exitCode = 2
$stage = "CONFIG"

try {
    if ([bool]$PreflightOnly -eq [bool]$Execute) {
        throw "SPECIFY_EXACTLY_ONE_MODE"
    }
    if (-not (Test-Path -LiteralPath $nodeRunner -PathType Leaf)) {
        throw "NODE_RUNNER_NOT_FOUND"
    }

    if ($Execute) {
        Write-Host "ADVERTENCIA: crea una C-002 sintetica y 2 grants heredados en Supabase compartido; no reintentar despues de fallo parcial sin reconciliar."
        Write-Host "RIESGO: la base es compartida con T1 y, sin backup, las mutaciones pueden no recuperarse completamente."
        $backupAck = Read-Host "Escribe BACKUP_VERIFIED_T2_QA o SIN_RESPALDO_RIESGO_ACEPTADO_T2_QA"
        if ($backupAck -cne "BACKUP_VERIFIED_T2_QA" -and $backupAck -cne "SIN_RESPALDO_RIESGO_ACEPTADO_T2_QA") { throw "RISK_ACK_NOT_CONFIRMED" }
        $raceAck = Read-Host "Autoriza crear UNA C-002 sintetica. Escribe CREATE_ONE_SYNTHETIC_C002"
        if ($raceAck -cne "CREATE_ONE_SYNTHETIC_C002") { throw "RACE_NOT_APPROVED" }
        $env:T2_QA_RACE_ACK = $raceAck
    }

    $adminEmail = Read-Host "Email de Administrador QA autorizado"
    $driverEmail = Read-Host "Email de Chofer QA asignado a la carga sintetica"
    if ([string]::IsNullOrWhiteSpace($adminEmail) -or [string]::IsNullOrWhiteSpace($driverEmail) -or $adminEmail -eq $driverEmail) { throw "DISTINCT_QA_EMAILS_REQUIRED" }
    $key = Read-Host "Supabase publishable key"
    if (-not $key.StartsWith("sb_publishable_")) {
        throw "INVALID_PUBLISHABLE_KEY"
    }
    $securePass = Read-Host "Contrasena Administrador QA (entrada oculta)" -AsSecureString
    $credential = [pscredential]::new($adminEmail, $securePass)

    $stage = "AUTH_POWERSHELL"
    $authPayload = @{
        email = $adminEmail
        password = $credential.GetNetworkCredential().Password
    } | ConvertTo-Json -Compress
    $session = Invoke-RestMethod -Uri ($project + "/auth/v1/token?grant_type=password") -Method Post -ContentType "application/json" -Headers @{ apikey = $key } -Body $authPayload -TimeoutSec 30
    if ([string]::IsNullOrWhiteSpace([string]$session.access_token)) {
        throw "AUTH_TOKEN_MISSING"
    }
    Write-Host "ADMIN_AUTH_HTTP: 200"

    $stage = "DRIVER_AUTH_POWERSHELL"
    $secureDriverPass = Read-Host "Contrasena Chofer QA (entrada oculta)" -AsSecureString
    $driverCredential = [pscredential]::new($driverEmail, $secureDriverPass)
    $driverAuthPayload = @{ email = $driverEmail; password = $driverCredential.GetNetworkCredential().Password } | ConvertTo-Json -Compress
    $driverSession = Invoke-RestMethod -Uri ($project + "/auth/v1/token?grant_type=password") -Method Post -ContentType "application/json" -Headers @{ apikey = $key } -Body $driverAuthPayload -TimeoutSec 30
    if ([string]::IsNullOrWhiteSpace([string]$driverSession.access_token)) { throw "DRIVER_AUTH_TOKEN_MISSING" }
    Write-Host "DRIVER_AUTH_HTTP: 200"

    $stage = "NODE_SYNTAX"
    & node --check $nodeRunner
    if ($LASTEXITCODE -ne 0) {
        throw "NODE_RUNNER_SYNTAX_CHECK_FAILED"
    }

    $stage = "NODE_PREFLIGHT_OR_RACE"
    $env:SUPABASE_URL = $project
    $env:SUPABASE_PUBLISHABLE_KEY = $key
    $env:T2_QA_ADMIN_JWT = $session.access_token
    $env:T2_QA_DRIVER_JWT = $driverSession.access_token

    if ($PreflightOnly) {
        & node --dns-result-order=ipv4first $nodeRunner --preflight-only --jwt-from-env
    }
    else {
        & node --dns-result-order=ipv4first $nodeRunner --execute --jwt-from-env
    }
    $exitCode = [int]$LASTEXITCODE
}
catch {
    Write-Host ("FAILED_STAGE: " + $stage)
    if ($null -ne $_.Exception.Response) {
        Write-Host ("HTTP_ERROR: " + [string][int]$_.Exception.Response.StatusCode)
    }
    else {
        Write-Host ("ERROR_TYPE: " + $_.Exception.GetType().Name)
    }
    $exitCode = 2
}
finally {
    Remove-Item Env:\T2_QA_ADMIN_JWT,Env:\T2_QA_DRIVER_JWT,Env:\SUPABASE_URL,Env:\SUPABASE_PUBLISHABLE_KEY,Env:\T2_QA_RACE_ACK -ErrorAction SilentlyContinue
    Remove-Variable key,securePass,credential,authPayload,session,driverEmail,secureDriverPass,driverCredential,driverAuthPayload,driverSession,backupAck,raceAck -ErrorAction SilentlyContinue
}
if ($exitCode -ne 0) {
    exit $exitCode
}
