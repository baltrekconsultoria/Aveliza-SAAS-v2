# Evidencia AVZ-GUI-01 y AVZ-GUI-02 para la reunión (21/12/2026)

Datos ficticios, generados en local. Son documentos internos de evaluación: sin validez fiscal y sin autorización de salida. Commit de referencia: rama `claude/avz-gui-01-02-20261221`.

| Imagen | Qué muestra |
| --- | --- |
| `gui-01-ticket-por-cliente.jpg` | Ticket de despacho de un cliente (76 mm), con aviso de documento interno, columna Pedido, pesadas, resúmenes y «Datos pendientes de registrar». |
| `gui-02-hoja-por-camion.png` | Hoja de despacho por camión (ancho completo): clientes en orden de entrega, subtotales, resúmenes, total del camión, devolución, datos pendientes y firmas. |

## Qué se puede ver y qué no
- **Disponible hoy desde las pesadas:** cliente, pedido, producto, envase, jabas, bruto, tara, neto, balanza, hora, origen, camión y, cuando el origen está vinculado, placa y chofer de la ruta T1.
- **Sin registro todavía (se imprime en blanco o como pendiente):** aves por captura (solo si se digitan), categoría de precio sin origen vinculado, llegada, salida, mortalidad, firma, quién autoriza la salida.
- **Fuera de alcance, a propósito:** precios e importes, numeración definitiva, validez fiscal, autorización de salida, entrega.

## Varios tickets por cliente sin duplicar pesadas
El modelo actual ya lo impide: cada ticket guarda solo los identificadores de sus pesadas y el lector rechaza una pesada que aparezca en dos tickets. Los totales se calculan siempre desde las pesadas, nunca se guardan. Lo que hoy no existe es **elegir** qué pesadas van a cada ticket: «Cerrar lista» cierra todas las pesadas abiertas del cliente en un único ticket.

## Para decidir con Roberto
1. Formato real del ticket: campos, orden, encabezado y tamaño de papel (la comparación con `TicketSheet` queda pendiente de ver el formato).
2. Qué separa un ticket de otro del mismo cliente: camión, producto, pedido, hora, o selección manual del pesador. ¿Se puede reabrir o complementar un ticket emitido?
3. Numeración definitiva (hoy `TKT-fecha-correlativo`, provisional) y quién la asigna.
4. Autorización de salida por el pesador: la app solo conoce el rol Supervisor Logístico; falta definir el rol o permiso de Pesador y qué bloquea.
5. Entregas y devoluciones del chofer de reparto T2: qué registra, desde qué pantalla y cómo se concilia con las devoluciones que hoy registra el puesto de pesaje.
6. Aves por pesada, categoría de precio y mortalidad: ¿de dónde salen y quién las digita?
7. Las guías de remisión de ejemplo son de recepción: confirmar que la salida solo tiene ticket y no guía.
8. Origen de placa y chofer cuando los maestros T2 estén disponibles.

## Comparación de `TicketSheet` con el formato real de Roberto (recibido el 21/12)
La imagen contiene nombres de cliente y operador reales: **no se guarda en el repositorio**; está en la carpeta privada local (`AVELIZA_PRIVATE/gui`). Aquí solo se describe el formato.

**Formato real:** ancho de ticket (≈76 mm), tipografía de bloque con tablas de celdas bordeadas. Encabezado: AVELIZA, nombre del operador, tipo de documento «VENTA», código `F2Q-` + correlativo, cliente, punto o zona del cliente, fecha y hora completas, un código `M1` y un número de seis dígitos. Cuerpo: bloques «VIVO», «VIVO 1», «VIVO 2», «VIVO 3», cada uno con «ENVASES n» y filas `Ave | Tipo | Cant. | P. Salida | Cont. Peso`, donde Ave es `P M`, `P H`, `R` o `D`, Tipo es el envase (`JA`, `JC`, `M`) y «Cont. Peso» queda en blanco. Pie: Hora de llegada, de pesado, de salida, Control de balanza, Mortalidad revisado, Firma, «Resumen Envases» (Ave, cantidad de envases y unidades), total de envases y resumen por tipo de jaba. No imprime tara, neto, camión ni chofer.

| Campo del formato real | En `TicketSheet` hoy | Estado |
| --- | --- | --- |
| Título AVELIZA, cliente, código | Sí; el código es `TKT-fecha-NN` | Código distinto |
| Fecha y hora de emisión | Jornada y hora de emisión | Disponible |
| Ave, envase, cantidad de envases, peso de salida (bruto) por fila | Sí (ave `M7`, `H9`…) | Disponible; falta traducir a `P M`/`P H`/`R`/`D` |
| «ENVASES n» por bloque | No (hay totales generales) | Calculable |
| Hora de llegada, pesado y salida | Sí, como línea | Presentación distinta; llegada y salida en blanco |
| Control de balanza, mortalidad, firma | Sí | Disponible, en blanco para completar |
| Resumen por ave con envases y unidades | Sí (envases, unidades, neto) | Quitar neto si no se imprime |
| Total y resumen por tipo de jaba | Sí (con tara) | Quitar tara si no se imprime |
| Operador (quien emite) | No | **Falta**: quién es el operador en la app |
| Tipo de documento «VENTA» | No | **Falta** definir etiqueta |
| Punto o zona del cliente | No impreso; la zona de entrega existe en la app | Disponible, sin imprimir |
| `M1` y el número de seis dígitos | No | **Falta definir** qué son (¿módulo/mesa y pedido o cliente?) |
| Nombres de bloque «VIVO», «VIVO 1/2/3» | No; agrupamos por categoría, producto y origen | **Falta definir** qué agrupa cada bloque |
| Columna «Cont. Peso» | No | Calculable en blanco |
| Tara, neto, camión, chofer, categoría de precio, origen, pedido, avisos | Sí | **Sobran** en el formato real; el aviso de documento interno se mantiene para evaluación |
| Presentación | Monoespaciada, sin cuadrícula | Distinta: tablas bordeadas, fuente de bloque, encabezados en celdas |

**Consistencia del ejemplo:** los bloques suman 75 envases (20+20+10+25), igual que el resumen por ave (45+24+5+1) y por tipo de jaba (41+10+24). Las unidades salen de la densidad por envase: 24 envases `P H` dan 216 (9 por envase), `R` 50 (10) y `D` 6 (6).

**Preguntas que abre el formato:** qué agrupa «VIVO», «VIVO 1», «VIVO 2» y «VIVO 3» (¿lista o carga del pesador, categoría de precio, origen?); qué significan `R` y `D`; qué son `M1` y el número de seis dígitos; si `F2Q` es serie fija o depende del puesto; si el cliente no debe ver tara ni neto; y si el nombre impreso es el del pesador.
