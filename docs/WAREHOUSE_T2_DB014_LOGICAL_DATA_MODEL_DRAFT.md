# DB-01.4 | Modelo lógico preliminar de Supabase para cargas, movimientos y saldos T2

> **DB-02-B QA AISLADA (2026-11-20):** [contrato y pruebas](db02b/DB02B_TRANSACTIONS_RECONCILIATION_IDEMPOTENCY.md) comprobaron movimientos T2→T2 por cantidades, saldos por **producto+unidad de QA**, idempotencia y concurrencia en PostgreSQL descartable ([CI PASS](https://github.com/baltrekconsultoria/Aveliza-SAAS-v2/actions/runs/44784108122)). La granularidad de stock elegida es solo un **artificio de prueba**, no un contrato definitivo. No se implementó ni autorizó persistencia productiva, roles RLS, liquidación ni integración con pesos reales.


> **LÍMITES DB-01.4-C (2026-11-20):** [WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md](WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md) establece que vacío del camión es **certificación humana por el cliente**, los roles `app_role` actuales se **conservan** y la versión inicial de movimientos móviles se diseña **online-only**. Offline pasa a backlog; ni `t2.*` ni nuevos roles son permisos existentes. La conciliación de saldo y mapeo Auxiliar siguen por resolver antes de escribir SQL operativo.


> **INCREMENTO DB-01.4-B (2026-11-20):** [WAREHOUSE_T2_DB014B_BALANCES_STATES_PERMISSIONS.md](WAREHOUSE_T2_DB014B_BALANCES_STATES_PERMISSIONS.md) documenta propuesta de granularidad de saldos, estados independientes de retorno/reconciliación/liquidación, permisos por acción y carga, y 18 escenarios de aceptación. El documento anterior sigue siendo borrador: **ninguna tabla ni política de roles está aprobada**. El permiso de Auxiliar no existe aún en el enum `app_role`, y el saldo cero requiere definir unidades/actor que lo verifica. No usar este modelo para SQL productivo.

**Fecha:** 2026-11-20.  
**Estado:** PROPUESTA TÉCNICA PARA REVISIÓN — **NO SON TABLAS CREADAS NI MIGRACIÓN APROBADA**.  
**Objetivo:** traducir acuerdos funcionales de DB-01.1/1.2/1.3 a identidades, relaciones y responsabilidades de datos sin inventar reglas físicas, de merma, stock o permisos.  
**Contrato de entrada más reciente:** [DB-01.3 transferencia directa T2→T2 sin pesada](WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md).

## 0. Inspección de compatibilidad con Supabase realizada

- Proyecto MCP `tvwjtuotawpamkgtiote`. Se verificaron mediante **SELECT de metadatos solamente** las columnas de `public.fleet_units`, `products`, `profiles`, `purchase_orders`, `purchase_order_items`, `routes`, `route_lines`.
- En esta consulta no existen **tablas base `public.warehouse_t2_%`**; los RPC QA `warehouse_t2_qa_*` anteriormente auditados no equivalen a tablas operativas.
- `fleet_units.id` UUID y `.plate` existen; su cobertura real para la flota de **despacho T2** requiere confirmación.
- `routes.purchase_order_id` identifica relación de compra **T1**: **NO reutilizar `routes.id` como ruta de ventas T2**. `purchase_order_items.product_id` referencia `products.id`; no convertir `purchase_orders` en pedidos de venta.
- `profiles.role` utiliza `app_role` actual y `is_active`; no se ha creado rol Auxiliar/Pesador/Supervisor T2.
- Fuentes de **pedido de venta, cliente y dirección** proceden del circuito comercial SharePoint/Power Apps descrito en DB-01; no presumir tablas existentes ni claves válidas de usuario sin contrato de integración.
- Estas consultas **no escribieron ni alteraron datos**. El proyecto conectado contiene datos operativos y no tiene una rama staging aprobada.

### Principios y colores de certeza

| Clave | Significado |
|---|---|
| **CF** | Regla de negocio confirmada por el cliente. |
| **PT** | Propuesta técnica coherente con CF pero no aprobada para DDL. |
| **PV** | Regla de negocio/seguridad que sigue pendiente. |

Todos los nombres de entidades y relaciones siguientes son **PT**, incluso cuando implementen invariantes **CF**. No se debe crear ninguna tabla solo por verla descrita aquí.

## 1. Relaciones conceptuales y alcance

```mermaid
flowchart TD
 U[Unidad física T2 / flota existente por verificar] --> L[Carga T2: 1 ID nuevo por salida]
 L --> D[Salida y autorización Auxiliar]
 L --> M[Movimiento físico origen → destino]
 M --> ML[Detalle de cantidades con unidad]
 M -. "0 o 1 evidencia según operación (PT)" .-> W[Pesada operativa real]
 W -. "verifica sin modificar" .-> C[Repesada CONTROL]
 L --> R[Retorno físico]
 R --> M
 M --> AE[Eventos de auditoría / idempotencia]
 L -. "referencia comercial separada" .-> O[Pedido venta externo / Cliente / Parada]
 L --> Q[Liquidación propia por carga]
```

**Interpretación:** una unidad física puede tener muchas cargas históricas; **una salida tiene un `id_carga` distinto**. Un movimiento puede tener cantidades documentadas sin nueva pesada; **CONTROL no es un movimiento**. El diseño de «0 o 1 evidencia por movimiento» es una **hipótesis mínima para discutir**, no cardinalidad definitivamente validada: algunas operaciones pueden generar varias mediciones/correcciones y el mismo movimiento podría tener otras formas de evidencia. No permitir que el diagrama limite operaciones antes de acordarlo.

## 2. Agregados propuestos, granularidad y dependencias

| Candidato PT | Grano deseado | Datos necesarios / relaciones | Restricción esencial / asunto PV |
|---|---|---|---|
| `t2_loads` | Un viaje/salida con `id_carga` propio | Unidad física opcionalmente enlazada `fleet_units`, ruta despacho T2 propia, creado_por, estado, timestamps | **CF:** carga nueva por salida. Momento de creación previa a salida PT; estado completo PV. |
| `t2_load_events` | Un hecho/decisión sobre una carga | `load_id`, tipo (retorno, autorización, salida, liquidación...), actor, fecha, referencia a operación | **CF:** retorno, aprobación Auxiliar, salida y liquidación son hechos distintos; responsable de cada hecho PV. |
| `t2_locations` | Una ubicación física tipo móvil/fijo/T1/cliente según catálogo aprobado | Identificador del tipo y referencia verificada a entidad específica, vigencia | «Fijo» requiere ubicación concreta; origen y destino nunca solo etiquetas literales. |
| `t2_movements` | Un traslado físico o devolución/recolocación con origen y destino | `movement_id`, `source_location`, `target_location`, `load_id` contexto, timestamps, estado, actor, operación idempotente | **CF:** un movimiento físico no nace de CONTROL ni de asignación administrativa. Cardinalidad de su detalle PV. |
| `t2_movement_lines` | Una cantidad homogénea de un producto/clasificación/condición dentro de movimiento | `movement_id`, `product_id` si válido, `quantity`, `unit`, procedencia/snapshot, destino de disponibilidad | No sumar jabas con kg; varias líneas en un movimiento son PT; agrupación por producto/condición PV. |
| `t2_weighing_evidence` | Una medida operativa física de balanza asociada a movimiento/pedido cuando proceda | Momento real, balanza, bruto/tara/neto **si realmente medidos y validados**, producto/contexto, anulación/reemplazo | **CF:** transferencia T2→T2 directa **no requiere crear evidencia de pesada**; sede sí tiene pesaje de descarga; T1→T2 directo una pesada. |
| `t2_control_checks` | Una repesada CONTROL independiente de movimiento | Peso observado, objeto verificado y referencia a original si es identificable, operador, instante, resultado de auditoría | **CF:** 0 efecto automático sobre stock, merma, liquidación, cobranza y aprobación de salida. |
| `t2_sales_refs` / vínculo comercial | Una referencia durable a pedido venta/línea/cliente origen externo | Clave fuente SharePoint, versión/snapshot y correspondencia pedido–cliente–destino/parada | No imponer `FK` a `purchase_orders` T1. Agrupación por domicilio no une pedidos. |
| `t2_returns` | Un hecho de devolución con procedencia, motivo y cantidad | Cliente/pedido origen si identificable, estado/condición, disponible en carga, timestamps | **CF:** devoluciones pueden recolocarse N veces, sin pesada en cliente. |
| `t2_reallocation_refs` | Vínculo entre una disponibilidad devuelta y cada recolocación | Origen devolución, movimiento a nuevo cliente, unidades y cantidades | **CF:** 20 jabas → 10/5 clientes + 5 sede; no reasignar una misma pesada operativa para destinos distintos. |
| `t2_operation_requests` | Identidad de una orden/reintento desde dispositivo | Clave idempotente, actor autenticado, hash de payload, resultado y estado | Reenvíos de celular, concurrencia de balanzas y transferencias; esquema y TTL PV. |
| `t2_audit_events` | Un cambio autorizado/corrección o anulación histórica | Actor, motivo, referencia, fecha y contexto mínimo seguro | No hacer UPDATE destructivo de pesadas; reversión con tratamiento de saldo PV. |
| `t2_settlements` | Un cierre/liquidación de `id_carga` | Referencias a movimientos/pesos, autor/fecha y balance reconciliado | **CF:** liquidación no es condición de segunda salida; ecuación general de merma/CRG-03 PV. |

**No incluir `warehouse_t2_receptions` como raíz por defecto.** No crear un ledger de inventario o totales de saldo independientes del detalle sin acordar cómo se derivan y qué dimensiones de control exige el negocio. Un esquema minimalista podría combinar algunas entidades propuestas, pero debe preservar sus **fronteras funcionales**.

## 3. Fuente de verdad conceptual para cantidades vs. pesos

| Operación CF | Registro primario | ¿Pesada nueva? | Tratamiento de peso |
|---|---|---|---|
| C-001 → C-002 directamente | Cantidades transferidas y unidad | **No obligatoria** | Un peso previo puede citarse como dato histórico, **no** como `peso_medido_ahora`. |
| C-001 → Fijo con descarga en sede | Cantidades y evidencia de pesaje al descargar | **Sí** | Registrar captura genuina, sujeto a bloqueo HW04 para implementación real. |
| Recolocación de devolución en ruta | Cantidades desde celular del chofer | **No exigida por la regla recibida** | No completar con «peso inferido» presentado como leído. |
| Cliente → T2 devolución | Cantidad/motivo y referencia cliente | Puede ser sin pesaje | Estado «sin evidencia de peso» representable. |
| T1 → T2 directo | Movimiento físico con pesada única | **Sí** | Misma evidencia respalda salida T1 + entrada T2 sin duplicación. |
| CONTROL | Registro de repesada de auditoría | Sí, pero **no operativa** | No modificar ledger, stock, merma, liquidación, cobranza o autorización. |

**Separación de columnas sugerida PT:** `quantity_value` + `quantity_unit` / `measured_weight_kg` (nullable) / `weight_source` y `weight_measured_at` (nullable), y referencias separadas al último peso histórico si necesario. Los nombres exactos, precisión decimal, clasificación y carga útil se deciden en DB-02; no multiplicar estimaciones como hechos.

## 4. Regla transaccional de preparación de segundo viaje (PT para DB-02)

```text
1. Crear identidad de C-002 en estado PREPARACION (estado PT, no enum final)
2. Verificar y registrar retorno físico de C-001
3. Conocer todo el saldo residual disponible y elegir exactamente UN destino:
   A: ubicación de Fijo concreta
   B: carga nueva C-002
4. Registrar movimiento(s) y cantidades con su unidad, procedencia y actor:
   C-001→C-002 directo: NO exigir pesada nueva
   C-001→Fijo en sede: evidencia de pesada real de descarga
5. Reconciliar origen y destino sin duplicación, por cada dimensión definida
6. Guardar aprobación de salida del AUXILIAR sobre C-002 (rol concreto PV)
7. Habilitar salida C-002; C-001 puede continuar SIN LIQUIDAR
```

Las transacciones de los pasos 4–6 deberán ser atómicas o idempotentes, con validación en servidor y bloqueos contra operaciones concurrentes. **No** es una transacción SQL implementada; la forma de impedir un doble saldo está pendiente de decisión de granularidad, autorizaciones y disponibilidad de datos. Un CONTROL no puede completar ninguno de los pasos 4–6 ni validar la salida.

### Invariantes candidatas (PT) que deberán pasar pruebas

1. `C-001 != C-002` para cada segunda salida.
2. Un remanente final de C-001 se traslada **íntegramente a un solo destino** (aunque haya varios productos/líneas al mismo destino).
3. No restar existencia del origen sin acreditar destino una sola vez; no aceptar saldos negativos por producto/condición.
4. Retorno es precondición, **liquidación no**.
5. No permitir autorización o salida C-002 sin registro trazable y completo del saldo remanente y actor Auxiliar con permisos vigentes.
6. Pedido comercial → registro de pesada y entrega propios para flujos ordinarios. La salida provincial con cliente genérico exige su propio contrato y descuento de carga sin perder documento de venta.
7. CONTROL no crea ni modifica movimientos, saldos ni pesos operativos.
8. Una recolocación móvil no inventa kg de báscula. El registro `cantidad=jabas` no implica `peso=...kg`.
9. Devoluciones sucesivas conservan procedencia conocida/mixta; no inventar productor de origen si fue mezclada.
10. Eventos anulados/reemplazados siguen visibles para reconstruir historia; la compensación operacional no está aprobada aún.

## 5. Autorización — matriz funcional vs. capacidad existente

| Operación | Responsable funcional conocido | Diseño técnico por validar |
|---|---|---|
| Autorizar salida | **Auxiliar** (CF) | Identificar identidad de usuario y rol/permiso específico, vigencia y alcance por carga. |
| Registrar recolocación | **Chofer**, desde móvil (CF) | Validar que el chofer está asignado a esa carga/venta, dispositivos, autenticación y operación offline. |
| Pesar al descargar en sede | Personal de pesaje (rol exacto PV) | Actor real, balanza, bloqueo por calidad HW04 antes de pesaje real. |
| Registrar traslado C-001→C-002 | Actor aún **PV** | No inferir que el Auxiliar u operador de CONTROL lo autoriza. |
| CONTROL | Auditor de control; responsable exacto **PV** | Aislar permiso de repesar de operaciones contables. |
| Liquidar y corregir operaciones | Funciones y estados **PV** | Diferenciar auditoría, anulación, liquidación y reclamo. |

**RLS/GRANTS PT:** denegar escrituras por defecto; cualquier tabla expuesta en `public` deberá tener RLS, permisos precisos por acción/contexto y validación de que usuario esté activo. `TO authenticated` sin predicado no es autorización. Preferir transacciones privilegiadas mínimas y revisadas; no usar el rol que el usuario envía desde frontend ni `user_metadata`; no exponer `service_role` en navegador. Ejecutar suite de pruebas con actor de cada rol en staging.

## 6. Compatibilidad con T1 y ventas externas

- Reutilizar `public.products.id` y `fleet_units.id` **solo cuando la entidad T2 pertenezca al mismo catálogo**; preservar snapshots históricos en eventos sin reescribir T1.
- Enlaces a `purchase_orders` y `routes` son contexto de entrada **T1**, no sustituyen rutas/pedidos de venta de despacho T2.
- Para ventas SharePoint, validar ID estable de pedido y detalle, versión, cliente, destinatario, fuente de venta y estado de confirmación antes de crear FK o espejo. `Estado_venta=Confirmado` por sí solo **no autoriza salida**, la autoriza el Auxiliar.
- Provincia con cliente genérico: el descuento **se realiza sobre la carga asociada** según el cliente; identidad final, facturación, conciliación y descuentos por unidad siguen PV.
- No modificar RPC `warehouse_t2_qa_*`; son lectura QA y no habilitan persistencia.

## 7. Secuencia aconsejada hacia DB-02, sin producción

| Incremento | Entregable | Gate |
|---|---|---|
| **DB-01.4-A** | Modelo lógico preliminar (este documento): identidades, fronteras y escenarios | **DOCUMENTADO**, no aprobado. |
| **DB-01.4-B** | Matriz de mínimos de saldo y ubicación Fijo, permiso Auxiliar/chofer, corrección y sincronización | Revisión funcional / TI; cerrar P0 antes de DDL. |
| **DB-02-A** | Especificación de migración de entidades sin efectos contables definitivos, constraints/FKs y RLS deny-by-default | SQL solo en rama y base **aislada**. |
| **DB-02-B** | Transacciones controladas, verificación de saldo, idempotencia y QA con datos ficticios | Aprobación de reglas, staging y pruebas negativas. |
| **DB-02-C** | Integración con frontend QA y pedidos externos, con despliegue controlado | Revisión de roles y operaciones antes de habilitar escrituras. |
| **HW04/HW05** | Resolver estabilidad, signo, calidad, seguridad local y rollback | Requisito independiente para cualquier captura física productiva. |

## 8. Casos de aceptación documentales (NO pruebas ejecutadas)

| Caso | Entrada ficticia | Resultado esperado |
|---|---|---|
| LM-01 | C-001 retorna con 20 jabas P y las transfiere a C-002 | C-002 recibe cantidades; **cero lecturas de balanza nuevas**; origen queda sin disponible P; autorización Auxiliar aparte. |
| LM-02 | C-001 retorna con 20 jabas P, se descarga a Fijo | Ingreso con evidencia de pesada de sede (pendiente gate HW real), sin usar CONTROL. |
| LM-03 | C-001 retorna con P=20 jabas, Q=5 jabas; solo traslada P | No autorizar salida C-002 hasta resolver Q. |
| LM-04 | C-001 traslada P parcialmente a Fijo y resto a C-002 | Bloqueo por **destino final dual**, aunque cada movimiento sea válido aisladamente. |
| LM-05 | Dos clientes distintos comparten dirección; reciben pedidos A y B | Pesadas/entregas diferenciadas por pedido, no unir por domicilio. |
| LM-06 | 20 jabas de una devolución: recolocar 10 y 5 desde celular, retornar 5 a sede | Cantidades 20→10→5→0; pesada al descargar en sede, sin peso inventado en recolocaciones. |
| LM-07 | CONTROL repesa producto | Solo evento de auditoría; ningún movimiento, autorización o ajuste. |
| LM-08 | Dos solicitudes simultáneas intentan gastar las mismas 20 jabas | Una única operación efectiva; la otra rechazada o reconocida como reintento por servidor. |
| LM-09 | El auxiliar quiere sacar C-002 sin retorno previo de C-001 | Bloqueo, aunque C-002 tenga cargas registradas. |
| LM-10 | C-001 retornada transferida totalmente y sin liquidar; Auxiliar autoriza C-002 | Salida permitida, cargas y liquidaciones independientes. |
| LM-11 | Provincia cliente genérico: venta reduce carga | Descuento de carga asociada; pedido/cliente final no se inventa. |
| LM-12 | Recolocación desconectada sin confirmación servidor | No doble descuento ni habilitación silenciosa de salida; estrategia offline todavía PV. |

## 9. Qué está y qué no está cerrado

**CF cerrado:** salida nueva `id_carga`; segunda salida tras retorno y traspaso completo no duplicado sin liquidar; destino único Fijo o C-002; T2→T2 directa sin pesada nueva, cantidades registradas; sede descarga con pesada; recolocaciones y devoluciones desde celular por cantidades; CONTROL separado; cross-docking 1 pesada; autorización salida Auxiliar; pedidos diferenciados.

**PV importante:** saldo mínimo por producto/javas/aves/kg/condición y manejo de mezclas; almacén Fijo y catálogo; responsable de registrar transferencias; roles de Auxiliar; reglas offline, anulación y corrección; fuente comercial provincia y clientes; liquidación/merma/mortandad; estrategia staging/costo. **Ninguna de estas decisiones se suple con un diseño conveniente.**

**Resultado:** listo como **borrador de arquitectura de DB-02**, **no listo para desplegar**. Sin SQL, sin escrituras, sin nuevas tablas, sin cambios de RLS ni en hardware.

## 10. Fuentes

- [DB-01.3 — decisión transferencia directa](WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md)
- [DB-01.3 — devoluciones y cliente genérico](WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md)
- [DB-01.2 — segundo viaje](WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md)
- [DB-01.1 — identidades, pedidos, CONTROL](WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md)
- [DB-01 — contrato funcional](WAREHOUSE_T2_DB01_FUNCTIONAL_DATA_MODEL.md)
- [DB-01 — registro de decisiones](WAREHOUSE_T2_DB01_DECISION_REGISTER.md)
- Supabase MCP read-only `information_schema.columns` / `information_schema.tables` el 2026-11-20; Supabase RLS docs: https://supabase.com/docs/guides/database/postgres/row-level-security
- Supabase changelog 2026-11: CLI v3 local por defecto y merge de branches requiere permiso production read-write; comprobar herramientas/ACL en implementación, no se usaron en DB-01.4.
