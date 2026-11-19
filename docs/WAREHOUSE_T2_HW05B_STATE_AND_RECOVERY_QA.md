# F2-HW-05-B | Diagnóstico, estados y recuperación controlada

**Estado**: candidato QA implementado y ensayado con tres servidores TCP simulados; **no instalado en Windows ni en Hostinger**. El equipo de cliente continúa con F2-HW-03 intacto. No se habilita captura operativa ni se cambia Avicola5.

## Implementación candidata
Paquete entregado: `Aveliza_HW05B_QA_Candidato_NoInstalar.zip` (contiene código Node fuente, test integral, consulta PowerShell y manuales). SHA-256 ZIP: `cdb4e1519ad8db8484c42d1c4355900882e745ac91106160e1e3419d460f1476`.
SHA-256 código Node `lector_hw05b.cjs`: `e5cc59449e3fdd34830bef9599ef308c62be114ea608ef18fd0f3e55296bbdd9`.

**Nota de versionado**: el ZIP se entrega como archivo verificable independiente; esta rama contiene el alcance y resultados documentados, pero el código Node completo aún no se ha incorporado como archivos de fuente individuales al repositorio. **No considerar la rama desplegable por sí misma** hasta tener código y CI sincronizados. El ZIP tiene el código y la suite en su interior.

## Contratos y controles
- Node usa solo `127.0.0.1` HTTP con puerto normal 18768 y Origin QA permitido.
- TCP conecta solo una vez a 5003/5005/5013; nunca envía datos y no reconecta automáticamente.
- `GET /api/pesos` sigue compatible con F2-HW-03, `modo=REAL_SOLO_LECTURA_LABORATORIO`, y cada balanza tiene `estabilidadVerificada=false`.
- `GET /health`: estado global `RUNNING/DEGRADED/OFFLINE/STOPPING/STARTING`, contadores de frescura, PID, uptime y advertencia; sin pesos.
- `GET /version`: versión de conector/contrato, build y garantía `autoReconnect=false`.
- `GET /diagnostics`: solo desde interfaz local, sin CORS de Hostinger y con contadores/causas de fallas por balanza; sin peso numérico.
- Estados por canal: `WAITING/CONNECTING/STREAMING/STALE/DISCONNECTED/FAULTED`. Antigüedad usa reloj monotónico para evitar regresiones al modificar reloj del sistema.
- Stop signal local `stop.request` cierra sockets y listener. No existe endpoint HTTP para reiniciar, detener o controlar COM.
- Se rechazan Host ajeno, Origin ajeno, métodos mutantes, rutas con query y preflight ilegítimo. CORS no sustituye autenticación local robusta (HW05-C).

## Pruebas ejecutadas
Node.js 22 Linux con tres emisores de prueba en `127.0.0.1:5003/5005/5013`, sin Avicola5:
1. `node --check lector_hw05b.cjs`: PASS.
2. `node --test hw05b-integration.test.cjs`: PASS (~6 s).
3. Compatibilidad `/api/pesos` con tres pesos, frescura y no-estabilidad: PASS.
4. `/health` RUNNING y DEGRADED tras desconexión: PASS.
5. `/diagnostics` sin pesos, contadores, versión, eventos: PASS.
6. Frames inválidos y fuera de rango: rechazados: PASS.
7. `STALE` con socket todavía conectado y pérdida de datos frescos: PASS.
8. Sin reconexión automática tras desconexión; una sesión por balanza: PASS.
9. Defensa HTTP ante Host/Origin falso, POST, query, OPTIONS: PASS.
10. Archivo stop.request concluye proceso y libera puerto: PASS.

**NO se ha probado** en Windows PowerShell, con hardware real ni en entorno productivo. La suite simula puertos 5003/5005/5013: **NO ejecutar los tests en la PC cliente con Avicola5**.

## Riesgos previos que continúan
- Firewall Windows Private deshabilitado; Java escucha en `::` para 5003/5005/5013. Soporte/TI deberá auditar acceso de LAN en ventana aprobada. No alterar firewall vía AnyDesk.
- Avicola5 Java puede retener clientes desconectados. Conservar política de cero reintentos automáticos.
- HW04 estabilidad, signo y bruto/neto pospuesto a backlog; la coincidencia numérica no habilita uso operativo.
- Versión visible de Hostinger previamente indicaba HW01; no tocar despliegue QA hasta plan independiente.

## Recuperación supervisada
| Hallazgo | Acción |
|---|---|
| Todo fresco / RUNNING | No hacer nada |
| Lectura antigua / STALE | Verificar proceso Java y emisión de datos; no reiniciar |
| Una desconectada / DEGRADED | Registrar canal y estado; escalar con operador |
| Ninguna fresca / OFFLINE | Consultar API, PID de Avicola5 y puertos; no reconnect en bucle |
| Puerto 18768 ocupado | No iniciar segunda instancia |
| Cambio de versión | Respaldar HW03 + hashes y ensayar rollback antes de instalar |

**Gate antes de reemplazar HW03**: Windows VM/PC de laboratorio con Java falso y PowerShell 5.1; validación de TI y operador; demostrar que no hay clientes TCP retenidos al detener; preparar tarea exclusiva, firma y rollback. Sin esa puerta no ejecutar HW05-B en la PC del cliente.

## Siguiente secuencia
HW05-B/QA en simulación = **PASS**. Windows staging = **pendiente**. HW05-C (seguridad acceso/autenticación local), HW05-D (instalación y rollback) = pendientes.

## Validación estática en Windows 11 del cliente — 2026-11-19
El operador localizó `C:\Users\USER\Downloads\Aveliza_HW05B_QA_Candidato_NoInstalar\lector_hw05b.cjs` y ejecutó `node.exe --check` con Node.js 24.22.3. El proceso no emitió errores de sintaxis. `Get-FileHash` devolvió `E5CC59449E3FDD34830BEF9599EF308C62BE114EA608EF18FD0F3E55296BBDD9`, coincidente con el SHA-256 esperado (sin distinguir mayúsculas/minúsculas). **PASS para sintaxis e integridad de archivo; NO prueba de ejecución, compatibilidad Windows del servicio ni conectividad real.**

Un error posterior `else : El término 'else' no se reconoce` se debió a enviar la cláusula `else` como comando independiente luego de cerrar `if`. No afecta las dos verificaciones exitosas.

**Gate vigente:** No ejecutar `lector_hw05b.cjs` ni pruebas de emisores simulados en la máquina de Avicola5. Mantener HW03 instalado y operativo. Antes de la prueba piloto de HW05-B: incorporar fuente y pruebas completas en repositorio, CI, plan de copia/respaldo, verificación de puerto libre en ventana coordinada y rollback HW03, sin reconexiones automáticas.
