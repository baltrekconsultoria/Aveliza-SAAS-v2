# AVELIZA — F2-MOVEMENTS-01C: conciliación funcional T2

**Estado:** `READY FOR DOMAIN CONTRACT REVIEW`
**Alcance:** auditoría y rediseño documental. No autoriza cambios funcionales, persistencia, Supabase, migraciones ni inventario.

## 1. Resumen ejecutivo

El modelo puro 01C-01 conserva correctamente la intención de trazabilidad, los snapshots inmutables y la no reutilización de `captureId`, pero no es conforme para implementar tras la confirmación funcional. Trata la continuidad como un evento lateral sin pesada nueva, obliga cantidades `FULL` idénticas, prohíbe división y convierte el despacho en terminal. Las reglas confirmadas exigen que cada movimiento tenga su pesada/evidencia propia salvo el traslado interno y el cross-docking directo expresamente de una sola pesada; además permiten lote repartido, cambios de cantidades, recorridos configurables y anulación histórica.

La recomendación es reemplazar la semántica de “continuidad lateral FULL” por una cadena de movimientos pesados e inmutables con procedencia explícita. Esto es una arquitectura conceptual: no es aprobación para implementarla ahora.

## 2. Fuente funcional y método

La fuente funcional es el resumen de las reglas RF-01 a RF-20 proporcionado para esta revisión, derivado por el solicitante de `consultas 05-11.docx`. Este análisis no afirma haber leído ese DOCX ni presupone que esté disponible localmente.

Se inspeccionaron `warehouseT2QaMovementModel.ts`, `warehouseT2QaTicketModel.ts`, el módulo y QA 01C-01, `WarehouseT2QaMovementsView.tsx` y el contrato 01C anterior. Un PASS de QA demuestra coherencia con el contrato que prueba; no demuestra conformidad funcional.

## 3. Reglas confirmadas

- Toda pesada representa un movimiento origen → destino (RF-01); un traslado posterior requiere otra pesada y conserva la anterior (RF-02).
- El traslado interno y el cross-docking T1 → móvil T2 tienen una sola pesada que cubre ambos lados (RF-03, RF-04). La transferencia entre sucursales pesa salida y llegada, con móvil intermedio (RF-05).
- Lista, lote y pesada no son sinónimos: una lista es de un cliente y no se divide; un cliente puede tener varias (RF-06). Un lote T1 sí puede repartirse en porciones, cada una con pesada independiente, sin prorrateo (RF-07).
- Errores de lista o pesada se anulan con motivo y usuario y se registran de nuevo, preservando y vinculando el original (RF-08, RF-18).
- Los recorridos se validan contra `dim_RECORRIDOS` configurable (origen, destino, tipo, activo), incluyendo los recorridos de RF-10. M7 dispone de una cámara fría y cuatro congeladoras (RF-09 a RF-11).
- Producto, calidad, envase, kg, aves y jabas pueden variar entre movimientos. La merma compara pesadas consecutivas; puede ser calculada con kg distinto de cero y aves cero, o registrar mortandad con aves y peso. Reacomodo/envase, beneficiado y reclasificación generan la evidencia/motivo que corresponda (RF-12 a RF-19).
- Pesadas y registros manuales llevan aves y jabas, salvo merma calculada (RF-20).

## 4. Matriz de diferencias

