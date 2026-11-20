# DB-01 | Registro de decisiones, ambigüedades y criterios de aceptación

> **DB-02-J — P06 CONTRATO TI Y STAGING (2026-11-20):** [Contrato técnico](db02j/DB02J_P06_PERMISSIONS_INHERITANCE_REVOCATION_TECH_CONTRACT.md) y [acta de traspaso a TI](db02j/DB02J_SUPABASE_STAGING_AUTHORIZATION_AND_HANDOFF.md). Se preserva **herencia automática** del Chofer C-001→C-002 en mismo camión y roles existentes; se someten a aprobación TI dos modos propuestos de revocación (solo carga y descendientes), permisos/identidad por cuenta/acción/carga, JWT/RLS/seguridad. No hay staging Supabase autorizado existente: conectada una organización Free, un solo proyecto operativo y cero ramas. Se ejecutan pruebas aisladas con datos ficticios; **P06/P07/P08/P10 siguen OPEN**, sin migración o cobro.

> **DB-02-I — HERENCIA DE PERMISOS DEL CHOFER CONFIRMADA (2026-11-20):** [Regla funcional C-001→C-002](db02i/DB02I_DRIVER_GRANT_INHERITANCE_CONFIRMED_20261120.md): al generarse C-002 como siguiente carga del mismo camión, el **Chofer con acceso a C-001 debe recibir automáticamente los mismos permisos operativos vigentes para C-002**, sin nueva asignación manual del Administrador. El diseño técnico propuesto exige verificar relación de cargas/misma unidad, Chofer asignado, vigencia, no revocación, idempotencia y auditoría. No se transmiten facultades de Auxiliar/Administrador, aprobación de salida ni roles nuevos. La frase histórica DB02-H «sin herencia C-001→C-002» queda **sustituida** para el Chofer. P06 sigue OPEN por TI, JWT/RLS y staging; NO-GO productivo sin cambios.

> **DB-02-H — P06 PERMISOS T2 (2026-11-20; PROPUESTA, NO APROBACIÓN TI):** [Contrato de administración de permisos](db02h/DB02H_T2_PERMISSIONS_ADMIN_CONTRACT.md) presenta facultades por **usuario + acción + carga** bajo los **cinco roles existentes** y función operativa Auxiliar sin añadir `app_role`. El Administrador activo/gestor podrá conceder y revocar accesos; Chofer/Auxiliar registran transferencias y certificación física del cliente; Auxiliar o Administrador habilitan devoluciones; **solo Auxiliar** autoriza siguiente salida. El simulador ficticio [QA DB02H](../tools/db02h/permissions-qa.test.cjs) prueba que administrador no adquiere facultades operativas automáticamente, que no hay acceso a cargas ajenas ni herencia C-001→C-002 y que una revocación/expiración bloquea operaciones. P06 y P10 continúan **OPEN** (identidades reales, bootstrap de gestores, RLS/JWT y staging). Sin implementación ni migraciones en Supabase productivo.

> **DB-02-G — P02 REGISTRADOR FUNCIONAL CONFIRMADO (2026-11-20):** [Opción C aceptada](db02g/DB02G_P02_RECORDER_CONFIRMED_20261120.md): **Auxiliar o Chofer**, con permiso vigente sobre la carga, registra digitalmente que **el cliente** certificó físicamente camión vacío. **La salida C-002 solo la aprueba el Auxiliar**, en acción separada, tras conciliar saldos. No se añaden roles. P02 mantiene pendientes técnicos de identidad/permisos JWT/RLS y constancia; P06 continúa OPEN. El párrafo anterior «PROPUESTA P02, NO CONFIRMADA» queda superado solamente respecto de quién registra.

> **DB-02-G — PROPUESTA P02, NO CONFIRMADA (2026-11-20):** [Contrato de constancia digital de camión vacío](db02g/DB02G_EMPTY_CERTIFICATION_P02_PROPOSAL.md) distingue **cliente que certifica físicamente**, **usuario que registra esa declaración en Aveliza** y **Auxiliar que autoriza segunda salida**. El responsable del registro digital continúa **PENDIENTE DE RESPUESTA**: opciones Auxiliar, Chofer o ambos, con permiso por cuenta/carga. La propuesta técnica favorece ambos, **sin declararlo aprobado**. La presencia de constancia no sustituye saldo físico registrado 0 jabas/0 aves y conciliación ni concede autorización de salida. QA usa solo datos ficticios; P02/P06 y NO-GO persisten.

