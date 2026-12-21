# AVZ-RUT-01 · Contrato mínimo de sincronización del reparto móvil

Estado: **propuesta técnica lista para traspaso a Codex (checkpoint de traspaso, sin backend)** derivada de la implementación local (`src/features/driverRepartoT2/mobile/`). No hay backend, no se publicó nada y el receptor es una simulación (`receiver.ts`). Todo dato es ficticio.

## 1. Principios que el servidor debe respetar

1. **Idempotencia por `(actor autenticado, operationId)`.** `operationId` es un UUID v4 generado en el dispositivo al registrar; no cambia en ningún reintento. El servidor guarda el resultado y, si recibe de nuevo el mismo par con el mismo contenido, responde `duplicate` con el mismo acuse, sin volver a escribir.
2. **Mismo id, otro contenido → `rejected`** («otro contenido»). El servidor compara un hash del cuerpo canónico.
3. **La identidad no viaja en el sobre.** La cola local no guarda credenciales ni sesión; el actor lo determina el servidor desde el transporte autenticado. El `ownerId` solo existe en el dispositivo para separar bases.
4. **Hora del dispositivo conservada** (`deviceTime`, ISO-8601 UTC) como hora de la operación. El servidor añade su propia hora de recepción; no la sustituye.
5. **Orden de registro** (`seq`, por dispositivo y usuario). El cliente envía en ese orden y se detiene ante un fallo de red; el servidor debe tolerar llegada fuera de orden y resolver dependencias (devolución → entrega de origen vía `sourceOperationId`).

## 2. Sobre (`SyncEnvelope`, protocolo 1)

`operationId`, `seq`, `deviceTime`, `kind` (`DELIVERY` | `RETURN` | `RELOCATION`), `routeId`, `stopId`, `orderId`, `originLineId`, `productCode`, `quantity {quantity, unit, kg, birds, crates}`, `outcome` (`ENTREGADO` | `PARCIAL` | `RECHAZADO`, solo entregas), `reason`, `sourceOperationId` (devoluciones), `receiverCustomerId`, `receiverOrderId`, `receiverOrderReference`, `quickOrder` (recolocaciones), `photos[] {id, mime, size, takenAt, bytes}`.

Las fotografías pueden ir en el mismo sobre (versión simulada) o subirse aparte con clave por `photos[].id` antes del sobre; en ambos casos la operación solo se acepta si **todas** sus fotografías están presentes y el tamaño coincide.

## 3. Respuesta

| `status` | Significado | Efecto en el dispositivo |
|---|---|---|
| `accepted` | Guardada por primera vez; `receiptId` | `synced`; se borran los bytes locales de fotografías |
| `duplicate` | Ya existía con el mismo contenido; mismo `receiptId` | igual que `accepted` |
| `rejected` | Regla de negocio incumplida; `reason` | `rejected` con el motivo; no se reenvía sola; el usuario puede «Reintentar» (mismo id) tras corregir la causa; no cuenta en el saldo local |

Fallos de red, tiempo agotado y errores 5xx **no** son rechazos: la operación vuelve a `pending` y se detiene la tanda. Una respuesta perdida tras guardar es normal y se resuelve por idempotencia.

## 4. Validaciones que debe repetir el servidor (el cliente no es la autoridad)

- Ruta/parada/pedido/línea existen y pertenecen al actor (rol chofer, sin acceso a otras rutas).
- Fotografía obligatoria en `RETURN` y en `DELIVERY` con `RECHAZADO`; motivo obligatorio en parcial, rechazo, devolución y recolocación.
- Entrega completa = cantidad programada; parcial = mayor que 0 y menor que lo programado. **Sin tolerancias**: cualquier tolerancia debe venir como regla funcional aprobada, no inventada aquí.
- Saldos: la devolución no excede lo entregado; entrega + recolocación no exceden lo cargado; una entrega por parada y línea.
- Recolocación con pedido rápido: el servidor crea el pedido receptor y su referencia definitiva (el cliente solo propone `RECOLOCACION-xxxxxxxx`).

## 5. Preguntas abiertas para Codex y Roberto

