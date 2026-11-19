# AVELIZA F2-HW-05-A. SOLO DIAGNOSTICO: NO instala, no cambia procesos ni puertos.
# Ejecutar con el mismo usuario que ejecuta Avicola5 y HW03.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$taskName = 'Aveliza-HW03-QA-Conector'
$root = Join-Path $env:LOCALAPPDATA 'Aveliza\HW03'
$expectedPorts = @(5003, 5005, 5013)
$issues = New-Object 'System.Collections.Generic.List[string]'
$results = New-Object 'System.Collections.Generic.List[string]'
function Info([string] $label, [string] $message) {
  $results.Add(('{0}: {1}' -f $label, $message))
}
function Note([string] $message) { $issues.Add($message) }
function TryRead([scriptblock] $script, [string] $context) {
  try { return & $script } catch { Note ('No se pudo consultar ' + $context + ': ' + $_.Exception.Message); return $null }
}

Write-Host 'AVELIZA | F2-HW-05-A | DIAGNOSTICO SOLO LECTURA' -ForegroundColor Cyan
Info 'Fecha local' (Get-Date -Format 'yyyy-MM-dd HH:mm:ss')
Info 'Usuario' ([System.Security.Principal.WindowsIdentity]::GetCurrent().Name)

$task = TryRead { Get-ScheduledTask -TaskName $taskName -ErrorAction Stop } 'tarea programada'
if ($null -eq $task) {
  Info 'Tarea HW03' 'NO encontrada'
} else {
  Info 'Tarea HW03' ([string]$task.State)
  Info 'Disparador' ([string]($task.Triggers | ForEach-Object { $_.CimClass.CimClassName } | Select-Object -First 1))
  Info 'Instancias' ([string]$task.Settings.MultipleInstances)
  if ([string]$task.Settings.MultipleInstances -ne 'IgnoreNew') { Note 'La tarea no usa IgnoreNew.' }
  $taskInfo = TryRead { Get-ScheduledTaskInfo -TaskName $taskName -ErrorAction Stop } 'historial de tarea'
  if ($null -ne $taskInfo) {
    Info 'Ultimo resultado' ([string]$taskInfo.LastTaskResult + ' (267009/0x41301 significa en ejecucion)')
    Info 'Ultima ejecucion' ([string]$taskInfo.LastRunTime)
  }
}

$java = @(TryRead {
  Get-CimInstance Win32_Process -Filter "Name='javaw.exe' OR Name='java.exe'" -ErrorAction Stop |
    Where-Object { $_.CommandLine -and $_.CommandLine -match '(?i)Avicola5_TouchScreen\.jar' }
} 'proceso Avicola5')
$java = @($java | Where-Object { $null -ne $_ })
$javaPids = @($java | ForEach-Object { [uint32]$_.ProcessId })
Info 'Procesos Avicola5' ($javaPids -join ', ')
if ($javaPids.Count -ne 1) { Note ('Se esperaban 1 proceso Avicola5; encontrados ' + $javaPids.Count) }

$connections = @(TryRead { Get-NetTCPConnection -ErrorAction Stop } 'tabla TCP de Windows')
$connections = @($connections | Where-Object { $null -ne $_ })
if ($connections.Count -eq 0) { Note 'No se pudo obtener la tabla TCP (o esta vacia).' }
foreach ($port in $expectedPorts) {
  $listeners = @($connections | Where-Object { $_.LocalPort -eq $port -and $_.State -eq 'Listen' })
  if ($listeners.Count -eq 0) {
    Info ('TCP ' + $port) 'NO ESCUCHANDO'
    Note ('No existe listener TCP ' + $port)
    continue
  }
  $details = @($listeners | ForEach-Object { '{0} PID={1}' -f $_.LocalAddress, $_.OwningProcess })
  Info ('TCP ' + $port) ($details -join '; ')
  if (@($listeners | Where-Object { $_.OwningProcess -notin $javaPids }).Count -gt 0) {
    Note ('TCP ' + $port + ' pertenece a un proceso no verificado como Avicola5.')
  }
  if (@($listeners | Where-Object { $_.LocalAddress -in @('0.0.0.0','::') }).Count -gt 0) {
    Note ('TCP ' + $port + ' escucha en todas las interfaces. Revisar firewall con TI; NO modificar aqui.')
  }
  $established = @($connections | Where-Object { $_.LocalPort -eq $port -and $_.State -eq 'Established' })
  Info ('Clientes TCP ' + $port) ([string]$established.Count + ' ESTABLISHED (conteo, no se prueba fuga)')
}

