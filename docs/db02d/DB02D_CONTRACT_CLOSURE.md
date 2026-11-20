# DB-02-D | Cierre de contratos y condiciones de avance T2

> **ADENDA FUNCIONAL DB-02-E (2026-11-20):** [Respuestas y límites P01/P02/P06](../db02e/DB02E_CLIENT_ANSWERS_20261120.md) ratifican control **jabas y cantidades por producto**, saldos separados por condición/procedencia cuando afecten disponibilidad comercial y **Auxiliar o Chofer** como registrador posible de transferencias. El **Administrador existente** asignará permisos, sin nuevo `app_role`. **No** se ha definido de forma inequívoca que «cantidades» = aves para todos los productos, ni la política de kg, catálogo de condición, registrador del certificado digital o RLS operativa. Gates siguen OPEN y staging/migración NO-GO.


**Fecha:** 2026-11-20, Perú.  
**Estado:** **CONTRATOS RECONCILIADOS Y GATES DOCUMENTADOS; NO-GO PARA MIGRACIÓN/INTEGRACIÓN PRODUCTIVA**. «Cierre» designa el cierre del *análisis de lo conocido*, no la ratificación de las reglas pendientes.  
**Alcance:** T2 Aveliza. Sin operaciones SQL, datos productivos, nuevas políticas RLS, roles, hardware, SharePoint ni despliegues.

## 1. Línea de base y evidencia

- [DB-02-A: esquema SQL protegido, sin migración](../db02a/DB02A_SCHEMA_AND_SECURITY_DESIGN.md); [DB-02-B: movimientos atómicos/conciliación/idempotencia solo QA](../db02b/DB02B_TRANSACTIONS_RECONCILIATION_IDEMPOTENCY.md); [DB-02-C: permisos simulados, corrección por cantidades, frontera comercial](../db02c/DB02C_AUTHORIZATION_CORRECTIONS_QA.md).
- CI previa DB-02-C [SUCCESS 44803654895](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44803654895). Este PASS es PostgreSQL 17 **desechable**, con perfiles, cargas, permisos y pedidos **inventados**, nunca el Supabase de cliente.
- [DB-01.2: segunda salida](../WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md), [DB-01.3: transferencia directa](../WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md), [DB-01.4-C: vacío manual, sin nuevos roles, offline backlog](../WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md).
- [F2-MOVEMENTS-01C §13.4: correcciones de pesadas con descendientes](../F2_MOVEMENTS_01C_FUNCTIONAL_ALIGNMENT.md), [fuente ventas](../WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md), [frontera comercial](../db02c/DB02C_SHAREPOINT_INTEGRATION_BOUNDARY.md).
- Registro de gates para auditoría: [`readiness-gates.json`](../../tools/db02d/readiness-gates.json), estado inicial **NO-GO**. Se requiere evidencia humana explícita antes de cambiar un gate.

## 2. Matriz de certezas — NO confundir pruebas con autorizaciones

| Nº | Hecho y fuente | Certidumbre | Consecuencia |
|---|---|---|---|
| C1 | Un `id_carga` nuevo por salida. Puede salir C-002 sin liquidar C-001 tras retorno, transferencia total a Fijo **o** C-002, sin duplicación, Auxiliar autoriza | **CONFIRMADO** | Liquidación independiente del retorno y autorización. |
| C2 | Transferencia directa C-001→C-002 por **cantidades**, sin pesada nueva. Descarga a Fijo en sede **con pesada real** | **CONFIRMADO** | No crear una pesada de transferencia imaginaria. |
| C3 | El cliente certifica físicamente que el camión está vacío | **CONFIRMADO** | No reemplaza conciliación del remanente registrado ni equivale a aprobación Auxiliar. Identidad de certificador y forma de evidencia **ABIERTAS**. |
| C4 | Recolocación de devoluciones: chofer desde celular por cantidades; CONTROL solo repesada sin efecto contable | **CONFIRMADO** | No tocar saldo por CONTROL; online en primera versión. |
| C5 | Conservar enum de roles actual; offline al backlog | **CONFIRMADO** | No añadir `auxiliar` ni otros valores `app_role`; operación online con control de reintentos. |
| C6 | Pedidos de venta: listas SharePoint TBR_CLIENTES/DETALLE, ID externo Graph literal, join por Title solo cuando unívoco, seis cantidades independientes; Estado_venta=Confirmado es elegibilidad comercial | **EVIDENCIA TÉCNICA/FUNCIONAL** | Nunca inferir autorización de salida, ni hacer FK con rutas/compras T1. |
| C7 | F2-MOVEMENTS-01C §13: corrección de valores y de identidad de pesada tienen tratamientos distintos, autoridad mayor con descendientes o día cerrado | **CONTRATO FUNCIONAL DOCUMENTADO PARA PESADAS** | No aplicar automáticamente a compensaciones de inventario por cantidades sin validar diferencias. |
| C8 | DB-02-B/C demuestra en QA transacciones, idempotencia y una compensación sencilla T2→T2 | **QA AISLADA ÚNICAMENTE** | No significa ledger aprobado, RLS operacional ni seguridad con JWT Supabase. |

