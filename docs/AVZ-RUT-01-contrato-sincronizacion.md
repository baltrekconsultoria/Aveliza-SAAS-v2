# AVZ-RUT · Contrato de reparto móvil (protocolo 2, AVZ-RUT-02B)

Estado: **contrato listo para implementar el backend; nada instalado ni publicado.** El cliente local (`src/features/driverRepartoT2/mobile/`) envía este protocolo contra un receptor simulado en memoria (`receiver.ts`). Todo dato es ficticio. El protocolo 1 nunca se instaló en ningún servidor: el servidor solo admite `protocol: 2`.

## 0. Respuestas funcionales incorporadas en AVZ-RUT-02B (22/12/2026)

Acordado: (a) presentado = aceptado + rechazado, por producto, calculado; (b) varios motivos por producto con cantidad, que suman exactamente lo rechazado; (c) fotografía obligatoria; (d) se distinguen programado, cargado, presentado, aceptado, rechazado y no presentado, y saldo físico, todavía asignado y de devoluciones recolocable; (e) recolocación parcial vinculada a la devolución original; (f) una atención sincronizada no se edita ni se elimina, solo se solicita corrección. Estas respuestas sustituyen lo que las secciones 4, 6 y 10 dejaban pendiente sobre lo mismo.

Cambios de reglas **dentro del protocolo 2** (sin campos nuevos): `presented` llega siempre igual a `accepted + rejection.quantity`; `rejection.reasons[].quantity` llega informado y suma lo rechazado (en `RETURN`, la cantidad devuelta). El servidor debe rechazar lo contrario. Una recolocación con `source: LOAD` no puede tomar producto de devoluciones: su tope es el saldo del camión menos lo que queda por recolocar de ellas.

Definiciones del cliente (propuestas, confirmar): no presentado = cargado − presentado; aún asignado = cargado − recolocado desde la carga mientras la parada no tiene atención, y 0 después; sin asignar = camión − asignado − devoluciones.

### AVZ-INT-05: cliente conectado al backend de Codex

El contrato vigente del servidor es `AVZ-RUT-02A-contrato-backend.md`; donde difiera de este documento, manda aquel. El motivo de la diferencia viaja como `differenceReason` en la línea y el cierre usa `f2_rut_close_route`. La solicitud de corrección sigue siendo **local**: no hay función para enviarla. La anulación efectiva sigue cerrada.

Cambio mínimo de SQL hecho en la rama de integración, para que Codex lo incorpore o sustituya: `supabase/candidates/20261223070000_f2_rut_qa_availability.sql` (con reversión). (1) Cada ruta declara `qaReady` cuando toda su carga está acreditada por consumo sintético y la jornada sigue vigente; `integrationReady` sigue en `false`. (2) Si las pesadas no traen código de producto, se usa el `product_ref` de la fuente sintética consumida (`productCodeSource: synthetic-receipt`), y la recolocación lo admite.

## 1. Definiciones funcionales acordadas

1. Una única atención al cliente dentro de la ruta.
2. Por producto se distinguen lo **programado**, lo **cargado**, lo **presentado** y lo **entregado** (aceptado), además de lo rechazado. La entrega **no** se limita automáticamente a lo programado.
3. Todo rechazo, parcial o total, genera una devolución vinculada con motivo y fotografía.
4. La recolocación posterior queda vinculada al saldo del camión y a la procedencia del producto, y no requiere autorización de sede durante la ruta.
5. La devolución original se conserva; el saldo del camión no se descuenta dos veces.
6. Entrega y devolución se guardan juntas o no se guardan. Los reintentos no duplican.
7. Las fotografías pendientes se conservan en el dispositivo hasta el acuse.

## 2. Construir la ruta T2 con lo que ya existe (sin rutas ni inventarios paralelos)

La ruta es una **lectura derivada** del despacho DES-02A/INT-04B. No se crea tabla de rutas ni de paradas. (Propuesta)

| Ruta móvil | Fuente existente en la sesión de evaluación |
|---|---|
| Ruta (`routeId`) | un cierre de carga `loadClosures[]` (`code`, `trailer`, `captureIds`, `lines[]`, `association`) **que tenga** su `exitAuthorizations[]` (`closureCode`, `actorId`, `at`) |
| Chofer y vehículo | `loadClosures[].association` (`driverId`, `vehicleId`, `plate`, `siteId`), copiados del maestro al cerrar |
| Cliente (`stopId`) | los tickets (`issuedTickets[]`, `lists[]`) del cierre **agrupados por cliente**: una parada y una atención por cliente, aunque tenga varios tickets |
| Producto | línea `(orderId, lineId)` de las capturas de esos tickets; `originLineId` = `lineId` |
| Programado | `plans[]` (cajas, machos, hembras planificados) de esa línea y tráiler |
| Cargado (saldo inicial) | suma de las capturas del cierre por línea: jabas siempre; unidades solo si `unitsSource` es `registered` o `calculated` (con `unknown` quedan sin valor, no en cero). Lo conciliado (`lines[].assigned/loaded/difference/reason`) se muestra como contexto |

