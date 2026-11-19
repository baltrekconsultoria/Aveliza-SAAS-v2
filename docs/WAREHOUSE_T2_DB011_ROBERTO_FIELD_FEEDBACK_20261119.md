# DB-01.1 — Validación de campo mediante conversación con Roberto (6 capturas)


> **ADENDA POSTERIOR — RESPUESTAS DEL PROYECTO (2026-11-19):** [WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md](WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md) reemplaza la **hipótesis anterior** `id_carga` hasta liquidar por **un ID nuevo por cada salida**; confirma **una pesada y entrega por pedido** (aunque compartan dirección/parada), precisa que CONTROL **sí es una repesada de verificación** sin efectos operativos, y fija `-3 kg (-3 %)` para 100→97 kg. El traslado de saldo y la segunda salida sin liquidación son **propuestas**, no aprobaciones definitivas. Este registro histórico de seis capturas no se reescribe.

**Fecha de recepción:** 2026-11-19. **Fuente:** seis imágenes secuenciales de un chat WhatsApp aportadas por el equipo del proyecto; **verde = interlocutor del proyecto; gris = Roberto (cliente/funcional)**. Los mensajes son texto de conversación, no acta firmada ni autorización productiva. Se ha preservado el orden y la distinción entre lo que Roberto confirma y lo que presenta con «creo», «pensaba» o «podrían». Las capturas no se agregan al repositorio por contener interfaz y datos de un chat; este registro consigna solo reglas funcionales relevantes.

**Estado:** EVIDENCIA FUNCIONAL RECIBIDA; **avances parciales con decisiones pendientes**. **No ejecutar DDL, migraciones, escrituras Supabase, cambios HMI/HW o Hostinger.**

Referencias: [DB-01.1 previo](WAREHOUSE_T2_DB011_PRIORITY_RESOLUTION.md), [registro DB-01](WAREHOUSE_T2_DB01_DECISION_REGISTER.md), [reconciliación 2026-10-27](WAREHOUSE_T2_20261027_FUNCTIONAL_RECONCILIATION.md) (REC-01/02/03/04/08, AMB-01/02), [modelo R2](WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md).

## 1. Hallazgos por orden de las imágenes

| Imagen / secuencia | Evidencia atribuible a Roberto (síntesis fiel) | Lectura válida | Lo que NO permite concluir |
|---|---|---|---|
| **1–2, ~16:40–16:41** | «1 pesada 1 movimiento»; «No tienen 1 pesada que luego dividan a diferentes destinos». | **CONFIRMACIÓN OPERATIVA:** un movimiento físico/pesada no se fracciona después entre **destinos físicos diferentes**. La segunda frase descarta el ejemplo como práctica del cliente. | No resuelve automáticamente si **dos pedidos comerciales en un mismo destino físico** pueden compartir un movimiento; tampoco explica PSD-101 y su `id_asignacion` singular. |
| **3, ~16:42–16:43** | «Pueden ser las sesiones para distinguir entre cargas»; «Yo pensaba usar un id_de carga para mantener la trazabilidad respecto a la compra, carga, entregas, devoluciones, recolocaciones»; expresa interés en distinguir varias rutas de un camión. | **INTENCIÓN / OPCIÓN AVALIDAR:** `id_carga` como hilo de trazabilidad; sesiones como suboperaciones; no atar identidad solo a la placa. | No firma cardinalidad sesión/ruta/carga ni define cuándo crear nuevo `id_carga`. |
| **3–4, ~16:44–16:49** | «Si sale de T1 a T2 sería cross-docking una pesada marca la entrada y la salida»; «De T1 a T2 es una sola pesada»; «Es entrada y salida». | **CONFIRMACIÓN OPERATIVA:** en cross-dock directo T1→T2 **una sola pesada física** registra el movimiento y su sentido salida/entrada. | No aprueba dos transacciones de stock, un ledger, ni que ambas personas confirmen separadamente; preguntas de evento de control siguen abiertas. |
| **3–4, ~16:44–16:48** | «Si pasa a almacén la pesada indica la entrada y el ingreso al almacén. La salida requiere otra pesada»; «Para almacén son dos pesadas». | **CONFIRMACIÓN OPERATIVA:** vía almacenamiento intermedio hay pesada en la entrada y otra diferente al salir; movimientos físicos distintos. | No es «duplicar» una pesada: hay dos traslados físicos y dos puntos de medición. No se debe inferir una merma o ajuste automático entre ambas. |
| **4, ~16:47** | Respecto a camión que vuelve a cargar y pudo recibir transferencia de otro: «Creo que se mantendría el ID hasta que liquide». | **PREFERENCIA TENTATIVA:** mantener `id_carga` durante recargas hasta liquidación; consistente con P11/P42. | «Creo» **no equivale a decisión final**. Falta escenario de múltiples rutas, transbordo entre dos móviles y qué sucede al liquidar. |
| **4, ~16:48–16:49** | «Ellos tienen una “validación” que llaman control pero es de auditoría»; busca evitar desvío de producto; «no entra en las cuentas». | **ACLARACIÓN:** el control/auditoría del flujo de almacén no es evidencia de un segundo pesaje cross-dock. Distinguir control de registro físico y contable. | No determina si ese control es bloqueo, aprobación, conciliación, responsable ni qué significa exactamente «no entra en las cuentas». |
| **5–6, ~16:49–17:05** | Ante consulta merma, Roberto responde «Merma es peso final - peso inicial», «La merma de peso es negativa», propone medir entre puntos A-B-C-D. También dice «peso de carga (...) - peso de entrega en clientes» y para devoluciones «peso carga - peso de la devolución». Aves muertas se cuentan y pesan, reportadas aclarando **mortandad**. | **CRITERIO DE DOMINIO ACLARADO:** prioriza trazabilidad y cálculo entre **dos hitos del flujo**, con merma de peso normalmente negativa; mortandad debe quedar diferenciada en reporte. | **CONTRADICCIÓN DE SIGNO VIGENTE:** final−inicial (pérdida negativa) se opone a carga−entrega (pérdida positiva). Falta precisar cuáles pesos/ajustes se comparan y cómo tratar devoluciones/mortandad y el ejemplo CRG-03. |