| Regla funcional | Contrato actual | Comportamiento implementado | Evaluación | Impacto | Corrección propuesta | Prioridad |
| --- | --- | --- | --- | --- | --- | --- |
| RF-01 Cada pesada = origen → destino | Evento 01C no es pesada | 01C registra evento lateral sin ticket/captura | Contradice | Falsa trazabilidad por tramo | Movimiento de pesada con origen/destino y evidencia propia | Crítica |
| RF-02 Posterior = nueva pesada e histórico intacto | Reutiliza evidencia raíz | `originalEvidence` copia la raíz | Contradice | No distingue evidencia por movimiento | Nueva pesada inmutable; `sourceMovementId` | Crítica |
| RF-03 Traslado interno una pesada | No lo distingue | Transferencia exige ticket para 01A o evento sin pesada 01C | Parcial | Semántica ambigua | Tipo/motivo interno con una captura aplicada a ambos efectos | Alta |
| RF-04 T1 → móvil cross-dock una pesada | No definido | RECEPCIÓN y DISPATCH son flujos separados | Parcial | Puede exigir dos registros impropios | Ruta configurada cross-dock de una pesada | Alta |
| RF-05 Sucursales: salida/llegada, móvil | No definido | `DISPATCH` es terminal | Contradice | Impide llegada/siguiente tramo | Cadena salida → móvil → llegada, cada pesada requerida | Crítica |
| RF-06 Lista indivisible, un cliente | Lista no existe | Sin entidad lista/cliente | Contradice | No protege cierre ni destino | Entidad Lista separada, cliente único, cierre no divisible | Crítica |
| RF-07 Lote repartible, pesadas independientes | `PARTIAL` rechazado | Un hijo FULL; doble hijo rechazado | Contradice | Impide reparto legítimo | Lote/porción y varias pesadas, sin prorratear capturas | Crítica |
| RF-08 Lista errónea: anular y registrar otra | Solo borradores cancelables | Cancelación exige `DRAFT` | Contradice | No hay auditoría correctiva registrada | Anulación con usuario/motivo/reemplazo | Crítica |
| RF-09 Recorridos configurables | Gramática QA fija | `is...FlowAllowed` hardcodeado | Contradice | Rutas reales no extensibles | Adaptador/tabla de recorridos activos | Crítica |
| RF-10 Conjunto de rutas operativas | Solo subset demostrativo | Faltan móvil retorno, sucursal y cámaras completas | Contradice | Cobertura incompleta | Datos configurables; no codificar catálogo | Alta |
| RF-11 Cinco cámaras M7 | Solo M7-1 y M7-2 | Dos ubicaciones hardcodeadas | Contradice | Modelo físico incompleto | Una fría + cuatro congeladoras configuradas | Alta |
| RF-12 Cantidades/atributos pueden variar | FULL idéntico | `full_quantity_mismatch`; transformación rechazada | Contradice | Rechaza operaciones válidas | Snapshot propio y atributos por movimiento | Crítica |
| RF-13 Merma entre pesadas consecutivas | No existe | Igualdad fuerza merma cero | Contradice | Sin cálculo de merma | Comparador de predecesor inmediato por tramo | Alta |
| RF-14 Mortandad: aves y peso | No existe | Aves siempre positivas | Contradice | No captura causa ni pérdida | Evento/ajuste con motivo mortandad y ambas medidas | Alta |
| RF-15 Reacomodo/envase = nueva pesada | Transformación prohibida | `transformation_not_supported` | Contradice | Bloquea evidencia requerida | Nueva pesada con motivo reacomodo/envase | Alta |
| RF-16 Beneficiado transforma y evidencia | Fuera de 01C | Rechazado | Parcial | No puede implementarse después sin extensión | Tipo/entidad transformación con evidencia propia | Media |
| RF-17 Selección/reclasificación con motivo | No definido | Sin motivo de operación | Contradice | Sin auditoría de reclasificación | Motivo tipificado y snapshot de clasificación | Alta |
| RF-18 Corrección: anulación y reemplazo ligado | Solo cancelar borrador | Registrados no anulables | Contradice | Correcciones destructivamente imposibles | `voidedBy/replaces` inmutable, usuario y motivo | Crítica |
| RF-19 Merma calculada: kg ≠ 0, aves = 0 | Cantidades estrictamente positivas | `actualBirds > 0` | Contradice | Rechaza excepción funcional | Variante calculada, no movimiento de almacén | Alta |
| RF-20 Pesada/manual con aves y jabas salvo excepción | Ticket exige positivos | Válida para pesada normal, no para merma | Parcial | Regla no discriminada | Validación por clase de registro | Alta |

