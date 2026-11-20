# DB-01 | Contrato funcional y modelo conceptual T2 para futura persistencia Supabase

> **DB-01.4-B — MATRIZ DE SALDOS/ESTADOS/PERMISOS (2026-11-20):** Nuevo [contrato propuesto DB-01.4-B](WAREHOUSE_T2_DB014B_BALANCES_STATES_PERMISSIONS.md): 18 casos de aceptación, saldos separados por cantidades y pesos reales, estados de retorno/transferencia/liquidación modelados independientemente y permisos por acción/carga. Se verificaron metadatos reales de roles Supabase y flota/choferes en solo lectura; **no existe cargo Auxiliar en `app_role`**. Requiere aprobación P0 de granularidad, cero, actores, correcciones y sincronización antes de SQL operativo.

> **MODELO LÓGICO CANDIDATO DB-01.4 (2026-11-20):** [WAREHOUSE_T2_DB014_LOGICAL_DATA_MODEL_DRAFT.md](WAREHOUSE_T2_DB014_LOGICAL_DATA_MODEL_DRAFT.md) propone cargas por salida, movimientos físicos con cantidades tipadas, evidencia de peso solo cuando existe pesada real, CONTROL segregado, devoluciones, referencias comerciales y auditoría. La transferencia directa de remanente T2→T2 usa **cantidades registradas sin pesada obligatoria** según [decisión DB-01.3](WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md). Es un documento conceptual, sin tablas, saldos/ledger implementados ni aprobación de migraciones.


> **DB-01.3 — MOVIMIENTOS Y SALDOS (2026-11-20):** Ver [WAREHOUSE_T2_DB013_MOVEMENTS_AND_BALANCE_TRANSFERS.md](WAREHOUSE_T2_DB013_MOVEMENTS_AND_BALANCE_TRANSFERS.md). Se separan retorno físico, traslado de saldo, conciliación, autorización del Auxiliar, salida de carga distinta y liquidación independiente; CONTROL es repesada sin movimiento. El contrato es **conceptual candidato**: no hay tablas, ledger ni saldos T2 aprobados y su migración continúa bloqueada por decisiones funcionales y seguridad.

> **REGLA CONFIRMADA DB-01.2 (2026-11-20):** Permitida una nueva carga/salida **sin liquidar la anterior**, **solo** si el viaje anterior retornó y su saldo fue transferido y registrado por completo en Fijo o en la nueva carga sin duplicarlo. Cada salida conserva su **propio** `id_carga`; el Auxiliar aprueba la nueva salida según respuesta del proyecto. Ver [WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md](WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md). La definición de estados, evidencia/pesaje de la transferencia, autorización de traslado y saldo contable sigue en diseño; esta confirmación no permite migraciones productivas.


> **ADENDA DB-01.1 (2026-11-19):** [WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md](WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md) establece **nueva carga/id_carga para cada salida**, **una pesada operativa y entrega por pedido**, merma firmada negativa `final−inicial` para puntos comparables (100→97 = −3 kg/−3 %), y **CONTROL como repesada separada sin movimiento ni impacto operativo**. La condición de permitir segunda salida con la primera sin liquidar (tras retorno y traslado de saldo) es **propuesta por ratificar**. Cualquier modelo anterior que trataba recarga como misma `id_carga` hasta liquidar, o aplicaba «toda lectura de balanza equivale a movimiento», queda superado por esta adenda. La máquina de estados y FKs siguen sin aprobar.

**Fecha:** 2026-11-19  
**Estado:** DISEÑO DOCUMENTADO / LISTO PARA REVISIÓN FUNCIONAL — **NO APROBADO PARA DB-02**  
**Ámbito:** Fase 2, Despacho T2, almacén móvil, cargas, asignaciones, movimientos y evidencia de pesadas.  
**Supabase inspeccionado en solo lectura:** tvwjtuotawpamkgtiote (PostgreSQL 17.6).  
**Rama:** docs/phase2-t2-db01-functional-contract.

