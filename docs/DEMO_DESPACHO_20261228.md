# Guía rápida: demostración de despacho (lunes 28/12)

https://avelizafase2.vercel.app · pantalla completa (F11) · balanzas **simuladas** (las físicas no están activas).

> Esta guía describe la versión publicada el 24/12 a las 11:50. Si ya se publicó el candidato de estabilización (`3151cdc`): se cambia de fecha con **«Cambiar jornada»** sin recargar, lo no guardado se ofrece en **«Recuperar pendiente»** y, con su SQL instalado, el pesador autoriza la salida.

## Antes (5 minutos, idealmente el mismo día temprano)

1. Ingresar y elegir la jornada. Con datos ya cargados: **03/12** (tiene asignaciones y rutas T1). Para cambiar de jornada hay que recargar e ingresar de nuevo.
2. Esperar la carga de pedidos (el 24/12: unos 2–3 minutos para 200 pedidos y 5 para 300) y luego «Consultar y recuperar». No recargar mientras tanto: se cierra la sesión.
3. La columna **Destino** solo muestra camiones **confirmados**. En «Asignación de pedidos», vincular un vehículo del maestro al camión y «Confirmar camión».
   - La confirmación **fija la planificación** de ese camión: decidirlo antes.
   - El maestro solo tiene un vehículo de QA de 100 jabas; para camiones más cargados, registrar los reales en «Maestros T2».

## Recorrido

1. **Pesadas.** Pantalla completa sin menús; «Salir de Pesadas» para volver.
2. **Destino:** elegir el camión. Se ven sus pedidos, lo pendiente y «Carga Nº» (primero lo que se entrega al final).
3. **Origen:** tocar una línea de abastecimiento T1 y «Usar como origen de …». Se precargan los datos que el registro trae; lo que no trae se elige a mano. «Selección libre» desbloquea todo.
4. Elegir ave/densidad y jaba si faltan, capturar una balanza y «Agregar a lista».
5. Tocar otro cliente del camión: pasa a su lista sin mover las pesadas anteriores. «CLIENTES» cambia el cliente de una lista.
6. **Pedido adicional:** botón junto a los clientes. Necesita un camión confirmado **sin carga cerrada**; si no, avisa que no hay camiones abiertos.
7. **Chofer:** elegirlo junto al camión; queda confirmado al cerrar la carga.
8. «Guardar evaluación» (arriba). Guardar seguido.

## Si algo falla

| Se ve | Hacer |
| --- | --- |
| No aparecen camiones en Destino | Falta confirmarlos (paso «Antes», 3) |
| «Sin autorización para esta evaluación» | Recargar, ingresar, «Consultar y recuperar» (lo no guardado se perdió) |
| Primera apertura con errores en tickets o ajustes | Recargar |
| No cargan pedidos, clientes o zonas en ninguna jornada | Avisar a Alexis/TI: revisar el secreto de Microsoft Entra |
| Pantalla nueva con problemas | Alexis puede volver a la versión anterior (ver instalación y recuperación) |

## Lo que no se muestra todavía

Balanzas físicas, inventario real, facturación y condiciones de pago; salida de camiones en jornadas nuevas (la autoriza el pesador, confirmado el 24/12; requiere instalar `20261224180000`).