### Nota especial: precisión frente al registro previo

- DB-01.1 anterior presentaba el hipotético «30 jabas repartidas 18/12». **Roberto niega esa práctica cuando los destinos físicos son diferentes.** No usar ese caso como requisito aprobado de reparto pospesada; mantener AMB-01 PSD-101 sin resolver para pedidos distintos del **mismo** destino físico.
- La guía previa decía «una pesada evidencia un movimiento»; la respuesta **refuerza** esa regla y distingue dos movimientos reales al pasar por almacén.
- `id_carga` hasta liquidación es ahora **hipótesis fuerte apoyada por Roberto**, no decisión de cardinalidad completa.
- La definición de merma tiene **más contexto operativo** pero aún **no está validada algebraicamente**.

## 2. Matriz actualizada de decisiones prioritarias

| Decisión | Estado después del chat | Consolidado de negocio | Duda mínima restante |
|---|---|---|---|
| DB01-01 `id_carga` | **EN VALIDACIÓN (propuesta favorable)** | Hilo de compra→carga→entrega→devolución→recolocación; propuesta conservar ID hasta liquidar; sesiones distinguen recargas. | Nueva ruta antes de liquidación, viaje nuevo, transbordo, evento exacto de nuevo ID. |
| DB01-02 ruta/sesión | **EN VALIDACIÓN** | Sesiones aceptables como posibilidad; misma unidad puede hacer varias rutas. | Relación entre `id_carga`, sesión, ruta y salida física, sin igualar ruta T1 a T2. |
| DB01-03 PSD-101 | **PARCIAL (destinos distintos descartados)** | No dividir una pesada entre distintos destinos físicos. | ¿PSD-101 A/B se refiere a **un destino físico** con dos pedidos o la guía contiene un ejemplo incorrecto? |
| DB01-04 captura a lista | **PARCIAL** | Una pesada=un movimiento; listas/cargas/asignaciones descritas en guía siguen relevantes. | ¿Asociación a un solo `id_asignacion` siempre? Distinción pedido vs destino. |
| DB01-05 cross-dock | **PRINCIPIO FÍSICO CONFIRMADO EN CHAT / CONTROL PENDIENTE** | T1→T2 directo una pesada con salida+entrada. T1→almacén→T2: pesada de entrada y otra de salida. | Semántica/aprobador del «control» auditor y su relación con stock/contabilidad. |
| DB01-06 apertura/cierre | **PARCIAL** | Permanencia de carga hasta liquidar es plausible; la guía dice cierre tras aprobación. | Estados y reglas de cierre/anulación después de salida siguen por definir. |
| DB01-09 merma | **PARCIAL, SIGNO CONTRADICTORIO** | Diferencia entre dos puntos; pérdida normalmente negativa en una convención; mortandad diferenciada. | Aritmética final−inicial frente a inicial−final, puntos comparables, ejemplo CRG-03, unidades, devoluciones y ajustes. |

**No afirmar que DB01-09 o DB01-03 «CLOSED».** Son avances de entendimiento, no contratos implementables.

## 3. Modelos ilustrativos: qué sí sigue y qué no

### Flujo 1: cross-docking directo

~~~text
Trailer T1 ---[UN pesaje W1 / UN movimiento fisico]---> Camion T2
                       salida T1 | entrada T2
~~~

No duplicar lectura para T1 y T2; el control de auditoría mencionado por Roberto requiere definición independiente, **no peso adicional**.

### Flujo 2: tránsito con almacenamiento intermedio

~~~text
Trailer T1 ---[pesaje W2 / movimiento M2]---> Almacen
Almacen   ---[pesaje W3 / movimiento M3]---> Camion T2
~~~

Son dos pesajes físicos en lugares/momentos de movimiento diferentes; pueden servir como puntos para comparar diferencia de peso, **pero no calcular merma automática** hasta decidir composición, unidades y signos.

### Flujo 3: carga persistente hasta liquidar (HIPÓTESIS)