**Seguimiento DB-01.1:** las decisiones prioritarias se han revisado documentalmente; ver [WAREHOUSE_T2_DB011_PRIORITY_RESOLUTION.md](WAREHOUSE_T2_DB011_PRIORITY_RESOLUTION.md). Las invariantes confirmadas no resuelven las cardinalidades de PSD-101 ni la fórmula de merma. **NO GO** para DDL operativo hasta recibir las validaciones funcionales y definir staging.


> DB-01 no modifica ni define un esquema SQL final. Las entidades y campos que aparecen como CANDIDATO son hipótesis de modelado sometidas a aprobación, no tablas ni permisos implementados. No se ha escrito ninguna fila en Supabase.

## 1. Objetivo y decisiones de modelado del checkpoint

DB-01 busca un **modelo verificable y trazable a la fuente funcional**, no adelantar DDL. El centro de la operación T2 debe ser el almacén móvil/carga y sus movimientos reales, no una «recepción» de Pedido de Compra como raíz universal.

**Corrección del discovery anterior:** docs/WAREHOUSE_T2_SUPABASE_FOUNDATION_AUDIT.md enumeraba `warehouse_t2_receptions` como primera tabla candidata. Esa idea **NO está confirmada como agregado raíz**. Solo podría modelarse como recepción específica dentro de un movimiento si el funcional confirma ese alcance. No copiarla a DB-02 como hecho.

### Jerarquía de evidencia

- **CONFIRMADO FUNCIONALMENTE**: la fuente referida lo declara confirmado, como R2.1 o reconciliación 2026-10-27.
- **DESCRITO POR LA GUÍA**: narración de la guía sin aprobación inequívoca de implementación.
- **VERIFICADO TÉCNICAMENTE**: inspección read-only del esquema/RPC o del código QA existente.
- **CANDIDATO**: propuesta conceptual para diseñar, no aprobación de cardinalidades, estados o tablas.
- **PENDIENTE**: decisión necesaria de negocio, seguridad o integridad antes de migraciones.

Prioridad documental: conciliación y guía 2026-10-27 para hechos funcionales; R2.1 para invariantes confirmadas; v11/rebaseline para límites; archivos QA solo como evidencias de UI y fórmula ilustrativa, nunca como reglas productivas.

## 2. Hechos funcionales que el modelo debe respetar

| ID | Regla y estado | Implicación DB-01 |
|---|---|---|
| F-01 | **CONFIRMADO:** una pesada evidencia un movimiento físico real; no se crean nuevas pesadas por distribuir jabas administrativamente. | Separar **movimiento** de **asignación** y de **evidencia de pesada**. |
| F-02 | **CONFIRMADO:** cross-dock T1 → T2 reutiliza una única pesada física como evidencia del traslado, sin doble pesaje ni doble contabilización. | Modelar un movimiento con extremos explícitos; sus efectos futuros de inventario no duplican evidencia. |
| F-03 | **CONFIRMADO / conciliación:** la identidad funcional del almacén móvil es id_carga; placa, unidad y ruta son contexto, no su identidad intercambiable. | No utilizar `fleet_units.plate` ni `routes.id` como PK de carga T2. |
| F-04 | **CONFIRMADO:** el móvil abre en EN CARGA y se cierra tras aprobar la liquidación; DEVOLUCIONES se menciona como estado. | Distinguir estado del móvil y estado de sesión de carga; máquina completa PENDIENTE. |
| F-05 | **CONFIRMADO:** una unidad T2 puede volver a cargar en una misma ruta o iniciar otra; una placa no distingue viaje/sesión. | Es necesaria una identidad operativa repetible; su representación separada como sesión es CANDIDATO. |
| F-06 | **DESCRITO POR GUÍA (P-A1):** lista representa CARGA/móvil y cada fila una ASIGNACIÓN. La UI propone carga/pedido activos y cambiarlo muestra aviso. | Las siete listas HMI son paneles, no siete tablas ni máximo de siete cargas. |
| F-07 | **DESCRITO POR GUÍA (P-A2/P-A3):** captura directamente contextualizada con carga/asignación; anuladas no suman; promedio ponderado. | No promover a producción una pesada suelta creada para asignarse después, aunque la QA actual lo permita. |
| F-08 | **CONFIRMADO:** anular y volver a pesar no elimina la pesada histórica; si salió la ruta o peladero recibió, se exige autorización superior. | Auditoría inmutable, motivo, evento de anulación y vínculo con reemplazo, sujeto a permisos por definir. |
| F-09 | **CONFIRMADO:** devolución parcial/total y recolocación operan sobre el T2; una devolución de cliente puede no tener pesada. | Un movimiento no requiere siempre evidencia de balanza. |
| F-10 | **CONFIRMADO de dominio:** Pedido de Venta con Estado_venta exactamente Confirmado cumple **criterio local de estado**. | No equivale a pedido aprobado ni a autorización de salida. Fuentes externas SharePoint requieren contrato propio. |
| F-11 | **CONFIRMADO en rebaseline:** compras/cargas parciales y reparto entre varios camiones son posibles; proveedor REDONDOS niveles 0,1,2 y aves/jaba pueden variar. | No fijar pedido → una carga ni producto → una única dimensión/proveedor sin aprobación. |
| F-12 | **PENDIENTE:** merma CRG-03 tiene contradicción de signos entre fórmula y cuadre; tolerancia es propuesta. | Sin columnas calculadas definitivas de merma o liquidación hasta resolver AMB-02. |

