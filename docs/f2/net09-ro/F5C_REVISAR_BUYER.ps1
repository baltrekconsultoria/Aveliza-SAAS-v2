# Solo lectura. El responsable evalúa privadamente las asociaciones antes de cualquier cambio.
$ErrorActionPreference = 'Stop'
$taskPsql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
if (-not (Test-Path -LiteralPath $taskPsql -PathType Leaf)) { throw 'F5C_PSQL_NO_DISPONIBLE' }
if (Test-Path Env:PGPASSWORD) { throw 'F5C_PGPASSWORD_YA_EXISTE' }
$secureId = Read-Host 'UUID del perfil corporativo objetivo (oculto)' -AsSecureString
$ptrId = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secureId)
try { $rawId = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrId) } finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrId) }
$id = [guid]::Empty
if (-not [guid]::TryParseExact($rawId,'D',[ref]$id)) { throw 'F5C_UUID_INVALIDO' }
$target = $id.ToString('D')
$password = Read-Host 'Contraseña de base de datos (oculta)' -AsSecureString
if ($password.Length -eq 0) { throw 'F5C_CONTRASENA_VACIA' }
$ptrPassword = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
try {
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrPassword)
  $sql = @"
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT CASE WHEN current_user='postgres' AND current_database()='postgres' AND (SELECT count(*) FROM public.profiles WHERE id='$target'::uuid AND role='buyer' AND is_active IS TRUE)=1 THEN 'F5C_BUYER_ACTIVO_PASS' ELSE 'F5C_BUYER_NO_CONFORME' END;
SELECT 'CONDUCTOR='||EXISTS(SELECT 1 FROM public.drivers WHERE profile_id='$target'::uuid)::text;
SELECT 'NET09_GRANTS='||EXISTS(SELECT 1 FROM net09_t1_private.route_grants WHERE profile_id='$target'::uuid)::text;
SELECT 'T2_DEBERES='||EXISTS(SELECT 1 FROM t2.operational_duties WHERE profile_id='$target'::uuid)::text;
SELECT 'T2_GRANTS='||EXISTS(SELECT 1 FROM t2.action_grants WHERE profile_id='$target'::uuid)::text;
SELECT 'T2_CARGAS='||EXISTS(SELECT 1 FROM t2.loads WHERE assigned_driver_profile_id='$target'::uuid)::text;
SELECT 'P06_BINDING='||EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings WHERE auth_actor='$target'::uuid)::text;
ROLLBACK;
"@
  $output = @($sql | & $taskPsql -X -w -q -t -A -v ON_ERROR_STOP=1 'service=net09_f5b' -f - 2>&1)
  if ($LASTEXITCODE -ne 0 -or $output.Count -ne 7 -or $output[0] -cne 'F5C_BUYER_ACTIVO_PASS') { throw 'F5C_REVISION_BUYER_NO_ACREDITADA' }
  $output | ForEach-Object { if ($_ -notmatch '^(F5C_BUYER_ACTIVO_PASS|(CONDUCTOR|NET09_GRANTS|T2_DEBERES|T2_GRANTS|T2_CARGAS|P06_BINDING)=(true|false))$') { throw 'F5C_REVISION_BUYER_NO_ACREDITADA' } }
  $output | ForEach-Object { Write-Host $_ }
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrPassword)
  Remove-Variable secureId,rawId,id,target,password,sql,output -ErrorAction SilentlyContinue
}

