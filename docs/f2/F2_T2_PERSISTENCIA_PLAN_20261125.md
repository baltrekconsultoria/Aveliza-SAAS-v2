# F2 T2 persistencia — plan y seguimiento (25/11/2026)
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

## Avance verificable al 25/11
| Hito | Estado | Evidencia / pendiente |
| --- | --- | --- |
| Consolidación standalone | CI PASS, draft READY | #52, 860daa1; Netlify 6b06ee87d845450533a4a239; banner visual confirmado por TI; cabeceras/redirects y UAT integral pendientes |
| PERSIST-01 | PASS CI (offline) | 7a2841a; [push 45634042931](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45634042931) y [PR 45634058907](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/45634058907); no persistencia real |
| PERSIST-02 | Propuesta implementada, CI pendiente | Asociación explícita carga/unidad/pedido/línea/lote/reserva, versiones, capacidad revisionada y cantidades nativas; no API ni SQL nuevo |
| PERSIST-03 | Pendiente | Recepción T1, captura/ticket, evidencias, correcciones y trazabilidad |
| PERSIST-04 | Pendiente | Comando transaccional de asignación, cancelación/reasignación, secuencia y capacidad |
| PERSIST-05 | Pendiente | Paradas, entregas, devoluciones, recolocación, archivos |
| PERSIST-06 | Bloqueado por gates | A3 #51 (503), recibos recuperables, RBAC por operación, concurrencia y recarga real |
| PERSIST-07 | Pendiente | UAT conectada y autorización de publicación |
## PERSIST-02: contrato de asignación
- El esquema actual t2.loads tiene id, fleet_unit_id, previous_load_id y assigned_driver_profile_id, pero no estado/version/capacityRevision; el read model P02 es prospectivo, no una proyección disponible. A3 READ tampoco entrega lote/demanda con revisiones ni relación de reserva con carga. No inventar datos desde MOCK, nombres, densidades QA ni IDs comerciales.
- Una propuesta usa un assignment_id y una reserva multilínea, incluso distintos lotes para la misma demanda, con clave de solicitud estable. Reutiliza validaciones P01, comprueba IDs explícitos, identidad de origen/revisión, carga editable y versión. Una revisión de capacidad no equivale a capacidad aprobada: servidor debe calcularla bajo lock con reglas ratificadas, sin aceptar equivalencias implícitas de aves/jabas/kg. El resultado siempre es PENDING_SERVER_ATTESTATION; PROPOSE_ASSIGN_AND_RESERVE no es endpoint habilitado.
- Futuro comando único: autenticar identidad y sesión, verificar permisos por carga/ámbito y fuentes, bloquear carga/demanda/bucket, validar capacidad y estados, escribir reserva + vínculo + recibo + auditoría en una transacción. Ante cualquier error rollback integral. Nunca encadenar RESERVE actual y un segundo POST de asignación. Cancelar/reasignar requieren contrato y transacción separados, conservar historia; no liberar tras AUTHORIZE/DEPART mediante UNDO.
- Pendientes P02 antes de implementación SQL: matriz de permisos de asignar/cancelar/reasignar, capacidad real y excepción de sobrecarga, identidad comercial por línea y lote, modelo de secuencia y estado de carga, recibo consultable actor/request_key y recuperación tras recarga. P06 grants actuales no contienen permiso de inventario/asignación; no reutilizar transfer.record como sustituto.
- Prueba pura de propuesta y rechazo de proyección ambigua, versiones obsoletas, falta de capacidad versionada, stock temporal, unidades incompatibles, saldos agregados, lotes y líneas erróneas. Sin efecto lateral. CI conserva suite P01 y build standalone; no modificar UI ni habilitar A3.
## Backlog y condiciones de liberación
#51 A3: configuración corregida pero último READ 503 sin causa definitiva; flag false reportado por TI y SQL OFF/NOLOGIN/0 grants/0 auditorías al cierre. #41 SharePoint diferido; hardware/QA balanzas independiente; G4 JWT tres generaciones pendiente; A2 QA05 excepción TI; respaldo restaurable no acreditado. Mantener #50 y #53 draft hasta gates. Sin cambios remotos, sin producción, sin auto-deploy.