- **Dependencia sin resolver:** las listas y tickets de hoy guardan el cliente como **texto** (`lists[].customer`); no hay un identificador estable de cliente en la sesión. Codex debe derivar `stopId` de un identificador de cliente del pedido si la fuente lo tiene; si no lo tiene, decirlo y agrupar por el texto exacto queda como decisión explícita, no implícita. Lo mismo aplica a `receiverCustomerId` en la recolocación.
- **Sin autorización de salida no hay ruta:** `f2_rut_route` no la devuelve. Si llega un envío de un cierre aún sin autorización, el servidor responde error temporal (no `rejected`), porque el cliente conserva la operación. (Propuesta)
- La tabla de rutas del día = cierres autorizados asociados al chofer autenticado en ese día operativo. Si hay varios cierres, hay varias rutas (**Pendiente**: hoy DES admite un cierre por tráiler y día).

## 3. Usuario autenticado ↔ maestro de chofer T2

El maestro `public.f2_drivers` no tiene vínculo con la cuenta de acceso. No se reutilizan identidades, usuarios ni roles de choferes T1. (Propuesta)

- Un único vínculo nuevo `profile_id ↔ f2_drivers.id` (tabla o columna), único en ambos sentidos, con quién y cuándo, y baja lógica. No duplica datos del chofer.
- Solo un administrador lo crea o retira, con RLS; el chofer no escribe en él ni lee el maestro.
- El actor de cada operación es `auth.uid()`; el servidor resuelve el chofer por el vínculo y exige `association.driverId` = ese chofer, chofer `active` y vínculo vigente. Sin vínculo: `RUT_ROUTE_DENIED`.
- `ownerId` local del cliente = identificador estable del usuario autenticado (no correo, no id de chofer T1).
- **Pendiente:** quién crea las cuentas de chofer y cómo se autentican en el celular. No se crean cuentas ni permisos en este incremento.

## 4. Sobre `SyncEnvelope` (protocolo 2)

Fuente de verdad de tipos: `receiver.ts` (`SyncEnvelope`, `SyncAttentionLine`, `SyncPhoto`, `SyncReply`).

**Comunes:** `protocol: 2`, `operationId` (UUID v4, clave de idempotencia con el actor), `seq` (entero ≥ 1, orden de registro en el dispositivo), `deviceTime` (ISO-8601 UTC), `kind` (`DELIVERY` | `RETURN` | `RELOCATION`), `routeId`, `stopId`, `photos[] {id, mime, size, takenAt, bytes}`.

**Cantidad** (`SyncQuantity`): `{quantity ≥ 0, unit, kg|null, birds|null, crates|null}`. `null` = no informado; no se calcula ni se convierte.

**`DELIVERY` (la atención):** `lines[]`, una por producto, sin repetir:

| Campo | Notas |
|---|---|
| `orderId`, `originLineId`, `productCode` | línea de la ruta |
| `presented` | `SyncQuantity` o `null` |
| `accepted` | `SyncQuantity` (lo entregado; puede ser 0 o superar lo programado) |
| `rejection` | `null`, o `{returnOperationId, quantity > 0, reasons[] {text, quantity|null}, photos[] ≥ 1}` |

`photos` del sobre es evidencia opcional de la atención. El resultado (entregado / con rechazo / rechazado) **se deriva** de `accepted` y `rejection`; no viaja.

**`RETURN` (devolución posterior):** `orderId`, `originLineId`, `productCode`, `quantity`, `reasons[]`, `sourceOperationId` (la atención de origen), `photos ≥ 1`.

**`RELOCATION`:** `orderId`, `originLineId`, `productCode`, `quantity`, `reason`, `source` (`{type:'LOAD'}` o `{type:'RETURN', returnOperationId}`), `receiverCustomerId`, `receiverOrderId`, `receiverOrderReference`, `quickOrder`. Con `quickOrder`, el servidor asigna el pedido y la referencia definitivos (los del cliente son provisionales).

### Ejemplo de atención (abreviado)

