# Guía de la demostración de despacho (lunes 28/12)

https://avelizafase2.vercel.app · pantalla completa (F11) · balanzas **simuladas** · versión publicada `f3cdef6`.
**Candidato `f97a817` sin publicar:** permite además preparar listas de un camión sin confirmar (fila marcada con *).
Todo es evaluación: no modifica SharePoint ni T1, no mueve inventario y la disponibilidad es sintética.

## Lo nuevo (pedido por Roberto el 24/12)

| Qué mostrar | Cómo |
| --- | --- |
| Camiones T2 a la vista | En Destino, abajo: un botón por camión planificado. Los confirmados muestran jabas pesadas sobre programadas; los demás, «SIN CONFIRMAR» |
| Camión sin confirmar | Tocarlo muestra sus clientes, el motivo y «Ir a confirmar». No admite pesadas |
| Preparar su lista * | Tocar un cliente lo pone en una lista «SIN CONFIRMAR». Se conserva solo en ese navegador y no se puede pesar hasta confirmar |
| Detalle antes de la lista | Tocar un camión muestra arriba sus clientes. **No mueve las listas**: tocar un cliente activa la suya |
| Precarga desde compras T1 | Tocar la línea la asigna como origen del cliente activo y carga producto, ave y densidad. La jaba y la tara solo salen si se registró la recepción en «Tráileres programados» |
| Quitar la alerta de exceso | «Cancelar exceso» (rojo). También se puede plegar con «Plegar» |

**Cuidado en el 03/12:**

- Hay **un solo vehículo** registrado y cada camión necesita uno distinto: se puede confirmar solo uno de los tres.
- El 24/12 a las 15:30, Ficticio 1 tenía 7 líneas (77 jabas) y **solo una de 5**; la disponibilidad sintética estaba preparada para 5, 5 y 8. Comprobar antes qué se puede acreditar.
- Una pulsación en la tabla de compras T1 ya asigna el origen. Ver el paso 3 del recorrido A.

## Quién y qué puede hacer

| Recorrido | Jornada | Quién | Llega hasta |
| --- | --- | --- | --- |
| A. Completo | **03/12** | **Solo Roberto** (cuenta de administrador; para el chofer, su cuenta de chofer) | Pesada, acreditación, ticket, cierre, salida y reparto |
| B. Preoperativo | **28/12** (o el día en curso) | Alexis o Roberto | Consulta, planificación, confirmación de camión y pesada simulada |

Alexis **no** puede abrir el 03/12: es una jornada pasada y no está asignado a ella. Sin Roberto solo se muestra el recorrido B.

## Datos disponibles (comprobados en la base el 24/12, sin escribir)

| Dato | Valor |
| --- | --- |
| Vehículo | `QA-T2-E3`, 100 jabas, de prueba, habilitado en Bambúes. Es el único |
| Chofer | El único del maestro, de prueba, enlazado a la cuenta de chofer de Roberto |
| Módulo de ticket | `M2` (Bambúes) |
| Planificación del 03/12 | 31 asignaciones: **Ficticio 1** 9 (87 jabas), **Ficticio 2** 9 (90 jabas), **Ficticio 3** 13 (114 jabas, **supera el vehículo**) |
| Disponibilidad acreditable | Recepción sintética `QA-DEMO-E4` (200 jabas, 0 reservadas), vigente hasta el 24/03/2027, **solo para tres líneas de Ficticio 1: 5, 5 y 8 jabas (18 en total)** |
| Permiso de salida del 03/12 | Roberto, hasta el 24/03/2027 |

La autorización de Roberto sobre el 03/12 figura hasta el 25/12 16:00: se renueva sola cuando vuelve a abrir la jornada (mecanismo comprobado en línea con otra cuenta, no con la suya).

## Recorrido A (completo, Roberto, 03/12)

No alterar las 31 asignaciones. La confirmación, el cierre y la salida **no se pueden deshacer**.

1. Ingresar, elegir **03/12** y esperar la carga de pedidos (referencia: 208 pedidos en 110 s). Pulsar «Consultar y recuperar».
2. «Asignación de pedidos» → en **Ficticio 1**, «Vincular vehículo» → `QA-T2-E3` → «Confirmar camión».
3. «Pesadas» → tocar el camión de Ficticio 1 y después el cliente. Pesar las líneas de 5, 5 y 8 jabas. **No tocar las líneas de la tabla de compras T1**: una pulsación las asigna como origen, y la disponibilidad sintética es para pesadas **sin** origen. «Agregar a lista» y «Guardar evaluación».
   - Si se tocó una línea T1 y ese cliente **todavía no tiene pesadas**: «Orígenes, historial, cierre de carga y detalle» → «Líneas de ruta T1 para vincular orígenes» → «Quitar».
   - Si ya tiene pesadas, el origen **no se puede quitar**.