## 5. Contradicciones e invariantes revisados

| Invariante actual | Decisión | Reemplazo seguro |
| --- | --- | --- |
| Continuidad sin nueva pesada | Retirar como regla universal | Excepción explícita solo para traslado interno y cross-dock directo; demás tramos crean pesada nueva. |
| FULL con cantidades idénticas | Retirar | Validar presencia/consistencia de cada snapshot; comparar contra predecesor para merma, no para igualdad. |
| Prohibición universal de split | Retirar | La lista no se divide; el lote puede emitir porciones independientes, cada una con captura propia. |
| Prohibición universal de dos hijos | Redefinir | Permitir descendientes según porciones/ruta; prevenir duplicación mediante identidad de pesada, procedencia y reglas de cantidades, no un bloqueo global. |
| Despacho siempre terminal | Retirar | Solo terminal según recorrido/tipo configurado; móvil puede ser intermedio o retornar a almacén. |
| Solo ubicaciones hardcodeadas | Retirar | Catálogo/validación desde `dim_RECORRIDOS` y ubicaciones configuradas activas. |
| Imposibilidad de anular registros | Retirar | Anulación inmutable con usuario, motivo, fecha, vínculo de reemplazo y política explícita para descendientes. |

No se deben quitar controles de seguridad actuales sin sustituirlos: unicidad de identificadores, validación de campos, snapshots profundos/inmutables, validación de predecesor, prevención de ciclos, y no reutilización de una misma evidencia como si fueran dos pesadas continúan siendo controles válidos.

## 6. Arquitectura conceptual corregida

### Entidades y relaciones

1. **Pesada / evidencia de pesada:** identidad propia (`weighingId`), fecha, usuario, origen, destino, atributos y cantidades observadas. Una captura no se sobrescribe ni se duplica entre pesadas.
2. **Movimiento:** identidad propia, tipo/motivo, recorrido configurado y referencia a su evidencia de pesada cuando aplique. Tiene `sourceMovementId` o un identificador de procedencia explícito; no infiere cadena por cantidades, fecha o producto.
3. **Lista:** entidad de cliente único y estado cerrado. No se divide; puede haber varias listas para un cliente. Su relación con ticket debe confirmarse antes de modelar cardinalidad.
4. **Lote T1:** entidad distinta de lista. Puede originar porciones/movimientos independientes; cada porción conserva su pesada íntegra, sin prorratear una captura.
5. **Anulación y reemplazo:** estados históricos inmutables, `voidedAt`, `voidedBy`, `voidReason`, y vínculo recíproco/lógico `replacesMovementId` o `replacementMovementId`.
6. **Merma:** proyección o registro causal entre pesadas consecutivas del mismo tramo. La merma calculada no crea ubicación de almacén; mortandad conserva aves y peso. Beneficiado/reclasificación/reacomodo requieren motivo y evidencia propia.
7. **Recorrido:** configuración activa de `dim_RECORRIDOS` (`origin`, `destination`, `type`, `active`), no una lista de constantes de UI.

### Reglas de flujo

Cada movimiento posterior referencia procedencia. Por defecto crea pesada nueva y guarda su snapshot propio. Las únicas excepciones confirmadas de una pesada para ambos lados son traslado interno y cross-docking directo T1 → móvil T2. La transferencia intersucursal modela explícitamente los dos puntos de pesada y el móvil intermedio. Esta solución no calcula ni representa stock, saldo, disponibilidad o reservas.

## 7. Estrategia de snapshots

