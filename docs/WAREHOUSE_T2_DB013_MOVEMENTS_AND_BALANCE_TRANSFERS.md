# DB-01.3 | Contrato conceptual de movimientos y transferencias de saldo T2

> **DECISIÓN FINAL Q1 PARA T2→T2 DIRECTO — 2026-11-20:** [WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md](WAREHOUSE_T2_DB013_DIRECT_T2_TRANSFER_DECISION_20261120.md) confirma que basta registrar **cantidades** en el traspaso C-001→C-002, **sin nueva pesada obligatoria**. Al descargar en sede **sí se pesa**. No inventar kg ni usar CONTROL; conservar saldo de origen/destino y destino único. El siguiente borrador [DB-01.4](WAREHOUSE_T2_DB014_LOGICAL_DATA_MODEL_DRAFT.md) no crea tablas. Preguntas Q1/Q3 son históricas donde contradigan estas confirmaciones; **Q2 y roles/correcciones siguen pendientes**.


> **ACTUALIZACIÓN DB-01.3 (2026-11-20):** [WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md](WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md) confirma que **todo el saldo final de una carga retornada va a UN destino exclusivo** (**Fijo o nueva carga**, no ambos); Q3 está **resuelta**. Al descargar remanente en sede **sí se pesa** (Q1 parcialmente resuelta), mientras las recolocaciones de devoluciones se registran por cantidades desde celular. Q1 permanece abierta para transferencia **directa T2→T2**, y Q2 requiere formalizar dimensiones de saldo y cómo verificar cero. La tabla histórica de Q1–Q7 debajo no representa el estado final cuando discrepa de esta nota.


> **EVIDENCIA FUNCIONAL NUEVA (2026-11-20):** [WAREHOUSE_T2_DB013_RETURNS_REALLOCATION_20261120.md](WAREHOUSE_T2_DB013_RETURNS_REALLOCATION_20261120.md) documenta que una **devolución** puede recolocarse entre varios clientes y retornar parcialmente a sede (20 jabas: 10 + 5 + 5), que el camión puede quedar en cero por recolocación total o descarga, y la excepción provincial de **cliente genérico**. Una salida ordinaria a cliente definido **no se divide**. **No** interpretar esta excepción como permiso de repartir una pesada entre destinos distintos. Las preguntas de este contrato **Q1** (pesada T2→Fijo/T2), **Q2** (magnitudes del saldo) y **Q3** (división del saldo previo entre Fijo/C-002) permanecen sin resolución completa; Q2 solo tiene evidencia parcial en jabas.


**Fecha:** 2026-11-20.  
**Estado:** DISEÑO CONCEPTUAL CANDIDATO — **VALIDACIÓN FUNCIONAL DE TRANSFERENCIAS PENDIENTE**.  
**Fuente prioritaria:** [DB-01.2 — segunda salida aprobada](WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md), [respuestas directas sobre carga/pedido/C​​ONTROL](WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md), [reconciliación funcional](WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md) y [modelo R2](WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md).  
**Alcance:** contrato de estados/evidencias e invariantes para T2, sin tablas definitivas, SQL, RPC, RLS, ledger, stock productivo ni modificaciones de hardware.

> **NO GO a DB-02 productivo:** la confirmación de una regla de salida no aprueba automáticamente cómo se pesa cada transferencia, cómo se representa el saldo, quién ejecuta el traslado ni los cálculos de merma. Toda decisión propuesta a continuación se etiqueta explícitamente.

## 0. Etiquetas de evidencia

| Etiqueta | Significado |
|---|---|
| **CF — Confirmado funcionalmente** | Acuerdo expreso del proyecto/cliente o regla previa explícitamente confirmada en las fuentes citadas. |
| **DG — Descrito por la guía** | Comportamiento mencionado en la guía sin aprobación técnica completa. |
| **PT — Propuesta técnica** | Recomendación de diseño a verificar; no imponer en esquema productivo. |
| **PV — Pendiente de validación** | Respuesta necesaria del funcional, operaciones, TI o auditoría. |

No interpretar la existencia de un identificador o evento conceptual como la existencia de una tabla/columna en Supabase.

## 1. Decisiones de negocio vigentes (CF)