```json
{ "protocol": 2, "operationId": "11111111-1111-4111-8111-111111111111", "seq": 1,
  "deviceTime": "2026-12-21T13:05:07.000Z", "kind": "DELIVERY",
  "routeId": "qa-route-t2-001", "stopId": "qa-stop-t2-002",
  "lines": [
    { "orderId": "qa-sales-order-t2-002", "originLineId": "qa-sales-line-t2-002", "productCode": "QA-PROD-02",
      "presented": { "quantity": 24, "unit": "unidades", "kg": null, "birds": null, "crates": null },
      "accepted": { "quantity": 24, "unit": "unidades", "kg": 61.5, "birds": 48, "crates": 8 },
      "rejection": null },
    { "orderId": "qa-sales-order-t2-002", "originLineId": "qa-sales-line-t2-003", "productCode": "QA-PROD-03",
      "presented": null,
      "accepted": { "quantity": 0, "unit": "jabas", "kg": null, "birds": null, "crates": null },
      "rejection": { "returnOperationId": "22222222-2222-4222-8222-222222222222",
        "quantity": { "quantity": 12, "unit": "jabas", "kg": 300, "birds": null, "crates": 12 },
        "reasons": [ { "text": "Producto fuera de especificación", "quantity": null } ],
        "photos": [ { "id": "22222222-2222-4222-8222-222222222222-foto-1", "mime": "image/jpeg",
                      "size": 2048, "takenAt": "2026-12-21T13:05:07.000Z", "bytes": "<2048 bytes>" } ] } }
  ],
  "photos": [] }
```

## 5. Respuesta

| `status` | Significado | Efecto en el dispositivo |
|---|---|---|
| `accepted` | Guardada por primera vez; `receiptId` | `synced`; se borran los bytes locales de fotografías |
| `duplicate` | Ya existía con el mismo contenido; mismo `receiptId` | igual que `accepted` |
| `rejected` | Regla incumplida; `reason` | `rejected` con el motivo; no se reenvía sola; «Reintentar» usa el mismo id |

La atención tiene **un** estado: todos sus productos y devoluciones cambian juntos.

`reason` es texto para el chofer. **Propuesta** de códigos estables en un campo opcional `code`: `RUT_ROUTE_DENIED`, `RUT_STOP_UNKNOWN`, `RUT_LINE_UNKNOWN`, `RUT_QUANTITY_EXCEEDED`, `RUT_REASON_REQUIRED`, `RUT_PHOTO_MISSING`, `RUT_ATTENTION_EXISTS`, `RUT_SOURCE_REQUIRED`, `RUT_SOURCE_UNKNOWN`, `RUT_OPERATION_CONFLICT`.

## 6. Reglas del servidor (el cliente no es la autoridad)

**Persistencia e idempotencia**
- Clave `(actor autenticado, operationId)` con hash del cuerpo canónico, fotografías incluidas. Mismo par y contenido → `duplicate` sin escribir; contenido distinto → `rejected` (`RUT_OPERATION_CONFLICT`).
- Toda la atención (líneas, devoluciones por rechazo, referencias de fotografías y acuse) en **una transacción**. Ante cualquier línea inválida no se guarda nada.
- Como máximo una atención por `(routeId, stopId)`, también con dos dispositivos a la vez.
- `accepted` solo si están **todas** las fotografías declaradas (`id` y `size` coinciden).
- Serializar las escrituras de una misma ruta. **No** devolver SQLSTATE 40001 detrás de PostgREST 14.5 (reintenta sin fin); usar `PT409`.
- La operación recibida es inmutable; la recolocación no reescribe la devolución de origen.
- El chofer no tiene acceso directo a las tablas; solo funciones acotadas a su ruta.

**Validaciones**
- La ruta es del chofer del actor (sección 3) y tiene autorización de salida; cliente, pedido y línea pertenecen a ella.
- Cantidades ≥ 0, en la unidad de la línea; jabas y `crates` enteros.
- Rechazo: cantidad > 0, al menos un motivo y una fotografía. Devolución posterior: motivo y fotografía.
- Devolución posterior: la atención de origen existe, es de la misma parada y línea, y no se devuelve más de lo entregado en ella (acumulado).
- Recolocación: motivo, procedencia y cliente receptor; si la procedencia es una devolución, no excede lo que queda de ella.
- Tope físico: `accepted + rejected` de la atención, y cada recolocación, no exceden el saldo del camión.
- **Sin tolerancias** y sin tope por lo programado.
- Dependencia: el cliente envía en orden de `seq` y se detiene ante un fallo temporal, así que el origen llega antes. Si el origen no existe, `rejected` (`RUT_SOURCE_UNKNOWN`).

## 7. Saldo del camión (calculado, sin tabla de saldo)

Por ruta y línea, sobre las operaciones aceptadas:

`en el camión = cargado − aceptado + devoluciones posteriores − recolocado` (nunca negativo).

