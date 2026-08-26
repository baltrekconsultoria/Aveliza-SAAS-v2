# Decisiones Cloud: Pedidos de compra

> **Historical document.** Approved pre-migration contract ("no existe todavía una migración de Pedidos"). Purchase Orders is now fully implemented; this document also models farm/carrier/destino as Pedido-level fields, which changed — logistics moved to the Route level (see [ROUTES_AND_LOGISTICS.md](ROUTES_AND_LOGISTICS.md)). For the current source of truth see [docs/PURCHASE_ORDERS.md](PURCHASE_ORDERS.md). Kept for its historical record of the role-based access decisions.

## Estado del documento

Este documento registra el contrato funcional aprobado para la futura
implementación Cloud de Pedidos de compra. No existe todavía una migración de
Pedidos, no se han creado tablas y este documento no afirma que se haya
ejecutado QA funcional ni aplicado ningún cambio a Supabase Cloud.

Los nombres SQL, roles y estados Cloud se mantienen en inglés. Las decisiones
funcionales se describen en español.

## Propósito

Pedidos de compra migrará gradualmente a Supabase Cloud. Durante la transición
debe conservarse la compatibilidad con Rutas y Mi Carga legacy, que hoy
consumen códigos `PED-*`, líneas y estado local. La fundación Cloud no debe
crear dos fuentes editables simultáneas para un mismo pedido.

## Alcance

### Incluido

- encabezado comercial y líneas de productos;
- datos logísticos separados;
- estados operativos y cancelación histórica;
- versionado comercial y sincronización;
- totales referenciales;
- permisos, RLS y RPC transaccionales;
- diseño mobile first;
- puente temporal hacia Rutas legacy.

### Fuera de alcance

- Rutas Cloud completas, Mi Carga Cloud y asignaciones Cloud;
- monto definitivo informado por la granja, pago, deuda o factura;
- hard delete, historial completo de versiones, realtime y R2;
- catálogo Cloud de destinos;
- `programmed_at` hasta que Rutas tenga un contrato Cloud que lo sustente.

## Decisiones funcionales aprobadas

### Roles

| Rol | Acceso aprobado |
|---|---|
| `administrator` | Consulta comercial y logística; crea y edita comercial; completa logística; sincroniza; cambia estados permitidos y cancela según las transiciones. |
| `buyer` | Consulta únicamente la vista comercial; crea y edita comercial; no ve ni escribe granja, zona, transportista o destino; no sincroniza ni cambia estados; puede cancelar solo `unrouted`, nunca sincronizado y sin rutas. No edita `completed` ni `cancelled`. |
| `t1_programmer` | Consulta comercial y operativa; no crea ni edita líneas comerciales; completa logística; sincroniza/resincroniza; cambia estados operativos permitidos y puede cancelar `unrouted`, `scheduled` o `partial` bajo las reglas siguientes. |
| `driver` | No accede a Pedidos en esta fase. |

Ocultar logística en la UI no es una frontera de seguridad. Las lecturas y las
escrituras Cloud deben impedirla también por ACL, RLS y RPC.

### Datos comerciales

Buyer registra fecha de despacho, proveedor y líneas. Los datos logísticos no
forman parte de su formulario ni de su contrato de lectura:

- granja;
- zona;
- transportista;
- destino.

Las líneas iniciales son, en este orden, **Pollo Macho** y **Pollo Hembra**.
Se precargan solo si ambos productos activos pueden resolverse de forma
inequívoca por UUID o código canónico; el nombre por sí solo no es una clave
segura. El mecanismo exacto se confirmará durante la implementación contra los
productos reales.

Las líneas pueden editarse, sustituirse o eliminarse; no son obligatorias por
sí mismas. Las nuevas se agregan después. El pedido debe conservar al menos una
línea válida y no puede repetir producto.

### Reglas de línea y moneda

| Campo | Decisión aprobada |
|---|---|
| Jabas | Entero mayor que cero. |
| Aves por jaba | Entero entre 1 y 15. La UI mostrará “Aves por jaba” o “Densidad — aves por jaba”. |
| Pesos solicitados | Manuales, decimales positivos, dentro del rango de Productos y con mínimo menor o igual al máximo. |
| Producto sin rango válido | No puede añadirse a un pedido nuevo. |
| Precio | Precio por kilogramo, positivo, `numeric(14,4)`. |
| Moneda | `currency_code = 'PEN'`; visualización `S/`; nunca dólar por defecto ni moneda del navegador. |

El monto referencial de cada línea es:

```text
reference_amount = round(
  crates × birds_per_crate × requested_min_weight × price_per_kg,
  2
)
```

Es únicamente una estimación: no es monto definitivo, monto pagado, deuda ni
factura. El peso máximo no participa en ese cálculo. El monto usa
`numeric(18,2)`.

### Edición comercial y sincronización

Buyer y Administrator pueden editar comercialmente los pedidos `unrouted`,
`scheduled` y `partial`; no pueden editar `completed` ni `cancelled`.

Cada cambio válido de fecha, proveedor, productos, jabas, aves por jaba,
pesos o precio incrementa `commercial_version`. Si ya hubo sincronización, el
pedido pasa a requerir resincronización por diferencia de versiones. La edición
no elimina logística, rutas, asignaciones ni programación.

### Datos logísticos

T1 y Administrator completan granja, zona derivada, transportista y destino.

- La granja debe pertenecer al proveedor vigente.
- Una granja activa puede elegirse en una relación nueva.
- Una granja inactiva ya asociada puede conservarse; otra granja inactiva no
  puede seleccionarse.
