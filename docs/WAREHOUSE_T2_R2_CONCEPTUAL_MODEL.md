# Warehouse T2 — Modelo conceptual R2.1

> **ADENDA DE CAMPO DB-01.3 (2026-11-20):** [WAREHOUSE_T2_DB013_RETURNS_REALLOCATION_20261120.md](WAREHOUSE_T2_DB013_RETURNS_REALLOCATION_20261120.md). Roberto confirma por mensaje: el chofer puede recolocar devoluciones entre **varios clientes**, retornando sin producto o descargando en sede; ejemplo 20 jabas devueltas → 10 + 5 a clientes, 5 a sede. El celular debe mostrar devoluciones disponibles. Una salida ordinaria para cliente definido no se divide; excepción de ruta provincial con cliente genérico pendiente de precisar. Estas declaraciones enriquecen el modelo conceptual sin habilitar schema, ledger, balanza o producción.


**Estado:** consolidación funcional y arquitectónica documental. **No autoriza implementación productiva, SQL, migraciones ni cambios remotos.**

**Referencia de línea base:** [WAREHOUSE_T2_REBASELINE_V11.md](WAREHOUSE_T2_REBASELINE_V11.md) y [WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md](WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md).

## 1. Resumen ejecutivo

F2-R2.1 confirma que una pesada evidencia un único movimiento físico y no una redistribución administrativa. En particular, el cross-docking usa la misma pesada física para la salida de T1 y la entrada de T2; no se duplica el peso ni el inventario mediante una segunda pesada independiente. La representación técnica de esos efectos sigue pendiente.

El almacén móvil T2 se entiende por la secuencia conceptual **unidad física T2 → ruta → sesiones de carga → movimientos**. La placa identifica la unidad, pero no sustituye ruta ni sesión. El mismo camión puede volver a cargarse durante una ruta o iniciar otra ruta distinta.

Devoluciones, mezcla de devoluciones y recolocaciones quedan funcionalmente descritas, mientras que stock, lote, ledger, saldo, cardinalidades, máquina de estados y persistencia permanecen deliberadamente sin diseñar. La captura confiable de pesos y movimientos precede al cálculo formal de mermas.

## 2. Matriz de decisiones confirmadas

| Tema | CONFIRMADO FUNCIONALMENTE | No decidido por esta confirmación |
| --- | --- | --- |
| Pesada y movimiento | Una pesada corresponde a un movimiento físico. No se repesa solo para distribuir jabas entre destinos; la redistribución no genera pesadas ficticias. | Forma técnica de representar movimiento y efectos de inventario. |
| Cross-docking | Una misma pesada física sirve como salida T1 y entrada T2; no hay segunda pesada que duplique peso ni inventario. | Si será evidencia compartida, un movimiento con efectos múltiples u otra representación conceptual. |
| Identidad T2 | La placa identifica la unidad física; cada operación de carga tiene sesión asociada a una ruta. | Identidad relacional, claves y cardinalidades. |
| Recargas | Un camión puede volver a recibir carga en la misma ruta o en una nueva ruta. | Reglas de reapertura frente a nueva sesión. |
| Operación | El Asistente de Logística revisa carga en tablet, confirma carga, ordena ruta e interviene en cierre del almacén móvil. | Estados, validaciones, permisos finos y liquidación. |
| Devolución | Chofer registra entrega y puede marcar devolución completa o parcial; la devolución reincorpora producto al T2 y conserva procedencia si se conoce. | Dato mínimo cuando no hubo pesada en cliente. |
| Recolocación | Puede ser parcial, total o múltiple; puede mezclar devoluciones y lo no recolocado vuelve a sede. | Reglas automáticas de atribución, FIFO/LIFO o desagregación. |
| Mermas | Primero capturar pesos y movimientos confiables; habrá pesos contextualizados. | Fórmula, tolerancias, momento y responsable de validación. |
| Anulación | Una pesada errónea puede anularse y repesarse; tras salida a ruta o recepción por peladero requiere autorización superior. | Autorizadores exactos, auditoría, efectos y límites temporales. |
| Pedido de Venta | Pedido `Confirmado` es funcionalmente elegible para el nuevo T2. | Campo físico que expresa cantidad confirmada y su correspondencia completa. |

## 3. Glosario

