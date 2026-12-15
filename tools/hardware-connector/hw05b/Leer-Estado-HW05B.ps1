# F2-HW-05-B. Solo diagnostico. No inicia ni detiene el conector.
Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
$baseUrl = 'http://127.0.0.1:18768'
Write-Host 'AVELIZA HW05-B | Inspeccion local sin pesos' -ForegroundColor Cyan
try {
  $health = Invoke-RestMethod -Uri ($baseUrl + '/health') -Method Get -TimeoutSec 3
  Write-Host ('Componente: ' + [string]$health.componente)
  Write-Host ('Modo: ' + [string]$health.modo)
  if ($health.componente -ne 'AVELIZA_HW05B_QA') {
    Write-Warning 'HW05B NO instalado. Conector existente preservado. No realizar cambios.'
    exit 0
  }
  $version = Invoke-RestMethod -Uri ($baseUrl + '/version') -Method Get -TimeoutSec 3
  $diag = Invoke-RestMethod -Uri ($baseUrl + '/diagnostics') -Method Get -TimeoutSec 3
  Write-Host ('Version: ' + [string]$version.connectorVersion)
  Write-Host ('Estado global: ' + [string]$health.state)
  Write-Host ('Canales frescos: ' + [string]$health.freshChannels + '/3')
  Write-Host ('Reconexion automatica: ' + [string]$health.autoReconnect)
  foreach ($c in @($diag.channels)) {
    Write-Host ('{0}: {1}, fresco={2}, edadMs={3}, mensajes={4}, descartados={5}, intentosConexion={6}, error={7}' -f $c.scaleId, $c.state, $c.fresh, $c.ageMs, $c.validFrames, $c.rejectedFrames, $c.connectionAttempts, $c.lastErrorCategory)
  }
  if ([bool]$health.attentionRequired) {
    Write-Warning 'Alguna balanza necesita revision supervisada. No se intentara reconectar ni reiniciar Avicola5.'
  }
} catch {
  Write-Warning ('API de diagnostico no disponible: ' + $_.Exception.Message)
  Write-Host 'No se ejecuta ninguna accion de recuperacion automatica.'
  exit 1
}