- Crear un snapshot profundo e inmutable por pesada registrada; conservar captura bruta, cálculo, producto, calidad, envase, aves, jabas, kg, usuario y timestamp según el contrato aprobado.
- La cadena enlaza por ids de movimiento/pesada, nunca por contenido equivalente.
- Una corrección no edita snapshot: anula el registro y crea otro con vínculo de reemplazo.
- Un movimiento derivado conserva referencia de procedencia y su propio snapshot; no copia la evidencia raíz para aparentar una nueva pesada.
- Las proyecciones de merma se identifican como derivadas, incluyendo predecesor y sucesor; no se presentan como stock.

## 8. Matriz QA propuesta

| ID | Caso | Resultado esperado |
| --- | --- | --- |
| FQA-01 | Movimiento ordinario con pesada | Evidencia única, origen/destino y atributos completos. |
| FQA-02 | Segundo movimiento del mismo tramo | Nueva pesada; anterior intacta y procedencia explícita. |
| FQA-03 | Traslado interno | Una pesada representa salida/entrada autorizada. |
| FQA-04 | Cross-dock T1 → móvil | Una pesada, ruta configurada, sin segunda captura. |
| FQA-05 | Inter-sucursal | Pesada salida y llegada, móvil intermedio, enlaces válidos. |
| FQA-06 | Lista cerrada | No se divide; cliente único; múltiples listas del cliente permitidas. |
| FQA-07 | Lote repartido | Varias porciones, cada una con pesada independiente; sin prorrateo. |
| FQA-08 | Cambio de kg/envase/calidad | Nuevo snapshot aceptado con motivo cuando aplique. |
| FQA-09 | Merma calculada | Delta kg permitido, aves cero, sin ubicación de merma. |
| FQA-10 | Mortandad | Aves y kg perdidos, causa y vínculo de tramo. |
| FQA-11 | Anulación/corrección | Original inmutable, motivo/usuario, reemplazo vinculado. |
| FQA-12 | Ruta inactiva/no configurada | Rechazo determinista por configuración. |
| FQA-13 | `captureId` repetido | Rechazo: una captura no evidencia dos pesadas. |
| FQA-14 | Histórico/proyección | Ninguna suma se etiqueta como stock real. |

## 9. Preguntas abiertas no resueltas

1. ¿Cuál es la cardinalidad y la relación exacta entre lista, ticket, lote y pesada (por ejemplo, una lista puede tener varias pesadas o tickets)?
2. ¿Qué identificador de negocio será la referencia canónica entre movimientos consecutivos: movimiento previo, pesada previa, porción de lote, lista u otro?
3. ¿Cuál es el signo, unidad y forma de representación de la merma (delta almacenado, valor calculado, ambos; y cómo se distingue de mortandad)?
4. ¿Qué alcance tiene una anulación respecto de descendientes ya registrados: se bloquean, se anulan en cascada, permanecen con alerta o exigen una reversa?

## 10. Plan por incrementos

1. **Diseño funcional:** cerrar las cuatro preguntas abiertas, taxonomía de motivos, entidad lista/lote y contratos de anulación.
2. **Configuración:** definir contrato de lectura de `dim_RECORRIDOS`, ubicaciones M7 y rutas activas; mantener fallback QA solo si se aprueba expresamente.
3. **Núcleo inmutable:** implementar pesada, movimiento, procedencia, snapshots y anulación/reemplazo sin UI ni persistencia.
4. **Excepciones funcionales:** traslado interno, cross-docking, intersucursal, merma, mortandad, reacomodo, beneficiado y reclasificación con QA por caso.
5. **Entidades de negocio:** lista, cliente, lote y porciones, tras confirmar cardinalidades.
6. **Integración posterior aprobada:** UI, persistencia y producción se planifican separadamente; no se asumen en este ticket.

## 11. Impacto en 01A/01B

01A/01B pueden conservar sus utilidades de snapshots, validación de valores finitos, cierre de ticket, IDs y reducers puros, pero su semántica actual de ticket/captura única y los flujos hardcodeados no bastan para la operación confirmada. No debe reinterpretarse ningún registro histórico 01A/01B ni cambiarse producción. La adaptación debe ser explícita y compatible, con migración de contrato aprobada si llega a persistirse.