$webListeners = @($connections | Where-Object { $_.LocalPort -eq 18768 -and $_.State -eq 'Listen' })
if ($webListeners.Count -eq 0) {
  Info 'API 18768' 'DETENIDA'
} else {
  Info 'API 18768' (($webListeners | ForEach-Object { '{0} PID={1}' -f $_.LocalAddress, $_.OwningProcess }) -join '; ')
  if (@($webListeners | Where-Object { $_.LocalAddress -ne '127.0.0.1' }).Count -gt 0) {
    Note 'La API 18768 no parece limitada exclusivamente a 127.0.0.1.'
  }
  try {
    $health = Invoke-RestMethod -Method Get -Uri 'http://127.0.0.1:18768/health' -TimeoutSec 3
    Info 'API /health' ([string]$health.componente + '; ' + [string]$health.modo)
    if ($health.componente -ne 'AVELIZA_HW03_QA') { Note 'La API local no se identifica como HW03.' }
    $payload = Invoke-RestMethod -Method Get -Uri 'http://127.0.0.1:18768/api/pesos' -TimeoutSec 3
    if ($payload.modo -ne 'REAL_SOLO_LECTURA_LABORATORIO') { Note 'Contrato TCP inesperado.' }
    foreach ($b in @($payload.balanzas)) {
      Info ('BAL-0' + $b.balanza) ('COM=' + $b.com + '; TCP=' + $b.tcp + '; conexion=' + $b.conexion + '; fresco=' + $b.fresco + '; edadMs=' + $b.edadMs)
      if ($b.estabilidadVerificada -ne $false) { Note ('BAL-0' + $b.balanza + ': estabilidadVerificada no es false.') }
    }
  } catch { Note ('No se pudo consultar API local: ' + $_.Exception.Message) }
}

$manifest = Join-Path $root 'firmas.json'
if (Test-Path -LiteralPath $manifest -PathType Leaf) {
  try {
    $known = Get-Content -LiteralPath $manifest -Raw | ConvertFrom-Json
    foreach ($entry in @(@{ file='bin\node.exe'; field='node' }, @{ file='lector_hw03.cjs'; field='bridge' })) {
      $file = Join-Path $root $entry.file
      if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { Note ('Falta archivo HW03: ' + $entry.file); continue }
      $actual = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash
      $expected = [string]$known.($entry.field)
      Info ('Integridad ' + $entry.file) ($(if ($actual -eq $expected) { 'OK' } else { 'DIFIERE' }))
      if ($actual -ne $expected) { Note ('Hash difiere: ' + $entry.file + '. No reemplazar sin investigar.') }
    }
  } catch { Note ('No se pudo verificar manifiesto HW03: ' + $_.Exception.Message) }
} else { Note 'No existe firmas.json de HW03.' }

Write-Host ''
Write-Host '--- RESULTADOS (SIN VALORES DE PESO) ---' -ForegroundColor Cyan
foreach ($line in $results) { Write-Host $line }
Write-Host ''
Write-Host ('ADVERTENCIAS: ' + $issues.Count)
foreach ($i in $issues) { Write-Warning $i }
Write-Host 'FIN: no se instalaron tareas, no se abrieron COM, no se modificaron firewall, archivos ni Avicola5.'
