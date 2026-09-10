# ETA de llegada a destino declarada por el Chofer

## Semántica

`routes.driver_estimated_destination_arrival_at` es la hora estimada de llegada
al destino que el Chofer declara al registrar/finalizar la carga en granja. La
sede la usará para organizar recepción, trailers y espacio de descarga.

Es un `timestamptz` nullable. No es una ETA programada por Administrador, ni
los minutos/distancia manuales legacy retirados, ni `departed_farm_at`,
`arrived_destination_at` o `completed_at`. No cambia la máquina de estados.

## Captura y validación

SAAS-2A extiende `finish_loading_and_depart(jsonb)` con la clave superior
opcional `driver_estimated_destination_arrival_at`. Si se proporciona, debe
ser una cadena RFC 3339 con `Z` u offset numérico, se parsea como
`timestamptz`. No se compara con `route_date`, no se exige que sea el mismo
día, y se permite cruzar medianoche.

La PWA offline reintenta exactamente el mismo payload al recuperar conexión.
Los tiempos de la cola IndexedDB son sólo metadatos locales y los timestamps de
`route_operation_requests`/`route_events` se generan al sincronizar en
servidor; ninguno representa de forma confiable la confirmación operacional.
Por ello SAAS-2A no compara ETA con `clock_timestamp()`: hacerlo rechazaría una
ETA válida que ya pasó al momento del replay. SAAS-2B validará en UI que la ETA
sea posterior a la hora de confirmación del Chofer para operaciones online; la
consistencia server-side se evaluará cuando exista una señal operacional
confiable y diseñada para offline.

SAAS-2B captura el dato en el mismo formulario **Registrar carga** del
Chofer. Es obligatorio para operaciones nuevas, usa fecha y hora sin segundos
y se interpreta explícitamente en `America/Lima`, incluso si el dispositivo
tiene otra zona configurada. Antes de confirmar, la UI convierte la hora civil
de Lima a un instante ISO 8601 con `Z` y exige que sea posterior al momento de
confirmación del Chofer. No limita una fecha máxima y permite seleccionar el
día siguiente, por ejemplo 23:30 → 00:45.

Al quedar offline, ese instante ya convertido se guarda dentro del mismo
payload de IndexedDB junto con su `request_id`. El sincronizador lo reenvía sin
recalcularlo ni compararlo de nuevo con su propio reloj; por eso una ETA que ya
pasó cuando se recupera la conexión sigue siendo válida para el replay.

La acción **Editar datos reales** no muestra ni cambia esta ETA. La ETA queda
inmutable desde esta UI hasta que exista una decisión funcional explícita para
permitir su corrección posterior.

## Persistencia, auditoría e idempotencia

La ETA se escribe en la misma actualización transaccional que las jabas reales,
el peso bruto opcional, `loading_completed_at`, `completed_at`, estado y
versión. El evento existente `route_events.event_type = 'completed'` incluye
la ETA; no se crea una auditoría paralela. La respuesta nueva de la RPC también
la entrega en su resumen de Ruta.

Cuando la ETA está presente, el instante parseado participa en el payload
canónico y hash de `route_operation_requests`: un retry con el mismo
`request_id` y la misma ETA devuelve la respuesta idempotente, y una ETA
distinta con ese `request_id` se rechaza como reutilización de request ID.

## Rollout compatible

Durante SAAS-2A la clave es opcional en SQL, para que callers antiguos y
operaciones PWA ya en cola sin ETA sigan funcionando. Si la clave está ausente,
el payload canónico conserva exactamente su forma previa, incluso para replays
de request IDs completados antes de esta migración. Tras desplegar SAAS-2B, la
UI de Chofer la exigirá antes de invocar la RPC. No hay backfill ni valor
derivado: las rutas históricas permanecen `NULL`.

## Uso posterior por Power BI

Cuando se habilite la capa BI compatible:

`REG_ASIG_RUTA.HORA_APROX_LLEGADA_DESPACHO`
`← routes.driver_estimated_destination_arrival_at`

La conversión a `America/Lima` se hará entonces en esa capa BI. SAAS-2A no
modifica Power BI.