| Término | Definición conceptual |
| --- | --- |
| Unidad T2 | Camión físico identificado por su placa; opera como almacén móvil, sin que la placa identifique una ruta o sesión. |
| Ruta | Contexto operativo al que se asocian una o más sesiones de carga. |
| Sesión de carga | Cada operación de carga de una unidad T2 dentro de una ruta; no se presupone que sea reapertura ni que tenga una identidad SQL concreta. |
| Movimiento físico | Traslado real entre origen y destino; una pesada corresponde a uno de estos movimientos. |
| Pesada | Evento/evidencia de peso contextualizado de un movimiento físico. No equivale por sí sola a saldo ni a asiento contable. |
| Devolución | Producto no recibido, total o parcialmente, que vuelve desde cliente al inventario disponible del T2. |
| Recolocación | Entrega posterior a otro cliente usando producto disponible en el T2, incluido producto devuelto. |
| Lote mixto | Agrupamiento funcional de devoluciones disponibles en el T2; composición, identidad y persistencia no están definidas. |
| Liquidación | Proceso de cierre del almacén móvil, distinto de confirmar/cerrar una carga; su contenido y controles siguen pendientes. |

## 4. Relaciones conceptuales (sin SQL)

```text
Unidad física T2 (placa)
  → Ruta
    → Sesión de carga
      → Movimientos físicos
        → Pesadas como evidencia, cuando corresponda
        → Distribuciones/asignaciones operativas, cuando correspondan
        → Efectos sobre inventarios, por definir
```

- **Evento de pesada:** registro de una captura de peso con su contexto; puede existir una pesada de cliente en determinados casos, no en todas las devoluciones.
- **Movimiento físico:** hecho operativo entre extremos explícitos. En cross-dock, la evidencia es la misma pesada física para ambos extremos T1/T2.
- **Distribución/asignación operativa:** reparto de jabas o disponibilidad entre destinos/operaciones; no crea por sí misma una nueva pesada.
- **Efectos sobre inventarios:** consecuencia futura del movimiento en T1, T2, cámara o cliente. Es un **CANDIDATO ARQUITECTÓNICO** para diseño posterior, no un ledger ni un modelo aprobado.

La relación entre estos conceptos es intencionalmente conceptual: no fija tablas, claves, cardinalidades, eventos contables ni estructura de ledger.

## 5. Matriz origen/destino

| Origen → destino | Significado operativo | Evidencia de pesada conocida | Efecto conceptual entrada/salida | Procedencia trazable | Reglas confirmadas | Pendiente |
| --- | --- | --- | --- | --- | --- | --- |
| T1 → T2 | Cross-docking/carga directa | Misma pesada física para salida T1 y entrada T2; no duplicar pesada. | Salida conceptual T1 y entrada conceptual T2. | A definir según evidencia disponible. | Una pesada corresponde a movimiento físico. | Representación técnica y efectos contables/inventario. |
| T1 → cámara/módulo | Descarga a almacenamiento fijo. | No fijada. | Salida T1; entrada cámara. | A definir. | Origen y destino deben ser explícitos. | Saldo, lote y controles. |
| Cámara → T2 | Carga desde almacenamiento fijo. | No fijada. | Salida cámara; entrada T2. | A definir. | Sesión de carga asociada a ruta. | Evidencia exigida, saldo y validación. |
| Cámara → cámara | Traslado interno. | No fijada. | Salida de cámara origen; entrada de cámara destino. | A definir. | Origen/destino explícitos. | Motivos, autorización y trazabilidad. |
| T2 → T2 | Trasbordo entre unidades móviles. | No fijada. | Salida T2 origen; entrada T2 destino. | A definir. | Unidad, ruta y sesión no son intercambiables. | Sesiones involucradas, autorización y efectos. |
| T2 → cámara | Retorno a sede/almacenamiento. | No fijada. | Salida T2; entrada cámara. | Puede ser individual, agrupada/mixta o imprecisa. | Lo no recolocado retorna a sede. | Identidad/composición del agrupamiento y validación. |
| T2 → cliente | Entrega comprometida o recolocación. | Chofer registra entrega; pesada en cliente solo en determinados casos. | Salida conceptual T2. | Puede perder precisión tras mezcla. | Distinguir entrega y recolocación. | Evidencia mínima y saldo. |
| Cliente → T2 | Devolución completa o parcial. | Puede existir pesada en cliente; no es obligatoria. | Entrada conceptual T2. | Conservar si se conoce. | Reincorpora inventario disponible T2. | Dato mínimo sin pesada, condición/calidad y persistencia. |

