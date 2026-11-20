# DB-01.3 — Respuestas del cliente: recolocaciones móviles, cliente genérico y saldo único

> **CONFIRMACIÓN POSTERIOR DB-01.3 — 2026-11-20:** Ante la pregunta de transferencia **directa C-001→C-002**, el interlocutor confirma **«basta registrar las cantidades transferidas»**. **No hay pesada operativa nueva obligatoria** para ese caso. Ver [WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md](WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md). Con ello Q1 se resuelve **para T2→T2 directa**; Q2 sobre unidades de saldo continúa abierta. El texto histórico de Q1 queda subordinado a esta adenda. Se ha creado el [borrador lógico DB-01.4](WAREHOUSE_T2_DB014_LOGICAL_DATA_MODEL_DRAFT.md).


**Fecha:** 2026-11-20 (Perú).  
**Origen:** tres respuestas textuales del interlocutor del proyecto a las preguntas N2/N3, N1 y Q3 de [DB-01.3 — devoluciones](WAREHOUSE_T2_DB013_RETURNS_REALLOCATION_20261120.md) y [DB-01.3 — transferencias](WAREHOUSE_T2_DB013_MOVEMENTS_AND_BALANCE_TRANSFERS.md).  
**Estado:** REGLAS FUNCIONALES CONFIRMADAS PARA ESTOS TRES CASOS; contrato técnico general todavía **EN REVISIÓN**. No autoriza SQL productivo ni cambiar Supabase, HMI o hardware.

## 1. Respuestas originales y alcance preciso

| Ref | Respuesta del cliente comunicada | Estado que se puede cerrar | No deducir |
|---|---|---|---|
| N2 + N3 | «Se registra las cantidades desde su celular, sí se pesan al descargarlas en sede.» | **CONFIRMADO**: al recolocar mercancía devuelta en ruta se registran cantidades desde celular; cuando se descarga remanente en sede **sí se realiza pesaje de descarga**. | No afirmar pesada de cliente/recolocación, ni que las unidades capturadas son únicamente jabas en todos los casos. No extrapolar a trasbordo T2→T2. |
| N1 | «Sí correcto se descuenta directamente de la carga asociada al cliente.» | **CONFIRMADO para el flujo descrito de provincia con cliente genérico**: la venta/entrega reduce la disponibilidad de la carga asociada al cliente genérico, sin depender de que el comprador final se conozca al partir. | No concluir que se omiten registros de venta, comprador real, cobranza, comprobantes ni que puede reducirse saldo sin auditoría. La clave exacta de carga y su relación con cliente genérico siguen pendientes. |
| Q3 | «No lo divide es uno solo.» | **CONFIRMADO para saldo remanente de la carga anterior**: al preparar segunda salida, el saldo restante se transfiere **íntegramente a un solo destino**, **Fijo o C-002**, y no se reparte simultáneamente entre ambos. | No prohibir la **recolocación múltiple de devoluciones entre clientes** durante la ruta; es un flujo diferente. Tampoco resolver Q1 (si transferencia directa T2→C-002 exige pesada). |

**Diferenciar el ámbito:** Una devolución puede distribuirse posteriormente entre clientes y sede (20 jabas = 10 + 5 + 5) mientras todavía hay **carga móvil activa**. En cambio, el **saldo final de C-001 retornada que se vacía para permitir C-002** se entrega a **un solo destino** (Fijo **o** C-002), según respuesta expresa. No confundir ambos eventos ni generalizar la regla de indivisibilidad al escenario de devolución.

## 2. Flujo operativo de devoluciones y entrega en sede

**Evidencia previa del cliente:** una carga de T2 con devoluciones puede recolocar a varios clientes y volver en cero o descargar a sede. El chofer necesita lista de devoluciones en celular.

**Evidencia nueva:** se registran cantidades desde el celular para recolocaciones; **se pesa al descargar en sede**.

### Ejemplo de aceptación (basado en 20 jabas de la conversación)

