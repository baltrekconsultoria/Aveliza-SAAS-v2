# F2-HW-05 | Diseño técnico del conector local seguro y resiliente (sin implementación)

**Estado:** propuesta de arquitectura, controles y gates. **NO ejecutado en la PC de cliente.** No sustituye F2-HW-03 ni habilita capturas.
**Base:** F2-HW-03; mantener compatibilidad con Hostinger QA bajo /qa-hardware y API original.

## 0. Diagnóstico de la solución actual
- Windows 11 Pro. Tarea `Aveliza-HW03-QA-Conector` con trigger de inicio de sesión e `IgnoreNew`, verificada por el cliente; arranque tras reinicio probado visualmente.
- Java Avicola5 dueño de TCP 5003/5005/5013; nodo local HTTP en 127.0.0.1:18768.
- La auditoría estática de las clases aportadas confirmó que `TCPBroadCastServer` agrega `PrintWriter` a una lista y no presenta ruta visible de eliminación tras desconexión. **Posible retención progresiva**; no hay evidencia de consumo real de recursos en planta. HW03 espera Avicola5 solo al arranque y evita reconexión automática. Ver `WAREHOUSE_T2_HW04_JAVA_BYTECODE_AUDIT.md`.
- CORS y Host/Origin restringidos reducen exposición del navegador, pero **no son autenticación robusta** ante software local malicioso, DNS rebinding o compromisos del origen permitido.
- La clase Java `SerialEndpoint$1.extractNumeric` elimina explícitamente todo lo que no sea dígito o punto decimal, incluidos ST/US/OL, bruto/neto y **signo negativo**. El flujo numeric-only no conserva integridad semántica suficiente para registrar un peso operativo. El contrato actual informa `fresco`, no `ST`; capturas operativas prohibidas.
- Evidencia UI: tras reiniciar Windows, las capturas visuales mostraban frontend rotulado HW01 en lugar de HW02, aunque la API del HW03 seguía funcionando. Antes de publicar se requiere versionado y control de cache/artefacto.

## 1. Objetivos y no-objetivos
**Objetivos:** una sola instancia, autoarranque seguro, diagnóstico claro, recuperación deliberada, superficie de ataque mínima, observabilidad sin exposición de pesos, instalación reversible, despliegue reproducible.
**No-objetivos:** sustituir Avicola5, leer directamente COM, alterar configuración del indicador, crear capturas, guardar pesos en Supabase, habilitar servicios LAN/públicos, reiniciar Avicola5 desde Aveliza.

## 2. Arquitectura propuesta
```text
[3 indicadores 7510] --RS232--> [Avicola5 Java bridge:5003/5005/5013]
                                       |
                            TCP read-only, 1 socket/canal
                                       |
                        [Aveliza Local Connector HW05]
                         - Local Agent Supervisor
                         - Registry + lease singleton
                         - TCP Channel Readers
                         - Readings Cache / Freshness Gates
                         - Loopback HTTP API :18768
                         - Local pairing / permissions
                         - Diagnostics and safe shutdown
                                       |
                         HTTPS Edge QA  --> 127.0.0.1:18768
```
La UI no debe poder emitir TARE/ZERO/PRINT ni detener el conector. No exponer TCP ni comandos a Java a través de HTTP.

## 3. Estados y transiciones
Globales: `STARTING`, `WAITING_AVICOLA5`, `RUNNING`, `DEGRADED`, `OFFLINE`, `STOPPING`, `STOPPED`, `FAULTED`.
Por canal: `WAITING`, `CONNECTING`, `STREAMING`, `STALE`, `DISCONNECTED`, `FAULTED`.
- `STALE`: timestamp excede umbral; no presentar último peso como actual.
- `FAULTED`: parser inválido, payload fuera de límites, duplicados anómalos, exceso de buffer. Lecturas numericas actuales sin signo ni modo bruto/neto permanecen **NO CAPTURABLES**, aunque pasen el control de rango.
- `OFFLINE`: Java no escucha o la API no puede consultarse.
- Nunca migrar a modo Capturable por inferencia; estabilidad sigue `UNKNOWN`.

## 4. Seguridad por capas
1. Bind Node exclusivo a `127.0.0.1` (decidir explícitamente si soportar ::1); firewall sin inbound LAN. **Separadamente**, auditar alcance de puertos Java 5003/5005/5013: en clases entregadas se usa `new ServerSocket(port)` sin bind explícito a loopback. Comprobar exposición real en Windows y restringir con TI si corresponde; no cambiar firewall sin aprobación. Verificar el listener Node y Java por separado.
2. Lista estricta de `Origin` y `Host`; encabezados `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`; no reflejar CORS ni usar comodín. Revisar ataques DNS rebinding. No asumir que CORS = autorización.
3. GET solamente para `/api/pesos`, `/health`, `/version` y diagnóstico mínimo. Rechazar POST, PUT, PATCH, DELETE, Query con comandos, rutas inesperadas y cuerpo de solicitudes.
4. Evaluar emparejamiento interactivo mediante código local de un solo uso y una sesión de corta duración **NO empotrada en assets estáticos de Hostinger**. Considerar Windows ACL sobre secretos/token en `%LOCALAPPDATA%`. Diseñar estrategia segura para HTTPS web->HTTP loopback antes de implementar; si no es viable, mantener en QA sin credenciales.
5. Evitar XSS en QA (CSP y escapes), limitar origins permitidos, fijar instalación descargada por checksum, proteger carpeta de archivos y logs por ACL, ejecutarse sin privilegios de administrador.
6. Soportar permisos de Local Network Access y `loopback-network` de Edge/Chrome desde HTTPS; pantalla de permisos ligada a acción voluntaria, no desactivar protecciones.
7. Sesiones/roles reales de aplicación NO se sustituyen por estar en localhost. Cualquier captura productiva futura exige autorización de usuario y verificación de backend separadas.

