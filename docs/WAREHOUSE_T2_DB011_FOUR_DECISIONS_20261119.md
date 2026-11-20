# DB-01.1 — Decisiones funcionales recibidas tras la consulta al cliente

> **DECISIÓN RATIFICADA POSTERIORMENTE — 2026-11-20:** La propuesta DB01-01a de permitir segunda salida antes de liquidar **ahora está expresamente CONFIRMADA por el cliente** con una condición acumulativa: la carga anterior retornó, **todo** su saldo fue transferido y registrado en Fijo o nueva carga, y no existe duplicación de existencias. Ver [WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md](WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md). La mención «PROPUESTA» a continuación documenta el estado **histórico del 2026-11-19**, no el estado vigente. Permanecen pendientes método de pesada de traslados, autorización de éstos y semántica técnica de saldos/RLS.

**Fecha:** 2026-11-19.  
**Fuente:** cuatro respuestas textuales recibidas del interlocutor del proyecto en esta conversación, posteriores a la consulta realizada con Roberto. Las respuestas se tratan como **decisiones comunicadas por el proyecto**; la segunda salida sin liquidación se identifica expresamente como **propuesta** y no se eleva a regla definitiva.  
**Estado:** REGLAS FUNCIONALES ACTUALIZADAS / DETALLES Y GATES PENDIENTES.  
**Alcance:** actualización documental exclusivamente, **sin DDL, sin escrituras en Supabase, sin habilitar capturas reales, sin cambios al HMI o puente Avicola5**.

Documentos antecedentes: [DB-01](WAREHOUSE_T2_DB01_FUNCTIONAL_DATA_MODEL.md), [DB-01.1](WAREHOUSE_T2_DB011_PRIORITY_RESOLUTION.md), [seis capturas de Roberto](WAREHOUSE_T2_DB011_ROBERTO_FIELD_FEEDBACK_20261119.md) y [registro general](WAREHOUSE_T2_DB01_DECISION_REGISTER.md).

## 1. Matriz de decisiones de la nueva comunicación

| ID | Respuesta comunicada | Condición / alcance | Estatus |
|---|---|---|---|
| DB01-01 | **«Segundo viaje: cada salida es una carga nueva con su propio id_carga».** | Ninguna segunda salida reutiliza el ID de la primera, aunque se use la misma unidad/placa o no haya liquidación. | **DECISIÓN FUNCIONAL COMUNICADA**. Supersede la hipótesis anterior «mismo id_carga hasta liquidación». |
| DB01-01a | **«Propongo que el segundo viaje pueda salir sin haber liquidado el primero, siempre que el primero haya retornado y su saldo pase a Fijo o al nuevo camión».** | La palabra **«Propongo»** indica una política pendiente de ratificación operativa: exigir retorno del primer viaje y destino explícito de todo saldo antes de autorizar segunda salida, sin suponer que el primer viaje esté liquidado. | **PROPUESTA CONDICIONADA, NO aprobada como restricción SQL**. |
| DB01-02 | Cada salida/viaje requiere una carga distinta incluso en la misma unidad física. | Una recarga antes de una salida posterior **no autoriza reutilización de id_carga anterior**. Sesiones de carga pueden seguir siendo útiles para más de una operación dentro de una salida, pero esa cardinalidad no está aprobada. | **DECISIÓN COMUNICADA para identidad de salida; sesiones PENDIENTES**. |
| DB01-03/04 | **«Cada pedido lleva su propia pesada y su propia entrega, en la misma parada».** | Dos pedidos aun del mismo cliente o de una misma parada no deben fusionarse en una sola pesada o entrega. Se debe distinguir pedido, cliente, dirección y parada. Ventas agrupa pedidos por clientes. Dos clientes pueden compartir dirección. | **DECISIÓN FUNCIONAL COMUNICADA**. Impide inferir agrupación por domicilio o una pesada multi-pedido. |
| DB01-09 | **«Merma: sí se muestra como −3 kg (−3 %)».** | Para el ejemplo 100 kg al inicio, 97 kg al final: variación firmada = `final - inicial = -3 kg`; porcentaje = `(final-inicial)/inicial * 100 = -3 %` **en ese ejemplo**. | **CONVENCIÓN DE SIGNO CONFIRMADA PARA COMPARACIÓN SIMPLE**. Puntos, unidades, devoluciones y CRG-03 siguen pendientes. |
| DB01-CONTROL | **«CONTROL: es una repesada de verificación. No aprueba nada ni mueve stock, merma, liquidación ni cobranza».** | CONTROL es medición física adicional de auditoría, **no evidencia de un nuevo movimiento operativo ni una sustitución automática de la pesada original**. | **DECISIÓN FUNCIONAL COMUNICADA**. Contrasta con interpretación anterior de control solo como revisión sin repesaje. |
| DB01-SALIDA | **«La aprobación antes de salir la hace el Auxiliar».** | Nombrar la función «Auxiliar» como responsable funcional; no asumir sin confirmación que es equivalente a un rol técnico ya presente (`administrator`, `buyer`, `t1_programmer`, `driver`, `qa_viewer`). | **DECISIÓN FUNCIONAL COMUNICADA; mapeo de permisos PENDIENTE**. |