- Las devoluciones **por rechazo** no suman ni restan: el producto no bajó.
- La aritmética se hace en la unidad de la línea; kg, aves y jabas informados se conservan como registro y no se convierten.
- El saldo por procedencia de una devolución = su cantidad − lo recolocado declarando esa devolución.
- El reparto **no escribe** inventario, cierre, tickets, maestros ni autorización.

## 8. Funciones propuestas para Codex

- `f2_rut_route(p_day date)` → rutas del chofer autenticado (sección 2) con clientes, productos, programado, cargado, saldo y atenciones ya recibidas.
- Subida de fotografías por `photos[].id` antes del sobre (o en el mismo envío, según almacenamiento elegido); acceso solo del autor y de quien se autorice.
- `f2_rut_submit(p_envelope jsonb)` → `SyncReply`.
- El cliente hoy usa una ruta ficticia y un transporte inyectado (`SyncTransport`): al existir las funciones se sustituyen la lectura de ruta y el transporte, sin cambiar la cola.

## 9. Reintentos, sesión y fotografías en el dispositivo (implementado)

- Orden de `seq`; antes de enviar: `syncing`, `attempts+1`. Red, tiempo agotado, respuesta perdida o cualquier excepción → `pending` con `lastError` y se detiene la tanda. `syncing` vuelve a `pending` al reabrir. Una sola tanda a la vez.
- Adaptador real (propuesta): 2xx según `status`; red, 408, 429, 5xx → temporal; 401/403 → sesión, la operación sigue `pending`; otro 4xx sin `status` → error del adaptador, no rechazo.
- Una base IndexedDB por usuario; ninguna credencial en la cola.
- Las fotografías se borran **solo** con `accepted` o `duplicate`.

## 10. Pendientes de confirmación funcional

1. Resuelto: presentado = aceptado + rechazado (sección 0).
2. Resuelto: varios motivos con cantidad (sección 0).
3. ¿Un producto puede quedar sin atender (0 aceptado, 0 rechazado) sin motivo? Hoy sí, y entregar menos de lo programado sin rechazo no pide motivo.
4. Corrección: solo solicitud (sección 0). Falta quién la aprueba y qué efecto tiene; no hay anulación.
5. Resuelto en el cliente: lo devuelto solo se recoloca desde su devolución (sección 0).
6. ¿Una ruta es un cierre por tráiler y día, o se unen varios?
7. Fotografías (tamaño, formato, retención; hoy JPEG de lado mayor 1600 px), desfase de reloj admitido, caducidad de pendientes e intervalo de reintentos. No definidos ni inventados.

## 11. Reparto del trabajo y verificación

- **Codex:** candidatos SQL posteriores a `20261222240000` (vínculo de chofer, operaciones, fotografías, `f2_rut_route`, `f2_rut_submit`), RLS, pruebas de autorización y concurrencia, y rollback.
- **Claude:** lectura de ruta real y adaptador de transporte en el cliente, cuando existan las funciones.
- **Conjunto:** recorrido en la pila local `scripts/qa/desEvalStack.qa.mjs` (cierre → autorización → ruta → atención con rechazo → recolocación).

Pruebas locales del cliente: `rut01Delivery`, `rut01DeliveryUi`, `rut01Idb` en `scripts/qa/`, y `driverRepartoT2QaModel.qa.ts`. Entrada local: `npx vite --config vite.rut01-local.config.ts`, página `rut01-mobile.html`. No forma parte del build publicado.

## AVZ-ENTREGA-02B: parada no atendida y finalización diferida (candidatos 080000 y 090000, sin instalar)

- `f2_rut_mark_unattended(p_day,p_route,p_stop,p_request,p_reason,p_time)` → `{stopId,receiptId,replayed}`. Errores: `RUT_UNATTENDED_INVALID`, `RUT_ROUTE_DENIED`, `RUT_ATTENTION_EXISTS`, `RUT_ROUTE_CLOSED`, `RUT_UNATTENDED_CONFLICT`. `p_request` es la identidad de reintento.
- `f2_rut_route` añade por ruta `unattended:[{stopId,reason,receiptId,deviceTime,markedAt}]`.
- AVZ-ENTREGA-03: la marca es el antecedente de una visita fallida; `f2_rut_submit` admite después la atención de esa parada mientras la ruta siga abierta (registro propio, mismo pedido). `p_time` es la hora del dispositivo: una marca cuya hora sea anterior a la entrega se admite aunque llegue después; con una entrega anterior responde `RUT_ATTENTION_EXISTS`.
- El cierre exige que cada parada tenga entrega presentada o marca (`RUT_STOPS_PENDING`). Las marcas no forman parte de `p_expected_receipts`; el cliente las concilia con `receiptId`.
- La intención de finalizar vive en el dispositivo con su `requestId`; no hay contrato de servidor para ella.

