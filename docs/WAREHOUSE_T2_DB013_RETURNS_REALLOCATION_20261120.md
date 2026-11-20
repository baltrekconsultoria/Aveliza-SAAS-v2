# DB-01.3 — Evidencia nueva de Roberto: devoluciones, recolocaciones y destino comercial (2026-11-20)

> **ACTUALIZACIÓN FUNCIONAL (2026-11-20):** Se recibieron respuestas posteriores del proyecto: recolocaciones de devoluciones se registran como **cantidades desde el celular**, la mercancía **sí se pesa al descargar en sede**, y las ventas de provincia se **descuentan de la carga asociada al cliente genérico**. Ver [WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md](WAREHOUSE_T2_DB013_CLIENT_CLARIFICATIONS_20261120.md). La sección de preguntas de este archivo es **histórica** para N1/N2/N3 y no representa su estado vigente. La identidad final del comprador y el registro comercial permanecen abiertos.


**Fuente:** captura de conversación WhatsApp aportada por el equipo del proyecto; mensajes grises de Roberto (cliente/funcional), mensajes verdes del interlocutor. Horas visibles en screenshot: aproximadamente 10:27–11:25 a. m., 2026-11-20. No se incorpora la imagen en el repositorio por privacidad; solo se documentan las reglas de negocio pertinentes.

**Estado:** NUEVA EVIDENCIA FUNCIONAL PARA DB-01.3; no implica aprobación de contrato técnico para SQL, ledger, capturas reales o permisos de producción.

**Precedentes:** [DB-01.3 movimientos y transferencias](WAREHOUSE_T2_DB013_MOVEMENTS_AND_BALANCE_TRANSFERS.md), [DB-01.2 segundo viaje](WAREHOUSE_T2_DB012_SECOND_TRIP_RULE_20261120.md), [DB-01.1 decisiones por pedido](WAREHOUSE_T2_DB011_FOUR_DECISIONS_20261119.md), [R2.1 devoluciones y recolocaciones](WAREHOUSE_T2_R2_CONCEPTUAL_MODEL.md).

## 1. Lectura fiel de lo comunicado

### 1.1 Destinos posibles de devoluciones (Roberto, ~11:15)
Roberto plantea dos posibilidades para mercancía **devuelta por un cliente**:
- **A:** el chofer recoloca mercancía a uno o varios clientes y puede regresar con **cero** producto remanente.
- **B:** el chofer retorna a sede **con mercancía**, la descarga allí y puede dejar el camión en **cero**.

Describe el camión como un **almacén móvil**. Cuando existan devoluciones, el chofer debe poder **ver en su celular el listado de productos devueltos**; ese es un requerimiento de experiencia funcional, no la especificación completa del frontend ni aprobación de despliegue.

### 1.2 Destino originalmente comprometido, excepción provincial y redistribución de devoluciones (~11:18)
1. **Regla general comunicada:** «Lo que sale con un destino (cliente) no se divide». Esto concuerda con «cada pedido lleva su propia pesada y entrega» de DB-01.1. **No** inferir que productos originalmente cargados a un pedido regular pueden repartirse después arbitrariamente entre varios clientes.
2. **Excepción descrita:** camiones hacia **provincia** salen asociados a un **cliente genérico** porque la venta se hace allí y el comprador final puede desconocerse de antemano. No conocemos identificador comercial, comprobantes, condiciones de autorización, ni momento de regularización.
3. **Devolución recolocable:** una devolución sí puede reubicarse entre **varios clientes**, por ejemplo: cliente devuelve **20 jabas**, el chofer entrega **10 jabas** al cliente 1, **5 jabas** al cliente 2 y **regresa con 5 jabas** a sede. **10 + 5 + 5 = 20**. El movimiento **origen cliente → móvil** y los posteriores **móvil → cliente 1**, **móvil → cliente 2**, **móvil → sede** son hechos físicos separados conceptualmente, sin duplicación. **No** inferir que existe una sola pesada distribuible ni que las cuatro acciones tienen báscula obligatoria.

Roberto dijo que está reunido con Aveliza viendo el sistema; esto **no evidencia resultado positivo, aceptación formal ni instalación de pesaje productivo**.

## 2. Matriz de reglas y estados

