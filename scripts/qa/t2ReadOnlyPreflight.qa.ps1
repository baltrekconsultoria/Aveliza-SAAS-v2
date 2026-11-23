# DB-02-N: read-only Auth / permission.check verification for synthetic C-001.
# Run ONLY in TI's PowerShell. No JWT, password, or response bodies are printed.
# No mutation operations are implemented in this script.
$ErrorActionPreference = "Stop"
$project = "https://tvwjtuotawpamkgtiote.supabase.co"
$adminEmail = "alexiscasas.contacto@gmail.com"
$c001 = "10608e68-cd0d-4add-9979-44853e427d6d"
$stage = "CONFIG"

try {
    $key = Read-Host "Supabase publishable key"
    if (-not $key.StartsWith("sb_publishable_")) {
        throw "INVALID_PUBLISHABLE_KEY"
    }

    # Console-only hidden password input (no graphical credential dialog).
    $securePass = Read-Host "Contrasena Administrador QA (entrada oculta)" -AsSecureString
    $cred = [pscredential]::new($adminEmail, $securePass)

    $stage = "AUTH"
    $authPayload = @{
        email = $adminEmail
        password = $cred.GetNetworkCredential().Password
    } | ConvertTo-Json -Compress

    $session = Invoke-RestMethod -Uri ($project + "/auth/v1/token?grant_type=password") -Method Post -ContentType "application/json" -Headers @{ apikey = $key } -Body $authPayload -TimeoutSec 30
    if ([string]::IsNullOrWhiteSpace([string]$session.access_token)) {
        throw "AUTH_TOKEN_MISSING"
    }
    Write-Host "AUTH_HTTP: 200"

    $stage = "PERMISSION_CHECK"
    $checkPayload = @{
        operation = "permission.check"
        payload = @{
            load_id = $c001
            action_code = "load.create_next"
        }
    } | ConvertTo-Json -Depth 5 -Compress

    $reply = Invoke-RestMethod -Uri ($project + "/functions/v1/t2-permissions") -Method Post -ContentType "application/json" -Headers @{ apikey = $key; Authorization = ("Bearer " + $session.access_token) } -Body $checkPayload -TimeoutSec 30
    if ($reply.ok -ne $true) {
        throw "PERMISSION_CHECK_NOT_OK"
    }
    Write-Host "PERMISSION_HTTP: 200"
    Write-Host ("PERMITTED: " + [string]$reply.permitted)
}
catch {
    Write-Host ("FAILED_STAGE: " + $stage)
    $httpStatus = $null
    if ($null -ne $_.Exception.Response) {
        $httpStatus = [int]$_.Exception.Response.StatusCode
    }
    if ($null -ne $httpStatus) {
        Write-Host ("HTTP_ERROR: " + [string]$httpStatus)
    }
    else {
        Write-Host ("ERROR_TYPE: " + $_.Exception.GetType().Name)
    }
    exit 1
}
finally {
    Remove-Variable key,securePass,cred,authPayload,session,checkPayload,reply -ErrorAction SilentlyContinue
}