## 6. Ejemplos narrativos

### Cross-dock directo

Se pesa físicamente producto que pasa de T1 a T2. Esa única pesada respalda la salida de T1 y la entrada de T2. Si después se asignan jabas a varios destinos operativos, no se hacen nuevas pesadas por esa asignación. La forma en que el modelo represente los efectos de ambos extremos queda pendiente.

### Recarga de un T2 durante la misma ruta

La unidad `ABC-123` sale en una ruta y retorna para cargar más producto. La placa sigue identificando el camión y la ruta sigue siendo la misma; la operación de carga posterior debe identificarse con otra sesión de carga. No se concluye si se trata de reapertura, nueva sesión con reglas propias o cómo se valida el cierre.

### Devolución parcial

El chofer registra una entrega y el cliente no recibe una parte. Marca devolución parcial; si el producto se pesa en cliente, esa pesada se conserva como evidencia. Si no se pesa, la devolución no se invalida, pero falta definir qué información mínima debe capturarse. El producto vuelve a estar disponible en el T2.

### Mezcla de devoluciones

Dos clientes devuelven producto que queda disponible en el camión. Puede agruparse operativamente como lote mixto aunque ya no se pueda atribuir cada unidad con exactitud a un pedido original. Debe distinguirse procedencia individual conocida, agrupada/mixta y no identificable con precisión. La composición técnica del lote mixto sigue pendiente.

### Recolocación parcial

Parte del producto disponible, incluso de varias devoluciones mezcladas, se entrega a otro cliente. Puede haber más recolocaciones posteriores. No se aplican automáticamente reglas FIFO/LIFO ni se inventa una procedencia exacta si ya no puede conocerse. El saldo no recolocado retorna a sede.

### Anulación antes/después de salida

Antes de salida se pesa macho cuando correspondía hembra: el operador puede anular funcionalmente esa pesada, corregir y volver a pesar. Después de que el camión salió a ruta o el peladero recibió producto, la anulación requiere autorización superior. En ambos casos, “anular” no significa borrar irreversiblemente el registro; auditoría, justificación y efectos quedan pendientes.

## 7. Preguntas todavía pendientes

1. ¿Cuál es el modelo conceptual definitivo de movimientos y efectos de inventario, incluido cross-dock?
2. ¿Qué diferencia cierre de carga de liquidación/cierre del almacén móvil y qué validaciones aplican?
3. ¿Cuándo se reabre una sesión y cuándo se crea una nueva, y qué ocurre con pendientes tras cierre?
4. ¿Cuál es la información mínima exigible para devolución sin pesada física en cliente?
5. ¿Cómo se identifica, compone, desagrega y persiste el lote mixto de devoluciones?
6. ¿Qué roles superiores, motivo, evidencia, límites temporales y auditoría gobiernan una anulación, especialmente en cross-dock?
7. ¿Qué efecto tiene una pesada anulada sobre movimientos/saldos ya usados?
8. ¿Cuál es la fórmula, tolerancia, momento de cálculo y validación de merma? Una diferencia de pesos no constituye automáticamente merma confirmada.
9. ¿Qué campo físico corresponde a cada cantidad confirmada/preventa en SharePoint y qué dato mínimo fija el pedido elegible?
10. ¿Qué controles distinguen procedencia conocida, agrupada/mixta y no identificable, sin inferir atribuciones automáticas?

## 8. Impacto sobre roadmap F2-R2 a F2-R6

| Hito | Impacto R2.1 |
| --- | --- |
| F2-R2 | Consolida identidades, sesiones, pesada/movimiento, devolución, recolocación, anulación y límites. Quedan decisiones conceptuales por cerrar. |
| F2-R3 | Debe cerrar correspondencia semántica de cantidades SharePoint, dato mínimo de devoluciones y procedencia disponible; los nombres físicos ya tienen evidencia y no deben volver a clasificarse todos como desconocidos. |
| F2-R4 | Debe definir contrato de pesada: contexto, evidencia, corrección/anulación, autorización e idempotencia, sin convertir diferencias en merma automática. |
| F2-R5 | Hardware/offline debe respetar sesión, movimiento y anulación auditables; no sustituye las decisiones funcionales pendientes. |
| F2-R6 | Solo después de los gates podrá diseñar persistencia, saldos derivados, trazabilidad, liquidación, inventarios y reportes de merma. |