1. **Cada salida/viaje tiene un `id_carga` nuevo.** Unidad física, ruta, sesión y carga no son identidades intercambiables (DB-01.1).
2. **La nueva salida puede ocurrir antes de liquidar la anterior**, solo si la anterior **retornó**, **todo el saldo fue transferido y registrado** a **Fijo** o a la nueva carga, y **no se duplicaron existencias** (DB-01.2, confirmado 2026-11-20).
3. **El Auxiliar aprueba la salida.** No se ha mapeado a un rol real `public.app_role` y no se asume que apruebe transferencias.
4. **Una pesada operativa evidencia un movimiento físico** de origen a destino; no se subdivide una única pesada entre destinos físicos distintos ni se duplica por representar salida T1 y entrada T2.
5. **T1 → T2 directo (cross-docking)**: una pesada para ese movimiento, cuyo sentido físico comprende salida T1 y entrada T2. **T1 → almacén → T2**: dos movimientos y dos pesadas, una al ingresar y otra al salir.
6. **Cada pedido de venta tiene pesada y entrega propias** aunque los pedidos compartan parada/dirección. Dirección, parada, pedido y cliente no son la misma identidad.
7. **CONTROL es repesada de verificación** sin crear movimiento ni afectar stock, merma, liquidación o cobranza; tampoco aprueba salida.
8. En comparación simple de mediciones equivalentes: **variación firmada = peso final − peso inicial**, con pérdida negativa (100→97 kg = −3 kg; −3 % en el ejemplo). **No** está cerrada la liquidación general por retornos/entregas/mortandad y CRG-03.
9. Una devolución de cliente puede existir sin pesada física en cliente (R2.1). No imponer el falso axioma «todo movimiento debe tener balanza».

## 2. Catálogo conceptual de ubicaciones y sujetos (PT para representación)

| Elemento | Identidad de negocio / límites |
|---|---|
| **Carga móvil T2** | `id_carga` único por salida. C-001 y C-002 son diferentes aunque correspondan al mismo camión. No usar placa como PK. |
| **Fijo** | Almacén físico explícito escogido por operación. El código, tipos de módulos, unidades y asociación con catálogos reales siguen PV; no confundir con «cualquier destino» ni con ruta T1. |
| **Unidad física** | Vehículo, placa y capacidad; puede asociarse a varias cargas históricas. |
| **Pedido / cliente / parada** | Identidades diferentes. La misma dirección puede alojar clientes distintos y pedidos separados. |
| **Tráiler T1 / cámara** | Fuentes/destinos físicos distintos de una carga T2. `public.routes` actual de Supabase corresponde a compras T1: no reutilizarlo como ruta T2 por inferencia. |
| **Movimiento físico** | Hecho contextualizado origen → destino; no representa por sí solo una pesada, un botón, un ajuste contable o una aprobación. |
| **Evidencia de pesada operativa** | Cuando el proceso lo exige, lectura asociada a un movimiento físico; no es saldo ni asiento por sí sola. |
| **CONTROL** | Repesada autónoma de auditoría, relacionada con el objeto verificado (relación exacta PV); siempre sin movimientos ni efectos automáticos. |

### Vista orientativa (NO ERD definitivo)

```text
Camión físico U-01
  Carga T2 C-001 (salida 1) -- retorna --> saldo identificado por producto
          |                                  |
          |                traslado físico registrado (PT)
          |                        /                    \
          v                       v                      v
    pendiente liquidar          Fijo             Carga T2 C-002 (salida 2)
                                                    |
                                                 salida (Auxiliar)
  C-001 sigue identificable; C-002 != C-001
```

La diferencia entre transferencia a Fijo y directa a C-002 no es el cambio de un campo de ubicación: se debe poder explicar el **hecho físico**, su autorización cuando proceda, cantidades y evidencia. No insertar automáticamente movimientos T1 ficticios.

## 3. Tipos de movimiento: situación actual

| Origen → destino | Sentido | Evidencia de báscula | Estado |
|---|---|---|---|
| **T1 → T2** | Cross-docking directo | **Una pesada operativa** para salida/entrada | **CF** |
| **T1 → Fijo** | Ingreso a almacenamiento | **Pesada de ingreso** | **CF** según conversación Roberto (almacén) |
| **Fijo → T2** | Retiro de almacén / carga móvil | **Nueva pesada de salida** | **CF** según conversación Roberto (almacén) |
| **T2 C-001 retornado → Fijo** | Reubicación de saldo previo a siguiente viaje | **¿Pesada operativa nueva? PV**; la regla CF exige traslado completo y registrado | **CF propósito / PT mecanismo** |
| **T2 C-001 retornado → T2 C-002** | Trasbordo a nueva carga | **¿Pesada operativa nueva? PV** | **CF destino permitido / PT mecanismo** |
| **T2 C-001 → otro T2** | Trasbordo genérico | A definir (R2.1 lo prevé) | **DG/PV** |
| **T2 → cliente** | Entrega/recolocación por pedido | Pedido y entrega propios; balanza en cliente solo si proceso la requiere | **CF identidad de pedido / PV evidencia exacta** |
| **Cliente → T2** | Devolución parcial/total | Puede ser sin pesada en cliente | **CF** |
| **T2 → Fijo al retornar** | Retorno a sede | Validar si siempre nueva pesada y cómo tratar mezcla/devoluciones | **DG/PV** |
| **CONTROL** | Repesada de auditoría | Sí, lectura independiente **sin movimiento** | **CF** |

