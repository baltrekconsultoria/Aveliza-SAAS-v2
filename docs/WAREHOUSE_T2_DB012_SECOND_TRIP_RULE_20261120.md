# DB-01.2 | Segunda salida antes de liquidar: regla funcional ratificada

> **CERTIFICACIÓN DEL CERO (2026-11-20):** [WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md](WAREHOUSE_T2_DB014C_CLIENT_SCOPE_20261120.md) aclara que el propio cliente **certifica físicamente que el camión quedó vacío**. Debe distinguirse de la reconciliación de saldo y de la aprobación de salida del Auxiliar. Se mantienen retorno, traslado completo a único destino Fijo o nueva carga, no duplicación y `id_carga` nuevo por salida. No se agregan roles ni se habilita modo offline en este incremento.


> **PRECISIÓN FUNCIONAL (2026-11-20):** [WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md](WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md) define que el **saldo final de C-001 retornada elige un único destino**, Fijo **o** C-002; no se divide entre los dos. El pesaje de descarga en sede está confirmado; la transferencia directa T2→T2 continúa sin protocolo de pesaje confirmado. La regla de segunda salida después del retorno, traslado completo y sin duplicación sigue vigente.


> **SIGUIENTE INCREMENTO DB-01.3 — 2026-11-20:** [WAREHOUSE_T2_DB013_MOVEMENTS_AND_BALANCE_TRANSFERS.md](WAREHOUSE_T2_DB013_MOVEMENTS_AND_BALANCE_TRANSFERS.md) detalla movimientos conceptuales, eventos, trazabilidad e invariantes de traslado de saldo. La regla de segundo viaje está confirmada; pesaje obligatorio T2→Fijo/T2, granularidad del saldo y división entre destinos siguen **pendientes de validar**. No tratar los campos/eventos propuestos como SQL o ledger aprobado.

**Fecha de confirmación:** 2026-11-20 (hora Perú).  
**Fuente:** confirmación explícita transmitida por el equipo del proyecto: el cliente confirma textualmente la regla de segundo viaje sin liquidación.  
**Estado:** **REGLA FUNCIONAL CONFIRMADA** para habilitación de siguiente salida; **contrato técnico y SQL aún pendientes**.  
**No se ejecutaron migraciones, SQL, escrituras Supabase, cambios de stock, HMI, conector HW03/HW05 ni despliegues.**

## 1. Decisión textual ratificada (DB01-01a)

> Se permite iniciar una nueva carga y autorizar una segunda salida sin haber liquidado la carga anterior, siempre que el primer viaje haya retornado y su saldo haya sido transferido y registrado completamente en un almacén Fijo o en la nueva carga, sin duplicar existencias.

Esta ratificación **eleva a confirmado** lo que en `WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md` aparecía como «PROPUESTA CONDICIONADA». No sustituye los demás gates funcionales y de seguridad.

## 2. Decisiones vinculadas que permanecen vigentes

1. **Cada salida/viaje representa un `id_carga` nuevo y distinto**, incluso si usa el mismo camión y la carga anterior todavía no está liquidada (confirmación previa 2026-11-19).
2. **Retornar no es liquidar.** La primera carga puede quedar pendiente de liquidación tras retornar, siempre que su saldo de producto no quede duplicado ni simultáneamente disponible en la siguiente carga.
3. **El saldo remanente de la primera carga debe reubicarse completamente y quedar registrado** en un destino explícito: almacén **Fijo** o **nueva carga**.
4. **La aprobación para salir corresponde al Auxiliar** (confirmación previa); no equivale a un rol Supabase existente ni es sustituida por CONTROL.
5. **CONTROL es repesada de auditoría sin efectos de stock, merma, liquidación ni cobranza**; no utilizarla para registrar la transferencia de saldo.
6. Una pesada **operativa** corresponde a un movimiento físico; la necesidad y modalidad de una pesada para cada transferencia específica de saldo debe definirse con el funcional (no inventar pesajes ni asumir transferencias administrativas sin evidencia).

## 3. Modelo temporal y de estados — contrato lógico, no tablas

