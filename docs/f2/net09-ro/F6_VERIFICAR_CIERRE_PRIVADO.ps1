# Solo lectura de la identidad y ruta aprobadas; no expone UUID ni datos comerciales.
$ErrorActionPreference = 'Stop'
$taskPsql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
if (-not (Test-Path -LiteralPath $taskPsql -PathType Leaf)) { throw 'F6_PSQL_NO_DISPONIBLE' }
if (Test-Path Env:PGPASSWORD) { throw 'F6_PGPASSWORD_YA_EXISTE' }
function Read-PrivateUuid([string]$label) {
  $s=Read-Host $label -AsSecureString
  $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { $raw=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr); $id=[guid]::Empty; if (-not [guid]::TryParseExact($raw,'D',[ref]$id)) { throw 'F6_UUID_INVALIDO' }; return $id.ToString('D') }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
$viewer=Read-PrivateUuid 'UUID del viewer (oculto)'
$route=Read-PrivateUuid 'UUID de ruta positiva revocada (oculto)'
$password=Read-Host 'Contraseña de base de datos (oculta)' -AsSecureString
if ($password.Length -eq 0) { throw 'F6_CONTRASENA_VACIA' }
$ptrPassword=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
try {
  $env:PGPASSWORD=[Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrPassword)
  $sql=@"
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT 'PERFIL_VIEWER_ACTIVO='||(EXISTS(SELECT 1 FROM public.profiles WHERE id='$viewer'::uuid AND role::text='net09_viewer' AND is_active))::text;
SELECT 'GRANT_REVOCADO_CONSERVADO='||((SELECT count(*) FROM net09_t1_private.route_grants WHERE profile_id='$viewer'::uuid AND route_id='$route'::uuid AND revoked_at IS NOT NULL)=1)::text;
SELECT 'SIN_GRANTS_ACTIVOS='||(NOT EXISTS(SELECT 1 FROM net09_t1_private.route_grants WHERE profile_id='$viewer'::uuid AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>statement_timestamp())))::text;
SELECT 'UN_GRANT_HISTORICO_TOTAL='||((SELECT count(*) FROM net09_t1_private.route_grants WHERE profile_id='$viewer'::uuid)=1)::text;
SELECT 'SESIONES_AUTH_CERO='||(NOT EXISTS(SELECT 1 FROM auth.sessions WHERE user_id='$viewer'::uuid))::text;
ROLLBACK;
"@
  $output=@($sql | & $taskPsql -X -w -q -t -A -v ON_ERROR_STOP=1 'service=net09_f5b' -f - 2>&1)
  if($LASTEXITCODE -ne 0 -or $output.Count -ne 5){throw 'F6_LECTURA_CIERRE_NO_ACREDITADA'}
  foreach($line in $output){if($line -notmatch '^(PERFIL_VIEWER_ACTIVO|GRANT_REVOCADO_CONSERVADO|SIN_GRANTS_ACTIVOS|UN_GRANT_HISTORICO_TOTAL|SESIONES_AUTH_CERO)=(true|false)$'){throw 'F6_LECTURA_CIERRE_NO_ACREDITADA'}}
  $output | ForEach-Object { Write-Host $_ }
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrPassword)
  Remove-Variable viewer,route,password,sql,output -ErrorAction SilentlyContinue
}

