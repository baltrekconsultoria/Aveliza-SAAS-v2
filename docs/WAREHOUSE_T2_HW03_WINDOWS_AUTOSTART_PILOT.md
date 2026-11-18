# F2-HW-03 - Arranque local automatico de balanzas (piloto QA)

Estado: **Preparado y probado con servidores TCP simulados; no instalado ni validado todavia en Windows 11 del cliente**.

Base: feat/phase2-hw02-supervised-capture-qa en 5781277424527ab2df58420befba3f0c84d29b3c. No modificar HW01, HW02, R4, development ni Supabase.

## Conectividad
- COM5 -> TCP 5003 -> BAL-01
- COM3 -> TCP 5005 -> BAL-02
- COM13 -> TCP 5013 -> BAL-03
- HTTP local 127.0.0.1:18768 para QA hardware en https://lightsalmon-flamingo-915313.hostingersite.com/qa-hardware/
- Compatible con contrato original REAL_SOLO_LECTURA_LABORATORIO, estabilidadVerificada=false.

## Funcionamiento planificado
1. Instalar copias de Node portatil 24.x y del conector en %LOCALAPPDATA%/Aveliza/HW03.
2. Crear una tarea de Windows llamada Aveliza-HW03-QA-Conector, al inicio de sesion de usuario interactivo y sin privilegios elevados. No permitir instancias paralelas y no configurar reintentos automaticos.
3. Esperar maximo 10 minutos a que Avicola5_TouchScreen.jar tenga listeners 5003, 5005 y 5013 propiedad de su PID. Solo consultar tablas de procesos y sockets; nunca sondear TCP de forma activa durante la espera.
4. Rechazar inicio si el puerto 18768 esta ocupado. Node abre el listener HTTP antes de conectarse al puente TCP como segundo control.
5. Una conexion persistente por balanza, sin reconexion automatica, sin escribir COM, archivos de peso o Supabase.
6. Detencion amable mediante archivo local stop.request; Node cierra los sockets. No existe endpoint HTTP de parada.
7. Logs de diagnostico locales sin lecturas de pesos.

## Riesgos y limites
- La web Aveliza NO inicia el proceso local; solo el Programador de tareas puede arrancarlo al iniciar sesion.
- Si Avicola5 demora mas de 10 minutos, el conector NO inicia ni reintenta. Arranque manual posterior requiere autorizacion del operador.
- Si Avicola5 se reinicia, no reconectar el lector automaticamente para evitar posibles clientes retenidos en Java.
- La proteccion CORS/Host no es autenticacion robusta ante software malicioso local; QA solamente.
- No reconoce estados metrologicos ST/US; las capturas fisicas permanecen deshabilitadas.
- Instalar la tarea en el equipo requiere autorizacion del operador; si Windows exige permisos extra, coordinar con TI, sin elevar privilegios por defecto.

## Verificaciones realizadas
Con tres emisores TCP simulados se validaron lecturas correctas de cada canal, CORS, rechazo de origen ajeno, rechazo POST, segunda instancia bloqueada, desconexion y parada mediante stop.request. Falta validar script PowerShell en la PC cliente y el inicio automatico real.

## Artefacto generado
Aveliza_HW03_Piloto_Windows11.zip
SHA256: 61468fbebae1c78bc5f1c21c2456e672a9331d897ebe6991fcfe190a51c836a1

Incluye lector_hw03.cjs, Instalar-Piloto.ps1, Comprobar-Requisitos.ps1, Inicio-Controlado.ps1, Estado-Piloto.ps1, Detener-Piloto.ps1, Desinstalar-Piloto.ps1 y LEEME_HW03.txt.

**Gate pendiente:** validar preflight, registro de tarea, arranque manual de la tarea y parada controlada en Windows 11 Pro. No production-ready.