| ID | Regla de negocio / dato | Evidencia | Estado |
|---|---|---|---|
| DB013-RET-01 | Una devolución de cliente puede ser recolocada por el chofer a uno o más clientes y agotar remanente en ruta. | Declaración Roberto ~11:15, 11:18 | **Confirmación funcional verbal/documentada** |
| DB013-RET-02 | El chofer puede regresar con remanente, descargar en sede y dejar el móvil sin mercancía. | Roberto, caso B ~11:15 | **Confirmación funcional verbal/documentada** |
| DB013-RET-03 | El chofer necesita lista de productos devueltos en celular. | Roberto ~11:15 | **Requisito funcional descrito**; UX, permisos y actualización sin definir |
| DB013-ORD-01 | Producto con destino cliente definido no se divide en salida ordinaria. Mantener pesada y entrega separadas por pedido. | Roberto ~11:18 + DB-01.1 | **Regla general confirmada**, con excepción provincial por precisar |
| DB013-ORD-02 | En ruta provincial puede existir cliente genérico cuando comprador final aún no se conoce. | Roberto ~11:18 | **Excepción funcional comunicada**, circuito de pedido/venta/regularización pendiente |
| DB013-RET-04 | Devolución 20 jabas: recolocar 10 a cliente 1, 5 a cliente 2, regresar 5 a sede. | Roberto ~11:18 | **Ejemplo funcional confirmado en cantidades de jabas**; no demuestra peso, aves o autorización |
| DB013-RET-05 | «Regresar en cero» puede producirse por recolocación total en ruta o por descarga en sede. | Roberto ~11:15 | **Claridad de dos mecanismos distintos**; cómo se verifica saldo cero queda pendiente |

**Aclaración crítica:** «no dividir una salida a destino» y «sí dividir un producto devuelto posteriormente» **no son afirmaciones contradictorias**. Se refieren a contextos temporales distintos y a movimientos distintos. Tampoco está aprobada la partición del saldo de la carga retornada **entre Fijo y C-002** (pregunta DB-01.3 Q3); el ejemplo de 20 jabas no responde exactamente esa pregunta.

## 3. Escenario de aceptación trazable (candidato de modelado)

```text
Producto devuelto por un cliente (escenario ficticio basado en el caso)
  [Cliente origen] -- devolución de 20 jabas --> [Carga móvil T2: 20 jabas disponibles]
                                                      |
                          +---------------------------+-----------------------+
                          |                           |                       |
                     recolocación                 recolocación            retorno sede
                     cliente 1                    cliente 2              Fijo / módulo real
                       10 jabas                    5 jabas                5 jabas
                          |                           |                       |
                        saldo: 10                    saldo: 5                saldo: 0
```

Los tres números ilustran **tres egresos físicos del almacén móvil** sobre **una procedencia de devolución**; no implican que cada egreso requiera pesada en cliente. **El saldo cronológico correcto**: después de devolución = 20; después de recolocar 10 = 10; después de recolocar 5 = 5; después de descargar 5 en sede = 0 jabas. Esto es solo conservación de **jabas**; no se inventan kg, aves ni merma. La identidad del retorno inicial, procedencia, condición/calidad y de los nuevos clientes debe mantenerse según disponibilidad real, sin fingir trazabilidad granular en un lote mezclado.

**No confundir las siguientes situaciones:**
- La devolución **no equivale a cancelar/eliminar** el pedido/entrega original. Sus reglas comerciales, cobranzas y eventuales notas crédito permanecen fuera de este alcance hasta acuerdo.
- La recolocación **no es una redistribución administrativa de una sola pesada a varios destinos**: se trata de hechos físicos posteriores. La regla «una pesada operativa evidencia un movimiento físico» debe aplicarse cuando haya pesada, pero el cliente puede devolver producto sin báscula.
- El estado «móvil en cero» describe disponibilidad física verificada, no significa automáticamente que la carga está liquidada o cerrada; tampoco autoriza nueva salida si faltan los demás requisitos de DB-01.2.
- «Cliente genérico de provincia» no se debe tratar como un cliente final definitivo ni como una venta confirmada individual. Requiere vínculo y conciliación posterior, sin inventar pedidos en Supabase.

## 4. Efectos conceptuales para un futuro contrato de datos (PT, NO SQL)