```text
Devolución de un cliente: +20 jabas disponibles en móvil T2
    |
    +-- Recoloca 10 jabas -> Cliente 1, chofer registra cantidad en celular
    |                       saldo móvil de esa partida = 10 jabas
    +-- Recoloca  5 jabas -> Cliente 2, chofer registra cantidad en celular
    |                       saldo móvil de esa partida = 5 jabas
    +-- Regresa a sede 5 jabas -> descarga y PESADA operativa de ingreso a Fijo
                            saldo móvil de esa partida = 0 jabas
```

**Restricciones:**
- No atribuir kg a las 10 o 5 jabas recolocadas sin evidencia de pesaje comparable. Esos movimientos pueden estar sustentados en **cantidades móviles**, no en lectura física en cliente.
- La pesada en sede **no** es `CONTROL` por defecto: su propósito es documentar un movimiento de descarga hacia Fijo, a diferencia de `CONTROL`, que es una repesada de auditoría sin efecto de inventario. El diseño exacto de entrada/pesada y validación queda pendiente.
- El valor de peso obtenido al final **no necesariamente equivale** a la suma de pesos históricos; no ajustar merma ni inventar peso de cada recolocación.
- Una «carga en cero» describe ausencia de disponible después de operaciones acreditadas, **no liquida** automáticamente la carga.

### Datos mínimos candidatos (NO columnas aprobadas)
- Para recolocación móvil: `id_carga`, referencia a devolución/disponible, cliente/destino identificado, producto/condición, cantidad+unidad, fecha, chofer y estado de registro/sincronización.
- Para descarga en sede: carga origen, Fijo de destino concreto, producto/cantidad/unidad, evidencia de pesada de descarga, hora, actor y confirmación de ingreso.
- Para saldo: conservar trazabilidad de **existencia original**, por qué volvió, dónde se recolocó y qué cantidad restante fue recibida en Fijo.

La posibilidad de operación offline, registro de varias variedades/productos, estado del retorno, calidad/condición e idempotencia siguen decisiones técnicas posteriores.

## 3. Venta provincial con cliente genérico

```text
Carga T2 C-PROV-01 -> asociada al cliente genérico de provincia
  Venta / entrega real en provincia (comprador real inicialmente desconocido)
    -> descuento de disponibilidad de esa carga asociada
    -> registro comercial / identidad final: PENDIENTE de contrato
```

**Confirmado:** se descuenta de la carga asociada al cliente genérico.  
**NO confirmado:** cómo obtener ID del comprador real, si se crea pedido de venta individual posterior, documento fiscal, captura de cantidades/pesos, quién autoriza venta, conciliación comercial/cobranza o cierre y merma. La excepción no autoriza una pesada física ficticia ni fusionar clientes individuales definidos fuera de provincia.

**Recomendación técnica condicionada:** representar el descuento con un evento rastreable e idempotente asociado a la carga; no implementar un `UPDATE stock = stock - cantidad` sin actor, evidencia y reconciliación. La estructura definitiva requiere contrato funcional comercial.

## 4. Saldo final de viaje retornado: un destino, sin división

La regla [DB-01.2](WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md) ya confirma que la salida C-002 no exige haber liquidado C-001 si C-001 retornó, su saldo fue transferido/registrado por completo y no se duplica. **La presente respuesta añade exclusividad de destino**:

- **Opción A**: TODO saldo final de C-001 -> Fijo.
- **Opción B**: TODO saldo final de C-001 -> nueva carga C-002.
- **NO PERMITIDO para este caso:** partir el saldo de C-001 entre Fijo y C-002 (ejemplo 20 kg + 20 kg de un saldo de 40 kg).

Para saldo mixto (varios productos, condición, jabas, kg), «todo» se debe verificar por el conjunto real de existencias. **No** se determina aún la unidad contable canónica o fórmula de equivalencia entre aves/jabas/kg.

**Punto técnico que permanece:** un flujo de traslado podría usar varios registros de operación **al mismo destino exclusivo** (p. ej., varios productos) sin contradecir la exclusividad de destino. El número de pesadas/operaciones requerido sigue por validar; no introducir un único registro obligatorio por inferencia.

