# F2-DB-01.1 — Resolución documental de decisiones prioritarias (carga, asignación, cross-dock, liquidación)

> **CONFIRMACIÓN SOBREVENIDA — 2026-11-20:** La pregunta histórica de segunda salida con la primera sin liquidar queda respondida: se **permite**, con `id_carga` nuevo, después de retorno y traslado **completo, registrado y sin duplicación** del saldo a Fijo o nueva carga. Documento vigente [WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md](WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md). Otras preguntas de este registro (PSD-101, rol, merma general) tienen respuestas parciales en adendas posteriores, no debe utilizarse esta versión histórica como estado final.


> **ACTUALIZACIÓN SOBREVENIDA (2026-11-19):** las cuatro respuestas posteriores del proyecto están consignadas en [WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md](WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md). Leerla como fuente vigente sobre: `id_carga` **nuevo por salida** (no hasta liquidación), **pesadas separadas por pedido**, CONTROL **repesada no operativa**, salida autorizada por el **Auxiliar**, y merma `final-inicial` negativa en el ejemplo. La matriz de preguntas de este documento es histórica y no debe interpretarse como estado actualizado de esas cuatro respuestas; la autorización de segunda salida sin liquidación, el CONTROL detallado y el cuadre CRG-03 permanecen pendientes.

**Fecha:** 2026-11-19  
**Estado general:** **PARCIALMENTE RESUELTO / ESPERANDO RESPUESTAS FUNCIONALES**.  
**Alcance:** solo evidencia y decisiones propuestas para revisión. **NO cambia SQL, Supabase, frontend, HMI, capturas o hardware.**  
**Base:** [DB-01](WAREHOUSE_T2_DB01_FUNCTIONAL_DATA_MODEL.md) y [registro de decisiones](WAREHOUSE_T2_DB01_DECISION_REGISTER.md).

## 0. Regla de interpretación

Para evitar que la redacción de una propuesta parezca aprobación de negocio:

- **C = CONFIRMADO EN FUENTES:** el documento previo etiqueta expresamente el comportamiento como confirmado. No equivale a firma nueva del aprobador DB-01.
- **D = DESCRITO POR GUÍA:** el documento de conciliación lo describe pero no concede aprobación de implementación.
- **I = INFERENCIA DE DISEÑO:** opción técnica razonable, NO regla acordada.
- **P = PENDIENTE:** se requiere respuesta específica con un escenario real para cerrar cardinalidad, estado o fórmula.
- Un mismo bloque puede tener aspectos C y aspectos P; **no marcar «cerrado» el bloque completo** hasta resolver estos últimos.

**Advertencia de alcance:** la guía original de 26 páginas se documentó en `WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md`; la presente revisión se basa en ese análisis histórico versionado, R2.1, rebaseline v11, contrato de listas y DB-01. No atribuir a la guía una respuesta que las fuentes de conciliación señalan como pendiente.

## 1. Resultado por prioridad

| DB-01 | Tema | Elementos que podemos conservar | Lo que todavía BLOQUEA esquema SQL | Resultado DB-01.1 |
|---|---|---|---|---|
| DB01-01 | Identidad `id_carga` | **C:** identifica el móvil; placa/ruta son atributos. Abre «EN CARGA» y el móvil termina tras liquidación aprobada (REC-04). | **P:** si recargar una misma unidad *sin haber liquidado* conserva id_carga; nueva carga vs sesión; un segundo viaje y reapertura. | **PARCIAL** |
| DB01-02 | Ruta T2 / sesión | **C:** placa, ruta y sesión son cosas diferentes; hay recargas posibles (R2.1). | **P:** identidad persistente por viaje, sesión y ruta T2, correspondencia con ruta T1 (si existe). | **PARCIAL** |
| DB01-03 | Caso PSD-101 pedidos A/B | **C:** no generar pesadas ficticias al distribuir; cada pesada se refiere a movimiento físico (REC-03). | **P, AMB-01:** PSD-101 relaciona una pesada con pedidos A y B; P-A2 exige un `id_asignacion` singular. | **ABIERTO P0** |
| DB01-04 | Lista/captura/asignación | **D:** lista = CARGA/móvil, fila = ASIGNACIÓN, carga/pedido sugeridos; captura directa contextual (P-A1 a P-A3). | **P:** cardinalidad real, cómo seleccionar/cambiar pedido, significado de las siete listas, override y UX exactos. | **PARCIAL** |
| DB01-05 | Cross-dock | **C:** una pesada física, un movimiento origen→destino, sin etapa de almacén intermedio y sin dos pesadas por T1/T2 (REC-03). | **P:** representación de efectos de stock, confirmación transaccional, autorización, destino físico cuando se divide la descarga. | **PARCIAL** |
| DB01-06 | Apertura / cierre | **C:** «EN CARGA» abre móvil y liquidación aprobada lo cierra (REC-04). Devoluciones es un *estado* en móvil (P12). | **P:** secuencia completa, bloqueo tras cierre, ventana de reapertura y validaciones propuestas P-B4. | **PARCIAL** |
| DB01-09 | Fórmula de merma | **C documental:** la guía contiene un ejemplo numérico y afirmaciones de merma en conflicto; la contradicción está registrada REC-08. | **P, AMB-02:** convención de signo, ecuación exacta, tolerancia y decisión de aprobación. | **ABIERTO P0** |