## 12. Riesgos y rollback

El riesgo principal es implementar cadena, split o anulación antes de cerrar las cardinalidades y efectos en descendientes: produciría trazabilidad aparente pero inconsistente. También es riesgoso transformar el resumen QA en stock o usar rutas de prueba como rutas operativas. En este estado no hay cambio de código funcional ni datos, por lo que no existe rollback operativo; revertir la futura implementación debe preservar las evidencias inmutables y desactivar únicamente nuevas proyecciones/controladores conforme a una estrategia aprobada.

---

## 13. SEGUNDA VALIDACION FUNCIONAL - CONTRATO DE LOTE, TICKET, PESADA, LISTA Y CORRECCIONES

Esta segunda validación cierra las preguntas de cardinalidad, procedencia, merma y corrección que permanecían abiertas en las secciones previas. En caso de conflicto, las definiciones de esta sección prevalecen sobre las hipótesis o preguntas abiertas de la primera validación. No altera el contrato histórico superseded ni autoriza integrar los prototipos QA.

### 13.1 Reglas funcionales confirmadas (RF-21 a RF-31)

| Regla | Definición confirmada |
| --- | --- |
| RF-21 Lote | Un lote representa el ingreso de una compra o guía de granja mediante T1. Incluye proveedor, producto, placa y fecha. Un lote puede generar múltiples pesadas de recepción y traslado. |
| RF-22 Pesada | Una pesada es una captura de balanza o manual con kilos, aves, jabas y envase. Pertenece exactamente a un ticket y a un lote, y registra origen y destino. |
| RF-23 Ticket | Un ticket agrupa una o varias pesadas del mismo movimiento y documento. Se abre antes del pesaje, se cierra al terminar y conserva su historial. |
| RF-24 Lista | La lista es el ticket de salida a un cliente. Una lista corresponde a un solo ticket y no se divide. Un cliente puede tener varias listas. |
| RF-25 Múltiples lotes | Un ticket puede contener pesadas de lotes distintos; cada pesada conserva un único `id_lote`. La selección sugiere FIFO, pero el operador puede seleccionar otro lote. |
| RF-26 Trazabilidad | Toda pesada contiene `id_lote`, `id_pesada_origen` e `id_ticket`. La raíz no tiene pesada de origen; una posterior puede referenciar la pesada previa de su procedencia. La cadena nunca se infiere por kilos, producto, fecha ni ticket coincidentes. |
| RF-27 Identificadores | Los códigos funcionales propuestos son `LOT-`, `PSD-` y `TKT-`, seguidos por fecha y correlativo. Son códigos funcionales propuestos, no IDs productivos actuales asumidos. |
| RF-28 Corrección de valores | Ante error de kg, aves, jabas o envase se anula la pesada errada, se registra una nueva, se conserva `id_pesada_anulada`, se preservan las posteriores, se resuelven enlaces hacia la sustituta y se recalculan mermas. Nunca se sobrescribe evidencia previa. |
| RF-29 Corrección de identidad | Ante error de lote, producto, origen o destino se muestran descendientes, se anula en cascada desde el último hasta el errado y se registra nuevamente la cadena, preservando historial y motivos. No hay cascada automática sin contrato de autorización. |
| RF-30 Autorización | Anular una pesada con descendientes requiere Supervisor Logístico; si el día está cerrado requiere un nivel superior. Actor, motivo y fecha son históricos obligatorios. |
| RF-31 Merma | `merma = peso final - peso inicial`, con signo y porcentaje sobre el peso inicial. Un resultado positivo es anormalidad. Aves equivalentes, si existen, son informativas y no aves registradas. La merma calculada no crea una ubicación de almacén. |

### 13.2 Modelo de entidades y matriz de cardinalidad

