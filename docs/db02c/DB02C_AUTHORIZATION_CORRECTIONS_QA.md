# DB-02-C | Contrato de autorizaciones, correcciones e integración (QA aislado)

> **CONTINUIDAD DB-02-D (2026-11-20):** [Contrato de decisiones pendientes](../db02d/DB02D_CONTRACT_CLOSURE.md) y [plan aislado staging/rollback](../db02d/DB02D_STAGING_RUNBOOK.md) muestran por qué el PASS de DB02-C **no habilita** migraciones ni RLS productivas. El contrato de correcciones de pesadas de F2-MOVEMENTS-01C §13.4 (valores e identidad, descendientes y día cerrado) **no es idéntico** a la compensación QA de transferencia por cantidades. `readiness-gates.json` declara **NO-GO** hasta evidencias y aprobaciones. Solo planificación, sin nuevos roles ni escrituras.


> **QA aislada verificada (2026-11-20):** [GitHub Actions #44803654895](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44803654895) **SUCCESS**. PostgreSQL 17 descartable ejecutó DB-02-A/B/C, permisos cerrados, saldos/idempotencia DB02B, denegaciones por actor y carga, aprobación simulada del Auxiliar, corrección compensatoria y preservación histórica. Esta ejecución **NO** demuestra autenticación Supabase real, permisos RLS productivos ni corrección general tras salida/cierre.

**Fecha:** 2026-11-20 (Perú).  
**Estado:** **IMPLEMENTACIÓN QA EXPERIMENTAL — NO APROBACIÓN PRODUCTIVA**.  
**Base:** [DB-02-B](../db02b/DB02B_TRANSACTIONS_RECONCILIATION_IDEMPOTENCY.md), [DB-01.4-C](../WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md), [R2.1](../WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md), [conciliación de movimientos 01C](../F2_MOVEMENTS_01C_FUNCTIONAL_ALIGNMENT.md).

**Prohibiciones:** no crear valores nuevos en `app_role`; no ejecutar migraciones, SQL ni RLS en Supabase real; no abrir `GRANT` a `anon` o `authenticated`; no desplegar Edge Functions, conectores, HMI, balanzas, Hostinger ni frontend; no operar offline (backlog). Datos, actores y permisos son 100 % sintéticos.

## 1. Decisiones heredadas y frontera exacta

| Regla | Estado | Alcance en DB-02-C |
|---|---|---|
| Un nuevo `id_carga` por salida, aun si la anterior está sin liquidar | Confirmada | Preservada en esquema DB-02-A/B; no se altera |
| C-001 retornada + remanente completo a un único destino Fijo o C-002 + cliente certifica vacío | Confirmada | Continúa siendo gate de elegibilidad; certificación distinta de saldo lógico |
| Auxiliar autoriza salida | Confirmada | **Se simula** capacidad scoped `DEPARTURE_APPROVE`; identidad/rol técnico reales pendientes |
| Mantener solo los cinco roles actuales | Confirmada | No se modifica `public.app_role`; simulador de permisos por usuario+carga |
| Directa T2→T2 por cantidades sin nueva pesada | Confirmada | Corrección QA limitada **exclusivamente** a estas transferencias de cantidad |
| CONTROL es repesada sin efectos | Confirmada | Sin cambios ni intervenciones de CONTROL |
| Correcciones de pesada: historia, motivo, actor, sustitución y descendientes según naturaleza del error | Alineación F2-MOVEMENTS-01C | DB-02-C **no implementa** toda esa política: demuestra un caso pequeño sin descendientes |
| La modificación funcional de Supervisor en Aveliza no reescribe SharePoint | Documentada | Contrato de integración permanece read-only (sin Patch/Graph writes) |

## 2. Modelo experimental de autorización, sin roles nuevos

Las identidades ficticias se ubican en `t2_qa.mock_actors` con nombres **exactos** de los cinco roles existentes: `administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer`. Esta tabla solo existe en PostgreSQL descartable, no representa `public.app_role` real.

Una segunda tabla de QA `mock_action_permissions` concede de modo sintético cuatro acciones con alcance **por carga y actor**:

| Capacidad simulada | Requisito lógico | Qué no habilita |
|---|---|---|
| `TRANSFER_RECORD` | Persona activa y permiso explícito sobre C-001 | No convierte a todos los `driver` en autorizadores; no aplica a Fijo con pesada |
| `CORRECTION_REQUEST` | Actor autorizado solicita corregir movimiento de su carga y registra motivo | No aplica modificación de saldo |
| `CORRECTION_APPROVE` | Otra persona autorizada aprueba corrección | No puede autoaprobarse; no significa permiso productivo |
| `DEPARTURE_APPROVE` | Persona autorizada sobre C-002 y evidencias del viaje anterior completas | No implica salida física, cierre de C-001 ni mapeo real del cargo Auxiliar |

La autorización del prototipo **no es autenticación segura**. `p_actor uuid` es un argumento de una función de QA, **potencialmente falsificable** si se expusiera. No se expone: el esquema `t2_qa` carece de grants/policies a clientes. Para producir esto con Supabase, la identidad debe provenir del JWT **verificado por el servidor**, no de un ID enviado por cliente, y vincularse con permisos vigentes administrados por servidor. Un `authenticated` genérico o el rol `administrator` por sí solos no equivalen a Auxiliar funcional.

El catálogo real de cuentas Auxiliar y responsable de transferir/anular **sigue pendiente**. Los actores QA (incluido un falso administrador con permiso de salida) no son una decisión de quién aprueba en producción.

## 3. Corrección QA inmutable y compensación no física

### 3.1 Por qué no se añade otra fila a `t2.movements` para deshacer un error

Una transferencia equivocada por cantidades **no es sinónimo de un nuevo movimiento físico de regreso**. Crear otro `t2.movements` invertiría falsamente origen y destino, violando la trazabilidad «una pesada/un movimiento físico» ya acordada. Por eso, el prototipo de QA usa dos tablas **separadas**:

- `t2_qa.correction_requests`: referencia única al movimiento físico original, motivo, actor y fecha. Un reintento idéntico mantiene el mismo ID de solicitud; una solicitud distinta sobre el mismo movimiento no genera dos procesos paralelos.
- `t2_qa.correction_applications`: aprobación de **otra** cuenta ficticia, fecha y vínculo a la solicitud; `PRIMARY KEY(correction_request_id)` impide aplicar la misma compensación dos veces.

La función `mock_approve_correction` conserva el movimiento y su línea original, y registra una **compensación lógica** de débito/crédito en las posiciones QA, sin inventar una carga, viaje, entrega ni pesada nueva. La proyección `reconciliation_differences_c()` reconstruye saldo desde aperturas ficticias + movimientos físicos QA + compensaciones aprobadas. La función DB-02-B anterior, que no conoce compensaciones, **no sirve** para conciliar correcciones y no debe utilizarse con este historial.

### 3.2 Restricciones intencionalmente severas

Se **rechaza** la compensación cuando: el movimiento original no es directo T2→T2 de cantidades, tiene más de una línea, falta saldo equivalente en destino, el cliente certificó el camión origen vacío, el viaje nuevo fue autorizado, o existen movimientos posteriores que salieron del destino. Se bloquea también solicitud/aprobación por actores sin permiso o la autoaprobación.

Estas restricciones son **prudencia temporal de QA**, no una política de negocio aprobada para todas las correcciones. La validación F2-MOVEMENTS-01C distingue corrección de valores vs. de identidad y tratamiento de descendientes. No implementamos cascadas, reubicación, correcciones de peso, devoluciones, mortandad, liquidación ni reapertura de salidas. Si hay descendientes, autorización superior o cierre de día, el prototipo **debe detenerse**.

No se permite aplicar esta función a stock real ni reusar su modelo simplificado `producto + unidad + ubicación` como un ledger productivo aprobado.

## 4. Salida autorizada: decisión vs. evidencia

`t2_qa.mock_approve_departure` realiza un **simulacro**: valida permiso explícito activo `DEPARTURE_APPROVE` del actor sobre C-002, vínculo C-001→C-002, retorno y remanente conciliado/certificado mediante `second_departure_evidence_ready`, luego registra una aprobación QA en `t2.departure_approvals`. Repetir la misma aprobación por el mismo actor devuelve el ID, sin duplicar fila; un actor distinto no se apropia de ella.

No equivale a registrar **salida física**; no asigna permisos reales al Auxiliar y no verifica pedidos externos completos. **No** considera `Estado_venta = Confirmado` suficiente para salir.

La consulta de elegibilidad heredada DB-02-B comprueba conciliación **global** de la BD QA, no una garantía productiva por carga. Si hay compensaciones no triviales, se requiere rediseñarla para incluir su proyección y estados de corrección en DB-02-D. No debe confundirse un PASS aislado con autorización productiva segura.

## 5. Archivos entregados

- [DB02C_QA_AUTH_CORRECTIONS_DO_NOT_APPLY.sql](DB02C_QA_AUTH_CORRECTIONS_DO_NOT_APPLY.sql) — **SQL con fusible de abortado**: 4 tablas QA, 6 funciones SECURITY INVOKER, 4 ENABLE RLS + 4 FORCE RLS, 0 GRANTS/POLICIES y `ROLLBACK`.
- [Fixture de roles y cargas sintéticas](../../tools/db02c/isolated-actors-fixture.sql).
- [Pruebas de permisos, correcciones y aprobación](../../tools/db02c/isolated-authorizations-corrections.sql).
- [Verificador estático](../../tools/db02c/verify-qa.cjs).
- [Pruebas comerciales sintéticas](../../tools/db02c/commercial-contract.qa.cjs).
- [Workflow CI aislado](../../.github/workflows/t2-db02c-isolated.yml) que compila DB-02-A/B/C y ejecuta nuevamente DB-02-B, luego DB-02-C en **PostgreSQL 17 desechable**, sin secretos de cliente.
- [Contrato comercial de integración](DB02C_SHAREPOINT_INTEGRATION_BOUNDARY.md).

## 6. Matriz de aceptación prevista

| Prueba | Condición | Resultado esperado |
|---|---|---|
| C-01 | `qa_viewer` intenta transferir | Rechazar, sin saldos cambiados |
| C-02 | Chofer intenta aprobar salida sin permiso | Rechazar |
| C-03 | Actor inactivo con permiso simulado intenta aprobar | Rechazar |
| C-04 | Actor con capacidad explícita y evidencia del viaje anterior completa | Aprobar simuladamente una sola vez |
| C-05 | Reenvío de autorización por el mismo actor | Igual ID, sin segunda aprobación |
| C-06 | Solicitante sin capacidad pide corregir | Rechazar |
| C-07 | Corrección idéntica reintentada | Mismo ID de solicitud; motivo diferente con misma clave se rechaza |
| C-08 | Solicitante intenta aprobar su propia corrección | Rechazar aun con capacidad simulada |
| C-09 | Otra persona autorizada aprueba una compensación de movimiento elegible | Aprobar una vez, descontar destino/acreditar origen sin añadir movimiento físico |
| C-10 | Segunda aprobación de la misma compensación | No volver a modificar saldo |
| C-11 | Compensación con original conservado y nuevo movimiento posterior | Historial preservado, nuevo ID y conciliación correcta |
| C-12 | Corrección posterior a certificación de vacío / salida aprobada | Rechazar |
| C-13 | Cliente `Confirmado` con IDs técnicos y seis cantidades independientes | Transportar literales, **sin** aprobar despacho |
| C-14 | `Pre-venta`, título duplicado o detalle huérfano | No tratar como vínculo comercial válido sin diagnóstico |
| C-15 | Esquemas privados y funciones QA | `anon`/`authenticated` sin permisos, ningún POLICY/GRANT nuevo |

## 7. Bloqueantes antes de cualquier ejecución en Supabase

1. **Actor de Auxiliar y responsables reales:** identificar usuario/cuenta existente y capacidad de salida, transferencia, control, revisión y liquidación, sin crear nuevos valores `app_role`.
2. **Correcciones reales:** diferencias entre error de valor, identidad, descendientes y cierre diario; acuerdo de Supervisor/autoridad superior; anulación-reemplazo, motivo y evidencia, sin inventar traslado físico.
3. **Saldo real:** producto, condición, procedencia, jabas/aves/kg, mezclas y cómo derivar un cero confiable. Los kg solo se consideran medidos si hay báscula real.
4. **Comercial:** reconciliación de cabecera y detalle SharePoint por IDs y `Title`, `Confirmado` no es salida autorizada, cliente genérico provincia pendiente de comprador/documentación.
5. **Seguridad:** usar `auth.uid()` validado por servicio/RLS, cuenta activa, objeto asignado, versiones y bloqueo; prohibir `SECURITY DEFINER` expuesto y `service_role` en cliente.
6. **Ambiente y hardware:** staging aislado autorizado por TI/Data, pruebas de roles con datos sintéticos, HW04/HW05 antes de capturas físicas reales. La integración sin conexión permanece en backlog.

**Veredicto:** DB-02-C **demostración técnica aislada**, con pendientes de integración comercial, permisos productivos y correcciones complejas. La rama no debe fusionarse a `development` hasta superar revisión de seguridad y aprobación funcional.