1. ¿Dónde se registra la cantidad **rechazada** en kg/aves/jabas? El modelo QA exige cantidad entregada 0 en un rechazo; el cliente hoy conserva lo rechazado solo en `kg/aves/jabas`.
2. Desfase de reloj: ¿tolerancia máxima entre `deviceTime` y la hora del servidor, y qué hacer fuera de ella?
3. Fotografías: tamaño máximo, formato admitido, almacenamiento y retención (hoy se reducen a 1600 px JPEG en el dispositivo).
4. Autorización: rol/credencial del chofer y método de autenticación en el transporte (no activado).
5. Conciliación con la carga y el cierre de DES-02A: este módulo no toca `loadClosures`, tickets, maestros ni autorización.
6. Reglas de reintento del servidor tras `rejected` (¿misma operación o nueva?). Hoy: mismo id, a petición del usuario.

## 6. Esquema exacto (protocolo 1)

Fuente de verdad: `SyncEnvelope`, `SyncPhoto` y `SyncReply` en `src/features/driverRepartoT2/mobile/receiver.ts`. Los nombres y tipos de abajo son los que el cliente envía hoy.

**Sobre** (`application/json`; los `bytes` de fotografía viajan como binario o base64 según el transporte real, por decidir):

| Campo | Tipo | Obligatorio | Notas |
|---|---|---|---|
| `protocol` | `1` | sí | Versión; el servidor debe rechazar versiones que no conozca |
| `operationId` | UUID v4 | sí | Clave de idempotencia con el actor |
| `seq` | entero ≥ 1 | sí | Orden de registro en el dispositivo y usuario |
| `deviceTime` | ISO-8601 UTC | sí | Hora de la operación según el dispositivo |
| `kind` | `DELIVERY` \| `RETURN` \| `RELOCATION` | sí | |
| `routeId`, `stopId`, `orderId`, `originLineId`, `productCode` | texto | sí | Referencias a la ruta cargada |
| `quantity` | `{quantity:number≥0, unit:string, kg:number\|null, birds:number\|null, crates:integer\|null}` | sí | `quantity` es la cantidad en la unidad de la línea; en un rechazo es 0 |
| `reason` | texto \| `null` | según regla | |
| `outcome` | `ENTREGADO` \| `PARCIAL` \| `RECHAZADO` | solo `DELIVERY` | |
| `sourceOperationId` | UUID | solo `RETURN` | `operationId` de la entrega de origen |
| `receiverCustomerId`, `receiverOrderId`, `receiverOrderReference`, `quickOrder` | texto, texto opcional, texto, booleano | solo `RELOCATION` | `receiverOrderId` ausente si es pedido rápido |
| `photos` | arreglo de evidencias | sí (puede ser vacío) | Ver abajo |

**Evidencia** (`photos[]`): `id` (texto, `<operationId>-foto-<n>`), `mime` (`image/*`; el cliente la reduce a JPEG de lado mayor 1600 px cuando hay canvas), `size` (bytes, entero), `takenAt` (ISO-8601 UTC, hora del dispositivo al adjuntar), `bytes` (contenido). El cliente no calcula huella criptográfica; si el servidor la quiere, hay que acordarla.

**Respuesta**: `{ "status": "accepted"|"duplicate"|"rejected", "receiptId": string|null, "reason"?: string }`.

**Registro local** (no viaja): `id`, `ownerId`, `seq`, `deviceTime`, `event` (modelo QA DRT2-04), `photoIds`, `state`, `attempts`, `lastAttemptAt`, `lastError`, `rejection`, `receiptId`, `syncedAt`. No hay campo de credencial, sesión ni token.

## 7. Ejemplos (generados con el código real; fotografía abreviada)

**Solicitud 1 · entrega completa** (sin fotografías):