| Relación | Cardinalidad y regla |
| --- | --- |
| Lote → pesada | Un lote puede originar cero o muchas pesadas. Cada pesada pertenece a exactamente un lote. |
| Ticket → pesada | Un ticket agrupa una o muchas pesadas. Cada pesada pertenece a exactamente un ticket. Un ticket puede incluir pesadas de diferentes lotes. |
| Lista → ticket | Cada lista corresponde a exactamente un ticket de salida. La lista cerrada es indivisible; no equivale a lote ni a pesada. |
| Cliente → lista | Un cliente puede tener cero o muchas listas. Cada lista de salida corresponde a un solo cliente. |
| Pesada → pesada de origen | Una pesada raíz no referencia origen. Una pesada derivada referencia a lo sumo una pesada previa mediante `id_pesada_origen`; una pesada previa puede tener muchas descendientes cuando el flujo autorizado lo requiera. |
| Movimiento → pesada | Cada movimiento posterior registra su propia pesada, salvo que el movimiento sea traslado interno o cross-docking directo T1 → Móvil, casos en que una sola pesada representa su salida y entrada del mismo traslado. |
| Recorrido → movimiento | Un movimiento usa un recorrido configurado y activo; el catálogo no se codifica como límite de negocio. |

Un traslado interno utiliza una única pesada para origen y destino de ese traslado. El cross-docking T1 → Móvil también utiliza una sola pesada. Esto no duplica pesadas por lado de entrada/salida y no convierte a la lista indivisible en lote indivisible.

### 13.3 Modelo de procedencia, reemplazo y recorrido

La unidad de trazabilidad es la pesada identificada explícitamente, no una coincidencia de atributos. El modelo futuro debe conservar, como mínimo, `id_pesada`, `id_lote`, `id_ticket`, `id_pesada_origen`, origen, destino, captura/evidencia, estado histórico y motivo cuando corresponda. La pesada raíz conserva `id_pesada_origen` vacío; cada pesada posterior puede enlazar solo con su predecesora real.

Los grafos deben prevenir ciclos y no pueden depender de que cantidades `FULL` sean idénticas. Cada movimiento posterior guarda su propia evidencia y snapshot; por tanto, una misma `captureId` no puede reutilizarse indebidamente como evidencia de dos pesadas. Los recorridos son datos configurables por origen, destino, tipo y estado activo. El histórico y sus proyecciones no crean ni representan stock.

Los códigos `LOT-fecha-correlativo`, `PSD-fecha-correlativo` y `TKT-fecha-correlativo` son convenciones de comunicación funcional. La definición posterior de claves técnicas, persistencia o interoperabilidad debe tratarlos como decisión de implementación separada.

### 13.4 Política de anulación y corrección

| Tipo de error | Tratamiento histórico | Descendientes | Autorización |
| --- | --- | --- | --- |
| Valor: kg, aves, jabas o envase | Anular la pesada incorrecta; crear pesada sustituta; conservar `id_pesada_anulada`; enlazar la sustituta y recalcular mermas afectadas. | Se preservan. La resolución histórica redirige la interpretación hacia la sustituta sin borrar la cadena original. | La política general de anulación aplica; si existen descendientes, Supervisor Logístico. Día cerrado: nivel superior. |
| Identidad: lote, producto, origen o destino | Mostrar la cadena afectada, anular desde el último descendiente hasta el registro errado y registrar de nuevo la cadena correcta. | Anulación inversa explícita, con historial y motivos preservados. | Requiere el contrato de autorización; ninguna cascada se ejecuta automáticamente. Supervisor Logístico como mínimo cuando hay descendientes; nivel superior si el día está cerrado. |

La anulación no es borrado ni edición de evidencia. Deben persistir actor, motivo y fecha, el vínculo de anulación/reemplazo y la cadena original. La resolución para corrección de valores debe permitir consultar tanto la cadena histórica original como la cadena efectiva resuelta; la corrección de identidad, en cambio, exige volver a registrar la cadena por la alteración de su procedencia semántica.

