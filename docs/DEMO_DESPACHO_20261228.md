# Guía de la demostración de despacho (lunes 28/12)

https://avelizafase2.vercel.app · pantalla completa (F11) · balanzas **simuladas** · versión `f144a03`.
Todo es evaluación: no modifica SharePoint ni T1, no mueve inventario y la disponibilidad es sintética.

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
3. «Pesadas» → destino Ficticio 1. Pesar las líneas de 5, 5 y 8 jabas. **No usar «Usar como origen»** (abastecimiento T1): la disponibilidad sintética es para pesadas sin origen. «Agregar a lista» y «Guardar evaluación».
4. Abrir «Orígenes, historial, cierre de carga y detalle» → en cada pesada, «Consultar recepciones» → `QA-DEMO-E4` → «Acreditar pesada». Si no ofrece recepción, no es una de las tres líneas: anular esa pesada y pesar la correcta.
5. Cerrar las listas (solo con pesadas acreditadas), «Guardar evaluación» y emitir el ticket con `M2`.
6. Elegir el chofer y cerrar la carga, indicando el **motivo de cada una de las 6 líneas** de Ficticio 1 que no se cargan.
7. Autorizar la salida.
8. En el teléfono: ingresar con la cuenta de chofer, elegir **03/12**, registrar entregas y «Finalizar ruta».

Este recorrido **no se ha ejecutado nunca sobre el 03/12**. Las mismas operaciones se probaron en local y, el 23/12, en línea en otra jornada. La confirmación vuelve a validar los pedidos contra SharePoint: si alguno cambió, el servidor la rechaza y no guarda nada.

## Recorrido B (preoperativo, 28/12)

1. Ingresar y elegir la fecha: se abre sola con función T2 (hoy a hoy+7). Los pedidos dependen de lo que SharePoint tenga para ese día.
2. Asignar pedidos a un camión, vincular `QA-T2-E3` (máximo 100 jabas) y confirmar.
3. «Pesadas»: capturar con la balanza simulada, «Agregar a lista» y «Guardar evaluación».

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
| No aparecen camiones en Destino | Falta vincular y confirmar el camión |
| «El servidor rechazó la operación y no guardó nada» | Revisar el último cambio y guardar otra vez |
| «Resultado incierto» (se cortó la red) | «Consultar recibo pendiente»; no repetir la pesada |
| «Hay trabajo sin guardar de esta jornada» | «Consultar y recuperar» y «Recuperar pendiente» |
| Hay que cambiar de fecha | «Cambiar jornada» |
| Se recargó la pestaña | Ingresar otra vez. Cerrar la pestaña pierde lo no guardado |
| No cargan pedidos, clientes o zonas en ninguna jornada | Avisar a Alexis/TI: revisar el secreto de Microsoft Entra |
| Pantalla nueva con problemas | Alexis puede volver a la versión anterior ([instalación y recuperación](INSTALACION_RECUPERACION_20261224.md)) |
