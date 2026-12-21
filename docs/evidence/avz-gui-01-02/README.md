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
