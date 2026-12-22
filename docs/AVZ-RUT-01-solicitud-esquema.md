# AVZ-RUT-01 · solicitud a Codex: rechazo y devolución en la sincronización

Propuesta de Claude para coordinar; **no modifica el protocolo 1** (`docs/AVZ-RUT-01-contrato-sincronizacion.md`, `receiver.ts`). Codex define nombres y forma finales.

## Definiciones funcionales que hay que reflejar

1. Una entrega parcial contiene cantidades aceptadas y rechazadas por producto.
2. Todo rechazo genera una devolución vinculada, con motivo y fotografía.
3. La recolocación durante la ruta no requiere autorización previa de sede.
4. El registro original de devolución se conserva.
5. El saldo del camión no se descuenta dos veces.
6. Las fotografías quedan pendientes hasta confirmar su recepción.

## Por qué el protocolo 1 no basta

- Una devolución del protocolo 1 no puede superar lo entregado y **suma** al camión. Lo rechazado nunca se entregó: su devolución no debe sumar ni restar.
- El receptor no distingue una devolución por rechazo de una posterior a la entrega.
- La fotografía y los kg/aves/jabas rechazados pertenecen a la devolución, no a la entrega.

## Cambio propuesto (protocolo 2)

| Elemento | Propuesta |
|---|---|
| Devolución por rechazo | `kind:'RETURN'`, `returnOrigin:'RECHAZO'`, `sourceOperationId` de la entrega, cantidad y kg/aves/jabas rechazados, motivo y fotografías |
| Entrega parcial o rechazada | Cantidad aceptada (0 en rechazo total); sin fotografías propias |
| Atomicidad | La entrega y su devolución se aceptan o rechazan juntas (un solo sobre o un grupo); decide Codex |
| Saldo | `cargado − aceptado + devoluciones posteriores − recolocado`; las devoluciones por rechazo no intervienen |
| Recolocación | Sin autorización de sede; se valida contra el saldo. No edita la devolución original |
| Acuse | `receiptId` solo si se guardaron todas las fotografías; idealmente, además, acuse por `photos[].id` |

## Cómo se comporta hoy la aplicación

Las entregas parciales o rechazadas, sus devoluciones y las devoluciones posteriores sobre ellas quedan **retenidas en el dispositivo** («Pendiente · espera contrato»), con sus fotografías. No se envían. Las entregas completas, las demás devoluciones y las recolocaciones siguen por el protocolo 1. Una respuesta sin `receiptId` ya no libera las fotografías.

Mientras estén retenidas, el servidor desconoce esas cantidades aceptadas: su saldo sería mayor que el del camión. No hay política de retención ni aviso de espacio.

## Por confirmar con Roberto

1. ¿Aceptado más rechazado debe ser igual a lo programado? Hoy puede ser menor, nunca mayor.
2. ¿Basta un motivo por producto para toda la entrega parcial?
3. ¿La recolocación de producto rechazado debe quedar enlazada a su devolución de origen?
