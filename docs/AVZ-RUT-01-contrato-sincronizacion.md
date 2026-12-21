# AVZ-RUT-01 · Contrato mínimo de sincronización del reparto móvil

Estado: **propuesta técnica** derivada de la implementación local (`src/features/driverRepartoT2/mobile/`). No hay backend, no se publicó nada y el receptor es una simulación (`receiver.ts`). Todo dato es ficticio.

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

## 6. Qué no hace esta versión

Sin backend, sin persistencia remota, sin acceso real para choferes, sin tolerancias, sin credenciales en la cola. La entrada local (`npx vite --config vite.rut01-local.config.ts`, página `rut01-mobile.html`) usa dos usuarios ficticios y un receptor en memoria. No está en el build QA standalone, cuya auditoría prohíbe IndexedDB y red.