**Trazabilidad funcional:** docs/WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md (REC-01 a REC-09, AMB-01 a AMB-05); docs/WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md; docs/WAREHOUSE_T2_REBASELINE_V11.md; docs/WAREHOUSE_T2_WEIGHING_LISTS_CONTRACT.md.

## 3. Modelo conceptual propuesto (sin tablas ni FKs T2)

~~~mermaid
flowchart TB
  F[Unidad fisica T2 / placa]
  C[Carga movil T2: id_carga]
  S[Sesion de carga - candidato]
  A[Asignacion a carga - fila de lista]
  M[Movimiento fisico origen a destino]
  E[Evidencia de pesada contextual]
  V[Evento de anulacion / correccion]
  L[Liquidacion y cierre de carga]
  T1[Contexto T1: Pedido Compra / Ruta / Linea]
  PV[Pedido Venta externo Confirmado: SharePoint]
  F -. contexto, no identidad .-> C
  C --> S
  C --> A
  S -. contexto, cardinalidad pendiente .-> M
  A -. vinculacion pendiente PSD-101 .-> M
  M --> E
  E -. anulacion / nueva evidencia .-> V
  C --> L
  T1 -. referencias verificadas .-> M
  PV -. elegibilidad / asignacion pendiente .-> A
~~~

**El diagrama solo expresa conceptos y dependencias de investigación.** Las flechas NO son restricciones de base de datos. La cantidad de sesiones, asignaciones y evidencias por movimiento se definirá formalmente después de resolver las ambigüedades.

### 3.1 Entidades candidatas y granularidad

| Concepto | Grano aspiracional | Identidad y relaciones | Datos mínimos candidatos / límites |
|---|---|---|---|
| **Carga móvil T2** | Una operación de almacén móvil con identidad id_carga (sentido exacto por validar) | id_carga; placa/unidad y ruta son atributos/referencias; no equivalen a PK | Tiempos apertura/cierre, operador, estado y versión; estados detallados PENDIENTES. |
| **Sesión de carga** | Una operación de añadir carga a unidad/ruta | Identidad separada CANDIDATA para distinguir recargas y viajes | Inicio, fin, contexto de ruta, responsable. No identificarla automáticamente con id_carga. |
| **Asignación** | Fila de lista/carga, asociada a contexto comercial | id_asignacion descrito en P-A2, relación a id_carga descrita | Pedido de Venta, producto, jabas, destinatario y ajustes según contrato. PSD-101 puede abarcar pedidos A/B: PENDIENTE cardinalidad. |
| **Movimiento físico** | Un único hecho origen → destino; sin cambios administrativos ficticios | ID único; referencias a carga/sesión/asignación según movimiento | Origen/destino tipados, producto y cantidad, tipo derivado del par de ubicaciones, timestamps, estado de reversión. |
| **Evidencia de pesada** | Una medición física contextualizada para un movimiento | ID por captura; balanza, momento, origen, solicitud única | Bruto, tara, neto, jabas/envases, aves, producto, unidad, fuente, calidad/estado, instantánea de valores. **No operativa hoy**. |
| **Anulación/reemplazo** | Un acto trazable sobre una evidencia/movimiento | ID evento, referencia original y reemplazo distinto | Actor, motivo, autorización si corresponde, tiempo, valores originales intactos. |
| **Liquidación** | Cuadre y cierre aprobado de carga móvil | ID ligado a id_carga (cardinalidad por validar) | Revisión de entregado, devuelto, recolocado, retornado; merma y tolerancia NO definidas. |
| **Solicitud idempotente / auditoría** | Intento único y cambio de estado | UUID solicitado + hash canónico validado en servidor; evento append-only | Respuesta reproducible, actor confiable y fecha, sin confiar en IDs del navegador para roles. |
| **Efectos de inventario / lotes** | Consecuencias futuras de movimientos confirmados | NO DEFINIDO | No crear ledger, saldo, lote mixto o materialización derivada en DB-02 sin F2-LIQ/F2-VAL. |