### 13.5 Merma con signo

La merma se calcula entre pesada inicial y pesada final aplicables: `peso_final - peso_inicial`. Se muestra siempre con signo y su porcentaje es `(merma / peso_inicial) × 100`. Por ejemplo, de 1000 kg a 975 kg resulta `-25 kg (-2.5 %)`. Si el resultado es positivo, debe presentarse como anormalidad, no como merma normalizada.

Una equivalencia de aves puede mostrarse únicamente como información derivada; no representa aves registradas. La merma calculada no genera ubicación de almacén, movimiento de inventario ni una pesada duplicada. Tras una corrección de valor, las mermas que dependan de la pesada anulada deben recalcularse contra la sustituta según la resolución histórica aprobada.

### 13.6 Interpretación de la UI legada

La captura legada muestra siete paneles inferiores rotulados `AGREGAR A LISTA 1` a `AGREGAR A LISTA 7`, con la lista 5 resaltada. Esos rectángulos representan listas de pesaje de esa pantalla. Siete no es un máximo funcional del negocio y la posición visual no identifica ni determina ticket, lista, lote o pesada. Esta evidencia no autoriza modificar la interfaz actual ni trasladar restricciones visuales al contrato de dominio.

### 13.7 Reglas confirmadas frente a decisiones técnicas propuestas

| Confirmado funcionalmente | Decisión técnica propuesta, aún por aprobar e implementar |
| --- | --- |
| Cardinalidades de lote, ticket, pesada, lista y cliente; trazabilidad explícita; FIFO sugerido con selección manual. | Esquema de entidades, nombres de campos adicionales, tipos de claves técnicas, almacenamiento, índices y estrategia de consulta. |
| Una pesada por movimiento posterior, con excepción de traslado interno y cross-docking T1 → Móvil de una sola pesada. | Representación exacta de movimiento/recorrido y validadores contra el catálogo configurable. |
| Correcciones por anulación, sustitución o cascada autorizada; evidencia y motivos inmutables. | Algoritmo de resolución histórica, estados, transacciones, controles de concurrencia y flujo de permisos. |
| Fórmula, signo y presentación de merma; ausencia de ubicación para merma calculada. | Proyección materializada o cálculo bajo demanda, precisión, redondeo y alertas. |
| Prefijos funcionales propuestos. | Si los prefijos serán códigos visibles, claves únicas o meras referencias derivadas. |

### 13.8 Estado técnico consolidado

- **01A y 01B:** permanecen cerrados como implementaciones QA aisladas. No se reinterpretan como contrato operativo ni se integran por esta validación.
- **01C-01:** es un prototipo técnico no conforme para uso operativo. No se integra.
- **01C-02A:** catálogo puro de recorridos implementado, pendiente de verificación local independiente. No se afirma PASS local sin evidencia proporcionada.

### 13.9 Plan de implementación revisado

1. Aprobar el contrato de dominio de esta segunda validación, incluidos permisos de anulación, resolución histórica y criterios de día cerrado.
2. Diseñar las entidades de lote, ticket, pesada, lista, cliente, movimiento, recorrido, anulación, reemplazo y merma calculada con las cardinalidades confirmadas.
3. Definir el adaptador de recorridos configurables y la fuente autorizada de su catálogo, sin acoplar reglas de negocio a la UI ni al catálogo QA.
4. Implementar el núcleo inmutable de procedencia, prevención de ciclos, snapshots, sustitución y anulación autorizada en una fase aprobada separada.
5. Implementar cálculo y alerta de merma con signo, sin stock ni ubicación para merma calculada.
6. Integrar UI, persistencia, permisos, migraciones o producción solamente bajo autorización y validación independientes.

### 13.10 Matriz QA futura