~~~text
Camion A (misma unidad fisica)
  id_carga X (HIPOTESIS: dura hasta liquidar)
      sesion S1: primera carga -> salida 1
      sesion S2: recarga / transferencia -> salida 2
      ruta(s) R1, R2: cardinalidad PENDIENTE
  liquidacion aprobada -> cierre id_carga X
~~~

Una transferencia desde otro camión **también** es un movimiento físico origen T2-A → destino T2-B; se debe verificar cómo afecta las dos cargas activas y si exige nueva pesada. No inventar automáticamente duplicación de W ni liquidación conjunta.

### Ejemplo de merma para detectar la contradicción

Si un mismo producto comparable pesa `100 kg` en el punto inicial y `97 kg` en el final:
- **Variación firmada** `final − inicial = 97 − 100 = −3 kg`. Esto es coherente con «la merma de peso es negativa».
- **Pérdida como magnitud** `inicial − final = 100 − 97 = +3 kg`. Esto es coherente con la otra frase «carga − entrega».
- No son dos mermas distintas: son **dos convenciones de signo de la misma diferencia**. No elegir una como cálculo oficial sin respuesta.
- Si hay ventas, entregas parciales, devoluciones, mortandad o mezcla, **no** se debe comparar el peso inicial de todo un camión con solo un subconjunto del peso final; los puntos A/B/C/D necesitan identidad de producto, carga, unidad, fecha, origen/destino, cantidades y ajustes consistentes.
- Aves muertas: registrar **peso y número de aves** como hecho separado (fuente funcional); su inclusión en el balance/merma requiere definición para evitar doble conteo. No decidir que la mortandad es idéntica a la pérdida de peso.

## 4. Preguntas precisas para Roberto (orden sugerido)

### Q1 — Desambiguar merma firmada (BLOQUEO prioritario)

«Si el mismo producto tiene 100 kg al inicio (A) y 97 kg al final (B), ¿el indicador de **merma** debe mostrar **−3 kg** (B−A) y la resta “carga−entrega” es solo una forma informal de describir la pérdida? ¿O debe mostrar +3 kg? ¿Qué significa la merma +1 del ejemplo CRG-03?»

**Por qué:** evitar seleccionar signo incorrecto en SQL y reportes.

### Q2 — Identidad cuando hay varias rutas (BLOQUEO de cardinalidad)

«Confirmemos el caso concreto: mismo camión, primera salida, regresa parcialmente cargado, recarga **sin liquidar**, hace segunda ruta y recién liquida. ¿Conserva un solo `id_carga` con dos sesiones/rutas, o una carga por ruta? Al liquidar, ¿siempre nace un `id_carga` nuevo para la próxima operación?»

**Por qué:** definir llave de carga y relación con sesiones de recarga y ruta.

### Q3 — Significado real de PSD-101 (BLOQUEO de asociación)

«La guía menciona PSD-101 para pedidos A y B. ¿Es un ejemplo de una sola **entrega/destino físico** con dos pedidos comerciales, o son dos **destinos físicos distintos**? Si son dos destinos, ¿el ejemplo está equivocado o hay dos pesadas? Si es uno solo, ¿puede haber dos asignaciones comerciales ligadas a una sola pesada?»

**Por qué:** no confundir pedido con destino y evitar FK 1:1 / N:N incorrecta.

### Q4 — «Control» de auditoría (aclaración posterior antes de persistencia)

«¿Quién ejecuta el “control” y en qué punto? ¿Es una revisión informativa, requiere aprobación para retirar producto, genera un evento trazable, o bloquea la salida? Cuando dices que “no entra en las cuentas”, ¿te refieres a que no genera segundo movimiento contable?»

**Por qué:** no implementar una segunda confirmación operativa basándose solo en la palabra «validación».

### Q5 — Puntos de merma, devoluciones y mortandad (segunda ronda)

«¿Qué representan A, B, C y D y cómo se obtiene el peso en cada punto? ¿Los clientes se pesan realmente o algunos registran cantidad sin báscula? ¿Cómo se restan devoluciones y cómo se incluye la mortandad sin duplicarla?»

**Por qué:** una resta entre puntos solo es válida con mediciones comparables y definición de qué entra/sale del conjunto.

## 5. Alcance técnico permitido a continuación

**Permisible hoy:** revisión de conceptos; diagrama lógico orientativo; contratos de respuesta a estas preguntas; documentación GitHub. Mantener estatus `PENDIENTE`/parcial y conservar fuentes previas históricas.

**No permisible:** fijar cardinalidades de tabla o FK sin Q2/Q3, implementar cálculo SQL de merma sin Q1/Q5, tratar control de auditoría como doble pesada/doble asiento, escribir pesadas físicas, habilitar capturas HW03, abrir HW04 por inferencia, alterar Supabase productivo.

**Secuencia recomendada:** Q1+Q2+Q3 → acordar modelo de identidades/asignaciones → Q4+Q5 → cerrar fórmula/cierre/roles → DB-02 para migraciones **solo en staging aislado aprobado**. Los demás gates de DB-01 (seguridad, fuente SharePoint, autorizaciones) continúan vigentes.