> **DB-02-F — APROBACIÓN COMERCIAL DIRECTA (2026-11-20):** [Confirmación funcional](db02f/DB02F_DIRECT_RETURN_RELEASE_CONFIRMED_20261120.md): toda devolución inicia pendiente; **Auxiliar o Administrador facultado la evalúa y puede habilitarla directamente** en una sola acción, sin inspección/control independiente previo ni segunda firma. No afecta jabas/aves, stock físico, pesada, certificación de vacío ni salida. No se añade rol auxiliar al enum. P01/P06 continúan abiertos por catálogo comercial, permisos reales/RLS y otras excepciones.

> **DB-02-F — QUIÉN HABILITA DEVOLUCIONES (2026-11-20):** [Regla funcional confirmada](db02f/DB02F_RETURN_REVIEW_AUTHORITIES_CONFIRMED_20261120.md): **Auxiliar y Administrador**, provisionalmente, pueden revisar y **habilitar comercialmente** devoluciones que entraron «Pendiente de revisión». No habilita a Chofer, `qa_viewer` ni cualquier cuenta sin alcance/permiso; no crea nuevo rol `auxiliar`. P01/P06 permanecen abiertos por condiciones comerciales, fuente de permisos, identidades reales y RLS en staging; registrar revisión no altera saldo físico, pesada ni aprobación de salida.

> **DB-02-F — DEVOLUCIONES PENDIENTES DE REVISIÓN (2026-11-20):** [Regla expresamente confirmada](db02f/DB02F_RETURN_PENDING_REVIEW_CONFIRMED_20261120.md): **toda devolución ingresa a «Pendiente de revisión»**, con jabas y aves contabilizadas físicamente pero no habilitadas para nueva venta. La posterior habilitación requiere decisión expresa por responsable aún no confirmado. Se conserva condición/procedencia, no se crea pesada ni se altera movimiento físico al cambiar disponibilidad. P01 continúa OPEN por catálogo real, autoridad comercial, kg/merma y excepciones; producción/staging NO-GO.

> **DB-02-E — CANTIDAD DE AVES CONFIRMADA (2026-11-20):** [Regla jabas + aves por producto](db02e/DB02E_P01_BIRDS_CRATES_CONFIRMED_20261120.md) deriva de confirmación expresa; condición y procedencia siguen separadas cuando afecten disponibilidad comercial. El prototipo [DB02E_DUAL_STOCK_QA_DO_NOT_APPLY.sql](db02e/DB02E_DUAL_STOCK_QA_DO_NOT_APPLY.sql) valida ambas magnitudes sin crear lectura de báscula ni modificar migraciones productivas. P01 sigue OPEN por estados comerciales, kg/merma y casos especiales. Auxiliar/Chofer y Administrador mantienen sus facultades funcionales, pero no RLS real.


> **DB-02-E — NUEVAS RESPUESTAS FUNCIONALES (2026-11-20):** [DB02E_CLIENT_ANSWERS_20261120.md](db02e/DB02E_CLIENT_ANSWERS_20261120.md): saldo por **producto con jabas y cantidades**; mantener separadas condiciones/procedencias que afectan **disponibilidad comercial** (priorizando simplicidad); **Auxiliar o Chofer** puede registrar cantidades de traspaso con permiso asignado; **Administrador existente** administra permisos, sin agregar roles. No se transforma registro en autorización de salida: continúa a cargo del Auxiliar. Pendientes: unidad exacta de «cantidad» y papel kg, catálogo/estado de disponibilidad, registrador digital del vacío y aplicación real por cuenta/acción/carga. P01/P02/P06 continúan parcialmente resueltos, **OPEN**, y se mantiene NO-GO SQL.