```json
{ "protocol": 1, "operationId": "11111111-1111-4111-8111-111111111111", "seq": 1,
  "deviceTime": "2026-12-21T13:05:07.000Z", "kind": "DELIVERY",
  "routeId": "qa-route-t2-001", "stopId": "qa-stop-t2-002", "orderId": "qa-sales-order-t2-002",
  "originLineId": "qa-sales-line-t2-002", "productCode": "QA-PROD-02",
  "quantity": { "quantity": 24, "unit": "unidades", "kg": 61.5, "birds": 48, "crates": 8 },
  "reason": null, "outcome": "ENTREGADO", "photos": [] }
```

Respuesta `accepted`: `{ "status": "accepted", "receiptId": "rcpt-0001" }`

**Solicitud 2 · devolución con evidencia**:

```json
{ "protocol": 1, "operationId": "22222222-2222-4222-8222-222222222222", "seq": 2,
  "deviceTime": "2026-12-21T13:30:00.000Z", "kind": "RETURN",
  "routeId": "qa-route-t2-001", "stopId": "qa-stop-t2-002", "orderId": "qa-sales-order-t2-002",
  "originLineId": "qa-sales-line-t2-002", "productCode": "QA-PROD-02",
  "quantity": { "quantity": 4, "unit": "unidades", "kg": 10.2, "birds": 8, "crates": 1 },
  "reason": "Jaba mojada", "sourceOperationId": "11111111-1111-4111-8111-111111111111",
  "photos": [ { "id": "22222222-2222-4222-8222-222222222222-foto-1", "mime": "image/jpeg",
                "size": 7, "takenAt": "2026-12-21T13:30:00.000Z", "bytes": "<7 bytes>" } ] }
```

**`duplicate`** (mismo `operationId` y mismo contenido, por ejemplo tras perderse la respuesta): `{ "status": "duplicate", "receiptId": "rcpt-0002" }`. El `receiptId` es el de la primera recepción; el servidor no escribe de nuevo.

**`rejected`, regla de negocio**: `{ "status": "rejected", "receiptId": null, "reason": "Falta la fotografía obligatoria." }`

**`rejected`, conflicto de idempotencia** (mismo `operationId` con otro contenido): `{ "status": "rejected", "receiptId": null, "reason": "El identificador ya se recibió con otro contenido." }`

Los textos de `reason` son los del simulador, no una lista cerrada. Si Codex quiere códigos estables (`code`), se agregan como campo opcional sin cambiar `status`.

## 8. Reintentos ante fallos temporales

Implementado hoy (`sync.ts`):

- Se envía en orden de `seq`; antes de enviar se guarda `syncing`, `attempts+1` y `lastAttemptAt`.
- Red caída, tiempo agotado o respuesta perdida (`NetworkUnavailable`) y cualquier otra excepción: la operación vuelve a `pending` con `lastError`, y **se detiene la tanda** para no alterar el orden. No se descarta nada.
- `rejected` es definitivo para esa operación y no detiene a las demás; no se reenvía sola. «Reintentar» (acción del usuario) la devuelve a `pending` con el mismo `operationId`.
- Una sola tanda a la vez por almacén. Disparadores: botón «Sincronizar», evento de conexión recuperada y guardado con conexión.
- Al reabrir la aplicación, `syncing` pasa a `pending`.

Proyección de HTTP que el adaptador real debería aplicar (propuesta para que Codex confirme): respuesta 2xx con `status` → según `status`; error de red, 408, 429 y 5xx → temporal (operación `pending`); 401/403 → sesión (ver sección 10), operación `pending`; otros 4xx sin `status` → error del adaptador, no rechazo de negocio.

**No definido y no inventado:** intervalo y retroceso entre reintentos, número máximo de intentos, antigüedad máxima de una operación pendiente. Hoy no hay temporizador ni límite; el contador `attempts` queda disponible para cuando se decida.

## 9. Dependencias de autorización de salida, ruta y chofer

El cliente no conoce ni exige hoy la autorización de salida; solo envía `routeId`. Lo que el servidor debería comprobar (a confirmar con Codex/DES-02A):