### 3.2 Atributos de pesada (candidatos, no autorización de captura)

El QA actual tiene `scaleId`, `source`, `capturedAt`, `pesoBruto`, `taraUnitaria`, `cantidadJabas`, `taraTotal`, `pesoNeto`, `avesPorJaba`, `avesTeoricas`, `avesReales`, `product`, `container`, `weighingMode` (CRATED/UNITS_NO_CRATE), y referencia a pesada anulada opcional. Todo eso es **estado QA, no esquema persistente aprobado**. Fuentes: src/features/warehouseT2/types.ts y warehouseT2QaTicketModel.ts.

**Por decidir para operación real:** unidad/dimensiones exactas, peso bruto vs neto real, denominación/precisión de peso, tara de envase, origen de la clasificación/proveedor/niveles REDONDOS, aves por jaba/densidad histórica, pesaje sin envase, negativos, sobrecarga, calidad de lectura, quién puede editar producto/dimensión/javas/densidad y cuándo. En el levantamiento se mencionó editabilidad en Compras/Balance; debe formalizarse y contrastarse con T1 antes de DDL.

## 4. Modelo T1 REAL verificado mediante Supabase MCP (read-only)

| Tabla real | Grano y relación verificada | Uso T2 permitido en DB-01 |
|---|---|---|
| public.purchase_orders | PK id UUID; supplier_id → suppliers, farm_id → farms; operational_status | Referencia informativa de compra T1, no agrega carga T2. |
| public.purchase_order_items | FK purchase_order_id → purchase_orders; product_id → products | Contexto de producto, aves/jaba y rango peso; no inferir cantidad T2 recibida. |
| public.routes | FK purchase_order_id → purchase_orders; fleet_unit_id → fleet_units; trailer_id → trailers | **Ruta logística de compra T1**, NO dar por hecho que equivale a ruta de despacho T2. |
| public.route_lines | FK route_id → routes; purchase_order_item_id → purchase_order_items; product_id → products | Snapshots/assigned_crates/actual_crates informativos; no son automáticamente pesadas T2. |
| public.fleet_units / trailers | Maestros existentes con PK UUID; fleet_units.plate existe | Candidatos de referencia física **solo tras confirmar cobertura de flota T2**. |
| public.products / suppliers / farms | Catálogos canónicos T1 | No replicarlos sin necesidad; congelar snapshots de identificación histórica en operación T2 según contrato. |
| public.profiles | id UUID; role enum app_role; is_active | Identidad y estatus de usuario para autorizaciones futuras, no inventar roles. |

**Dato de autorización crucial:** app_role contiene exclusivamente administrator, buyer, t1_programmer, driver, qa_viewer. No existe hoy un rol definido de pesador, asistente logístico ni supervisor de despacho. Su equivalencia con permisos T2 es **PENDIENTE**.

**RPC QA existentes y auditadas:** public.warehouse_t2_qa_list_contexts(), public.warehouse_t2_qa_get_context(uuid), public.warehouse_t2_qa_get_route_context(uuid). Los tres contratos usan SECURITY DEFINER, tienen EXECUTE para authenticated, NO para anon, y comprueban internamente auth.uid(), usuario activo y que el rol sea precisamente qa_viewer. Se preservan sin cambios; **no habilitar writes ni ampliar estos RPC a producción por comodidad**.

