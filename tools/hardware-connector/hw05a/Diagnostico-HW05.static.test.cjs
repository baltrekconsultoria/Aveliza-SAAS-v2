'use strict';
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const script = fs.readFileSync(path.join(__dirname, 'Diagnostico-HW05.ps1'), 'utf8');
const forbidden = [
  'Register-ScheduledTask', 'Unregister-ScheduledTask',
  'Start-ScheduledTask', 'Stop-ScheduledTask', 'Disable-ScheduledTask',
  'Set-NetFirewallRule','New-NetFirewallRule','Remove-NetFirewallRule',
  'Set-ExecutionPolicy','taskkill','Stop-Process',
  'New-Item','Remove-Item','Set-Content','Set-ItemProperty',
];
for (const command of forbidden) {
  assert(!script.includes(command), 'Forbidden mutation command: ' + command);
}
for (const must of [
  'Get-ScheduledTask', 'Get-CimInstance', 'Get-NetTCPConnection',
  'Get-FileHash', '/health', '/api/pesos', 'firmas.json',
  '5003', '5005', '5013', '18768'
]) {
  assert(script.includes(must), 'Missing baseline check: ' + must);
}
assert(!/Write-Host\s+.*pesoActualKg/.test(script), 'Must not print actual weights');
console.log('HW05-A static safety assertions PASS (not Windows runtime validation).');
