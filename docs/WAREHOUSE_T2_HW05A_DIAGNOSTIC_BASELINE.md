# F2-HW-05-A — Línea base y diagnóstico no invasivo

**Estado:** scripts preparados; prueba estática de no-mutación y prueba de contrato TCP con emisores simulados PASARON en ambiente aislado. **Pendiente:** ejecución diagnóstica real en Windows 11 del cliente.

Base: `docs/phase2-hw04-research-hw05-design`, basada en HW03. No modifica HW03, HW02, R4, `development`, ni Supabase. La investigación de estabilidad queda en `WAREHOUSE_T2_HW04_BACKLOG.md`.

## Alcance implementado
`tools/hardware-connector/hw05a/Diagnostico-HW05.ps1`:
- Lee tarea `Aveliza-HW03-QA-Conector`, estado, disparador y regla `IgnoreNew`; interpreta `267009 / 0x41301` correctamente como tarea en ejecución.
- Consulta proceso Java y correlación de PIDs propietarios de TCP 5003, 5005, 5013. Cuenta conexiones `ESTABLISHED` sin abrir otras.
- Detecta listeners wildcard `0.0.0.0` / `::` de Java, **sin concluir que el firewall permita tráfico LAN**.
- Consulta solo `127.0.0.1:18768/health` y `/api/pesos`, muestra estado, frescura y edad; **NO imprime valores de peso**.
- Verifica integridad de `bin/node.exe` y `lector_hw03.cjs` con hashes contra `firmas.json`.
- No instala, reinicia, detiene, reconecta, cambia firewall, altera COM, abre puertos TCP Java ni registra pesos.

## Evidencia de verificación
- Inspección de código para evitar comandos mutadores comunes de Windows: PASS. Este control estático **no sustituye** validar el script con PowerShell 5.1 real.
- En ambiente Linux/Node 22, se utilizaron 3 servidores TCP ficticios en localhost 5003/5005/5013, más una instancia aislada del `lector_hw03.cjs` original proveniente del paquete HW03 firmado (ZIP SHA256 `61468fbebae1c78bc5f1c21c2456e672a9331d897ebe6991fcfe190a51c836a1`):
  - 3 valores recibidos en `/api/pesos`, todos con `estabilidadVerificada=false`: PASS.
  - Permitir origen QA y rechazar origen externo: PASS.
  - Rechazo de método POST: PASS.
  - Rechazo de `Host` falso usando HTTP de bajo nivel: PASS.
  - Segunda instancia no puede ocupar `18768` ni abrir clientes TCP adicionales: PASS.
  - Señal `stop.request` libera la API HTTP: PASS.
- Pruebas simuladas no acreditan firewall, identidad Java real, ACL Windows ni recuperación ante reinicio en la PC del cliente.

## Despliegue/operación
**NO sustituir conector actual** `%LOCALAPPDATA%\Aveliza\HW03\lector_hw03.cjs`. No modificar la tarea ya instalada. Extraer `Aveliza_HW05A_Diagnostico_SoloLectura.zip` en Descargas, en carpeta aparte. Desde PowerShell normal (usuario `USER`):
```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File ".\Diagnostico-HW05.ps1"
```
`Bypass` se aplica **únicamente al proceso invocado**, sin alterar políticas persistentes; comprobar integridad del archivo y procedencia del paquete antes de ejecutarlo. El script consulta información local y realiza 2 GET a la API local existente; no consulta internet.

## Interpretación y siguiente gate
- Esperamos 3 listeners Java bajo un PID de Avicola5, 18768 ligado a 127.0.0.1, tarea HW03 configurada con `IgnoreNew`, hashes `OK`.
- Listener Java en `::` o `0.0.0.0`: alerta de posible alcance LAN, revisar firewall con TI **sin tocarlo aún**.
- Cuentas ESTABLISHED anormales: primero establecer línea base por intervalos en una futura prueba controlada; una fotografía no demuestra retención/fuga.
- Solo tras revisar evidencia: HW05-B (estados, telemetría mínima, endpoints de versión y mejor recuperación), HW05-C (endurecimiento HTTP y autenticación local con consentimiento), HW05-D (actualización reversible). No reintentar conexiones Java automáticamente.

**STOP:** Cualquier cambio real del conector exige ventana de mantenimiento y plan de rollback con el operador. Mantener `stable=false` y Capturar bloqueado.

## Verificación en Windows 11 del cliente — 2026-11-19 14:35:51 (hora local reportada)
Se ejecutó `Diagnostico-HW05.ps1` como `DESPCH4-PRINCIP\\USER` sin errores de ejecución y sin cambios al sistema.