## 9. STOP GATE de persistencia productiva

**Sigue prohibido diseñar o implementar SQL operativo, migraciones, tablas de ledger, stock, lotes, movimientos, pesadas persistentes o cambios remotos.**

Para levantar el gate deben resolverse explícitamente: representación conceptual y efectos del cross-dock; reglas de sesión, cierre y liquidación; información y procedencia de devoluciones/recolocaciones/lote mixto; anulación y auditoría; fórmula y validación de merma; y correspondencia semántica de cantidades comerciales. La elegibilidad de Pedido `Confirmado` reduce una duda funcional, pero no autoriza persistencia ni asociación productiva con T1, T2, lote o pesada.

## Clasificación de arquitectura

**CANDIDATOS ARQUITECTÓNICOS:** efectos derivados de inventario por movimiento, agrupamiento persistente de devoluciones como lote mixto, mecanismo de evidencia compartida para cross-dock y modelo de autorización/auditoría de anulación. Ninguno es una decisión aprobada.

**PENDIENTE DE DEFINICIÓN:** tablas, cardinalidades, SQL, ledger, saldos, reglas FIFO/LIFO, asignación automática de procedencia, máquina de estados, fórmula de merma y permisos exactos.

## Veredicto

**F2-R2.1 READY FOR REVIEW**

## 10. Reconciliación con guía 2026-10-27

La fuente verificable es la guía v1 de 27/10/2026, pp. 7-11, 16-19 y 21-25. Véase la matriz completa en [WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md](WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md).

| Tema | Hipótesis/lectura R2 previa | Evidencia nueva y estado | Consecuencia | Pendiente |
| --- | --- | --- | --- | --- |
| Identidad móvil | Placa + ruta + sesión; la identidad relacional no se fijaba. | `id_carga` identifica el almacén móvil; placa, vehículo y ruta son atributos. Un vehículo puede hacer varios viajes. CONFIRMADO (P11, P42, P-B3). | Esta evidencia supera esa hipótesis conceptual, sin crear esquema ni clave física. | Granularidad/implementación de CARGA, viaje y estados. |
| Apertura/cierre | Reapertura y cierre eran indeterminados. | Abre al pasar a EN CARGA y cierra tras liquidación aprobada. CONFIRMADO para identidad/cierre (P11, P42, P-B3); condiciones detalladas de P-B4 son PROPUESTA. | Separar hecho confirmado de validaciones propuestas. | Congelamiento, saldo cero, tolerancia y bloqueos. |
| Devoluciones | Podía tratarse como almacén/mezcla disponible. | DEVOLUCIONES es estado del producto dentro del Móvil, no tipo físico. CONFIRMADO (P12). | Supera la hipótesis de almacén de devoluciones. | Composición y trazabilidad de mezclas. |
| Pesada/cross-dock | Una pesada podía servir a efectos múltiples T1/T2. | Una pesada física tiene un origen y destino y genera un movimiento; reparto a destinos exige pesadas separadas; cross-dock no usa almacén intermedio. CONFIRMADO (P16, P20-P21, P-B1/B2). | Corrige la formulación R2 de evidencia compartida: no inferir movimiento con efectos múltiples. | Tipos nuevos y CHECK permanecen PROPUESTA; PSD-101 A/B vs P-A2 no se resuelve. |
| Anulación | Efectos, contramovimiento y permisos finos pendientes. | Anular y recrear, nunca borrar, está CONFIRMADO (P16, P37, P-B8). Contramovimiento y matriz por momento son PROPUESTA. | Conserva el límite de no diseñar persistencia. | Efectos contables/técnicos y permisos definitivos. |
| Merma | Fórmula pendiente. | Existen fórmulas incompatibles de liquidación/indicador y ejemplo CRG-03 (P18-20, P56, P-B7). | No se elige convención ni se corrige fórmula. | Resolución funcional de signo, ecuación y tolerancia. |