**Precisión:** la declaración de Roberto «para almacén son dos pesadas» confirma el caso **T1→almacén→T2**. No demuestra por sí sola que *todo* trasbordo T2→T2, devolución o reubicación de saldo tenga el mismo protocolo. Esa extensión está pendiente.

## 4. Contrato lógico de transferencia del saldo de un viaje retornado (PT para implementación)

### 4.1 Precondiciones propuestas

- Identificar `id_carga_origen=C-001` como **retornada**, con evento fechado y actor confiable (la fuente de confirmación del retorno es PV).
- Identificar por separado `id_carga_destino=C-002` **o** ubicación Fijo específica. No permitir destino igual al origen ni destino inexistente.
- Identificar el saldo existente **por producto, condición y unidad de control pertinente**; no agregar aves, jabas y kg como si fueran magnitudes intercambiables. Fuente de saldos derivada de hechos por diseñar.
- Verificar que **no haya salida ya autorizada sobre la nueva carga** al ejecutar una transferencia que la altere, salvo regla posterior explícita.
- Validar existencia disponible y que la operación no exceda capacidad del móvil, cuando el negocio establezca qué límites son bloqueantes.
- Registrar una identidad única del intento y su contexto para descartar reenvíos y doble descuento; la tecnología (UUID/hash/bloqueo) es PT.

### 4.2 Hechos mínimos que una futura transacción debería poder explicar (PT, no columnas aprobadas)

| Campo conceptual | Finalidad |
|---|---|
| Identidad inmutable de evento/solicitud | Reconstrucción, idempotencia y referencia a anulación |
| `id_carga` origen y ubicación destino concreta | No confundir misma placa con mismo saldo; referenciar C-001, C-002 o Fijo |
| Producto / clasificación / estado / procedencia conocida | Evitar mover indistintamente producto de categorías distintas; mezclas PV |
| Cantidades **con sus unidades** | Javas, aves y kg por separado; semántica de cada una PV |
| Pesada operativa / evidencia manual justificada (si aplica) | Trazar peso sin atribuir estabilidad real ni fabricar una lectura |
| Instantes físicos y de registro | Auditoría del desfase entre operación y digitalización |
| Operador, responsable/validador y motivo | Permisos y corrección posterior; roles reales PV |
| Estado de movimiento y referencia de reversión | Evitar que una operación anulada continúe contabilizada como vigente |
| ID de operación de origen y destino / versión | Demostrar una sola salida y una sola entrada, no dos movimientos inventados |

### 4.3 Conservación y doble conteo (PT como invariante de seguridad)

Para **cada producto/unidad de medida comparable**, en un traslado puro de 40 kg (ejemplo ficticio):

```text
Antes:  C-001 = 40 kg; Fijo = 0; C-002 = 0
Caso A: trasladar 40 kg C-001 → Fijo
Después: C-001 = 0; Fijo = 40; C-002 = 0
Caso B: trasladar 40 kg C-001 → C-002
Después: C-001 = 0; Fijo = 0; C-002 = 40
```

**No se crea ni pierde producto por una transferencia pura:** suma comparable de existencias antes y después permanece igual. Pero **no asumir** igualdad exacta de mediciones de peso a dos tiempos distintos si hubo merma/mortandad; **registrar discrepancia y detener la reconciliación** hasta que exista su regla de tratamiento. No «ajustar» automáticamente el peso o inventar merma para cuadrar.

- Un saldo de C-001 **totalmente transferido** equivale, conceptualmente, a **ningún remanente disponible pendiente** en C-001, por cada dimensión definida por negocio; no basta `SUM(kg)=0` si hay compensaciones indebidas entre productos.
- Puede haber varias operaciones de traslado hasta agotar saldo; si el cliente requiere *un solo destino* Fijo **o** nueva carga para la totalidad, o permite dividir entre ambas, se preguntará expresamente antes de SQL.
- Si el saldo era cero, documentar un **cero verificado**; no crear un movimiento «0 kg» ficticio.
- Nunca confiar en totales de frontend como fuente de verdad para autorizar salida; verificación transaccional por diseñar.