```text
CAMION-01
  SALIDA 1 -> id_carga C-001 -> opera -> RETORNA -> saldo pendiente
                                              |
                                    movimiento(s) de saldo registrado(s)
                                  /                                 \
                              almacén Fijo                       id_carga C-002
                                (destino)                          (destino)
                                  \                                 /
                                   +-- C-001 queda sin saldo
                                         asignable / disponible
                                                |
                           Auxiliar autoriza SALIDA 2 -> id_carga C-002
                           C-001 puede continuar PENDIENTE DE LIQUIDACIÓN
```

**Interpretación inequívoca:** liquidación aprobada de C-001 **no es precondición** de la salida C-002. **Sí son precondiciones**, según la regla aprobada: el retorno del primer viaje y el traslado completo de su saldo con trazabilidad y sin duplicados.

No se supone que el vehículo C-001 y el destino Fijo tengan exactamente los mismos identificadores de T1; la capacidad de elegir Fijo / nueva carga y la identidad de éstos se definirá en DB-02.

### Propuesta de guardas de salida (traducción técnica, NO validación de arquitectura)

La autorización de SALIDA 2 debe rechazar un intento cuando:
- El viaje anterior del mismo camión **no consta como retornado**.
- Queda saldo material pendiente en el primer `id_carga` sin asignar a un destino (Fijo o carga nueva).
- No existe evidencia del traslado **completo** y registrado del remanente, o las cantidades/masas no permiten conciliación.
- La transferencia produce **doble disponibilidad** del producto en ambos móviles, o su origen/destino son ambiguos.
- El Auxiliar **no ha autorizado** la nueva salida.

La decisión de quién realiza y confirma la transferencia, los puntos de pesada y el tratamiento de diferencias, mortandad y reubicación en carga nueva **siguen pendientes**; por tanto estas guardas no están listas para CHECK/trigger/RPC de producción.

### Efecto sobre liquidación

- El cierre/liquidación de C-001 sigue siendo su propio evento posterior y **no se traslada** a C-002.
- La liquidación deberá reconstruirse desde los movimientos y saldos históricos, incluyendo las transferencias de salida de C-001.
- El saldo que sale de C-001 no puede contabilizarse también como existencia en C-001 después del movimiento. No se altera el historial original de captura; se representa una operación física nueva y auditable.
- Si el remanente se mueve a Fijo, C-002 no lo hereda automáticamente.
- Si se mueve a C-002, el destino y su relación con la nueva carga requieren ID preparado antes de la autorización; la **secuencia técnica de creación de `id_carga`** sigue por definir, porque la regla «una ID por salida» no impone crear el UUID solo al momento de salir.

## 4. Pruebas de aceptación (ficticias, para revisar en DB-02)

| ID | Escenario | Resultado lógico esperado |
|---|---|---|
| MT-01 | C-001 retornó; 40 kg de saldo pasan íntegramente a Fijo, traslado registrado; Auxiliar aprueba C-002 | **PERMITIR** salida C-002 antes de liquidar C-001, si no hay otros bloqueos. C-002 no hereda 40 kg. |
| MT-02 | C-001 retornó; 40 kg pasan íntegramente a C-002 con registro; Auxiliar aprueba | **PERMITIR** salida C-002 antes de liquidar C-001, si no hay otros bloqueos. 40 kg salen de C-001 y entran en C-002 exactamente una vez. |
| MT-03 | C-001 **no** retornó; C-002 solicita salir | **BLOQUEAR** según la regla confirmada. |
| MT-04 | C-001 retornó; de 40 kg solo 25 kg tienen destino registrado | **BLOQUEAR**: saldo no transferido completamente. |
| MT-05 | C-001 retornó; traslado a Fijo declarado pero sin registro verificable | **BLOQUEAR**: falta trazabilidad. |
| MT-06 | C-001 retornó; saldo aparece disponible en C-001 y C-002 a la vez | **BLOQUEAR**: doble existencia. |
| MT-07 | C-001 retornó y dejó saldo completamente transferido; no hay aprobación del Auxiliar | **BLOQUEAR**: falta aprobación de salida. |
| MT-08 | C-001 ha retornado y fue liquidado | No hay dependencia de liquidación anterior; la salida C-002 sigue las demás validaciones y aprobación, sin reutilizar ID. |
| MT-09 | C-001 tiene saldo remanente cero al retornar | Se debe registrar y verificar el saldo cero; no inventar transferencia de 0 kg. La forma de validación de cero queda para diseño. |
| MT-10 | C-001 retornó, 40 kg se transfieren primero a Fijo y luego a C-002 mediante nuevo movimiento | Dos movimientos físicos trazables, nunca la misma existencia disponible dos veces. Qué movimientos requieren báscula queda por decidir. |

