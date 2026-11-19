# HW04 - Auditoría estática de clases Java de balanzas

**Método:** inspección sin ejecución con `javap -classpath . -c -p -l`, de los archivos .class autorizados aportados por el cliente. No se modificó ni conectó Avicola5.
**Archivos analizados:**
- `Aveliza_Balanzas_Clases.zip`: SHA256 `b5a3fd51a3eae40607bd45327dad411773ed6165ed1c7c037927d6f7e7cc7cbc`.
- `Aveliza_Balanzas_Internas_20261118_144358.zip`: SHA256 `4330e31c9cf425bef7eb323ed4798491461df423dd94fa3e284507ccaacf7e0f`.
- `balanza/SerialEndpoint$1.class`: SHA256 `b45531d8493b68ecb187acf4c8ff114c65f5dca40f43c1b61219b0c50593c450`.
- `balanza/TCPBroadCastServer.class`: SHA256 `758b327e2ee8ef20f6b90660040b34a1e37b914adfa0990594775912cf372371`.

**Limitación de procedencia:** falta correlacionar estos hashes con el JAR actualmente cargado por el PID de Avicola5. Las conclusiones describen las clases entregadas, no certifican que el runtime sea idéntico.

## Hallazgos observados en bytecode
1. `SerialTcpBridge.launchSerial` crea `SerialEndpoint("COM5",5003)`, `("COM3",5005)` y `("COM13",5013)`. Coincide con mapeo de pruebas reales.
2. `SerialEndpoint.start` configura explícitamente `SerialPort.setComPortParameters(9600,8,1,0)`, `setComPortTimeouts(0,0,0)` y `openPort`; registra un listener. **No implica que C18 real sea conocido.**
3. `SerialEndpoint$1.serialEvent` lee bytes disponibles, convierte a cadena, acumula caracteres, y marca el final de trama al encontrar `'k'` (ASCII 107). Luego pasa el texto a `extractNumeric` y lo entrega a `TCPBroadCastServer.broadcast`.
4. `SerialEndpoint$1.extractNumeric` itera caracteres y agrega SOLO los que cumplen `Character.isDigit(ch)` o `ch == '.'`. **Elimina `ST`, `US`, `OL`, `GS`, `NT`, unidad, espacios y signo `-`**. No se observó ningún `broadcast` de marco original ni de metadatos de estado.
5. **Riesgo adicional:** el signo negativo también se pierde. Una lectura negativa serial puede representarse como positiva después del filtrado. Asimismo, cifras de campos adicionales podrían concatenarse. No utilizar este flujo como evidencia de peso apto para registro sin contrato/protocolo.
6. `TCPBroadCastServer` crea `new ServerSocket(port)` sin limitar bind a loopback; es potencialmente accesible desde otras interfaces, sujeto al firewall. Agrega cada `PrintWriter` aceptado a una `CopyOnWriteArrayList`; el método `broadcast` recorre la lista y hace `println`. **No se encontró ruta que quite clientes desconectados ni chequeo de `PrintWriter.checkError`.** Es un riesgo de retención progresiva, no evidencia de que ya esté ocurriendo en planta.
7. `ScaleTcpClient$1` lee líneas desde el socket, vuelve al comienzo al obtener EOF y, ante excepciones, espera 2 s antes de intentar conectar otra vez. Considerar este comportamiento si el entorno Java usa esa clase.

## Consecuencia para HW04
- Está confirmado en estas clases que el punto Java **descarta explícitamente el estado no numérico**.
- **No está confirmado** si el indicador transmite `ST/US/OL` al nivel serial.
- No es seguro habilitar la captura operativa basándose en la API TCP actual ni en un booleano `stable` artificial.
- La evidencia siguiente de mayor valor es manual/identificador exacto del fabricante y una inspección autorizada **sin cambio** de la trama serial original, o fuente del puente antes de `extractNumeric` en copia offline.
- Cualquier futura modificación del puente necesitaría contrato técnico, autorización del cliente, pruebas de compatibilidad con Avicola5 y ventana de mantenimiento con rollback; NO hacerlo en HW04.

## Impacto prioritario en HW05
- Evitar reconexiones agresivas o múltiples clientes a los puertos Java.
- Verificar firewall real de 5003/5005/5013 y restringir acceso LAN a la fuente Java con TI; el conector Node no corrige exposición previa del bridge.
- Mantener los comandos y COM fuera de la superficie HTTP.
- Exigir señal de calidad de datos para capturas futuras: signo, bruto/neto, unidad, sobrecarga, secuencia y procedencia. El peso numeric-only no es un contrato de medición completo.

## Validación adicional no intrusiva en la PC del cliente
Para correlacionar la clase entregada con el JAR actualmente presente en disco (sin ejecutar código Java ni cambiar Avicola5), abrir PowerShell estándar y pegar este bloque de una sola vez:

```powershell
& {
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $jar = 'C:\Disco D OLD\Avicola5\Avicola5_TouchScreen.jar'
  $zip = [System.IO.Compression.ZipFile]::OpenRead($jar)
  try {
    $entry = $zip.GetEntry('balanza/SerialEndpoint$1.class')
    if ($null -eq $entry) { throw 'Clase de balanza no encontrada en el JAR.' }
    $stream = $entry.Open()
    try {
      $sha = [System.Security.Cryptography.SHA256]::Create()
      try { ($sha.ComputeHash($stream) | ForEach-Object { $_.ToString('x2') }) -join '' }
      finally { $sha.Dispose() }
    } finally { $stream.Dispose() }
  } finally { $zip.Dispose() }
}
```

Hash esperado del class aportado previamente: `b45531d8493b68ecb187acf4c8ff114c65f5dca40f43c1b61219b0c50593c450`.
Si coincide, confirma equivalencia del .class en el JAR del disco con la copia auditada. No certifica por sí solo el estado en memoria del proceso en ejecución. No enviar el JAR ni imprimir secretos. No intentar desensamblar sobre el proceso vivo.

## Confirmación del JAR instalado — 2026-11-19
El operador ejecutó en Windows 11 Pro, en solo lectura, el hash SHA-256 de la entrada `balanza/SerialEndpoint$1.class` dentro de `C:\Disco D OLD\Avicola5\Avicola5_TouchScreen.jar`.

Resultado proporcionado:
```text
b45531d8493b68ecb187acf4c8ff114c65f5dca40f43c1b61219b0c50593c450
```

**PASS:** coincidencia exacta con el `.class` previamente auditado. Se confirma que el JAR en ese disco contiene el mismo parser que conserva solo dígitos y punto. **Límite:** la comparación de archivos no confirma de forma independiente qué clases están cargadas en memoria por el proceso Java en ejecución, ni la trama RS-232 que recibe el equipo.

**Siguiente gate seguro:** comprobar marca/firmware y salida configurada con documentación del fabricante y/o evidencia visual de pantalla de estabilidad. No interceptar COM en paralelo, no cambiar cableado, no lanzar un lector serial paralelo, no enviar comandos ni detener Avicola5. Si es indispensable inspeccionar tramas sin filtrado, diseñar una intervención técnica autorizada con procedimiento de rollback y ventana acordada con el cliente.
