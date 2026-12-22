# AVZ-RUT-02 · contrato de reparto sobre el despacho T2

Propuesta de Claude, 22/12/2026. Reemplaza la solicitud AVZ-RUT-01 y conserva sus definiciones. **No hay SQL, backend ni cambios de cliente**: el protocolo 1 sigue vigente hasta que se acuerde. Referencia de despacho: `94830ae` (AVZ-INT-04B, no instalado).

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

## A. De dónde sale la ruta (sin un segundo registro de carga)

| Reparto | Dato ya guardado por DES |
|---|---|
| Ruta | Cierre de carga (`loadClosures[].code`) de una jornada y un camión, con autorización de salida (`exitAuthorizations[]`) |
| Chofer | `closure.association.driverId` |
| Parada | Ticket emitido (`issuedTickets[].ticketId`); el cliente es el de su lista (`lists[].customer`) |
| Línea | `(orderId, lineId)` de las pesadas del ticket |
| Cargado | Suma de jabas de esas pesadas vigentes; aves y peso solo si la pesada los registró (`unitsSource` distinto de `unknown`) |

El servidor lo deriva al leer; no se copia la carga a tablas de reparto. No hay orden de paradas definido.

## B. Lo único nuevo en el servidor

1. **Cuenta del chofer**: `profile_id` ↔ `f2_drivers.id` (única, con alta y revocación). Es la única identidad que falta; no crea otro maestro de choferes.
2. **Operaciones recibidas**, inmutables: actor, `operationId`, huella del cuerpo, sobre, jornada, dueño, cierre, ticket, acuse y hora de recepción.
3. **Fotografías**: `id`, operación, tamaño, formato, huella y ubicación en almacenamiento privado.

El saldo del camión se **calcula**: `cargado − aceptado + devoluciones posteriores − recolocado`, nunca negativo. Una devolución por rechazo no interviene. No hay tabla de saldos.

## C. Sobre, protocolo 2

Una entrega viaja en un solo sobre, así lo aceptado y lo rechazado se guardan o se rechazan juntos.

```json
{ "protocol": 2, "operationId": "uuid", "seq": 3, "deviceTime": "ISO-8601",
  "kind": "DELIVERY", "closureCode": "EVAL-…", "ticketId": "uuid", "orderId": "…", "lineId": "…",
  "accepted": { "quantity": 20, "unit": "…", "crates": 6, "birds": null, "kg": null },
  "rejection": { "operationId": "uuid", "quantity": { "quantity": 4, "unit": "…", "crates": 2, "birds": null, "kg": null },
                 "reason": "…", "photos": [ { "id": "…", "mime": "image/jpeg", "size": 1, "takenAt": "…" } ] } }
```

- `rejection` crea en la misma transacción la devolución vinculada (`returnOrigin: "RECHAZO"`).
- `RETURN` posterior: `returnOrigin: "POSTERIOR"` y `sourceOperationId`; no supera lo aceptado.
- `RELOCATION`: como en el protocolo 1, sin autorización de sede; `sourceReturnOperationId` opcional. No edita la devolución de origen.
- El protocolo 1 se sigue admitiendo para entregas completas.

## D. Operaciones del servidor

| Función | Uso |
|---|---|
| `f2_rut_route(p_day)` | Rutas autorizadas del chofer autenticado, con paradas, líneas y saldo |
| Subida de fotografía por `photos[].id` | Antes del sobre; repetible |
| `f2_rut_submit(p_envelope)` | `accepted` \| `duplicate` \| `rejected`, con `receiptId` y `code` |

Reglas de ejecución:

- Idempotencia por `(actor, operationId)` con huella del cuerpo; mismo id y otro contenido se rechaza.
- Serializar por cierre (un bloqueo por `closureCode`) antes de calcular saldo.
- Nunca responder con SQLSTATE `40001`: PostgREST 14.5 lo reintenta sin fin. Usar `PT409`.
- El chofer no accede a tablas; solo a estas funciones, y solo a sus rutas.
- `accepted` únicamente si están todas las fotografías declaradas.

Códigos: `RUT_ROUTE_DENIED`, `RUT_STOP_UNKNOWN`, `RUT_LINE_UNKNOWN`, `RUT_QUANTITY_EXCEEDED`, `RUT_REASON_REQUIRED`, `RUT_PHOTO_MISSING`, `RUT_STOP_ALREADY_DELIVERED`, `RUT_SOURCE_REQUIRED`, `RUT_OPERATION_CONFLICT`.

Ruta sin autorización de salida: se propone respuesta temporal (la operación queda pendiente), no rechazo definitivo.

## E. Reparto del trabajo

1. Codex: cuenta del chofer, operaciones, fotografías y las tres funciones, como candidatos posteriores a `20261222240000`.
2. Claude: cliente en protocolo 2 y liberación de las operaciones hoy retenidas, contra un adaptador local de este contrato.
3. Conjunto: recorrido en el entorno local con Auth y PostgREST (`scripts/qa/desEvalStack.qa.mjs`).

## Por confirmar con Roberto

1. ¿Aceptado más rechazado debe ser igual a lo programado? Hoy puede ser menor, nunca mayor.
2. ¿Basta un motivo por producto para toda la entrega parcial?
3. ¿La recolocación de producto rechazado debe quedar enlazada a su devolución de origen?
4. ¿Quién da de alta la cuenta de cada chofer?
5. ¿Una ruta es un cierre (jornada y camión)? Con dos viajes del mismo camión el mismo día, el modelo actual de DES no lo permite.
6. Tamaño, formato y retención de las fotografías, y desfase máximo de reloj admitido.