## 5. Escenarios para DB-02 (conceptuales, NO ejecutados)

| ID | Escenario | Resultado esperado |
|---|---|---|
| DR-01 | 20 jabas devueltas, recolocadas 10/5, 5 descargadas en sede | Cantidades móvil: 20→10→5→0; ingreso a sede con **pesada de descarga**; no inventar kg para jabas recolocadas. |
| DR-02 | 20 jabas recolocadas completamente a clientes, camión vuelve en cero | Sin pesada de ingreso a sede porque no hubo descarga; evento de retorno/validación de cero **PENDIENTE de procedimiento**. |
| DR-03 | C-001 retornó, saldo 40 kg -> Fijo 40 kg | Un destino; permitir C-002 tras registro completo, sin duplicar, y aprobación del Auxiliar. |
| DR-04 | C-001 retornó, saldo 40 kg -> C-002 40 kg | Un destino; permitir segunda salida bajo condiciones; **método de pesaje T2→T2 PENDIENTE**. |
| DR-05 | C-001 retornó, 40 kg -> Fijo 20 kg + C-002 20 kg | **No cumple** la regla de destino único para el saldo final de C-001. |
| DR-06 | Carga provincial con cliente genérico registra venta/entrega | Descuento de carga asociada a cliente genérico, sin asignación ficticia de comprador final; documentos comerciales pendientes. |
| DR-07 | Dos clientes comparten dirección en salida ordinaria | Mantener pesadas/entregas independientes de cada pedido, sin agrupación por domicilio. |
| DR-08 | Chofer reenvía una recolocación de 10 jabas tras perder red | No doble descuento; idempotencia como diseño pendiente, no capacidad ya implementada. |

## 6. Estado de las preguntas DB-01.3

| Pregunta anterior | Estado actualizado |
|---|---|
| Q1 ¿Traslado T2→Fijo o T2→C-002 exige pesada operativa? | **PARCIAL:** sí se pesa al **descargar en sede**. No está confirmado el protocolo de **transferencia directa C-001→C-002**, ni todos los puntos de pesada para otros movimientos. |
| Q2 ¿Cómo se demuestra saldo completo? | **PARCIAL:** las cantidades móviles de devoluciones se registran; falta decidir cierre por producto/jabas/aves/kg/condición y verificación del cero. |
| Q3 ¿El remanente de C-001 puede dividirse entre Fijo y C-002? | **CERRADA FUNCIONALMENTE:** NO. Todo el remanente de la carga retornada se envía a **un solo destino**. |
| N1 ¿Se descuenta directamente de carga de cliente genérico en provincia? | **CERRADA en regla de descuento:** SÍ, asociado a carga del cliente genérico. Reconciliación comercial sigue abierta. |
| N2/N3 ¿Chofer registra cantidades desde móvil y se pesa al descargar en sede? | **CERRADAS en método indicado:** SÍ, cantidades desde celular en recolocación y pesada al ingresar físicamente en sede. Registro, validación y unidades concretas aún por modelar. |

## 7. Pregunta siguiente sugerida (una sola decisión de mayor impacto)

**¿Al transferir el remanente directamente del camión retornado C-001 al nuevo camión/carga C-002, se realiza una nueva pesada operativa, igual que al descargar en Fijo, o se transfieren cantidades registradas de otra forma?**

La regla de salida, exclusividad del destino, CONTROL y aprobación del Auxiliar **ya están respondidas** y no deben preguntarse otra vez. El contrato comercial provincial y las autorizaciones finas pueden seguir en una segunda ronda.

## 8. Gate de implementación

Este documento **actualiza decisiones funcionales**, no es una migración ni altera datos. Para DB-02 de escrituras reales faltan: definir pesada T2→T2, magnitudes de saldo y su conservación, catálogo Fijo, roles/autoridad, correcciones, liquidación, SharePoint venta provincial, idempotencia, RLS y staging aislado. HW04 sigue backlog y capturas físicas reales permanecen bloqueadas.

**No se ejecutó SQL, no se cambió Supabase, Hostinger ni HW03/HW05.**