- **Separar** asignación/pedido original, devolución, disponibilidad residual sobre la carga móvil, recolocaciones sucesivas y regreso físico a almacén Fijo.
- La **misma partida devuelta** puede generar **N recolocaciones y un saldo final**; no establecer una cardinalidad 1:1 devolución→nuevo cliente.
- Las **ubicaciones y clientes** son destinos independientes: el almacén móvil no es el cliente; la parada/dirección no es el ID de cliente. Conservar confirmación previa «cada pedido, propia pesada y entrega» para salidas ordinarias.
- El cliente genérico de provincia requiere **origen administrativo trazable** y resolución a comprador/pedido final bajo reglas explícitas. No establecer FKs de cliente definitivo con datos ficticios.
- La pantalla del chofer debe permitir **consultar retornos disponibles y sus saldos** (filtro, acciones, offline, permisos, orden y calidad del dato PENDIENTES).
- El **CONTROL** sigue siendo una repesada de auditoría sin efecto sobre saldo, merma, liquidación o cobranza; la «recolocación» y el «retorno a Fijo» sí son movimientos físicos conceptuales que afectan disponibilidad cuando se apruebe el modelo de inventario.

## 5. Impacto sobre las tres preguntas prioritarias DB-01.3

| Pregunta anterior | ¿Resuelta por esta captura? | Motivo |
|---|---|---|
| **Q1** ¿Transferir remanente T2→Fijo o T2→nueva carga exige una pesada operativa? | **NO** | Roberto no explica medición física del retorno ni repesaje al transferir. |
| **Q2** ¿Qué magnitudes constituyen el saldo completo? | **PARCIAL** | El ejemplo conserva 20 jabas; no valida que solo jabas baste, ni cómo comparar kg/aves/calidad. |
| **Q3** ¿Se puede dividir remanente de C-001 entre Fijo y C-002? | **NO** | La división descrita es **devolución→varios clientes y sede**, no **carga anterior→Fijo y nueva carga**. |

## 6. Preguntas nuevas para validación (minimizadas)

**N1 — Excepción provincial (prioridad alta):** cuando una ruta sale con «cliente genérico», ¿cómo quedan asociados y confirmados posteriormente **comprador real, pedido/venta, pesada y entrega**? ¿Se registra cada nueva venta como operación propia al vender en provincia o se reconcilia contra una carga inicial común? Se debe confirmar que esto no habilita dividir una pesada operativa en destinos distintos.

**N2 — Recolocación de devolución (prioridad alta):** al repartir 20 jabas devueltas entre cliente 1 (10) y cliente 2 (5), ¿se registran **pesadas adicionales** para cada entrega o los choferes registran cantidades en jabas/aves sin balanza? Si se cambian clientes/pedidos, ¿quién autoriza y con qué comprobante? No generalizar el modo de medición.

**N3 — Retorno/descarga a sede (prioridad alta):** cuando las últimas 5 jabas llegan a sede, ¿**se pesan al descargar** antes de pasar a Fijo? ¿Quién verifica que el móvil ha quedado realmente en cero? Esto conecta Q1 y Q2 de DB-01.3.

**N4 — Visualización en celular (segunda ronda):** ¿qué debe mostrar la lista de devoluciones para el chofer: producto, clasificación, cantidad de jabas, aves, peso, cliente origen y disponibilidad tras recolocaciones? ¿Es consulta o también registra recolocaciones desde celular?

La pregunta **DB-01.3 Q3** sobre dividir el saldo entre Fijo y nueva carga sigue abierta independientemente de N1–N4.

## 7. Gates y situación de implementación

**Permitido**: documentación de reglas y ejemplos, revisión de flujo, modelado conceptual condicional y preguntas a funcional. **No permitido**: crear tablas de cargas/stock/ventas, generar saldos productivos, registrar una pesada REAL desde HW03, alterar SharePoint, RPC, RLS o roles existentes, ni desplegar Hostinger. Antes de DB-02 debe aprobarse la procedencia comercial, los puntos de pesaje, los campos mínimos de movimientos y los permisos; staging aislado.

**Resumen:** Confirmada funcionalmente la disponibilidad de producto devuelto para **recolocación múltiple** y **retorno residual a sede**, incluso con saldo cero. La salida ordinaria a destino definido no se divide, salvo negocio provincial con cliente genérico que requiere contrato adicional. Ninguna de las tres preguntas principales de DB-01.3 queda totalmente cerrada por esta captura.