## 2. Consecuencias de diseño obligatorias (conceptuales, sin SQL)

### 2.1 Carga por salida vs. unidad física

```text
Unidad física CAM-01
  Viaje/salida 1 -> id_carga = C-001 -> retorno -> saldo residual (si existe)
                       | propuesta: transferir saldo a Fijo o a carga nueva
  Viaje/salida 2 -> id_carga = C-002 -> salida independiente (posible antes de liquidar C-001)
  C-001: liquidación pendiente / no equivale a carga C-002
```

- **Identidad nueva por salida**; la placa reutilizada no implica continuidad de `id_carga`.
- **Separar «retornó físicamente», «reubicó su saldo», «está liquidada» y «se autorizó nueva salida».** Son hechos diferentes, sin máquina de estados aprobada aún.
- **No trasladar saldo actualizando la FK de la carga anterior**: si se aprueba la propuesta, se necesitaría un evento de traslado explícito y auditable entre origen `C-001` y destino **Fijo** o la nueva `C-002`. El tipo, necesidad de pesada, responsable y momento del movimiento quedan **POR VALIDAR**.
- Si la primera carga tiene saldo restante, no contar el mismo saldo simultáneamente en dos cargas.
- La posibilidad de dos `id_carga` abiertos para una misma unidad física en tiempos distintos (primero retornado, segundo en ruta) es una **consecuencia posible de la propuesta**, no una restricción final.
- Las «sesiones» siguen siendo **candidatas** para distinguir operaciones de carga dentro de una salida, no sustituyen la identidad por viaje.

### 2.2 Pedido, cliente, dirección y parada son conceptos distintos

```text
Parada compartida: misma dirección
  Cliente A -> Pedido A1 -> Pesada operativa A1 -> Entrega A1
  Cliente B -> Pedido B1 -> Pesada operativa B1 -> Entrega B1
```

- Dos pedidos **en la misma parada** mantienen identidad, pesada operativa y entrega por pedido.
- **No deduplicar por dirección**; dos clientes distintos pueden compartir domicilio.
- **No combinar dos pedidos en una sola pesada por conveniencia de agrupación**; «Ventas agrupa pedidos por clientes» no implica agrupar pesadas ni entregas.
- El destino físico de la operación sigue siendo explícito; la dirección sola no sustituye `cliente_id` + `pedido_id` ni la referencia eventual a parada.
- La antigua ambigüedad PSD-101 de dos pedidos vinculados a una pesada **se resuelve contra esa interpretación operativa**: no proponer una sola pesada para pedidos A y B. **Aún revisar el documento original PSD-101** para confirmar si era una simplificación o tenía otro significado; no borrarlo como evidencia histórica.
- Se conservan en el modelo la posibilidad de pedidos atendidos parcialmente, siempre que cada nueva pesada y entrega corresponda al contexto pedido real; la cantidad de pesadas parciales para un mismo pedido sigue por precisar.

### 2.3 Dos clases de registro de báscula

**Pesada operativa**: evidencia de un movimiento físico único, con origen y destino; interviene en operación bajo reglas futuras de producto/pedido/carga y eventual stock.

**Repesada CONTROL**: medida física de auditoría para verificar un pesaje o un producto identificado, **sin crear movimiento operativo** y **sin actualizar** stock, merma, liquidación ni cobranza. No aprueba la salida. Puede existir diferencia entre valor original y control, pero su consecuencia (alerta, investigación, anulación solicitada) **no está definida**; nunca corregir el valor operativo de forma automática.

**Invariante precisa:** `UNA PESADA OPERATIVA -> UN MOVIMIENTO FÍSICO`, sin confundirla con `CONTROL -> 0 MOVIMIENTOS OPERATIVOS`. La existencia de una segunda lectura de báscula no significa un segundo movimiento.

Separación técnica **candidata**: `weighing_evidence.kind = OPERATIONAL | CONTROL` con `CONTROL` enlazada a la pesada o movimiento verificado, bandera que impida afectar saldos/cuentas. **No es una tabla, enum ni columna aprobada**. Requiere considerar cómo auditar CONTROL, quién lo realiza, si usa la misma balanza, frecuencia, tolerancia, tiempo y relación con una aprobación separada del Auxiliar.

### 2.4 Variación de peso y mortandad

Para dos mediciones **comparables** del mismo producto/conjunto de producto:

```text
peso_inicial = 100 kg
peso_final   =  97 kg
variacion_kg = final - inicial = -3 kg
variacion_pct = (final - inicial) / inicial * 100 = -3 %
```