**Balance:** 7 decisiones P0 revisadas; 5 parcialmente precisadas gracias a fuentes y 2 con contradicciones explícitas. **0 decisiones P0 declaradas cerradas para DDL operativo.** El avance documental no elimina el gate DB-01.

## 2. Las cuatro decisiones que necesitan respuesta funcional

### P1 — Grano de `id_carga` y recarga (DB01-01 y DB01-02)

**Evidencia C:** el vehículo/placa no es la carga; la carga es el almacén móvil, abre en EN CARGA y se cierra al aprobar liquidación. El vehículo puede volver a operar.

**Caso mínimo de validación, NO dato real:** camión «ABC-123» recibe carga, sale, entrega parcialmente y vuelve a la planta sin liquidar. Entonces incorpora otra partida y vuelve a salir. El día siguiente realiza una nueva ruta, después de haber liquidado la anterior.

**Pregunta a negocio:** ¿conserva el mismo `id_carga` durante salida, retorno y recarga *antes de liquidar*, creando otra «sesión de carga»; o se cierra una carga y se crea otra por viaje/salida? ¿Qué evento exacto produce otro `id_carga`?

**Opciones para discutir (I, NO aprobadas):**
- A: `id_carga` único por ciclo apertura→liquidación; múltiples sesiones/recargas internas y una nueva carga solo tras liquidar.
- B: `id_carga` nuevo por cada salida/viaje; liquidaciones separadas.
- C: otra regla (indicar cuándo empieza y termina el mismo almacén móvil).

**Salida necesaria para cerrar:** 1 ejemplo con dos salidas y sus IDs de carga, ruta, unidad, sesión y liquidación; cardinalidades aprobadas.

### P2 — PSD-101: una pesada y dos pedidos (DB01-03 y DB01-04)

**Evidencia D/C:** guía p.20 asocia PSD-101 a pedidos «A» y «B»; P-A2 p.21 describe captura directa con `id_carga` e `id_asignacion` singular; REC-03 confirma que una pesada representa un movimiento físico con origen y destino.

**Pregunta a negocio:** en PSD-101, ¿la **pesada física** se registra en una sola asignación/pedido y luego sus jabas se distribuyen administrativamente entre A/B, o **la misma pesada** tiene dos asignaciones detalladas desde el origen? ¿Puede el caso de la guía estar simplificado o equivocado?

**Escenario ficticio:** una pesada de 30 jabas se usa para abastecer Pedido A con 18 y Pedido B con 12, ambos en el mismo destino físico. Se pide mostrar **una sola lectura de balanza** y determinar qué pasa en base de datos con `id_asignacion`, las cantidades, el ticket y el promedio ponderado. Si A y B representan **destinos físicos diferentes**, las fuentes vigentes dicen que requieren pesadas físicas separadas; confirmar el caso real antes de asumir reparto.

**Opciones I (NO aprobación):**
- A: pesada contextual a asignación singular; distribución posterior de la evidencia a pedidos, sin otra pesada.
- B: pesada única asociada a varias asignaciones al momento de capturar; debe existir una identidad estable de detalle/relación.
- C: dos destinos físicos, por tanto dos pesadas separadas; el caso PSD-101 no representa una captura multi-pedido.
- D: otro escenario; reproducir con caso real.

**Salida necesaria:** cardinalidad `pesada ↔ asignación ↔ pedido ↔ destino físico` con ejemplo de 30 jabas y totales sin doble conteo.

### P3 — Cross-dock y efectos T1/T2 (DB01-05)

**Evidencia C:** T1 → T2 sin almacén intermedio; un solo pesaje y movimiento físico origen→destino. **No** duplicar peso por tener origen y destino. La reconciliación señala que cualquier modelo de «efectos múltiples» anterior es hipótesis no ratificada.

