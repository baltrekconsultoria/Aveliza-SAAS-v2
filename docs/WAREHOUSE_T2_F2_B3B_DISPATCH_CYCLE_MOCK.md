# Aveliza F2 · Ciclo MOCK de salida y devolución

Este corte aplica las reglas de la sección de salida y devolución de la especificación B3-B. La tabla original reserva su cuarto corte para integración visual. El alcance de esta intervención es el ciclo puro. [Especificación B3-B](WAREHOUSE_T2_F2_B3B_SPEC.md#flota-salida-y-devolución)

## Máquina de estados propuesta

| Estado o transición | Validación y efecto |
| --- | --- |
| Preparar | Registra una carga fijada por flota T2 y referencia recibos B2 activos de su misma proyección. Conserva el snapshot de la asignación y comprueba recursos en ventanas superpuestas. |
| Cerrar | Requiere una carga en preparación con reservas vigentes. El cierre conserva saldos y todavía permite deshacer. |
| Revertir o cancelar | Desde preparación o cierre, aplica la reversión B2 al lote completo. Una reversión vuelve a dejar la carga en preparación y conserva el cierre previo en el historial. Cancelar revierte todas sus reservas activas y termina la carga. |
| Autorizar salida | Desde cierre, compara el manifiesto revisado con los recibos vigentes en unidades nativas y exige un permiso provisto por el llamador. Fija versión, manifiesto, referencia, responsable y fecha. Los recibos siguen reservados y B2 impide deshacerlos. |
| Registrar salida física | Desde salida autorizada, valida posiciones elegibles y sus versiones para todo el manifiesto. La baja física y el consumo de reservas se aplican juntos. La demanda pendiente conserva el valor resultante de la asignación original. |
| Registrar devolución | Desde salida física registrada, agrega un registro parcial o completo vinculado a la salida y sus líneas. El límite descuenta devoluciones previas, incluidas las registradas y aún pendientes de recepción. |
| Recibir devolución | Requiere evidencia, referencia única de recepción, condición observada, posiciones compatibles y versiones vigentes. Aumenta la existencia física una sola vez. La ubicación determina su disponibilidad conforme a la política vigente del inventario MOCK. La salida y el saldo comercial permanecen en su estado histórico. |

Las devoluciones tienen estados propios `registered` y `received`. Una carga con devolución conserva su estado `departed`. Se acepta una operación posterior solo con la versión vigente. Repetir una operación aplicada con la misma clave y contenido devuelve el resultado histórico sin mutar el estado actual. Reutilizar esa clave con otro contenido se rechaza. Un comando rechazado deja el estado intacto y permite corregir la propuesta.

## Evidencia de conservación

En las pruebas, una carga de 10 UND reduce la existencia de 20 a 10 y las reservas activas de 10 a 0 al registrar la salida. El disponible permanece en 10. Registrar la devolución completa mantiene el físico en 10. Tras recibirla, el físico y el disponible vuelven a 20 y el pendiente de los pedidos sigue en 4 y 6 UND. Una recepción de 4 UND en temporal excluido aumenta el total físico de 10 a 14 y conserva el disponible en 10.

B2 es la única fuente de reservas y demanda pendiente. El inventario registra movimientos físicos. El ciclo coordina ambos en memoria y conserva el snapshot de flota. La recepción MOCK aplica el lote de una devolución registrada; varias recepciones parciales se representan con devoluciones separadas.

## Preparación para revisión visual

El núcleo puede utilizarse en un recorrido controlado MOCK que presente cierre, manifiesto, permiso simulado, salida física, devolución pendiente y recepción. La integración visual tendrá que leer el estado del ciclo y las vistas de B2 e inventario, sin mantener saldos paralelos en el editor. Sigue pendiente validar el recorrido de extremo a extremo en navegador.

Se deben acreditar el permiso operativo de autorización, la evidencia válida de salida y recepción, la corrección entre autorización y partida, la elegibilidad del destino de devolución y una eventual acción comercial tras la devolución. La regla de corte del deshacer en la autorización ya está confirmada. La transacción y la concurrencia productivas requieren un diseño posterior.

[Ciclo MOCK](../src/features/warehouseT2/warehouseT2MockDispatchLifecycle.ts) · [Pruebas](../src/features/warehouseT2/warehouseT2MockDispatchLifecycle.qa.ts)