### 4.4 Evento de salida 2 (PT estados / CF condición)

La condición **CF** de DB-01.2 puede expresarse lógicamente como:

```text
PuedeAutorizarSalida2 =
  nueva_carga.id_carga != anterior.id_carga
  Y anterior.consta_retornada
  Y saldo_anterior_totalmente_transferido_y_registrado
  Y no_hay_existencias_duplicadas
  Y auxiliar_autorizado_confirma_salida
```

El **motor** que valida `consta_retornada`, `totalmente_transferido` y `no_hay_existencias_duplicadas` es PT y no existe aún. Además, se deben atender otras reglas comerciales, capacidad, seguridad y autorización sin interpretarlas como aprobadas por este contrato.

**Distinguir**: retorno (hecho físico), traslado (movimiento físico), conciliación de saldo (resultado), autorización (decisión del Auxiliar), salida (hecho físico), liquidación (cierre posterior del viaje anterior). Ninguna sustituye a otra.

## 5. Flujo documental candidato y errores

```text
C-001 en ruta
  -> [RETORNO ACREDITADO]
  -> [SALDO IDENTIFICADO Y CONCILIADO]
  -> [TRASLADO(S) FISICO(S) REGISTRADO(S) A FIJO O C-002]
  -> [C-001 SIN DISPONIBLE REMANENTE]
  -> [AUTORIZACIÓN AUXILIAR PARA SALIDA C-002]
  -> [SALIDA DE C-002]
  -> [LIQUIDACIÓN DE C-001 PUEDE SEGUIR PENDIENTE]
```

Los corchetes representan **eventos candidatos**, NO estados/aprobaciones técnicas ratificados. La secuencia de creación/ID de C-002 antes de su salida debe permitir asociar a ella una transferencia anterior sin convertir dos viajes en uno solo. Las transiciones finales y los responsables de cada paso siguen PV.

| Riesgo | Comportamiento seguro propuesto |
|---|---|
| Dos operadores transfieren el mismo saldo a la vez | Solo una consume la disponibilidad; la otra detecta conflicto sin efectos parciales |
| Frontend reenvía la misma transferencia tras timeout | Respuesta idempotente; no descontar ni acreditar por segunda vez |
| Falla tras descontar origen, antes de acreditar destino | No permitir saldo «en el limbo»: transacción atómica o estado explícito de tránsito reconciliable, según proceso físico aprobado |
| Saldo físico no coincide con registro | Registrar discrepancia/estado en revisión, bloquear autorización de segundo viaje hasta resolverla; no manipular merma automáticamente |
| CONTROL arroja otro peso | Registrar observación comparativa sin mover saldo ni cambiar pesada operativa |
| Se anula operación tras segunda salida | No borrar historial ni reescribir en silencio; tratar como excepción con autorización y efecto compensatorio por definir |
| Destino Fijo no identificable | No aceptar «Fijo» genérico como identidad suficiente de almacén sin catálogo confirmado |
| Saldo de productos distintos con signos compensados | Bloquear: no usar suma neta agregada para ocultar productos con déficit/sobrante |
| Transferencia a C-002 antes de que exista su ID | Crear identidad de carga en estado preparatorio (candidato), no usar placa como FK ni fingir que salió |

## 6. Casos de aceptación DB-01.3 (ficticios, no pruebas ejecutadas)