**Pregunta a negocio:** al registrar una descarga del trailer T1 **directamente** al camión T2, ¿se espera que el mismo evento confirme simultáneamente la salida de disponibilidad T1 y la entrada de T2, o esas confirmaciones son etapas separadas con aprobadores distintos? En cualquier caso, ¿cómo se corrige/anula después de que T2 salió a ruta?

**Opciones I (NO aprobación):**
- A: operación atómica confirmada una vez para ambos extremos, con evidencia de pesada única.
- B: evidencia única compartida con confirmaciones logísticas en tiempos distintos, sin duplicar el movimiento físico.
- C: otra secuencia funcional con autorización definida.

**Salida necesaria:** responsables, momento de confirmación de cada extremo, estados y ejemplo de anulación. No confundir «una pesada» con «una fila contable»: ninguna tabla/ledger se ha autorizado.

### P4 — Merma y liquidación (DB01-09)

**Evidencia P (AMB-02):** en CRG-03 se muestra `3150 = 3098 + 26 + 25 + 1`. Otra regla del mismo material enuncia `merma firmada = retornado - teórico = -1`; el indicador visual de p.19 presenta la resta contraria. **No hay una convención aritmética única aprobada.**

**Pregunta a negocio:** ¿el valor **+1** en la ecuación debe representar *faltante* positivo (teórico - retornado), mientras `-1` sería un ajuste firmado mostrado por separado, o debe usarse otra ecuación? ¿Cómo se representan un sobrante y una merma cero?

**Opciones I (NO aprobación):**
- A: `faltante = teórico - retornado`, positivo cuando falta cantidad; usarlo en el cuadre como `+1` en el ejemplo.
- B: `diferencia_firmada = retornado - teórico`, negativa cuando falta, pero **no insertar -1 en la ecuación sin adaptar el signo del término**.
- C: otro modelo / corregir los números del ejemplo.

**Separar decisiones:** a) fórmula matemática y signo; b) tolerancia operativa; c) nivel de autorización y manejo de excepciones; d) si merma se mide en aves, jabas, kg o varios indicadores (no mezclar unidades).

**Salida necesaria:** dos ejemplos aceptados (faltante + sobrante), fórmula de cuadre completa y tratamiento de cierres fuera de tolerancia.

## 3. Reglas que NO hay que volver a preguntar como si estuvieran abiertas

- La identidad del almacén móvil es `id_carga` y no la placa ni `routes.id`.
- Las siete listas observadas son una decisión de presentación, **no un límite SQL de siete móviles**; el máximo funcional NO ha sido confirmado.
- No se duplica una pesada física para repartir jabas administrativamente o representar ambos extremos del cross-dock.
- `Estado_venta = Confirmado` indica solo elegibilidad comercial por estado, no autorización logística de salida.
- Anulación significa anular/recrear con trazabilidad, no borrar físicamente; tras salida o recepción en peladero requiere autoridad superior.
- Una devolución de cliente puede existir sin pesada física.
- `public.routes` en Supabase son rutas **T1** de compras. No reutilizar su ID como ruta de ventas T2 sin contrato de equivalencia.
- Los campos actuales de la QA (capturas/tickets) no son datos persistidos ni implementación transaccional aprobada.

## 4. Decisiones adicionales para siguiente ronda, no bloquear estas cuatro respuestas

- DB01-06: máquina completa de estados, P-B4 como propuesta; validar cierre/reapertura.
- DB01-07 / 08: clave/versionado de Pedidos de Venta SharePoint y enlace Compra T1 ↔ Venta T2.
- DB01-10: roles. En base actual `app_role`: administrator, buyer, t1_programmer, driver, qa_viewer; no existen rol «pesador»/«supervisor» específicos.
- DB01-11 / 12: bloqueos vs. «Registrar igual», anulaciones/autorizadores.
- DB01-15 / 16: producto, dimensión, javas, densidad, envases/taras y cuándo congelar snapshots.
- DB01-17 / 18: calidad de lectura real, idempotencia, concurrencia.
- DB01-20: aislamiento de datos y entorno para pruebas de escritura.

## 5. Registro de respuestas / criterios de cierre

| ID | Respuesta del responsable | Evidencia/caso | Validador y fecha | Estado |
|---|---|---|---|---|
| P1 carga/recarga | Sin respuesta nueva | Guía P11/P42/P-B3, REC-04 | — | PENDIENTE |
| P2 PSD-101 | Sin respuesta nueva | Guía P-A2/PSD-101, REC-02/AMB-01 | — | PENDIENTE |
| P3 cross-dock | Sin respuesta nueva | Guía P16, P20-27, P-B1/B2, REC-03 | — | PENDIENTE |
| P4 merma | Sin respuesta nueva | Guía P56, P-B7, CRG-03, REC-08/AMB-02 | — | PENDIENTE |