1. `routeId` existe y el actor autenticado es el chofer asignado a esa ruta (identidad T2 acreditada). Un actor distinto → `rejected`.
2. `stopId`, `orderId` y `originLineId` pertenecen a esa ruta y entre sí.
3. Estado de la ruta en el servidor: la operación solo tiene sentido si la ruta salió con una autorización de salida. **Decisión pendiente:** qué responde el servidor si la autorización aún no existe o llegó después (rechazo definitivo, o respuesta temporal para reintentar). Mientras no se decida, el cliente trata cualquier respuesta no clasificada como temporal y conserva la operación.
4. Las cantidades «cargadas» que usa el saldo local son las del modelo QA; el servidor debe usar la carga y la conciliación reales (DES-02A), no las del dispositivo.

Este módulo no modifica cierre de carga, conciliación, ticket, maestros ni autorización.

## 10. Operaciones pendientes con sesión vencida o cambio de usuario

Implementado hoy:

- Una base IndexedDB por usuario (`aveliza-f2-delivery::<ownerId>`). Cambiar de usuario cierra la base anterior y abre la del nuevo; nunca se mezclan ni se ven entre sí. El almacén rechaza escribir operaciones de otro dueño.
- El transporte se construye para el actor autenticado; las pendientes del usuario A no se envían con la sesión de B porque están en otro almacén.
- Sesión vencida: el adaptador real debe devolver un error de sesión; el cliente lo trata como temporal, deja la operación `pending` y conserva datos y fotografías.

Propuesta (por decidir, no implementada): cerrar sesión **no** borra pendientes ni fotografías; al volver a iniciar sesión el mismo usuario las retoma; el `ownerId` local debe ser el identificador estable del usuario en el servidor (no el correo). **No definido:** qué ocurre con pendientes de un usuario que no vuelve a iniciar sesión en ese dispositivo (caducidad, descarte, recuperación por un supervisor) y si se advierte al cambiar de usuario que quedan pendientes ajenas.

## 11. Conservación de fotografías hasta la confirmación

- Las fotografías se guardan en el mismo almacén y en la misma transacción que la operación; un registro inválido no deja nada.
- Se borran del dispositivo **solo** cuando la respuesta es `accepted` o `duplicate`. Con `pending`, `syncing` o `rejected` se conservan, también tras cerrar y reabrir (probado con IndexedDB real).
- Tras borrar los bytes, la operación conserva `photoIds` y `receiptId` como rastro.
- El servidor debe responder `accepted` solo si guardó **todas** las fotografías declaradas (cantidad, `id` y `size` coinciden). Si falta una, no es `accepted`.

**No definido y no inventado:** tamaño máximo, formatos admitidos por el servidor, retención en servidor y manejo de poco espacio en el dispositivo (hoy no hay límite ni aviso de cuota).

## 12. Validaciones adicionales del servidor (complementan la sección 4)

Además de la sección 4:

- Forma del sobre: `protocol` conocido, `operationId` UUID, `seq` entero ≥ 1, `deviceTime` válido, `kind` y `outcome` válidos y coherentes (`outcome` solo en `DELIVERY`; `sourceOperationId` solo en `RETURN`; campos de receptor solo en `RELOCATION`).
- `quantity` ≥ 0, unidad igual a la de la línea, `crates` entero; en `RECHAZADO` la cantidad es 0.
- Fotografías: obligatoria en `RETURN` y `RECHAZADO`; `id`, `mime` e `size` consistentes con el contenido recibido.
- Motivo obligatorio salvo en entrega completa.
- `sourceOperationId` de una devolución debe ser una entrega previa del mismo actor, misma parada y línea; si aún no llegó, resolver la dependencia (esperar o respuesta temporal; **por decidir**), no rechazar por orden de llegada.
- Idempotencia con hash del cuerpo canónico (incluidas las fotografías).
- Sin tolerancias: ninguna regla de aceptación por diferencias; cualquier tolerancia futura debe venir de una decisión funcional.

## 13. Qué no hace esta versión

Sin backend, sin persistencia remota, sin acceso real para choferes, sin tolerancias, sin credenciales en la cola. La entrada local (`npx vite --config vite.rut01-local.config.ts`, página `rut01-mobile.html`) usa dos usuarios ficticios y un receptor en memoria. No está en el build QA standalone, cuya auditoría prohíbe IndexedDB y red.
