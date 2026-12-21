# Evidencia AVZ-GUI-03B — adaptación funcional del ticket (21/12/2026)

Datos ficticios (`scripts/qa/f2TicketEvidence.mjs`). Documento interno de evaluación. La comparación con el formato real de Roberto queda en la carpeta privada local (`AVELIZA_PRIVATE/gui/03a`).

| Imagen | Qué muestra |
| --- | --- |
| `gui-03b-ticket-antes-ahora.png` | Ticket de `cbc0c81` frente al actual. |
| `gui-03b-ticket-adaptado.png` | Ticket actual (76 mm): placa, módulo y correlativo, bloques por categoría de precio y origen. |

## Definiciones del funcional aplicadas
| Definición | En el ticket |
| --- | --- |
| Un cliente puede tener varios tickets; un ticket varias pesadas, productos y orígenes | «Pesadas por ticket»: casillas por pesada en la lista abierta del cliente; «Cerrar lista…» si están todas, «Emitir ticket de … con n pesada(s)» si se eligen algunas. El cliente conserva el resto para otro ticket. |
| VIVO, VIVO 1/2/3 = categorías de precio ligadas a proveedor y lote de origen | Un bloque por categoría y origen, con los productos que contiene. Solo se nombra lo verificado: entero ≥ 1 → «VIVO n»; 0 → «Categoría 0 (nombre por confirmar)»; sin dato → «Categoría pendiente». |
| `F2Q-833` = placa del camión | La placa va destacada en el encabezado (de la ruta T1 o la flota); sin dato, «Placa pendiente». |
| `M1` = módulo de despacho de aves vivas | Fila `M1`. |
| El número de seis dígitos = correlativo del ticket | Se imprime el correlativo **provisional** (de la lista `TKT-fecha-NN`, a seis dígitos) y se rotula «correlativo provisional». |
| El pesador autoriza la salida | La firma de la hoja por camión dice «Pesador». |

Una pesada no puede estar en dos tickets: solo se ofrecen las que no están en ninguna lista, se revalida al emitir y el lector rechaza un documento guardado con una pesada repetida.

## Sigue pendiente
Operador que emite, tipo de documento «VENTA», mecanismo definitivo de correlativos, nombre de la categoría 0 y equivalencias de ave (`P M`, `P H`, `R`, `D`).
