# AVZ-DES-01 — Preparación de la autorización de salida (21/12/2026)

Propuesta visual para revisión funcional. Datos ficticios, generados con `scripts/qa/f2DepartureEvidence.mjs`. La acción real «Autorizar salida» está **deshabilitada**; solo existe una simulación en pantalla que no guarda nada.

![Estado de despacho por camión](des-01-estado-despacho-simulacion.png)

## Tres actos distintos
| Acto | Quién / qué lo cierra | Estado hoy |
| --- | --- | --- |
| Cierre de lista por cliente | Emite el ticket del cliente (`DispatchLists`, `TKT-fecha-NN`) | Existe |
| Cierre de carga por camión | Bloquea las pesadas del camión y emite la hoja de carga provisional (`LoadClosurePanel`, `CARGA-fecha-NN`) | Existe |
| Autorización de salida | El pesador, sobre una carga cerrada | **Propuesta; sin regla ni registro** |

## Qué se reutiliza
- `LoadClosure` (código, camión, pesadas, hora) y las listas por cliente (`DispatchList`): de ahí salen clientes, tickets emitidos, pesadas sin ticket y estado de cierre. Las jabas pendientes vienen del mismo avance de pesaje que ya usa `LoadClosurePanel`.
- Modelo puro nuevo `departureModel.ts` (`truckDeparture`): no guarda nada; todo se recalcula.
- Vista nueva `DepartureStatus.tsx`, montada junto a «Cierre de carga y devoluciones» en Pesadas. La hoja por camión pasa a decir «Pesador (autorización de salida pendiente)» en la firma, según lo confirmado por Roberto.
- Etapas por camión: Sin pesadas → Pesando → Pesadas sin ticket → Lista para cerrar la carga → Carga cerrada. «En condiciones de pedir autorización» = carga cerrada, sin jabas pendientes y sin pesadas sin ticket.

## Actualización AVZ-GUI-03B
La vista ahora identifica camión y chofer (ruta T1 o flota; «pendiente» si falta), lista los pedidos y asignaciones de la carga y compara jabas **asignadas** con **cargadas** por asignación (Conciliado, Faltan n, Excede en n, Cargado sin asignación). Los «pendientes de conciliación» se informan pero **no bloquean**: las condiciones de bloqueo (carga cerrada, pesadas con ticket) son propuestas por confirmar. Las jabas por pesar ya no figuran como bloqueo automático.

## Roles y permisos (sin crear roles)
- El control de acceso T2 candidato (`supabase/candidates/20261216260000_t2_operational_access.sql`) ya define las funciones `T2_PESADOR`, `T2_SUPERVISOR`, `T2_SUPERIOR`, y admite `CHOFER` y `AUXILIAR`. Propuesta: la autorización la da `T2_PESADOR`; las entregas y devoluciones, `CHOFER`.
- Falta decidir qué operación concreta se le concede a cada función y dónde se registra. Esta etapa **no** toca SQL, permisos ni contratos de Codex.

## Preguntas para Roberto antes de habilitar
1. Condiciones mínimas: ¿carga cerrada, todos los tickets emitidos y cero jabas pendientes? ¿Se permite salir con jabas pendientes o un ticket abierto, y con qué motivo?
2. ¿La autorización es por camión completo o por ticket de cliente? (se propone por camión).
3. ¿Quién cierra la carga y quién autoriza: el mismo pesador u otra persona? ¿Sigue haciendo falta la confirmación del Supervisor Logístico sobre la hoja de carga?
4. ¿Se puede revocar una autorización, reabrir una carga o agregar una pesada después? ¿Quién y con qué motivo queda registrado?
5. ¿Qué se imprime o entrega al autorizar (ticket, hoja por camión, ambos) y quién lo recibe?
6. ¿Qué debe bloquear: mortalidad sin revisar, hora de llegada vacía, placa o chofer sin informar?
7. ¿Puede autorizar cualquier pesador o solo el asignado a esa carga? ¿Y fuera de su jornada?
8. Tras autorizar, ¿el chofer de reparto T2 inicia sus entregas y devoluciones? ¿Qué estado muestra el camión mientras tanto?

## Límites de este incremento
Sin SQL, sin permisos nuevos, sin estados definitivos de entrega, sin escrituras de inventario, sin tocar asignación, confirmación, maestros ni captura (Codex), sin publicar.