**No inferir aprobación de una opción por silencio, similitud con el HMI actual, existencia de datos QA o conveniencia técnica.** Cuando se reciban respuestas, incorporar literal o síntesis fiel de lo acordado, vinculada al ID, actualizar estado y agregar ejemplos de aceptación.

## 6. Gate para DB-02 / alcance de ejecución

- **Hoy:** DOCUMENTARY REVIEW únicamente; estudio, opciones, decisión propuesta y conversación con funcional.
- **No permitido:** aplicar DDL/migraciones en el proyecto Supabase real, cambiar RLS/RPC, persistir pesadas físicas, asignaciones/movimientos/stock/liquidaciones productivas, tocar HW03/HW05 o desplegar Hostinger.
- **DB-02 podrá diseñarse parcialmente** solo después de acordar identidad de carga, cardinalidad PSD-101, semántica de cross-dock, fórmula y aprobación de liquidación, y una estrategia staging segura. La aceptación funcional y seguridad posteriores siguen necesarias antes de cualquier puesta en producción.
- Hardware HW04 (estabilidad, signo, bruto/neto) sigue backlog, pero **la persistencia de pesadas físicas** no se habilita por similitud numérica.

## 7. Referencias verificadas

1. [WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md](WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md), REC-01 a REC-08 y AMB-01/02/04/05; esta conciliación cita ubicación p.21 P-A1/P-A2/P-A3, p.20 PSD-101, pp.18-20 y p.22 P56.
2. [WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md](WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md), identidad, recarga, cross-docking y liquidación.
3. [WAREHOUSE_T2_REBASELINE_V11.md](WAREHOUSE_T2_REBASELINE_V11.md), límites comerciales, T1 y T2.
4. [WAREHOUSE_T2_WEIGHING_LISTS_CONTRACT.md](WAREHOUSE_T2_WEIGHING_LISTS_CONTRACT.md), siete listas, captura directa y anulaciones.
5. [WAREHOUSE_T2_DB01_FUNCTIONAL_DATA_MODEL.md](WAREHOUSE_T2_DB01_FUNCTIONAL_DATA_MODEL.md) y [WAREHOUSE_T2_DB01_DECISION_REGISTER.md](WAREHOUSE_T2_DB01_DECISION_REGISTER.md).
6. Supabase documentación actual: no hubo operaciones DDL; revisar implicancias del changelog de CLI v3 y requisitos de permisos de merge al planificar DB-02, sin afectar DB-01.1.

## 8. Nueva evidencia del cliente — seis capturas, 2026-11-19

**ACTUALIZACIÓN DE ESTADO, sin borrar esta fotografía documental anterior:** se recibieron respuestas de Roberto a las cuatro preguntas, recogidas y analizadas por orden de imagen en [WAREHOUSE_T2_DB011_ROBERTO_FIELD_FEEDBACK_20261119.md](WAREHOUSE_T2_DB011_ROBERTO_FIELD_FEEDBACK_20261119.md). Por lo tanto, la expresión «Sin respuesta nueva» en la matriz histórica de §5 corresponde al momento **anterior** a esas imágenes y no al estado más reciente.

| Bloque | Lo aprendido | Estado vigente |
|---|---|---|
| P1 | Roberto cree conveniente mantener `id_carga` hasta liquidación y admite sesiones para diferenciar recargas; múltiples rutas no definidos. | **Hipótesis con respaldo funcional / falta ratificación y caso de 2 rutas** |
| P2 | Reafirma **1 pesada ↔ 1 movimiento físico** y **no dividir una pesada entre destinos físicos distintos**. | **Regla física corroborada; PSD-101 con dos pedidos del mismo destino PENDIENTE** |
| P3 | **T1→T2 directo:** una pesada para entrada+salida. **T1→almacén→T2:** una pesada al entrar y otra al salir. «Control» mencionado es auditoría, no segunda pesada. | **Flujo físico aclarado; aprobaciones, auditoría y efectos de saldo pendientes** |
| P4 | Merma entre dos hitos, normalmente negativa según Roberto; menciona `final - inicial` **y** `carga - entrega`, que son signos opuestos para una pérdida. Aves muertas se reportan como **mortandad** diferenciada. | **PENDIENTE CRÍTICO de signo, puntos comparables, devoluciones, unidades y CRG-03** |

**Nuevo gate:** resolver Q1–Q3 del documento de campo antes de fijar cardinalidades o fórmulas, y Q4–Q5 antes de autorizar auditoría/merma productivas. Cero DDL o escrituras realizadas.