## 3. Correcciones: reconciliación de contratos sin extrapolación

| Clase / situación | Comportamiento funcional documentado | Estado para T2 persistente |
|---|---|---|
| Error **de valor** de una pesada: kg, aves, jabas, envase | Anular conservando evidencia original; crear sustituta vinculada; mantener descendientes; redirigir resolución histórica y recalcular mermas vinculadas | Documentado en **F2-MOVEMENTS-01C §13.4**; falta definición de transacciones, efectos de stock y permisos reales |
| Error **de identidad** de una pesada: lote, producto, origen, destino | Mostrar cadena afectada; anular **explícitamente** en orden inverso de dependencias y volver a crear cadena válida, conservando historia; ninguna cascada automática sin autorización | Documentado en **F2-MOVEMENTS-01C §13.4**; implementación segura pendiente |
| Pesada con descendientes | Autoridad mínima Supervisor Logístico; trazabilidad actor/motivo/fecha | Confirmado en documento funcional de pesadas; **persona real y cuenta/permiso dentro de roles actuales pendientes** |
| Día cerrado | Se necesita nivel superior al Supervisor para anular | Documentado en F2; no existe asignación concreta a cuenta dentro de los cinco roles |
| Error en **transferencia T2→T2 solo por cantidades** antes de certificar/salir y sin descendientes | DB-02-C ensayó compensación no física, requiere solicitud+aprobación de otra persona; original se conserva | **PROPUESTA/QA**, no convertir automáticamente en norma de corrección general |
| Transferencia ya consumida por otra carga/entrega, C-002 ya salió, existe vacío certificado o día cerrado | DB-02-C **rechaza** modificación; necesita decisión de tratamiento excepcional con historial | **PENDIENTE**; no permitir bypass a cargo de `administrator` por su rol a secas |
| Recalcular merma | Para dos pesadas reales comparables, `final - inicial`, signo negativo si pérdida; porcentaje sobre peso inicial según F2 §13.5 | No imputar kg a traspasos de jabas ni crear movimientos de stock por merma calculada |

**Advertencia de coherencia:** la reconciliación DB-02-B `reconciliation_differences()` no conoce compensaciones; la DB-02-C `reconciliation_differences_c()` las conoce para la **granularidad ficticia producto+unidad+ubicación**. Ninguna es un libro de stock real. Asimismo, el «evidence ready» del viaje anterior de DB-02-B usa conciliación **global** QA y no debe adoptarse como condición de autorización productiva por carga.

### Requisitos propuestos antes de escribir una RPC auténtica

1. Documento específico de `saldo` que identifique dimensiones y unidades válidas por producto, condición, procedencia, material y fecha; sin mezclar jabas/aves/kg.
2. Registro auditable de origen, destino, certificado físico de vacío, usuario que capturó, supervisor que autorizó y estado de transferencia.
3. Máquina de estados formal para pedidos confirmados, cargas, retenciones, movimientos, anulación, corrección y cierre; regla expresa ante descendientes y día cerrado.
4. Motor transaccional de idempotencia que verifique **actor real** del token, cuenta activa, rol/permiso y asignación a carga.
5. Reconciliación de saldos **por carga/producto/unidad/condición según aprobación**, idempotente frente a retry y concurrencia; bloqueo de salida si falta un producto, una evidencia o permiso.
6. Una transferencia compensada no se reetiqueta como movimiento físico de regreso; una devolución física real se registra como evento distinto, con evidencia propia según proceda.

## 4. Matriz de responsables — sin asignar por suposición

| Acción | Responsable funcional | Cuenta técnica confirmada | Estado |
|---|---|---|---|
| Certificar camión físicamente vacío | **Cliente** | No identificada; podría registrarlo otra cuenta distinta del certificador | Parcial |
| Autorizar salida | **Auxiliar** | No identificada en Supabase; NO crear nuevo rol ni dar permiso a todos los `administrator` | Abierto |
| Registrar recolocación/devolución desde celular | **Chofer** | `driver` existe, asignación **por carga T2** no está confirmada | Parcial |
| Transferir C-001→C-002 | No confirmado | No confirmado | Abierto |
| Registrar pesada en sede | Personal autorizado de sede, cargo no confirmado | No confirmado; además HW04/HW05 pendientes | Abierto |
| Solicitar corrección | Según evento y ámbito, reglas por confirmar | No confirmado | Abierto |
| Autorizar corrección con descendientes o día cerrado | Supervisor Logístico / nivel superior según F2 | No mapeado a `app_role` existente ni cuenta | Abierto |
| Liquidar | Función aún por determinar | No confirmado | Abierto |
| CONTROL | Auditoría física, responsable individual por determinar | No confirmado; nunca da permiso de salida | Abierto |