## 5. Ciclo de vida Windows
- Mantener Task Scheduler con usuario interactivo, `MultipleInstances=IgnoreNew`, y un segundo bloqueo de proceso atómico para evitar ejecuciones fuera de la tarea.
- Verificar PID real de `Avicola5_TouchScreen.jar` y propiedad de 5003/5005/5013 antes de conectar. NO crear sockets de prueba en el watchdog.
- Al iniciar: backoff de revisión de tablas de procesos; timeout; informar `WAITING` o `FAULTED`. No reintentar agresivamente los sockets Java.
- Al perder comunicación: desconectar lectores y marcar OFFLINE. Recuperar SOLO con intervención autorizada hasta que se demuestre que Avicola5 elimina correctamente clientes anteriores. Considerar reinicio de servicio después de ventana aprobada con prueba de clientes retenidos.
- Detención: señal local protegida por ACL; cerrar sockets, liberar lock y puerto 18768; reporte de causa. No usar taskkill javaw.exe ni detener Avicola5.
- Actualización: copia de seguridad, checksum, versión firmada, instalación atómica, rollback; nunca reemplazar binario en caliente. Mantener Node LTS soportado y revisar alertas de seguridad.

## 6. API propuesta (mantener GET original hasta compatibilidad)
`GET /api/pesos`: conservar campos `ok`, `modo=REAL_SOLO_LECTURA_LABORATORIO`, `balanzas[]`, `fresco`, `estabilidadVerificada:false`. Futuro v2 podrá añadir `readingId`, `sequence`, `measuredAt`, `receivedAt`, `stability=UNKNOWN`, `mode`, `deviceId` y `appVersion`, sin romper el frontend.
`GET /health`: `alive`, `startedAt`, `uptimeSeconds`, `status`; sin pesos.
`GET /version`: `connectorVersion`, `contractVersion`, `buildId`, hash artefacto; sin secretos.
`GET /diagnostics`: solo proceso local autorizado, estado de COM/TCP, edad de lecturas, contadores sin valores de peso; no enviar datos a servidores externos.
**Separar** disponibilidad (online), frescura (fresh), consistencia temporal de QA y estabilidad declarada por indicador (UNKNOWN/STABLE/UNSTABLE/OVERLOAD). En caso de duda NO capturable.

## 7. Observabilidad y soporte
- Logs rotativos locales: hora, version, PID, canal, evento de conexión, error, latencia, causa de parada, contador de reconexiones, warning de buffer, cambio de estado. No registrar valores de pesos ni credenciales.
- Panel diagnóstico para operador: "Avicola5 no iniciado", "puerto ocupado", "conector detenido", "balanza offline", "lectura antigua", "origen no permitido" con medidas simples.
- Trazabilidad de build Hostinger: etiqueta de versión (HW01/HW02/HW05) y hash visible; `index.html` sin caché duradera, assets con nombre versionado; paso QA para prevenir regresiones de versión.
- Privacidad y retención: mínimos datos locales, borrado/rotación controlados y nada en Supabase en piloto.

## 8. Estrategia de pruebas / aceptación
A. Unitarias: parseo inválido, overflow, timestamps fuera de rango, orden de muestras, stale, único socket/canal, límites de memoria, estados.
B. Seguridad: bind solo loopback, Host/Origin falsos, OPTIONS/POST, CORS, DNS rebinding, solicitud de otro origen, CSP en frontend, permisos LNA, token pairing expira, usuario Windows distinto.
C. Resiliencia: Java tarda en iniciar, Java ausente, reinicio Java, cable desconectado, puerto 18768 ocupado, segunda instancia, pérdida de red HTTPS, reloj alterado, suspensión/reanudación, cierre sesión, reinicio Windows.
D. Convivencia: Avicola5 sigue pesando correctamente durante la prueba, no se acumulan clientes TCP tras cierre, no hay escrituras a COM ni comandos Java.
E. Recuperación: detener, restaurar HW03 y abrir UI HW02; realizar rollback documentado sin reiniciar Java.
F. CI: typecheck, tests, build sintético aislado, build hardware separado, inventario de dependencias y prueba de seguridad SCA con revisión de vulnerabilidades críticas.

**Puertas de salida:** aprobación de TI/operador, cero regresiones Avicola5, tests PASS, paquete instalable reversible, logs de piloto y versión visible, sin capturas operativas.

## 9. Plan de implementación recomendado
HW05-A: línea base y reproducibilidad del código local con pruebas (sin instalar).
HW05-B: singleton + estado + diagnósticos + shutdown.
HW05-C: endurecimiento HTTP/browser/ACL y propuesta de pairing.
HW05-D: versionado, empaquetado y rollback.
HW05-E: piloto controlado con cliente, sin auto-reconexión Java, criterios de aceptación.

## 10. Decisiones abiertas
- Política de recuperación si Avicola5 cae tras iniciar: manual por defecto hasta verificar liberación de clientes.
- Quién aprobará configuración del indicador y seguridad Windows.
- Autenticación local compatible con el navegador HTTPS sin secretos públicos en el bundle.
- Contrato y ubicación de logs, retención y soporte.
- Política de actualizaciones, usuario Windows asignado y ventana de mantenimiento.