### Fuentes externas todavía NO relacionables por FK

- El **Pedido de Venta** y detalle proceden de SharePoint/Power Apps (TBR_CLIENTES / TBR_CLIENTES_DETALLE), no de purchase_orders T1. La propuesta de sincronización server-side está en docs/adr/0008-warehouse-t2-sales-order-integration.md; no se debe asumir tabla espejo disponible.
- La clasificación Estado_venta=Confirmado es elegibilidad por estado, **no** aprobación de salida de camión.
- Faltan contrato de clave durable, versiones, snapshot y reconciliación de modificaciones comerciales antes de crear una FK o imponer integridad de cantidades en DB-02.

## 5. Reglas de integridad para convertir después en invariantes (clasificadas)

**Confirmadas en dominio:**
1. Una pesada física no se duplica por efectos contables o por reasignación de jabas; cross-dock no genera 2 pesadas.
2. Una pesada corresponde a un único movimiento físico; puede haber movimientos sin pesada (ej. devolución no pesada en cliente).
3. Anular nunca equivale a borrar registros o ignorar historia; cambios quedan explicables.
4. Carga móvil, unidad, ruta y sesión NO son la misma identidad.
5. Almacén móvil solo cierra tras liquidación aprobada; condiciones específicas de aprobación PENDIENTES.

**Candidatas de seguridad técnica, todavía sin SQL:**
1. Idempotencia duradera por UUID+hash de operación, con control de concurrencia y mismos resultados ante reintentos; diferenciar doble click de segundo evento físico.
2. Eventos append-only; impedir modificar evidencia física original; anulación por operación explícita y, en DB futura, mediante servidor autorizado.
3. Revalidar referencias comerciales y logísticas en servidor en el momento de registrar; no aceptar del frontend la autoridad para convertir contexto a FK.
4. Guardar snapshots de producto/tara/clasificación/aves y referencia UUID verificable; no depender de nombres actuales de catálogos para reconstruir historia.
5. Excluir evidencia ANULADA de totales operativos; fórmula del promedio ponderado sujeta a validación del denominador y base.
6. Usar tipos numeric exactos para peso y derivaciones, nunca float como monto/peso persistente sin política explícita de redondeo.

**Stop técnico HARDWARE:** HW04 (ST/US/OL, signo, bruto/neto) está en backlog y el puente Java solo entrega números; el source=hardware siempre `stable=false` en QA. Está permitido diseñar persistencia y probar datos **ficticios en un entorno aislado**, pero NO guardar pesadas físicas reales ni habilitar Capturar operativo hasta resolver HW04/HW05 y gates funcionales. Nunca elevar observación de variación estable a certificación del indicador.

## 6. Permisos y RLS — principio de mínimo privilegio

| Acción funcional T2 | Rol funcional deseado (NO existe necesariamente en app_role) | Estado |
|---|---|---|
| Consultar contexto T1 en preview | qa_viewer, por RPC restringidas actuales | **VERIFICADO TÉCNICAMENTE**; no produce escritura. |
| Crear/editar asignaciones, seleccionar carga/pedido | Pesador / Asistente de Logística según proceso | PENDIENTE de matriz de roles y excepciones. |
| Registrar evidencia de pesada operativa | Pesador autorizado, sesión y movimiento válido | PENDIENTE; bloqueado por hardware y negocio. |
| Anular/repesar antes de salida | Operador/rol según guía, con auditoría | Reglas finas PENDIENTES. |
| Anular después de salida/peladero | Autoridad superior con motivo y autorización | **Requiere nivel superior**; identificar rol exacto. |
| Autorizar salida, cierre carga, liquidación | Supervisor/Asistente según guía | PENDIENTE de autorizadores y secuencia exacta. |
| Devoluciones/recolocaciones | Chofer + revisión logística según evento | PENDIENTE de acciones y autorizaciones. |

**Seguridad futura:** nuevas tablas en esquema expuesto tendrán RLS habilitado sin permisos amplios por defecto; GRANT explícitos y políticas restringidas por actor/contexto. `TO authenticated` sin predicado no equivale a autorización. No se basarán políticas en user_metadata del JWT ni en un actor pasado por el navegador. Evaluar funciones SECURITY INVOKER vs DEFNER solo por necesidad y con revisión de EXECUTE. No alterar políticas actuales en DB-01.