| Caso | Datos ilustrativos | Resultado esperado |
|---|---|---|
| T-01 | C-001 retornó, 40 kg producto P a Fijo (movimiento válido), Auxiliar aprueba C-002 | Autorizar segunda salida sin liquidar C-001; Fijo recibe 40; C-002 no hereda salvo otro movimiento |
| T-02 | C-001 retornó, 40 kg producto P a C-002, Auxiliar aprueba | Autorizar C-002; 40 kg disponibles **solo** en C-002; C-001 sigue pendiente de liquidar |
| T-03 | C-001 no retornó; se solicita C-002 | Bloqueo |
| T-04 | C-001 retornó con P=30 kg, Q=10 kg, solo se transfirió P | Bloqueo: Q permanece; no declarar saldo cero |
| T-05 | C-001 retornó con P=30 kg, se registra P=30 hacia Fijo y además P=30 hacia C-002 | Bloqueo de duplicación / no aceptar ambos consumos |
| T-06 | C-001 tiene saldo 0 verificado; C-002 autorizado | No crear traslado ficticio de cero; falta procedimiento de verificación |
| T-07 | CONTROL mide 39 kg vs operativa 40 | Auditoría sin mover existencias, recalcular merma, cobrar ni liquidar |
| T-08 | Una transferencia idéntica se envía dos veces por red | Un único efecto de descuento/acreditación (PT de idempotencia) |
| T-09 | Se caen servidor/red tras descontar origen | Nunca dejar un traslado parcialmente contabilizado sin recuperación explícita (PT) |
| T-10 | Un pedido A y B comparten domicilio, ambos en C-002 | Cada pedido mantiene sus pesadas/entregas distintas; nunca fusionar por dirección |
| T-11 | Primera carga retorna, pero Auxiliar no autoriza C-002 | Salida bloqueada aunque el saldo esté reubicado |
| T-12 | T1→T2 cross-dock | Una pesada operativa y un movimiento, sin doble asiento físico |
| T-13 | T1→Fijo→T2 | Dos pesadas operativas en dos movimientos; no reetiquetar como un cross-dock directo |
| T-14 | Falla comprobación de peso/aves/javas de la misma transferencia | Marcar discrepancia y bloquear salida hasta resolución validada; no «cuadrar» al vuelo |

## 7. Preguntas concretas a resolver antes de validar este contrato

**Q1 — Báscula obligatoria para saldo reubicado (P0):** Cuando el camión C-001 vuelve con javas/producto y se transfiere su remanente a **Fijo** o directamente a **C-002**, ¿cada operación exige una nueva **pesada operativa**? ¿Qué sucede si el remanente se registra por javas/aves sin báscula? Separar del CONTROL, que no mueve stock.

**Q2 — Granularidad del saldo (P0):** Al decir «transferir completamente el saldo», ¿debe cerrarse **por producto + cantidad de javas + aves + kg**, y, cuando corresponde, procedencia/clasificación/condición? ¿Qué magnitudes permiten verificar un saldo remanente como cero? Se requiere un ejemplo real mixto.

**Q3 — Destinos: división o exclusivo (P0):** Si quedan 40 kg, ¿pueden pasar **20 kg a Fijo y 20 kg a C-002**, ambos con sus movimientos registrados, o deben ir **todos** a un solo destino elegido? La regla aprobada menciona «Fijo o nueva carga», sin resolver la división.

**Q4 — Actor y autorización del traslado (P1):** ¿Quién ejecuta/valida el traslado y quién registra el retorno? Sabemos solo que el **Auxiliar autoriza la salida**. ¿Qué papel cumple el pesador y quién resuelve discrepancias o autoriza anulaciones?

**Q5 — Diferencias y reversión (P1):** Si el retorno pesa 40 kg y la repesada operativa de traslado da 39 kg, ¿se registra merma del trayecto, una diferencia pendiente de revisión, o se rehace el pesaje? ¿Cómo se corrige un traslado erróneo sin borrar historia? No usar CONTROL para ajuste.

**Q6 — Fijo y ubicación exacta (P1):** ¿Qué almacenes/módulos cuentan como «Fijo» para esta regla y cómo se identifica el destino real? No crear un catálogo genérico sin validación.

**Q7 — Salida previa y nuevas cargas (P1):** ¿En qué momento se crea `id_carga=C-002` para recibir traslado directo antes de salir? ¿Puede haber varias cargas preparatorias para el mismo camión? ¿Cómo bloquear doble autorización?

## 8. Gates y secuencia siguiente

**DB-01.3 actual**: se ha definido un **contrato candidato**, no una norma de persistencia aprobada. La regla confirmada de DB-01.2 está intacta. Para cerrar DB-01.3 con funcional: obtener respuestas Q1, Q2 y Q3 (principalmente), después Q4–Q7, y convertirlas en un flujo ilustrado aceptado. Solo entonces definir modelo lógico/DDL candidato para DB-02 en **staging aislado**, con roles/RLS e idempotencia revisados, sin usar tablas T1 como saldos T2.

**Permanecen independientes**: contrato de Pedidos de Venta y SharePoint, autorización y roles, política de merma completa, mortandad, CONTROL, hardware HW04/HW05. Ninguna de estas materias se aprueba por la presente propuesta.

**No se hizo ninguna escritura de Supabase, cambio de tarea de Windows, operación sobre balanzas, despliegue, ni actualización de frontend.**