**Resultados confirmados:**
- Tarea `Aveliza-HW03-QA-Conector`: `Running`, `MSFT_TaskLogonTrigger`, `IgnoreNew`, código `267009 (0x41301)` (tarea en ejecución).
- `Avicola5`: PID `7348`. Los listeners TCP `5003`, `5005`, `5013` pertenecen a ese PID y aparecen vinculados a `::`. Cada uno tiene **2 conexiones ESTABLISHED** en la tabla (no hay evidencia suficiente para clasificar fuga o duplicación).
- API HW03 en `127.0.0.1:18768`, PID `12456`; `/health` identifica `AVELIZA_HW03_QA`, modo `SOLO_LECTURA`.
- BAL-01 COM5: conectado, fresco, 39 ms; BAL-02 COM3: conectado, fresco, 44 ms; BAL-03 COM13: conectado, fresco, 37 ms.
- Integridad `bin\\node.exe`: OK; `lector_hw03.cjs`: OK.
- **Tres advertencias:** escuchas Java `::` para 5003/5005/5013; existe potencial alcance de red, pero **no se ha demostrado accesibilidad desde LAN o internet**. Requiere auditoría del firewall y de las direcciones pares.

**Estado:** HW05-A PASS con observación de red. No modifica Avicola5, no autoriza `stable=true` ni capturas operativas.

**Siguiente gate — solo lectura:** identificar los extremos/propietarios de las conexiones existentes (Get-NetTCPConnection de puertos 5003/5005/5013), sin abrir conexiones TCP. Separadamente revisar políticas Firewall de Windows con TI antes de recomendar cambios. Mantener HW03 en ejecución sin reinstalarlo ni reiniciarlo durante diagnóstico.

## Correlación de clientes TCP en Windows — 2026-11-19

El operador ejecutó `Get-NetTCPConnection -State Established` y filtró los extremos asociados a 5003, 5005 y 5013. **Resultado:** para cada listener Java (PID 7348) existe exactamente una conexión cliente local del proceso Java consigo mismo, usando `192.168.1.231`, y una conexión cliente local Node.js (PID 12456) usando `127.0.0.1`. Las filas de servidor representan los extremos opuestos de esas mismas conexiones.

| Puerto Java | Cliente Java propio | Cliente Node.js HW03 |
|---|---|---|
| 5003 | 192.168.1.231:55636 PID 7348 | 127.0.0.1:55657 PID 12456 |
| 5005 | 192.168.1.231:55637 PID 7348 | 127.0.0.1:55658 PID 12456 |
| 5013 | 192.168.1.231:55638 PID 7348 | 127.0.0.1:55659 PID 12456 |

**Interpretación:** dos sesiones TCP actuales por puerto (un cliente Java y otro Node). No se evidencian clientes remotos externos ni conexiones sobrantes en esta instantánea. No equivale a demostrar ausencia futura de fuga, ni que los listeners `::` estén protegidos por el firewall.

**Siguiente control:** revisar perfil y reglas efectivas del firewall de Windows, en solo lectura, evitando cambios a Java, puertos, políticas o servicio. No ejecutar conexiones de prueba desde otro equipo sin autorización.

## Resultado firewall ActiveStore (2026-11-19)
- Red Ethernet en perfil Private. Perfil Private efectivo: `Enabled=False`, `DefaultInboundAction=Block`. La política Block no ofrece protección mientras este perfil esté deshabilitado.
- Enumeración de reglas `Get-NetFirewallPortFilter -PolicyStore ActiveStore` devolvió `Windows System Error 5 / Acceso denegado` en PowerShell de usuario estándar. No es evidencia de corrupción ni ausencia de reglas.
- Los listeners Java para 5003/5005/5013 continúan potencialmente expuestos a otras interfaces (`::`), aunque la auditoría solo observó clientes locales Java y Node. No se confirmó accesibilidad desde la LAN ni existencia de otro firewall de terceros.
- Gate de seguridad con TI: usar sesión administrativa autorizada para inspeccionar reglas aplicables (incluidas reglas por aplicación y generales), política corporativa y dependencias de AnyDesk/Avicola5. Planificar modificaciones de firewall solo con operador presente, copia y rollback; NO habilitar perfil Private durante acceso remoto sin coordinación.
- HW05-B de diagnósticos internos puede continuar aisladamente, sin modificar firewall ni habilitar capturas reales.