> **DB-02-D — PREFLIGHT DE STAGING, NO-GO (2026-11-20):** [Cierre de contratos y discrepancias](db02d/DB02D_CONTRACT_CLOSURE.md), [runbook staging/rollback](db02d/DB02D_STAGING_RUNBOOK.md), [gates de liberación](db02d/DB02D_RELEASE_GATES.md). 18 gates con evidencias en [manifiesto JSON](../tools/db02d/readiness-gates.json); pendientes P01 saldos, P02/P06 Auxiliar/permisos reales, P03/P04 correcciones con descendientes/cierre, P05 pedidos SharePoint/provincia, P07/P08 autorización y existencia de staging y QA real P09-P11/P13. **No existe staging de T2 aprobado** ni branch Supabase de desarrollo en proyecto inspeccionado. Supabase operativo sigue intacto; SQL DB02-A/B/C permanece protegido e inejecutable para producción. CI de este incremento solo revisa documentación y límites de alcance, no implementa migraciones.


> **DB-02-C — QA AISLADA DE AUTORIZACIONES Y CORRECCIONES (2026-11-20):** [Contrato DB-02-C](db02c/DB02C_AUTHORIZATION_CORRECTIONS_QA.md) y [frontera SharePoint](db02c/DB02C_SHAREPOINT_INTEGRATION_BOUNDARY.md) documentan permisos ficticios **por actor+carga** sin nuevos valores `app_role`, corrección compensatoria con motivo, solicitud y aprobación separadas, y elegibilidad de salida distinta de `Estado_venta=Confirmado`. [CI #44803654895](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44803654895) **PASS** en PostgreSQL 17 desechable con datos sintéticos. **Pendientes:** identificar cuenta real del Auxiliar, responsables de transferir/corregir, reglas para descendientes/cierre, granularidad de saldo y contrato comercial de integración. **No hubo SQL ni grants/RLS productivos.**


> **DB-02-B — PRUEBA TRANSACCIONAL AISLADA (2026-11-20):** [documento de QA](db02b/DB02B_TRANSACTIONS_RECONCILIATION_IDEMPOTENCY.md) y [CI #44784108122](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44784108122) **PASS** con datos ficticios: débito/crédito atómico, respuesta idempotente, bloqueo de saldo insuficiente, un solo destino y conciliación de diferencias; CONTROL sin movimientos. No se ejecutó SQL contra Supabase. **Aún PV:** granularidad definitiva de saldo, permisos/cuenta del Auxiliar, compensaciones/anulaciones, clientes/pedidos SharePoint, liquidación y staging aprobado. El resultado no autoriza escrituras de T2.


> **DB-02-A — DRAFT ESTRUCTURAL (2026-11-20):** Nuevo [diseño SQL y restricciones RLS](db02a/DB02A_SCHEMA_AND_SECURITY_DESIGN.md), [SQL bloqueado](db02a/T2_SCHEMA_DRAFT_DO_NOT_APPLY.sql). PostgreSQL 17 **aislado** CI PASS, no implica DB02-B. **Pendientes invariables:** unidad/granularidad de saldo y procedencia, asignación del Auxiliar a cuenta/permisos actuales, anulación/compensación, liquidación y merma CRG-03, referencias de ventas SharePoint, entorno staging aprobado y HW04/HW05. Sin políticas permisivas ni migraciones Supabase.


> **DECISIONES ACTUALIZADAS DB-01.4-C — 2026-11-20:** [WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md](WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md). El **cliente mismo verifica físicamente** que el camión esté vacío; conservar **solo los cinco roles Supabase existentes** por ahora, sin crear `auxiliar` como nuevo enum; **operación offline pasa al backlog** `DB-BL-OFFLINE-01` y el primer diseño es online. La autorización de salida sigue correspondiendo al Auxiliar funcional, pero su mapeo técnico a cuentas existentes **NO está aprobado**. La verificación humana no sustituye el traslado registrado ni la conciliación del remanente. Resto P0: granularidad de saldos, autorizaciones específicas, correcciones y SQL/staging.


> **DB-01.4-B — SALDOS/ESTADOS/PERMISOS (2026-11-20):** [WAREHOUSE_T2_DB014B_BALANCES_STATES_PERMISSIONS.md](WAREHOUSE_T2_DB014B_BALANCES_STATES_PERMISSIONS.md) distingue qué se conoce del negocio (cargas nuevas por salida, retorno + saldo transferido a destino único + Auxiliar, traslado T2→T2 sin nueva pesada, sede con pesada, devoluciones por celular, CONTROL sin efecto) de las **propuestas técnicas** (dimensiones de saldo, estados y permisos `t2.*`). **Bloqueantes**: unidad/grano de saldo, quién valida cero, mapeo Auxiliar y responsables, anulación, offline. No hay DDL ni escritura Supabase.

> **CIERRE PARCIAL FUNCIONAL DB-01.3 / AVANCE DB-01.4 — 2026-11-20:** La última regla fue confirmada: **T2(C-001)→T2(C-002) directa por cantidades, sin pesar nuevamente**, con saldo íntegro y un solo destino. La **descarga en sede requiere pesada** y CONTROL no contabiliza. Ver [decisión de transferencia](WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md) y [modelo lógico candidato](WAREHOUSE_T2_DB014_LOGICAL_DATA_MODEL_DRAFT.md). Pendientes: magnitudes de saldo, procedencia, roles, eventos de anulación, comercial SharePoint/provincia, merma y entorno staging; no autorización DDL productivo.


> **DECISIONES DB-01.3 RATIFICADAS (2026-11-20):** [WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md](WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md): chofer registra **cantidades de recolocaciones desde celular**; el **remanente descargado en sede se pesa**; el flujo provincial con cliente genérico **descuenta de la carga asociada a ese cliente**; y el saldo remanente de C-001 retornada **se envía íntegramente a Fijo O C-002, sin división entre ambos**. Persisten: evidencia/medición de transferencia directa T2→T2, composición real de saldos, identificación/regularización de comprador provincial y controles de seguridad; **sin DDL productivo**.


> **NUEVO HALLAZGO DB-01.3 — 2026-11-20:** [WAREHOUSE_T2_DB013_RETURNS_REALLOCATION_20261120.md](WAREHOUSE_T2_DB013_RETURNS_REALLOCATION_20261120.md) confirma recolocación múltiple de productos **devueltos** (20 jabas → 10 cliente 1 + 5 cliente 2 + 5 retorno sede) y dos maneras de retornar con saldo cero; exige listado móvil de devoluciones al chofer. Salida ordinaria para destino definido **no se divide**; hay excepción de provincia con **cliente genérico** aún sin protocolo de venta/regularización. Esto amplía DB01-13/14 y DB01-07/08, pero no resuelve Q1 ni Q3 de transferencias T2→Fijo/nueva carga, ni define peso obligatorio. Sin SQL.


> **DB-01.3 — CONTRATO CANDIDATO (2026-11-20):** [WAREHOUSE_T2_DB013_MOVEMENTS_AND_BALANCE_TRANSFERS.md](WAREHOUSE_T2_DB013_MOVEMENTS_AND_BALANCE_TRANSFERS.md) organiza saldo, origen/destino, repesada CONTROL, autorización de salida y traslados a Fijo o carga nueva. **CF** de DB-01.2: C-001 retornada, remanente completamente trasladado y registrado, sin doble existencia; Auxiliar aprueba C-002. **P0 de DB-01.3:** si T2→Fijo/T2 exige pesada operativa, magnitudes que componen el saldo completo y posibilidad de dividirlo entre Fijo y C-002. Las filas originales siguen históricas, no autorizan SQL productivo.

> **RATIFICACIÓN DB-01.2 — 2026-11-20:** La regla de **segunda salida con primera carga sin liquidar** es ahora **CONFIRMADA por el cliente**: `id_carga` nuevo por salida; primer viaje retornado; saldo restante transferido y registrado **completamente** en Fijo o nueva carga; no duplicar existencias. La autorización de salida es del Auxiliar conforme a la respuesta previa. La política de **permisión funcional** deja de estar pendiente, pero los estados, saldo por producto, puntos de pesada, movimiento de transferencia, autorización y modelos SQL continúan abiertos. Ver [WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md](WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md). Las celdas de la matriz original y adendas anteriores permanecen como registros históricos, no estado vigente si discrepan.


> **ESTADO ACTUALIZADO DB-01.1 (2026-11-19):** [WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md](WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md) registra decisiones posteriores: `DB01-01/02` **ID nuevo por cada salida** (la segunda salida sin liquidación es propuesta condicionada), `DB01-03/04` **pedido individual con pesada y entrega propias** aun en parada compartida (sin fusionar por dirección), `DB01-09` **variación negativa** en ejemplo 100→97 = −3 kg (−3 %), y `CONTROL` como **repesada de auditoría** sin afectar saldo/merma/liquidación/cobranza. **Auxiliar autoriza salida**; su rol DB no está asignado. Las celdas antiguas del registro son preguntas históricas del momento DB-01, no son el estado vigente si contradicen esta adenda. Todavía no existe GO para DDL productivo.

**Estado:** PENDIENTE DE VALIDACIÓN FUNCIONAL. Este archivo es el registro trazable de bloqueos de esquema, no la lista de features aprobadas.
**Referencia:** [WAREHOUSE_T2_DB01_FUNCTIONAL_DATA_MODEL.md](WAREHOUSE_T2_DB01_FUNCTIONAL_DATA_MODEL.md).

**Seguimiento DB-01.1 (2026-11-19):** [WAREHOUSE_T2_DB011_PRIORITY_RESOLUTION.md](WAREHOUSE_T2_DB011_PRIORITY_RESOLUTION.md) contrasta siete decisiones P0 con las fuentes y plantea **cuatro preguntas de validación** (P1 carga/recarga, P2 PSD-101, P3 cross-dock, P4 merma). La evidencia ya fija invariantes de dominio, pero **ninguna de estas decisiones queda cerrada para SQL** sin respuestas del responsable. Esta tabla conserva la clasificación P0/P1/P2 original; consultar DB-01.1 para el estado granular y los ejemplos.



**Evidencia adicional del cliente (2026-11-19):** [WAREHOUSE_T2_DB011_ROBERTO_FIELD_FEEDBACK_20261119.md](WAREHOUSE_T2_DB011_ROBERTO_FIELD_FEEDBACK_20261119.md) registra seis capturas de respuestas de Roberto. **DB01-03/04**: reafirma una pesada por movimiento y prohíbe repartir una pesada entre destinos físicos distintos; el vínculo de PSD-101 a dos pedidos en **mismo** destino aún se desconoce. **DB01-05**: cross-dock T1→T2 exige una pesada para ambos extremos; camino vía almacén exige una pesada al entrar y otra al salir, más control de auditoría por aclarar. **DB01-01/02**: mantener id_carga hasta liquidar y usar sesiones recibió apoyo **tentativo** (Roberto dijo «creo»/«pueden»); varias rutas siguen abiertas. **DB01-09**: la merma por puntos y mortandad distinguida se aclaran, pero el signo es inconsistente (`final-inicial` frente a `carga-entrega`) y el ejemplo CRG-03 sigue abierto. **No levantar P0 ni aplicar migraciones** basándose solamente en ese intercambio.

## 1. Convenciones

- **P0:** impide cerrar cardinalidades/estados o convertir el modelo en DDL operativo.
- **P1:** impide liberar escrituras/capturas de negocio, aunque podría redactarse SQL experimental totalmente aislado.
- **P2:** decisión de experiencia/reportes, no ignorar antes de desplegar.
- **Sin respuesta registrada** = PENDIENTE. No interpretar recomendaciones técnicas como acuerdos del cliente.
- Rol recomendado de aprobación: **Funcional T2**, **Operación/Logística**, **TI/Datos** o **Metrología**, según la materia.

## 2. Matriz de decisiones pendientes

| ID | Prioridad | Asunto | Pregunta concreta / contradicción | Propuesta para revisar (NO decisión) | Validador / evidencia esperada |
|---|---|---|---|---|---|
| DB01-01 | P0 | Grano de id_carga | ¿Identifica viaje, móvil durante ruta, carga abierta o almacén móvil hasta liquidación? ¿Puede reutilizarse en recarga? | Tratar id_carga como operación móvil única hasta cierre, con clave opaca estable | Funcional T2; caso real de dos viajes mismo camión |
| DB01-02 | P0 | Ruta y sesión T2 | ¿Cómo distinguir ruta de despacho T2 de public.routes T1, y sesiones múltiples en la misma ruta? | Separar conceptualmente T2 route/session; NO reutilizar routes T1 como FK por defecto | Logística; diagrama de recarga |
| DB01-03 | P0 | PSD-101 | Guía p.20 relaciona una pesada con pedidos A y B; P-A2 registra id_asignacion singular. ¿Es multi-asignación o registro a un pedido con posteriores distribuciones? | Conservar 1 evento físico; posponer asociación SQL hasta resolver | Funcional; decisión AMB-01 firmada |
| DB01-04 | P0 | Captura a lista | Lista=CARGA, fila=ASIGNACION en guía; ¿puede una carga tener N pedidos y una pesada quedar contextualizada inequívocamente? | Captura contextual; no registros de pesaje sueltos productivos | Responsable de Pesaje; flujo completo desde panel |
| DB01-05 | P0 | Cross-dock | ¿Una pesada genera un movimiento con dos efectos T1/T2, o evidencia única referenciada por dos asientos? ¿Quién aprueba esos efectos? | Una evidencia física única y un solo origen/destino; definir efectos más adelante | Operación+Datos; ejemplo T1→T2 sin doble suma |
| DB01-06 | P0 | Estado y cierre | ¿Cuáles transiciones existen entre EN CARGA, salida, DEVOLUCIONES, recepción, liquidación y cierre? ¿Qué se bloquea después? | No crear enum/constraints definitivos sin transición firmada | Funcional+Logística; matriz estados/eventos |
| DB01-07 | P0 | Pedido de Venta | ¿Cuál es la clave durable y versión de pedido y línea SharePoint? ¿Cuándo queda confirmado/congelado? | Sync server-side separado de T1; historial de modificaciones | Responsable comercial+TI; contrato SharePoint y ADR 0008 |
| DB01-08 | P0 | Relación compra/venta | ¿Qué regla une Pedido Compra T1, Ruta/Trailer T1, Pedido Venta y Carga T2 cuando hay parciales y múltiples camiones? | Mantener referencias opcionales contextuales y validar explícitamente | Funcional; 3 casos reales de abastecimiento |
| DB01-09 | P0 | Merma / liquidación | En CRG-03, merma firmado retornado - teórico produce -1, pero el cuadre exige +1. ¿Qué signo/ecuación y tolerancia son válidos? | No materializar merma sin regla firmada | Responsable negocio; cálculo corregido de ejemplo |
| DB01-10 | P0 | Roles operativos | app_role solo tiene administrator/buyer/t1_programmer/driver/qa_viewer. ¿Quién puede pesar, cambiar carga, anular, autorizar salida/liquidación? | Matriz permiso x acción x estado, no usar rol genérico authenticated | Funcional+Seguridad; roles y excepciones aprobados |
| DB01-11 | P1 | Correcciones / «Registrar igual» | ¿Qué anomalías bloquean y cuáles pueden autorizarse, con qué motivo? | Distinguir warning, bloqueo, override auditado | Supervisor+Funcional; tabla de reglas P25 |
| DB01-12 | P1 | Anulación y repesada | ¿Quién autoriza antes/después de salida y tras recepción de peladero, y qué sucede con movimientos/stock? | Evento auditable y reemplazo distinto, sin UPDATE destructivo | Logística+Auditoría; secuencia de excepción |
| DB01-13 | P1 | Devolución sin pesar | ¿Cuál es el dato mínimo de cantidad, motivo, condición y procedencia para retorno de cliente sin balanza? | Movimiento sin evidencia de peso; estatus de origen explícito | Logística; casos parcial/completa |
| DB01-14 | P1 | Lote mixto/recolocación | ¿Qué procedencia se conserva cuando se mezcla producto y cómo se reprioriza/recoloca? | Nunca atribuir origen ficticio ni FIFO/LIFO por defecto | Funcional; ejemplo de mezcla |
| DB01-15 | P1 | Producto/dimensión/javas/densidad | ¿Qué campos pueden editarse en Compras/Balance/Pesaje, de qué catálogo vienen y en qué momento quedan congelados? | Snapshots por operación; cambios documentados, no mutar T1 | Funcional; nombres T1 y permisos |
| DB01-16 | P1 | Tara y modalidades | ¿Qué envases reales existen, cómo se cuenta javas y cómo se pesa sin envase (SE)? ¿Qué rango/redondeo se aplica? | Separar modo CRATED/UNITS_NO_CRATE como QA hasta validar | Pesaje+Funcional; 3 operaciones reales |
| DB01-17 | P1 | Calidad de medición | ¿Cuándo registrar peso físico? Hoy Java descarta ST/US, signo y modo. | Mantener real hardware bloqueado; reabrir HW04 antes de captura real | Metrología+TI; protocolo / procedimiento validado |
| DB01-18 | P1 | Idempotencia/concurrencia | ¿Qué define el mismo evento frente a segundo pesaje legítimo? ¿Puede capturarse simultáneamente en 3 balanzas? | UUID operación con hash y bloqueo server-side; validar ventana de rearmado | Técnica+Operación; casos doble click/reintento/segundo bulto |
| DB01-19 | P2 | Siete listas | ¿Cuántas cargas simultáneas y cómo mostrar 8+? ¿Son 7 paneles visibles y no máximo? | Collection dinámica/paginación de QA; no CHECK máximo 7 en BD | Funcional UX; HMI con 7 y 9 cargas |
| DB01-20 | P1 | Ambientes de prueba | ¿Qué staging aislado podremos usar sin costo inesperado ni afectar datos del proyecto real? | Base local o branch con costo aceptado explícitamente | TI/owner Supabase; gate de acceso/costo |

## 3. Ejercicios de aceptación funcional sugeridos

**E1. Cross-docking, una sola pesada:** colocar una carga física desde T1 hacia T2, asociar el evento a sus extremos y mostrar por qué T1 y T2 no contienen dos pesadas ficticias. Registrar en acta el modelo de efectos y autor.

**E2. Pedido mixto PSD-101:** tomar el ejemplo original de pedidos A y B; demostrar quién elige carga/pedido, el sentido de id_asignacion, y si existe reparto posterior. Dejar una decisión de cardinalidad explícita con ejemplo numérico que cuadre sin duplicar kilos.

**E3. Recarga y ciclo móvil:** el mismo camión hace primera carga, salida, retorno, segunda carga de misma ruta y, otro día, ruta distinta. Dibujar id_carga, sesión, ruta, placa y momento de liquidación para cada paso.

**E4. Anulación/retorno:** pesar, asociar, anular, repesar, salir, recibir devolución sin báscula, recolocar y liquidar. Definir los eventos y autorizaciones en cada frontera.

**E5. Control de seguridad:** ingreso de qa_viewer, administrator, buyer, t1_programmer y driver; quién puede ver contexto y quién puede mutar T2, distinguiendo roles actuales de nuevos roles funcionales.

## 4. Requisitos de aprobación DB-01

No se considera **DB-01 cerrado** solo por publicar los documentos. Se necesitan:

1. Aprobación del funcional/operación de DB01-01 a DB01-09 (especialmente PSD-101, identidad y cross-dock).
2. Matriz de permisos para DB01-10, -11, -12 con identidad y reglas de excepción.
3. Fuentes de datos, definición y edición de javas/dimensiones/densidad/proveedores y contrato comercial.
4. Estados, nombres de movimientos y campos mínimos de devoluciones/recolocaciones/liquidación.
5. Revisión técnica de integridad e idempotencia sobre esquema **propuesto**; QA físico no autorizado por defecto.
6. Estrategia staging aprobada antes de ejecutar DDL o pruebas con escrituras.

**Salida permitida hoy:** comentar, corregir y aprobar documentación. **Salida NO permitida:** migración de tablas/RPC productivas, crear saldos o lotes a partir de suposiciones, persistir pesajes reales, ampliar funciones QA ni modificar datos T1.

## 5. Plantilla mínima de decisión

~~~text
Decisión ID:
Fecha y participantes:
Escenario de operación confirmado:
Regla aprobada (sin ambigüedad):
Cardinalidad / estados / excepciones:
Ejemplo con datos ficticios y resultado esperado:
Actor autorizado:
Impacto en DB-01 y DB-02:
Pendientes remanentes:
~~~

## 6. Fuente y próximo paso

- docs/WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md (REC-01 a REC-09; AMB-01 a AMB-05)
- docs/WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md
- docs/WAREHOUSE_T2_REBASELINE_V11.md
- docs/WAREHOUSE_T2_WEIGHING_LISTS_CONTRACT.md
- docs/WAREHOUSE_T2_SALES_ORDER_ELIGIBILITY.md
- docs/WAREHOUSE_T2_SUPABASE_FOUNDATION_AUDIT.md
- Schema Supabase y RPC T2 actuales verificados read-only el 2026-11-19.

**Próxima revisión aconsejada:** mesa funcional concentrada en **DB01-01, DB01-03, DB01-05 y DB01-09**; esas decisiones destraban identidad, asignaciones, cross-dock y liquidación. La planificación de implementación puede continuar solo como diseño condicional mientras estén pendientes.