- La zona se toma de `farms.zone`, no se recibe como texto independiente del
  cliente, y se guarda como snapshot.
- Un transportista debe estar activo para una nueva relación; uno histórico
  inactivo puede conservarse. Si ya no se puede resolver, se muestra “no
  disponible”, nunca un UUID.
- `destination` es `text` nullable en esta fase. Tendrá límites de longitud y
  solo migrará a FK si existe posteriormente un catálogo aprobado.

### Catálogos históricos

Las FK mantienen la relación actual. Los snapshots preservan la representación
histórica y no cambian si cambia el maestro.

| Catálogo | Snapshot |
|---|---|
| Producto | Código, nombre, rango mínimo y máximo configurado. |
| Proveedor | Código y nombre. |
| Granja | Código, nombre y zona. |
| Transportista | Código y nombre. |

## Estados

### Estado operativo

Los únicos valores son `unrouted`, `scheduled`, `partial`, `completed` y
`cancelled`. La fuente de verdad de `scheduled`, `partial` y `completed` será
el contrato con Rutas; no son botones arbitrarios de Buyer.

| Estado | Significado y transición | Edición / sincronización |
|---|---|---|
| `unrouted` | Inicial. T1/Admin podrá llevarlo a `scheduled` o `partial` cuando el puente de Rutas lo determine. | Buyer/Admin editan; T1/Admin completan logística. |
| `scheduled` | Programación completa. T1/Admin puede llevarlo a `partial`, `completed` o `cancelled`. | Buyer/Admin editan; editar puede requerir resincronización. |
| `partial` | Programación o ejecución parcial. T1/Admin puede llevarlo a `scheduled`, `completed` o `cancelled`. | Buyer/Admin editan; editar puede requerir resincronización. |
| `completed` | Operación cerrada. Sin transición inversa ni cancelación en esta fase. | Bloquea edición comercial y logística. |
| `cancelled` | Conservación histórica; no elimina líneas ni datos. | Bloquea edición y sincronización. |

### Estado de sincronización derivado

No se persistirá un texto `sync_status` redundante. Se deriva de las versiones:

| Estado | Regla |
|---|---|
| `pending` | `synced_commercial_version = 0` |
| `synchronized` | `synced_commercial_version = commercial_version` y la versión comercial es mayor que cero |
| `resync_required` | `0 < synced_commercial_version < commercial_version` |

Al crear: `commercial_version = 1` y `synced_commercial_version = 0`. Debe
existir el constraint `0 <= synced_commercial_version <= commercial_version`.

### Cancelación

- Buyer: solo `unrouted`, sin sincronización previa y sin rutas.
- T1/Admin: `unrouted`, `scheduled` o `partial`; deben resolver o cancelar
  primero rutas dependientes mediante el puente.
- Nunca se cancela `completed`.
- Cambiar el pedido a `cancelled` no elimina rutas silenciosamente.

La transición final con rutas será transaccional cuando exista el puente.

## Concurrencia, totales y eliminación

La concurrencia comercial usa `commercial_version`: cada RPC recibe la versión
esperada, bloquea el encabezado con `FOR UPDATE` y devuelve un conflicto estable
si cambió. La sincronización recibe igualmente la versión esperada. No se usa
last-write-wins ni múltiples inserts independientes desde el frontend.

PostgreSQL es fuente de verdad de `reference_amount`; `total_crates` y
`reference_total` se derivan en la lectura. El frontend no persiste totales
inventados, aunque los muestra en listado y detalle.

No existe DELETE ni hard delete. La cancelación es el mecanismo histórico.

## Mobile first

En escritorio se usará tabla o grid. En mobile habrá una tarjeta por producto,
campos apilados, `inputMode` numérico/decimal, controles de al menos 44 px,
resumen visible y eliminación accesible. La edición no dependerá de scroll
horizontal ni de los spinners de `input[type=number]`.

La información del monto abre al pulsar, ofrece cierre explícito, se cierra con
clic exterior o timeout razonable y usa rol accesible; no depende de hover.

## Convivencia legacy y fases

Rutas y Mi Carga aún consumen estructuras legacy. `App.tsx` mantiene Pedidos
legacy durante las primeras subfases. La existencia de tablas no activa la UI
Cloud y no se crearán pedidos reales Cloud hasta que puedan programarse.

No se duplicará `routesAsigned` en el encabezado Cloud: la programación se
derivará de rutas y `PED-*` seguirá siendo el identificador comercial común.
El cambio de fuente será explícito y reversible durante QA.

| Fase | Contenido |
|---|---|
| 6A | Documentación, modelo SQL, migración, RLS/RPC y tipos. |
| 6B | Repositorios y hooks. |
| 6C | UI comercial y logística Cloud sin sustituir Rutas legacy. |
| 6D | Listado, detalle, estados y sincronización. |
| 6E | Puente Pedidos Cloud → Rutas legacy, activación controlada y retirada progresiva del pedido legacy como fuente. |

## Riesgos aceptados

- Convivencia temporal y dependencia del puente.
- Datos legacy de QA que no se corrigen aquí.
- Destino textual.
- Ausencia de historial completo de versiones.
- Posibles inconsistencias de estructuras legacy hasta su migración.

## Pendientes explícitos

- Confirmar longitud exacta de `destination`.
- Confirmar las transiciones de Rutas que determinan `scheduled`, `partial` y
  `completed`.
- Definir el puente transaccional de cancelación con rutas.
- Determinar si se requiere historial completo de cambios comerciales en una
  fase posterior.
