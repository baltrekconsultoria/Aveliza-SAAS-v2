# Evidencia AVZ-GUI-03A — ticket por cliente adaptado al formato real (21/12/2026)

Datos ficticios, generados en local con `scripts/qa/f2TicketEvidence.mjs` (render del componente `TicketSheet`, captura con Edge sin interfaz). Documento interno de evaluación: sin validez fiscal y sin autorización de salida. La imagen del formato real de Roberto contiene nombres reales y **no está en el repositorio**; la comparación lado a lado con ella queda en la carpeta privada local (`AVELIZA_PRIVATE/gui/03a`).

| Imagen | Qué muestra |
| --- | --- |
| `gui-03a-comparativo-antes-ahora.png` | El ticket de `cbc0c81` frente al adaptado, con los mismos datos ficticios. |
| `gui-03a-ticket-adaptado.png` | El ticket adaptado solo (76 mm). |

## Qué cambió
- Mismo componente `TicketSheet`; se añaden cuadrícula y bordes de tabla y tipografía de bloque.
- Encabezado: AVELIZA, aviso de documento de evaluación, código provisional, cliente, zona (solo si el origen la informa), tabla FECHA (emisión) y JORNADA con pedido, línea de camión y chofer.
- Bloques con su cantidad de envases («ENVASES n») y columnas Ave, Tipo, Cant., P. Salida y Cont. Peso (en blanco para completar).
- Filas HORA DE LLEGADA, HORA DE PESADO, HORA DE SALIDA, CONTROL DE BALANZA y MORTALIDAD REVISADO, y FIRMA.
- Resumen Envases (AVE, CANT. E., UND, con el total) y TIPO J./CANT.
- Impresión de 76 mm y corrección de impresión individual intactas.
- Tara y neto **no se imprimen** en el ticket; siguen en las pesadas, las listas internas y la hoja por camión.

## Qué no se inventó (pendiente de confirmar con Roberto)
- Operador que emite, tipo de documento «VENTA», código `F2Q-` y numeración (se mantiene `TKT-fecha-NN`, provisional).
- La fila `M1` con el número de seis dígitos.
- Agrupaciones «VIVO», «VIVO 1/2/3»: los bloques siguen siendo categoría, producto y origen.
- Equivalencias de ave (`P M`, `P H`, `R`, `D`): se imprime el código que ya registra la pesada (por ejemplo `M7`).
- Autorización de salida, entrega y devolución por chofer: fuera de este incremento.