**Regla de signo aceptada para caso simple:** pérdida de peso se muestra negativa. La fórmula porcentual mostrada es una **propuesta de generalización matemática** del ejemplo de base 100, a confirmar expresamente para otros valores de base y el caso de peso inicial cero; el cliente solo ha confirmado `-3 kg (-3 %)` para ese caso.

**AÚN NO resuelto:** puntos A/B/C/D, cuál es el peso inicial/final comparable ante ventas parciales, devoluciones, mortandad, reclasificación y reubicación de saldo; la ecuación CRG-03 `3150 = 3098 + 26 + 25 + 1` no se reconcilia automáticamente con la merma firmada negativa `-1`. No deducir cierre de liquidación, porcentaje de merma de todo el camión ni tolerancias de la afirmación puntual. Mortandad mantiene su categoría de registro diferenciada conforme a la conversación con Roberto.

## 3. Invariantes y pruebas de aceptación derivadas para revisión de DB-02

| Caso | Dato de ejemplo ficticio | Resultado exigido / pendiente |
|---|---|---|
| U1 | CAM-01 hace salida 1 y salida 2 | `C-001 != C-002` (**comunicado**). |
| U2 | C-001 retorna con 40 kg sin liquidar; se propone salir con C-002 | **PROPUESTA:** antes de la nueva salida, 40 kg debe dejar de figurar disponible en C-001 y pasar explícitamente a Fijo o C-002 mediante operación auditada; falta acordar pesada/reglas/permiso. |
| U3 | Pedidos A1 y B1, clientes distintos, misma dirección/parada | Pesadas/entregas separadas y referencias propias de cada pedido; prohibido fusionar por `direccion` (**comunicado**). |
| U4 | Un movimiento T1→T2 directo | Una pesada **operativa** para salida y entrada; CONTROL, si existe, es medición adicional de auditoría, no nuevo movimiento (conversación y fuentes anteriores). |
| U5 | CONTROL repesa 100 kg y obtiene 99 kg | Guardar observación de control; no tocar stock, merma, liquidación, cobranza ni aprobar salida automáticamente. Acciones ante discrepancia PENDIENTES. |
| U6 | Dos pesos comparables 100→97 kg | Mostrar `-3 kg` y `-3 %` en este ejemplo; no usar `+3 kg` como valor de merma visible. |
| U7 | Una salida autorizada por Auxiliar | Acción de autorización del Auxiliar registrada y auditada; rol DB/RLS concreto pendiente. |
| U8 | Cierre liquidación con datos CRG-03 | PENDIENTE: ejemplo en conflicto y regla de balance; no programar SQL definitivo. |

## 4. Preguntas pendientes — priorizadas para siguiente revisión

1. **Traslado del saldo y segundo viaje (bloqueante de estados):** ¿se aprueba como regla que la segunda salida pueda partir con la primera carga aún sin liquidar, siempre que haya retornado y su saldo haya quedado en Fijo o transferido a la nueva carga? ¿Toda la transferencia debe verificarse con una pesada operativa? ¿Cómo se impide duplicación de saldo? Quién puede autorizarla.
2. **CONTROL (bloqueante del contrato de medición):** ¿qué registro verifica (pesada, movimiento, pedido, carga), quién lo realiza y cuándo, qué pasa con discrepancias, y si conserva valores independientes sin sustituir el origen? La respuesta ya fija que no actualiza stock/merma/liquidación/cobranza.
3. **Autorización Auxiliar:** ¿el Auxiliar de salida es un rol/puesto nuevo en Aveliza o equivale a algún rol existente? ¿Aprueba por carga, salida, unidad o sesión? ¿Se permite delegación?
4. **Merma general:** confirmar `(final-inicial)/inicial` como % con denominador inicial, puntos A/B/C/D, conjuntos comparables, devoluciones, mortandad, cero, y cómo expresamos CRG-03 en signo negativo.
5. **PSD-101:** confirmar si el ejemplo original era una simplificación o error respecto a la nueva regla una pesada por pedido, y cómo asociar pedidos parciales/múltiples pesadas sin duplicar entregas.

## 5. Estado del gate

**DB-01.1: avance sustancial, NO «fully signed-off».** Las reglas de identidad por salida, separación por pedido, signo del ejemplo, naturaleza del control y autorización del Auxiliar se documentan como decisiones del proyecto. El permiso de segunda salida sin liquidación sigue **propuesta**. Antes de cerrar DB-02 operativo faltan esquema de estados, claves de pedido de SharePoint y rol efectivo del Auxiliar, auditoría CONTROL, reglas de redistribución y merma con CRG-03, seguridad y staging.

**No se creó ninguna tabla o función, ni cambió la configuración de Supabase, UI, Hostinger o hardware.**
