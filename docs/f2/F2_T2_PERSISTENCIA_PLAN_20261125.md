# F2 T2 persistencia — PERSIST-01 (25/11/2026)
Base consolidada 860daa1, publicada QA standalone con UAT visual inicial; no cambiar banner ni despliegue.
## Auditoría de cobertura
| Vista | Estado actual | Contrato existente | Brecha operativa |
| --- | --- | --- | --- |
| Compras y Balance | correcciones Map local, fuentes QA | INT02 lote/origen; INT03 ARRIVAL/RECEIVE/MOVE | fuente T1 acreditada, correcciones versionadas y recepción vinculada a pesada; saldo inicial |
| Hoja y tablero despacho | ledger compartido y orden en memoria | INT03 RESERVE/UNDO/AUTHORIZE/DEPART, INT04 SQL privado | relación carga/reserva, capacidad y secuencia, identidad pedido/línea real, atomicidad de asignación/reasignación; no equiparar drag a reserva |
| Pesaje HMI | captures, tickets, traceability en memoria | INT02 lote/ticket/pesada/lista, política FB04 | DDL/API persistente de evidencia, captura idempotente, cierre/anulación, hardware y precisión |
| Mi reparto | llegadas y operaciones en memoria; foto sólo nombre temporal | P06 permisos carga, INT03 RETURN_REQUEST/ACCEPT | entrega, llegada de parada, recolocación y evidencia real; no equiparar ARRIVAL almacén a llegada reparto |
| Administración | P06 DB02M/N, G1 y G4 SQL PASS | Edge t2-permissions y grants | UAT de roles y G4 HTTP 3 generaciones pendiente |
## PERSIST-01
Frontera sintética RESERVE/UNDO/READ, proyección de saldos/versiones, sin actor en payload, identidad visible parcial (SQL verifica identidad completa), cantidad nativa sin conversión, agregación por demanda/bucket, límite 100 líneas y 100000 por línea. Estado sólo confirmado por respuesta 200/código/request_id válido; lectura posterior independiente; conservar cuerpo exacto si respuesta incierta. No fallback al simulador, no nuevo request key automático. Port inyectado sin transporte real, pruebas fake de recuperación y aislamiento. No se importan componentes a R7. No afirmar persistencia real: fixture del test retiene estado en memoria del servidor simulado.
A3 #50 ya contiene trainingForms, trainingTransport y panel conectado; se reutilizará/reconciliará esa línea cuando #51 pase, no se duplican login ni endpoint. Pendientes duraderos: recibo consultable por actor/request_key y política de recuperación tras recarga/cambio de sesión; el port de este incremento no debe habilitarse live. A3 snapshot es limitado, no acredita ausencia de evento. Rol operativo y permisos por ámbito pendientes de aprobación.
## Secuencia propuesta
P01 frontera y QA offline; P02 contrato de asignación carga-reserva y reconciliación de A3/#51; P03 recepción y pesada/ticket con evidencia y correcciones; P04 despacho/carga y capacidad; P05 reparto/entregas/devoluciones y archivos; P06 QA conectado con identidades, refresh/recarga, dos sesiones y auditoría; P07 UAT y publicación protegida. SharePoint #41 y hardware real siguen independientes.
No DDL/DML, flags, secretos, A4, producción, deploy Netlify ni merge. El criterio de salida de cada vista es persistencia verificada tras recarga y bajo sesión autorizada, no el mero PASS de CI.
