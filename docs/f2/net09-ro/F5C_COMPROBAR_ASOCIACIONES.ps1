# Solo lectura: el UUID y la contraseña se introducen localmente y no se pasan como argumentos.
$ErrorActionPreference = 'Stop'
$taskPsql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
if (-not (Test-Path -LiteralPath $taskPsql -PathType Leaf)) { throw 'F5C_PSQL_NO_DISPONIBLE' }
if (Test-Path Env:PGPASSWORD) { throw 'F5C_PGPASSWORD_YA_EXISTE' }
$secretId = Read-Host 'UUID de la identidad nueva (oculto)' -AsSecureString
$ptrId = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secretId)
try { $rawId = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrId) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrId) }
$parsedId = [guid]::Empty
if (-not [guid]::TryParseExact($rawId,'D',[ref]$parsedId)) { throw 'F5C_UUID_INVALIDO' }
$profile = $parsedId.ToString('D')
$password = Read-Host 'Contraseña de base de datos (oculta, no se guarda)' -AsSecureString
if ($password.Length -eq 0) { throw 'F5C_CONTRASENA_VACIA' }
$ptrPassword = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
try {
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrPassword)
  $sql = @"
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT CASE WHEN current_user = 'postgres' AND current_database() = 'postgres'
 AND (SELECT count(*) FROM auth.users WHERE id = '$profile'::uuid) = 1
 AND (SELECT count(*) FROM public.profiles WHERE id = '$profile'::uuid AND role IS NULL AND is_active IS FALSE) = 1
 AND NOT EXISTS (SELECT 1 FROM public.drivers WHERE profile_id = '$profile'::uuid)
 AND NOT EXISTS (SELECT 1 FROM net09_t1_private.route_grants WHERE profile_id = '$profile'::uuid)
 AND NOT EXISTS (SELECT 1 FROM t2.operational_duties WHERE profile_id = '$profile'::uuid)
 AND NOT EXISTS (SELECT 1 FROM t2.action_grants WHERE profile_id = '$profile'::uuid)
 AND NOT EXISTS (SELECT 1 FROM t2.loads WHERE assigned_driver_profile_id = '$profile'::uuid)
 AND NOT EXISTS (SELECT 1 FROM persist06_cloud_gate.actor_bindings WHERE auth_actor = '$profile'::uuid)
 THEN 'F5C_ASOCIACIONES_ALCANCE_SQL_PASS' ELSE 'F5C_ASOCIACIONES_O_PERFIL_REVISAR' END;
ROLLBACK;
"@
  $output = @($sql | & $taskPsql -X -w -q -t -A -v ON_ERROR_STOP=1 'service=net09_f5b' -f - 2>&1)
  if ($LASTEXITCODE -ne 0 -or $output.Count -ne 1 -or $output[0] -cne 'F5C_ASOCIACIONES_ALCANCE_SQL_PASS') {
    throw 'F5C_ASOCIACIONES_NO_ACREDITADAS_DETENER'
  }
  Write-Host 'F5C_ASOCIACIONES_ALCANCE_SQL_PASS'
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrPassword)
  Remove-Variable secretId,rawId,parsedId,profile,password,sql,output -ErrorAction SilentlyContinue
}