4. Abrir «Orígenes, historial, cierre de carga y detalle» → en cada pesada, «Consultar recepciones» → `QA-DEMO-E4` → «Acreditar pesada». Si no ofrece recepción, no es una de las tres líneas: anular esa pesada y pesar la correcta.
5. Cerrar las listas (solo con pesadas acreditadas), «Guardar evaluación» y emitir el ticket con `M2`.
6. Elegir el chofer y cerrar la carga, indicando el **motivo de cada una de las 6 líneas** de Ficticio 1 que no se cargan.
7. Autorizar la salida.
8. En el teléfono: ingresar con la cuenta de chofer, elegir **03/12**, registrar entregas y «Finalizar ruta».

Este recorrido **no se ha ejecutado nunca sobre el 03/12**. Las mismas operaciones se probaron en local y, el 23/12, en línea en otra jornada. La confirmación vuelve a validar los pedidos contra SharePoint: si alguno cambió, el servidor la rechaza y no guarda nada.

## Recorrido B (preoperativo, 28/12)

1. Ingresar y elegir la fecha: se abre sola con función T2 (hoy a hoy+7). Los pedidos dependen de lo que SharePoint tenga para ese día.
2. Asignar pedidos a un camión, vincular `QA-T2-E3` (máximo 100 jabas) y confirmar.
3. «Pesadas»: tocar el camión y el cliente. Si hay compras T1 para ese día, tocar una línea para mostrar la precarga (hacerlo aquí, no en el 03/12). Capturar con la balanza simulada, «Agregar a lista» y «Guardar evaluación».

**Hasta aquí.** Sin disponibilidad acreditada no hay acreditación, ticket ni salida. No crear disponibilidad sintética para forzarlo.

## Con datos físicos reales (Alexis)

Registrar un vehículo o una recepción **no basta** para operar en real.

| Falta | Situación |
| --- | --- |
| Vehículos con su capacidad real, choferes y relación chofer–vehículo | «Maestros T2» |
| Cuenta de cada chofer y su enlace con el maestro | Administrativo |
| Función T2 y sede de cada persona | Administrativo (SQL, ver [permisos](PERMISOS_VIGENCIAS_20261224.md)) |
| Módulo de ticket de la sede | Hay dos habilitados |
| **Acreditar pesadas contra recepciones reales** | **No existe todavía**: el servidor solo acepta disponibilidad sintética. Requiere desarrollo y definir las reglas de inventario |
| Balanzas físicas | Sin activar: ver [balanzas](BALANZAS_TRASPASO_20261224.md) |

## Si algo falla

| Se ve | Hacer |
| --- | --- |
| No aparecen camiones en Destino | La jornada no tiene pedidos asignados a camiones, o falta «Consultar y recuperar» |
| El camión dice «SIN CONFIRMAR» | «Ir a confirmar»: vincular un vehículo (uno distinto por camión) y «Confirmar camión». No se deshace |
| Aparece «Exceso de N jaba(s)» | «Cancelar exceso» y volver a indicar la cantidad |
| «No se cambió el origen» | La línea no es de una ruta con destino Bambúes, o no quedan jabas; seguir sin origen |
| «El servidor rechazó la operación y no guardó nada» | Revisar el último cambio y guardar otra vez |
| «Resultado incierto» (se cortó la red) | «Consultar recibo pendiente»; no repetir la pesada |
| «Hay trabajo sin guardar de esta jornada» | «Consultar y recuperar» y «Recuperar pendiente» |
| Hay que cambiar de fecha | «Cambiar jornada» |
| Se recargó la pestaña | Ingresar otra vez. Cerrar la pestaña pierde lo no guardado |
| No cargan pedidos, clientes o zonas en ninguna jornada | Avisar a Alexis/TI: revisar el secreto de Microsoft Entra |
| Pantalla nueva con problemas | Alexis puede volver a la versión anterior ([instalación y recuperación](INSTALACION_RECUPERACION_20261224.md)) |