## 7. Casos de aceptación de modelo (para validar con funcional antes de DB-02)

| Caso | Situación | Resultado conceptual esperado | Estado |
|---|---|---|---|
| A-01 | T1 descarga directamente en T2 | 1 movimiento y 1 evidencia de pesada, con dos extremos; sin duplicar peso | CONFIRMADO principio, representación técnica PENDIENTE |
| A-02 | Un camión recarga en la misma ruta | Misma unidad física; nueva operación de carga identificable | CONFIRMADO principio, identidad persistente PENDIENTE |
| A-03 | Una pesada se reparte luego entre pedidos A y B (PSD-101) | Sin segunda pesada ficticia, pero vínculo a asignaciones múltiple NO resuelto | BLOQUEANTE |
| A-04 | Un pedido parcial va a dos camiones | No imponer 1:1 pedido→carga; se rastrean partes | CONFIRMADO principio, cardinalidad PENDIENTE |
| A-05 | Peso malo, anulación y repesada | Conserva original anulado e historial de reemplazo; no se suma doble | CONFIRMADO principio, autorización fina PENDIENTE |
| A-06 | Devolución sin balanza del cliente | Movimiento de devolución posible sin evidencia de peso; faltan campos mínimos | CONFIRMADO principio, datos PENDIENTES |
| A-07 | Siete listas visibles, novena carga | Siete es layout, no límite SQL; UX de más cargas pendiente | DESCRITO y PENDIENTE de límite |
| A-08 | Cambio de pedido Confirmado/autorizar salida | Estado Confirmado solo clasifica; no concede autorización logística | VERIFICADO/guía |
| A-09 | Pérdida conector HW03 o lectura stale | No crear pesada real; mantener lectura y transacción en fail-closed | SEGURIDAD |
| A-10 | Dos usuarios capturan simultáneamente en una balanza | No doble contabilización; idempotencia y concurrencia futura | CANDIDATO técnico |

## 8. Bloqueantes de aprobación DB-01 y frontera de DB-02

**Bloqueantes funcionales:** resolver PSD-101 (una pesada ligada a A/B versus id_asignacion singular); regla de carga/sesión/recarga/cierre; inventario de tipos de movimiento; permisos/edición/anulación y qué alertas permiten «Registrar igual»; fuente y versión de Pedido Venta; tratamiento cross-dock de efectos de stock; cálculo de merma firmado, tolerancia y liquidación; dimensiones/javas/aves por jaba; visualización de cargas >7.

**Bloqueantes técnicos:** separador definitivo de fuente QA/operativa, claves/cardenalidades, modelo de ubicaciones/cámaras/unidades, autorizaciones/RLS, estrategia staging aislada. Sin aprobación no convertir este documento en migración de schema.

**Gates de desarrollo:** DB-02 puede preparar borradores de SQL local *sin aplicarlos al proyecto real* para entidades sin ambigüedad, sujetos a revisión; ninguna tabla de pesadas reales ni RPC de escritura se despliega hasta aceptación explícita de funcional y pruebas aisladas. DB-03 transacciones/roles después de DB-02. DB-04 QA con datos totalmente ficticios aislados. DB-05 operación real solo al levantar además HW04/HW05.

**Registro de decisión y preguntas:** [WAREHOUSE_T2_DB01_DECISION_REGISTER.md](WAREHOUSE_T2_DB01_DECISION_REGISTER.md).

## 9. Evidencia y verificación

- Repositorio: conciliación 2026-10-27, R2, v11, contrato de listas, QA Types, Ticket/MovementModel y Supabase QA Source inspeccionados.
- Supabase MCP: `information_schema.columns`, `information_schema.table_constraints`, `pg_type/pg_enum`, `pg_proc` y funciones QA consultados en **solo lectura**.
- No DDL, no datos actualizados, no permisos modificados, no cambios de front/HMI/hardware ni Hostinger.
- **Resultado documental:** READY FOR FUNCTIONAL REVIEW — **NO GO a aplicación SQL en producción**.