Los roles existentes corroborados por metadatos de la base son `administrator`, `buyer`, `t1_programmer`, `driver` y `qa_viewer`. **Se conservarán**, pero no basta nombrarlos para conceder una facultad funcional. Una cuenta concreta y su alcance deben ser aprobados por TI/cliente. No consultar ni publicar IDs, correos, nombres o secretos de usuarios reales en este registro.

## 5. Granularidad de saldo — decisión faltante prioritaria

| Propiedad | ¿Se sabe? | Pregunta concreta de aceptación |
|---|---|---|
| Producto y catálogo | Catálogo T1 existe; mapping T2 no ratificado | ¿Qué identificador único puede garantizar equivalencia entre T1 y T2? |
| Jabas | Cantidades móviles confirmadas | ¿Es siempre entera y única por tipo de producto o incluye envases retornables como saldo separado? |
| Aves | Existen registros en pesadas | ¿Se controlan aves además de jabas en devolución/transferencia? ¿Qué pasa con mortandad? |
| Kg | Peso realmente medido en operaciones con balanza | ¿Qué peso conserva una transferencia de solo cantidades y cómo diferenciar histórico/estimado/medido? |
| Condición / dimensión | Calidad/estados pueden cambiar, mezclas existen | ¿Con qué campos se bloquea compensación entre saldos incompatibles? |
| Procedencia | Pesadas pueden tener `id_lote`, `id_ticket`, `id_pesada_origen` | ¿Qué se preserva tras mezcla o recolocación? |
| Regla de saldo cero | Cliente certifica físicamente vacío | ¿Qué combinación de saldos registrados se debe verificar contra certificado antes de autorizar C-002? |

**No convertir estas preguntas en nuevas columnas productivas aprobadas.** Hasta respuesta, DB-02-A conserva estructura protegida y DB-02-B/C son modelos de prueba.

## 6. Integración comercial — frontera intacta

- SharePoint `TBR_CLIENTES` cabecera y `TBR_CLIENTES_DETALLE` detalle; IDs Graph literales, `Title` como vínculo funcional validado único, no PK. Las seis cantidades Confirmado/Preventa se interpretan según DataCards; no usar fallback.
- `Estado_venta = Confirmado` significa elegibilidad **por estado**, no salida aprobada. Dos clientes pueden compartir dirección y siguen siendo dos pedidos/pesadas/entregas.
- Caso provincia con cliente genérico descuenta de carga asociada; comprador final y regularización siguen abiertos.
- La fuente SharePoint es mutable incluso tras confirmación; aprobación del snapshot/versionado y reconciliación ante cambio son gates; no convertir `Graph PATCH` en efecto colateral.
- El spike Graph existente fue diagnóstico, no sincronización con completitud garantizada. No replicar datos reales de clientes a staging.

## 7. Qué se puede y qué no se puede cerrar en DB-02-D

**Cerrado como trabajo de preparación:** inventario de condiciones y responsables, distinción entre reglas ya confirmadas vs. experimentos, elección propuesta de staging, revisión de seguridad y secuencia de migraciones/QA/rollback (documentadas en [runbook](DB02D_STAGING_RUNBOOK.md) y [checklist](DB02D_RELEASE_GATES.md)).

**No cerrado funcionalmente:** granularidad/stock real, identidad técnica Auxiliar, correcciones con descendientes en persistencia, corrección después de salida, sync de pedidos y provincia, política de liquidación, entorno autorizado y su costo. No afirmar `READY FOR MIGRATION`.

**Decisión operativa:** mientras el manifiesto marque bloqueo, no ejecutar `supabase db push`, `apply_migration`, `execute_sql` de escritura, `CREATE POLICY`, RPC o migración en el proyecto real. No fusionar los prototipos QA a `development` como habilitación de producción.

## 8. Referencias para revisión funcional

- [F2-MOVEMENTS-01C, §13.4–13.5](../F2_MOVEMENTS_01C_FUNCTIONAL_ALIGNMENT.md): clase de corrección, descendientes, niveles de autoridad y merma.
- [DB-02-C](../db02c/DB02C_AUTHORIZATION_CORRECTIONS_QA.md): prototipo limitado, identidad falsificable de QA, corrección compensatoria.
- [DB-01.4-C](../WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md): roles actuales, certificado de vacío, offline.
- [DB-02-D staging](DB02D_STAGING_RUNBOOK.md): topología recomendada y no despliegue.