| ID | Caso | Resultado esperado | Dependencia |
| --- | --- | --- | --- |
| FQA-21 | Un lote con varias pesadas | Se admiten varias pesadas vinculadas al mismo lote. | Persistencia para prueba integral. |
| FQA-22 | Una pesada con un lote | La pesada rechaza cero o más de un `id_lote`. | Núcleo de dominio. |
| FQA-23 | Ticket con varias pesadas | Un ticket abierto agrupa varias pesadas y conserva historial al cierre. | Persistencia para historial. |
| FQA-24 | Ticket con dos lotes | Dos pesadas del ticket pueden referenciar lotes distintos. | Núcleo de dominio. |
| FQA-25 | Lista con un ticket | Cada lista referencia exactamente un ticket de salida. | Persistencia/relaciones. |
| FQA-26 | Cliente con varias listas | Varias listas válidas para un mismo cliente. | Persistencia/relaciones. |
| FQA-27 | Lista cerrada no divisible | No se divide ni se confunde con lote o pesada. | Estado y persistencia. |
| FQA-28 | Referencia `id_pesada_origen` | Raíz sin origen; derivada enlaza a su predecesora explícita. | Núcleo de dominio. |
| FQA-29 | Cadena con merma negativa | 1000→975 muestra `-25 kg (-2.5 %)`. | Motor de cálculo. |
| FQA-30 | Peso mayor y alerta positiva | Delta positivo se marca como anormalidad. | Motor de cálculo/UI de alerta. |
| FQA-31 | Corrección de valor sin invalidar descendientes | Original anulada, sustituta enlazada, descendientes preservados y mermas recalculadas. | Persistencia y resolución histórica. |
| FQA-32 | Corrección de identidad con anulación inversa | Se muestran descendientes, se anula de último a errado y se reconstruye la cadena. | Permisos, persistencia y autorización explícita. |
| FQA-33 | Reemplazo enlazado | Anulada, sustituta y motivo/actor/fecha son consultables sin perder original. | Persistencia/auditoría. |
| FQA-34 | FIFO sugerido con selección manual | El sistema sugiere FIFO y el operador puede elegir otro lote válido. | Configuración y UI. |
| FQA-35 | Cross-docking de una pesada | T1→Móvil registra una sola pesada, no una por cada lado. | Núcleo y catálogo de recorridos. |
| FQA-36 | Retorno desde Móvil | El recorrido de retorno configurado admite nueva pesada y procedencia correcta. | Catálogo configurable. |
| FQA-37 | Recorridos configurables | Ruta activa válida; ruta inactiva o ausente se rechaza de forma determinista. | Fuente de configuración/persistencia. |
| FQA-38 | Histórico sin stock | Consultas históricas y mermas no crean saldo, ubicación ni reserva. | Proyecciones/persistencia. |
| FQA-39 | Prevención de ciclos | Se rechaza cualquier enlace que cierre un ciclo de procedencia. | Núcleo de dominio. |
| FQA-40 | Sin reutilización indebida de `captureId` | Una captura no se usa como evidencia de dos pesadas. | Núcleo y persistencia para unicidad global. |

Los casos FQA-31 a FQA-33 dependen además de permisos cuando se anulan pesadas con descendientes o días cerrados. FQA-21, FQA-23 y FQA-25 a FQA-27 requieren persistencia para verificar cardinalidad e histórico entre sesiones; FQA-37 requiere una fuente persistida o equivalente controlada para el catálogo de recorridos.

### 13.11 Riesgos y dependencias restantes

Persisten como dependencias: contrato de roles y nivel superior para día cerrado; catálogo autorizado y ciclo de vida de recorridos; diseño de persistencia/auditoría; resolución transaccional de reemplazos y cascadas; y reglas de redondeo, precisión y presentación de merma. Ninguna de ellas debe resolverse mediante inferencia de cantidades, duplicación de capturas, cambios en UI legada o integración del prototipo 01C-01. La implementación requiere una autorización posterior de alcance funcional y técnico.

---

**Veredicto:** `READY FOR DOMAIN CONTRACT REVIEW`