Estos son **casos lógicos**; no se ha demostrado aún la disponibilidad de datos o mecanismos para ejecutarlos con esquema real.

## 5. Preguntas de implementación abiertas (no revierten la decisión de negocio)

1. **Balance / unidades:** ¿cómo se comprueba saldo total «completamente transferido» cuando hay productos diferentes, javas, aves, merma y mortandad? ¿Exigir cierre por producto/lote/cantidad o solo kg? No sumar unidades incompatibles.
2. **Medición de transferencia:** al pasar remanente de C-001 a Fijo o C-002, ¿requiere siempre pesada física operativa? Confirmar ubicación y paso por balanza; CONTROL no cuenta como movimiento.
3. **Eventos y responsable:** ¿quién puede registrar retorno, transferencia y aprobación? Auxiliar autoriza salida, pero no se ha confirmado que valide el traslado, ni equivalencia con `app_role`.
4. **Errores/reversión:** ¿cómo se anula una transferencia equivocada antes/después de autorizar C-002? No editar origen/destino histórico sin auditoría.
5. **Concurrencia:** impedir que dos autorizaciones del mismo camión o transferencias simultáneas gasten dos veces el mismo saldo. Idempotencia, bloqueo transaccional y nivel de aislamiento por diseñar.
6. **Reanudación:** si la primera carga tiene saldo cero, ¿qué prueba es suficiente y quién certifica que el retorno fue completado? No inferir del simple campo «retornó».
7. **Migraciones y entornos:** esquema T2 aún no existe y la base conectada es real; DB-02 debe ensayarse en entorno aislado y con RLS y roles aprobados antes de crear escrituras operativas.

## 6. Delimitación DB-01.2 y gate DB-02

**Cerrado funcionalmente:** nueva identidad de carga por salida; se permite segunda salida de una misma unidad con la anterior aún sin liquidar **solo** si ha retornado y su saldo completo ha sido transferido y registrado en Fijo o en la nueva carga, sin duplicación. Aprobación de salida por Auxiliar (respuesta previa).

**No cerrado técnicamente:** estados exactos, tipo de ubicación Fijo, movimiento/stock/ledger, captura física requerida para cada trasbordo, RLS, permisos, relación con pedido de venta, código del módulo, fórmula general de merma y liquidación, escenario de simultaneidad.

**Estado general:** **DB-01.2 — Regla funcional confirmada, modelo de transición preparado para revisión, sin autorización de DDL productivo.**

No tocar HW03/HW05, Supabase productivo ni Hostinger hasta seguir los gates de integración y seguridad.

## 7. Fuentes y trazabilidad

- Confirmación explícita del usuario recibida 2026-11-20 (no confundir con «creo» de conversación anterior ni con «propongo» de 2026-11-19).
- [WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md](WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md): bloque DB01-01a ratificado ahora.
- [WAREHOUSE_T2_DB011_ROBERTO_FIELD_FEEDBACK_20261119.md](WAREHOUSE_T2_DB011_ROBERTO_FIELD_FEEDBACK_20261119.md): evidencia anterior; conservar histórica, no sobrescribir como si ya afirmara regla.
- [WAREHOUSE_T2_DB011_PRIORITY_RESOLUTION.md](WAREHOUSE_T2_DB011_PRIORITY_RESOLUTION.md): hipótesis e interrogantes previos.
- [WAREHOUSE_T2_DB01_DECISION_REGISTER.md](WAREHOUSE_T2_DB01_DECISION_REGISTER.md): matriz principal de decisiones.
