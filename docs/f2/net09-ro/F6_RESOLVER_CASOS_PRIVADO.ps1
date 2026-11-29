# Consultar exclusivamente códigos y fechas ya ratificados; salida solo en terminal privada.
$ErrorActionPreference = 'Stop'
$taskPsql = 'C:\Program Files\PostgreSQL\18\bin\psql.exe'
if (-not (Test-Path -LiteralPath $taskPsql -PathType Leaf)) { throw 'F6_PSQL_NO_DISPONIBLE' }
if (Test-Path Env:PGPASSWORD) { throw 'F6_PGPASSWORD_YA_EXISTE' }
function Read-Private([string]$label) {
  $s = Read-Host $label -AsSecureString
  $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
$viewerRaw = Read-Private 'UUID de la identidad NET-09 (oculto)'
$viewerId = [guid]::Empty
if (-not [guid]::TryParseExact($viewerRaw,'D',[ref]$viewerId)) { throw 'F6_UUID_INVALIDO' }
$viewer = $viewerId.ToString('D')
$positiveDate = Read-Private 'Fecha autorizada de ruta positiva AAAA-MM-DD (oculta)'
$positiveCode = Read-Private 'Código exacto de ruta positiva autorizada (oculto)'
$purchaseCode = Read-Private 'Código exacto de compra autorizada (oculto)'
$negativeDate = Read-Private 'Fecha autorizada de ruta negativa AAAA-MM-DD (oculta)'
$negativeCode = Read-Private 'Código exacto de ruta negativa autorizada (oculto)'
$dateValue = [datetime]::MinValue
foreach ($v in @($positiveDate,$negativeDate)) { if (-not [datetime]::TryParseExact($v,'yyyy-MM-dd',[Globalization.CultureInfo]::InvariantCulture,[Globalization.DateTimeStyles]::None,[ref]$dateValue)) { throw 'F6_FECHA_INVALIDA' } }
if ($positiveCode -cnotmatch '^RT-[0-9]{6,}$' -or $negativeCode -cnotmatch '^RT-[0-9]{6,}$' -or $purchaseCode -cnotmatch '^PED-[0-9]{6,}$' -or $positiveCode -ceq $negativeCode) { throw 'F6_CODIGOS_INVALIDOS' }
$password = Read-Host 'Contraseña de base de datos (oculta)' -AsSecureString
if ($password.Length -eq 0) { throw 'F6_CONTRASENA_VACIA' }
$ptrPassword = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($password)
try {
  $env:PGPASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptrPassword)
  $sql = @"
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT p.id::text||'|'||p.purchase_order_id::text||'|'||n.id::text
FROM public.routes p JOIN public.purchase_orders o ON o.id=p.purchase_order_id
CROSS JOIN public.routes n
WHERE current_user='postgres' AND current_database()='postgres'
 AND p.code='$positiveCode' AND p.route_date='$positiveDate'::date AND o.code='$purchaseCode'
 AND n.code='$negativeCode' AND n.route_date='$negativeDate'::date AND n.id<>p.id
 AND EXISTS(SELECT 1 FROM public.profiles v JOIN auth.users u ON u.id=v.id WHERE v.id='$viewer'::uuid AND v.role::text='net09_viewer' AND v.is_active AND u.email_confirmed_at IS NOT NULL)
 AND NOT EXISTS(SELECT 1 FROM net09_t1_private.route_grants g WHERE g.profile_id='$viewer'::uuid)
 AND (SELECT count(*)=1 AND coalesce(bool_and(enabled IS FALSE),false) FROM persist07_sales.worker_control WHERE singleton);
ROLLBACK;
"@
  $result = @($sql | & $taskPsql -X -w -q -t -A -v ON_ERROR_STOP=1 'service=net09_f5b' -f - 2>&1)
  $shape = '^[0-9a-f-]{36}\|[0-9a-f-]{36}\|[0-9a-f-]{36}$'
  if ($LASTEXITCODE -ne 0 -or $result.Count -ne 1 -or $result[0] -notmatch $shape) { throw 'F6_CASO_NO_ACREDITADO_DETENER' }
  $parts = $result[0].Split('|')
  Write-Host 'F6_CASO_ACOTADO_SOLO_LECTURA_PASS — valores privados, no compartir:'
  Write-Host ('Ruta positiva: '+$parts[0])
  Write-Host ('Compra asociada: '+$parts[1])
  Write-Host ('Ruta negativa: '+$parts[2])
} finally {
  Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptrPassword)
  Remove-Variable viewerRaw,viewerId,viewer,positiveDate,positiveCode,purchaseCode,negativeDate,negativeCode,password,sql,result,parts -ErrorAction SilentlyContinue
}

