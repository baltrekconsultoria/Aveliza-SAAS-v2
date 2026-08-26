# Mapa de migración de la UI de Pedidos de compra

> **Historical document.** Checkpoint 6C.1 — describes the legacy localStorage-backed PO UI and an integration plan ("No conecta hooks, no activa escrituras Cloud") that has since been executed; the PO UI is Cloud-connected today. For the current source of truth see [docs/PURCHASE_ORDERS.md](PURCHASE_ORDERS.md). Kept for its historical record of the file/state-ownership mapping at that checkpoint.

## 1. Estado actual

Este documento corresponde al checkpoint 6C.1. Describe la pantalla legacy de
Pedidos y propone su integración posterior con la fundación Cloud existente.
No conecta hooks, no activa escrituras Cloud y no cambia la convivencia actual
con Rutas.

La implementación actual presenta estas características:

- `App.tsx` contiene el tipo duplicado, el estado, los seeds, la
  normalización, la persistencia, los handlers y casi toda la UI de Pedidos.
- `orders` usa `localStorage` incluso cuando `VITE_AUTH_MODE` es `supabase`.
  En ese modo solo cambia parte de la normalización de snapshots.
- `PurchaseOrder.id` funciona a la vez como identidad técnica local, código
  visible `PED-*` y FK textual de `Route.orderId`.
- no existe carga, error ni guardado asíncrono para Pedidos legacy;
- no existe eliminación de pedidos; sí se eliminan líneas del formulario y
  rutas programadas;
- el estado almacenado en `order.status` convive con un estado calculado desde
  Rutas mediante `getComputedOrderStatus`;
- el formulario comercial mezcla fecha, proveedor y productos con granja,
  zona, transportista y destino;
- Rutas lee y modifica directamente `orders`, `routesAsigned`, productos y
  estado;
- la lista Cloud ya está disponible por RPC y los hooks Cloud no escriben
  directamente en tablas.

### Superficie Cloud disponible

| Capa | Superficie |
|---|---|
| Tipos | `CommercialPurchaseOrder`, `OperationalPurchaseOrder`, `PurchaseOrderItem`, inputs comerciales y logísticos. |
| Lectura comercial | `purchase_order_commercial_list`, `purchase_order_commercial_detail`, `useCommercialPurchaseOrders`. |
| Lectura operativa | `purchase_order_operational_list`, `purchase_order_operational_detail`, `useOperationalPurchaseOrders`. |
| Escritura comercial | `create_purchase_order_commercial`, `update_purchase_order_commercial`, `createPurchaseOrder`, `updatePurchaseOrder`. |
| Escritura logística | `update_purchase_order_logistics`, `updateLogistics`. |
| Concurrencia | `commercialVersion` y `expectedCommercialVersion`; conflicto estable comercial o logístico. |
| Identidad | `supabaseId` UUID técnico y `code` comercial generado por PostgreSQL. |
| Totales | `referenceAmount`, `totalCrates`, `referenceTotal` e `itemCount` confirmados por PostgreSQL. |
| Seguridad | RPC autorizadas, RLS, sin DML directo para `authenticated`, proyecciones comercial y operativa separadas. |
| Ciclo de hooks | `status`, `error`, `hasLoaded`, `isLoading`, `mutationStatus`, `mutationError`, `isMutating`, `clearMutationError`, `refresh` y `getById`. |

Las RPC de sincronización, cambio de estado, cancelación y el puente Cloud de
Rutas están deliberadamente fuera de la migración fundacional actual.

## 2. Mapa de archivos y propiedad del estado

### Archivos legacy relevantes

| Archivo | Responsabilidad actual |
|---|---|
| `src/App.tsx` | Dueño de `orders`, formularios, handlers, lista, detalle, KPIs, carga real y relación con Rutas. |
| `src/types/orders.ts` | Contrato legacy exportado `PurchaseOrder` y `ProductLine`. Está duplicado dentro de `App.tsx`. |
| `src/utils/orders.ts` | Totales de jabas, asignado y pendiente a partir de pedidos y rutas. |
| `src/utils/products.ts` | Normaliza líneas, resuelve productos por nombre y puede generar IDs `LEGACY-*`. |
| `src/types/routes.ts` | `Route` y `RouteLoadLine`; `Route.orderId` enlaza con `PurchaseOrder.id`. |
| `src/utils/routes.ts` | Normaliza rutas, productos de ruta y referencias de choferes; también puede generar IDs legacy. |
| `src/config/storageKeys.ts` | Define `aveliza_orders` y `aveliza_routes`. |
| `src/config/navigation.ts` | Autoriza `compras` para Admin/Buyer y módulos operativos para Admin/T1. |
| `src/config/roles.ts` | Helpers de roles; no constituye por sí solo autorización de handlers. |
| `src/components/layout/AppSidebar.tsx` | Abre el modal legacy mediante `onOpenNewOrderModal` para Admin/Buyer. |
| `src/components/layout/AppHeader.tsx` | Recibe el `searchQuery` global que también filtra Pedidos. |
| `src/features/products/ProductList.tsx` | Recibe `orders` para calcular si un producto legacy está en uso, comparando por nombre. |
| `src/App.tsx` / `isSupplierUsed` | Consulta `orders` por `supplierId` legacy o por `provider`/`supplierName`; participa en restricciones e indicadores de uso de Proveedores. |
| `src/App.tsx` / `isCarrierUsed` | Consulta `orders` por nombre de `carrier`; participa en restricciones e indicadores de uso de Transportistas. |

### Diagrama real

```text
App.tsx
├── orders: PurchaseOrder[]
│   ├── seed + normalizePurchaseOrders()
│   ├── readStorage/writeStorage(STORAGE_KEYS.ORDERS)
│   └── useEffect de persistencia
├── handlers de Pedidos
│   ├── handleCreateOrder()
│   ├── openCargaRealModal()
│   ├── handleConfirmRealLoad()
│   └── handleMarkRouteCompleted()
├── UI de Compras embebida
│   ├── KPIs
│   ├── búsqueda y selector visual de estado
│   ├── tabla + detalle expandible
│   └── modal create/edit
├── dependencias externas
│   ├── AppSidebar.onOpenNewOrderModal
│   ├── ProductList.orders
│   ├── isSupplierUsed(orders)
│   └── isCarrierUsed(orders)
└── Rutas legacy
    ├── tabla de pedidos pendientes
    ├── modal create/edit route
    ├── Route.orderId
    ├── Route.loadLines
    ├── routesAsigned
    └── estados/cantidades derivados
```

### Estado y mutaciones

| Estado real | Dueño | Naturaleza | Escritura |
|---|---|---|---|
| `orders` | `App.tsx` | Fuente legacy persistida | `setPurchaseOrders` y `writeStorage`. |
| `showOrderModal` | `App.tsx` | UI | Apertura desde sidebar, dashboard, Compras o edición. |
| `editingOrder` | `App.tsx` | Copia/referencia para edición | Se asigna desde una fila. |
| `newOrderDate` | `App.tsx` | Formulario | Fecha fija inicial o pedido editado. |
| `newOrderProvider` | `App.tsx` | Formulario duplicado | Replica `newOrderSupplierName`. |
| `newOrderSupplierId` | `App.tsx` | Formulario | Código legacy del proveedor. |
| `newOrderSupplierName` | `App.tsx` | Formulario/snapshot | Nombre del proveedor seleccionado. |
| `newOrderFarmName` | `App.tsx` | Formulario logístico | Autocompletado desde proveedor legacy. |
| `newOrderSupplierZone` | `App.tsx` | Formulario logístico | Autocompletado desde proveedor legacy. |
| `newOrderCarrier` | `App.tsx` | Formulario logístico | Nombre, no UUID. |
| `newOrderDestination` | `App.tsx` | Formulario logístico | Uno de tres textos fijos. |
| `newOrderLines` | `App.tsx` | Formulario comercial | Copia mutable de líneas. |
| `expandedOrderId` | `App.tsx` | UI derivada | Abre detalle por `id`. |
| `searchQuery` | `App.tsx` | UI compartida | AppHeader y filtro local de Compras. |
| selector de estado | JSX de Compras | UI sin estado | No filtra actualmente. |
| `selectedLoadOrder` | `App.tsx` | Snapshot para carga real | Se copia al abrir modal. |
| `realLoads`, `realPrices`, `realObservations` | `App.tsx` | Formulario operativo por índice | Modifican productos del pedido al confirmar. |
| `routes` y formularios de ruta | `App.tsx` | Fuente legacy persistida | Alteran relación, carga y estado de pedidos. |

`handleCreateOrder`, `handleConfirmRealLoad`, `handleMarkRouteCompleted`,
`handleSaveRoute` y `confirmDeleteRoute` mutan el array. No hay un
`handleDeleteOrder`.

### Estado duplicado o derivado

- `PurchaseOrder` y `ProductLine` están definidos tanto en `App.tsx` como en
  `src/types/orders.ts`.
- `provider` y `supplierName` representan el mismo snapshot.
- `newOrderProvider` y `newOrderSupplierName` se actualizan juntos.
- `requested` se iguala a `jabas` al editar, pero ambos se persisten.
- `routesAsigned` duplica lo derivable de `routes.filter(route.orderId)`.
- `status` persistido puede diferir de `getComputedOrderStatus(order)`.
- `farmName` y `supplierZone` duplican información del maestro legacy.
- KPIs, total estimado, cantidades programadas/recogidas y estado mostrado son
  derivados; no deben convertirse en otra fuente editable.
- `selectedLoadOrder` y `editingOrder` pueden quedar desactualizados frente a
  cambios posteriores en `orders`.

### Seeds y persistencia

Si `aveliza_orders` está vacío se crean tres pedidos:
`PED-102933`, `PED-102934` y `PED-102935`. Incluyen productos legacy, estados
y rutas asignadas. La inicialización normaliza productos y proveedores y
vuelve a escribir el resultado. Un `useEffect` persiste cualquier cambio
posterior. No existen `createdAt` ni `updatedAt` legacy.

## 3. Inventario de componentes

No existe hoy un componente dedicado a la página de Pedidos. Las unidades
visuales principales están embebidas en `App.tsx`.

| Archivo / bloque | Responsabilidad | Props | Estado local | Mutaciones | Dependencias |
|---|---|---|---|---|---|
| `App.tsx` / tab `compras` | Página, KPIs, búsqueda, tabla y detalle. | Ninguna; usa cierres de App. | `searchQuery`, `expandedOrderId`. | Abre create/edit y carga real. | `orders`, `routes`, roles, catálogos. |
| `App.tsx` / tabla de Compras | Lista y detalle expandible. | Ninguna. | Deriva `isExpanded` y estado. | Selecciona fila; abre edición/sync. | Identidad `ord.id`, producto por índice. |
| `App.tsx` / modal `showOrderModal` | Create/edit comercial y logístico mezclado. | Ninguna. | Todos los `newOrder*`. | Agrega, sustituye y elimina líneas; guarda pedido. | Productos, proveedores, transportistas. |
| `App.tsx` / modal `showCargaRealModal` | Modifica carga y precio sobre pedido. | Ninguna. | `selectedLoadOrder`, `real*`, evidencia. | Sobrescribe productos y pone `Completa`. | Primera ruta del pedido, rol visual. |
| `App.tsx` / tab `traslado` | Lista pedidos para programar y cantidades. | Ninguna. | `trasladoTab`, `routeFilterOrderId`. | Abre creación de ruta. | `orders`, `routes`, helpers de totales. |
| `App.tsx` / modal de ruta | Asocia pedido y carga a una ruta. | Ninguna. | Estados `routeForm*`. | Crea/edita ruta y `routesAsigned`. | Pedidos, choferes, unidades, productos. |
| `AppSidebar.tsx` | Acción global “Nueva Solicitud”. | `currentUser`, `onOpenNewOrderModal`. | Ninguno. | Solo abre el modal. | Admin/Buyer visual. |
| `AppHeader.tsx` | Búsqueda global. | `searchQuery`, `onSearchChange`. | Ninguno relevante. | Cambia el filtro compartido. | App. |
| `ProductList.tsx` | Marca productos usados. | `orders` completo. | Filtros propios por props. | No muta pedidos. | Compara nombres de producto. |
| `App.tsx` / `isSupplierUsed` | Restringe o señala uso del proveedor legacy. | Ninguna; usa cierres de App. | Ninguno. | No muta pedidos. | `orders`, `supplierId`, `provider`, `supplierName`. |
| `App.tsx` / `isCarrierUsed` | Restringe o señala uso del transportista legacy. | Ninguna; usa cierres de App. | Ninguno. | No muta pedidos. | `orders`, nombre de `carrier`, choferes y rutas. |
| `utils/orders.ts` | Cálculos de pedido/rutas. | Argumentos puros. | Ninguno. | Ninguna. | `Route.orderId`, jabas. |
| `utils/products.ts` | Normalización legacy. | Línea y catálogo. | Ninguno. | Ninguna React; puede inventar ID. | Coincidencia por nombre. |

Los bloques de `App.tsx` están excesivamente acoplados: leen directamente
roles, catálogos, rutas, estado global y setters. La futura extracción debe
pasar contratos explícitos y no trasladar todo `App.tsx` a un único componente
nuevo.

## 4. Modelo legacy

### Encabezado `PurchaseOrder`

| Campo legacy | Tipo | Obligatorio | Fuente | Uso |
|---|---|---:|---|---|
| `id` | `string` | Sí | Seed o `PED-${102900 + orders.length + 1}` | Key, código visible, edición y `Route.orderId`. |
| `date` | `string` | Sí | Input date/default | Despacho y listado. |
| `provider` | `string` | Sí | Nombre del proveedor | Listado, búsqueda, ruta y snapshot. |
| `carrier` | `string` | Sí | Nombre del transportista | Formulario y validación de uso del maestro. |
| `destination` | `string` | Sí | Select fijo | Listado y prellenado de ruta. |
| `status` | Unión de textos | Sí | Seed/handlers | Estado persistido; no siempre es el mostrado. |
| `products` | `ProductLine[]` | Sí | Formulario/normalización | Detalle, totales y carga de rutas. |
| `routesAsigned` | `string[]` | Sí | Seed/handlers de ruta | Relación duplicada con Rutas. |
| `supplierId` | `string?` | No | Código proveedor legacy | Selección y comprobación de uso. |
| `supplierName` | `string?` | No | Snapshot de nombre | Fallback de proveedor. |
| `farmName` | `string?` | No | Snapshot/autocompletado | Punto de carga/logística. |
| `supplierZone` | `string?` | No | Snapshot/autocompletado | Zona logística. |

Valores de `status`: `Parcial`, `Sin ruta`, `Programado`, `Completa` y
`Borrador`. La UI derivada añade `Con diferencia` y muestra `Completado`, que
no pertenecen al tipo persistido.

### Línea `ProductLine`

| Campo legacy | Tipo | Obligatorio | Fuente | Uso |
|---|---|---:|---|---|
| `productId` | `string` | Sí por tipo | Catálogo o ID `LEGACY-*` | Selector; no siempre es UUID. |
| `name` | `string` | Sí | Catálogo/snapshot | Display y joins legacy con rutas. |
| `category` | `string` | Sí | Generalmente `Vivo` | Display y copia a ruta. |
| `requested` | `number` | Sí | Seed; luego replica `jabas` | Compatibilidad legacy. |
| `jabas` | `number` | Sí | Input entero | Cantidad pedida y base de rutas. |
| `density` | `number` | Sí | Input decimal | Etiquetado como aves/jaba y usado en montos. |
| `selectedWeight` | `number` | Sí por tipo | Peso único del rango | Validación UI; no entra en monto legacy. |
| `unit` | `string` | Sí | Normalmente `Jabas` | Presentación/rutas. |
| `price` | `number` | Sí | Input | Precio unitario/kg y monto. |

### Clasificación

- Comerciales: `date`, proveedor y `products` con jabas, densidad, peso y
  precio.
- Logísticos: `farmName`, `supplierZone`, `carrier`, `destination`.
- Derivados: KPIs, estado calculado, programado, real, pendiente y subtotales.
- UI: estados de modal, filtros, expansión, formularios y evidencias.
- Rutas: `routesAsigned`, `Route.orderId`, `Route.loadLines` y estados
  calculados desde rutas.
- Auditoría: inexistente en legacy.
- Claves legacy: `id`, `productId`, `supplierId`; carrier y varios joins usan
  nombre.

## 5. Mapeo legacy → Cloud e identidad

| Campo legacy | Campo Cloud | Conversión | Pérdida | Acción |
|---|---|---|---|---|
| `id` | `code` | Coincidencia comercial `PED-*`. | No produce UUID. | Reservar para puente; no usar como `supabaseId`. |
| — | `supabaseId` | Devuelto por PostgreSQL. | Ninguna. | Identidad técnica de listas, edición y detalles. |
| `date` | `dispatchDate` | Renombrado ISO `YYYY-MM-DD`. | Ninguna. | Mapeo directo validado. |
| `supplierId` legacy | `supplierId` Cloud | Resolver código legacy a `SupplierMaster.supabaseId`. | Puede no haber correspondencia. | Adaptador explícito; nunca enviar `id_proveedor` como UUID. |
| `provider` / `supplierName` | `supplierName` snapshot | PostgreSQL resuelve por `supplierId`. | Texto local no autoritativo. | No enviarlo; mostrar snapshot confirmado. |
| — | `supplierCode` | Snapshot servidor. | Legacy lo mezcla con `supplierId`. | Mostrar respuesta Cloud. |
| `farmName` | `farmId`, `farmName` | Resolver mediante catálogo de granjas. | Nombre no es clave inequívoca. | Mover a formulario logístico; servidor crea snapshot. |
| `supplierZone` | `farmZone` | Derivado de `farmId`. | Texto local no autoritativo. | Solo lectura desde respuesta operativa. |
| `carrier` | `carrierId`, `carrierName` | Resolver nombre/código a UUID. | Nombre puede ser ambiguo. | Selector Cloud por `CarrierMaster.supabaseId`. |
| `destination` | `destination` | Texto trim, nullable, máximo 240 caracteres. | Buyer ya no lo edita. | Mover a logística. |
| `status` persistido | `operationalStatus` | Traducción semántica, no copia textual. | Estados no son equivalentes 1:1. | Reservado al puente de Rutas. |
| `routesAsigned` | Relación futura de Rutas | No existe en encabezado Cloud. | No debe duplicarse. | Reservado para fase de Rutas. |
| `products[]` | `items[]` | Adaptar cada línea. | Véase campos siguientes. | RPC transaccional única. |
| `productId` legacy | `productId` | Resolver `ProductMaster.supabaseId`. | `LEGACY-*` no es válido. | Bloquear sin correspondencia Cloud. |
| `name` | `productName` snapshot | Servidor lo obtiene del catálogo. | Texto local deja de ser input. | Mostrar respuesta confirmada. |
| `category` | — | Campo de presentación legacy. | Se elimina del contrato Cloud. | Derivar de UI solo si aún se necesita. |
| `requested` | — | Duplicado de `jabas`. | Ninguna funcional. | Eliminar del adaptador Cloud. |
| `jabas` | `crates` | Renombrado; entero positivo. | Ninguna si es válido. | Mapeo directo. |
| `density` | `birdsPerCrate` | Renombrado; debe ser entero 1–15. | Legacy admite decimales, incluso `0.85`. | Cambiar input/validación en 6C.3; no redondear silenciosamente. |
| `selectedWeight` | `requestedMinWeight` y `requestedMaxWeight` | El legacy solo tiene un peso. | No representa un rango solicitado. | Añadir mínimo y máximo en 6C.3; migración de valores previos queda pendiente. |
| `unit` | — | Siempre implícito en jabas. | Texto de presentación. | No enviar. |
| `price` | `pricePerKg` | Renombrado. | Legacy admite cero; Cloud no. | Validar `> 0`. |
| subtotal local | `referenceAmount` | Fórmula PostgreSQL. | El cálculo legacy omite peso. | Solo preview; reemplazar por respuesta. |
| total local | `referenceTotal` | Suma confirmada por PostgreSQL. | Fórmula y moneda legacy divergen. | Mostrar `referenceTotal` Cloud en `PEN`. |
| cantidad líneas | `itemCount` | Derivado servidor. | Ninguna. | Usar respuesta Cloud. |
| total jabas | `totalCrates` | Derivado servidor. | Ninguna. | Usar respuesta Cloud. |
| — | `commercialVersion` | Devuelto por PostgreSQL. | No existe en legacy. | Conservar con entidad/formulario de edición. |
| — | `syncedCommercialVersion`, `syncStatus` | Derivados del contrato Cloud. | No existe equivalente fiable. | Solo lectura hasta puente. |
| — | auditoría y cancelación | Servidor. | Legacy no tiene historial. | Mostrar cuando la fase lo requiera. |

### Reglas de identidad para la integración

- `supabaseId` será la identidad React y argumento de `getById`/updates.
- `code` será el identificador comercial visible y el futuro enlace humano con
  Rutas.
- no se comparará por índice, nombre ni posición;
- no se generarán UUID, `PED-*` ni IDs de línea en frontend;
- líneas existentes enviarán su `item.id`; líneas nuevas omitirán `id`;
- la UI de Compras, el detalle, la edición, ProductList y los formularios de
  Rutas deberán dejar de asumir que `order.id` es a la vez UUID y código.

Hoy todavía se compara:

- pedido por `id`;
- producto por `productId`, nombre y, en tablas/formularios, índice;
- proveedor por `supplierId` o nombre;
- transportista por nombre;
- línea de ruta por `productName`;
- carga real por índice dentro de objetos `realLoads`/`realPrices`.

## 6. Permisos y selección de proyección

### Contrato Cloud aprobado

| Rol | Lectura | Escritura en esta fundación |
|---|---|---|
| Administrator | Operativa, que incluye datos comerciales. | Create/update comercial y update logística. |
| Buyer | Solo comercial. | Create/update comercial. |
| T1 programmer | Operativa con los datos comerciales necesarios. | Update logística. |
| Driver | Ninguna proyección de Pedidos. | Ninguna. |

### Comportamiento legacy observado

- Administrator entra a Compras, ve y ejecuta create/edit, carga real,
  Traslado y Rutas.
- Buyer entra a Compras y crea/edita, pero su formulario recibe granja, zona,
  transportista y destino. Esto contradice la separación Cloud.
- T1 no puede entrar a `compras`; consume pedidos dentro de `traslado` y
  `programacion`. El botón “Sincronizar Carga” existe para T1 en Compras, pero
  esa ruta no está autorizada, por lo que normalmente es inalcanzable.
- Driver no accede a Compras; `Mi Carga` opera sobre rutas legacy.
- `handleCreateOrder`, `handleConfirmRealLoad` y handlers de Rutas no validan
  rol internamente. Su protección principal es navegación/visibilidad.
- la cabecera de Compras muestra “Nuevo pedido” sin condición propia, aunque el
  módulo solo permite Admin/Buyer.

### Selección futura de hooks

| Rol | Hook habilitado | Hook deshabilitado | Motivo |
|---|---|---|---|
| Buyer | `useCommercialPurchaseOrders` | Operativo | Evita recibir logística. |
| T1 | `useOperationalPurchaseOrders` | Comercial | La proyección operativa ya incluye lo comercial necesario. |
| Administrator | `useOperationalPurchaseOrders` | Comercial | Una sola consulta cubre la pantalla completa; no se justifica duplicar listados. |
| Driver | Ninguno | Ambos | Sin acceso en esta fase. |

La selección se hará una vez, en el contenedor de página, usando rol
normalizado y `enabled`. No se llamarán condicionalmente hooks: ambos pueden
declararse, pero solo el correspondiente tendrá `enabled=true`.

La navegación actual todavía restringe `compras` a Administrator y Buyer; por
lo tanto, habilitar `useOperationalPurchaseOrders` no vuelve accesible la
pantalla para T1. Como decisión provisional de 6C.4, `t1_programmer` accederá a
la superficie operativa de Pedidos desde `compras`. Ese checkpoint incluirá un
cambio controlado en `src/config/navigation.ts`: T1 recibirá únicamente la
proyección operativa y acciones de edición logística, nunca create/update
comercial. Administrator usará la proyección operativa con sus acciones
comerciales y logísticas; Buyer conservará exclusivamente la proyección
comercial y Driver seguirá sin acceso. La RPC seguirá siendo la autoridad y
este acceso no conectará Pedidos con Rutas legacy. Esta decisión debe
confirmarse antes de implementar 6C.4, pero no bloquea la lectura de 6C.2.

## 7. Formulario, catálogos y validaciones

### Formulario legacy real

El modal contiene:

- fecha de despacho;
- proveedor activo, con conservación visual del proveedor histórico inactivo;
- granja y zona autocompletadas;
- transportista activo o histórico;
- destino entre `Planta Norte`, `Planta Sur` y `Centro Faenado`;
- varias líneas con producto, jabas, densidad, peso único, precio y subtotal;
- agregar, sustituir o eliminar líneas;
- cancelación cerrando el modal;
- guardado mediante `alert` y mutación local síncrona.

Los defaults de apertura son Pollo Hembra y Pollo Macho normalizados contra el
catálogo. El estado inicial declarado también contiene Gallina, pero los
botones principales reemplazan las líneas al abrir. Los productos se resuelven
por código legacy o nombre; una línea histórica inexistente conserva una
opción “Legacy/Eliminado”.

### Adaptación a `CreatePurchaseOrderCommercialInput`

```text
dispatchDate <- newOrderDate
supplierId   <- SupplierMaster.supabaseId
items[]:
  productId          <- ProductMaster.supabaseId requerido
  crates             <- jabas
  birdsPerCrate      <- densidad convertida a input entero, sin redondeo oculto
  requestedMinWeight <- nuevo campo de mínimo solicitado
  requestedMaxWeight <- nuevo campo de máximo solicitado
  pricePerKg         <- precio
  displayOrder       <- posición estable 0..N-1
```

Granja, zona, transportista y destino no pertenecen al create comercial.
Código, snapshots, moneda, importes, versiones, auditoría y estado tampoco se
envían.

### Adaptación a `UpdatePurchaseOrderCommercialInput`

Además del payload anterior:

- `purchaseOrderId` toma `order.supabaseId`;
- `expectedCommercialVersion` toma `order.commercialVersion`;
- cada línea existente conserva `item.id`;
- una línea nueva omite `id`;
- el frontend no incrementa la versión;
- al resolver, toda la entidad se reemplaza por la respuesta confirmada.

### Catálogos Cloud

- Productos: usar `ProductMaster.supabaseId`, `activo`, `pesoMin` y `pesoMax`.
- Proveedores: usar `SupplierMaster.supabaseId`; el código visible permanece
  `id_proveedor`.
- Granjas: filtrar `FarmMaster.supplierSupabaseId` por el proveedor del pedido
  y seleccionar `FarmMaster.supabaseId`.
- Transportistas: seleccionar `CarrierMaster.supabaseId`.
- los nombres/códigos visibles son display; no son claves de RPC;
- un catálogo en carga o error debe deshabilitar únicamente el selector
  afectado y ofrecer reintento seguro;
- un maestro inactivo ya asociado puede mostrarse como histórico según el
  contrato; no debe aparecer como nueva opción.

### Clasificación de validaciones

#### A. Mantener en UI por experiencia

- pedido con al menos una línea;
- selección visible de proveedor y producto;
- jabas enteras positivas;
- aves por jaba enteras entre 1 y 15;
- pesos positivos, mínimo no mayor al máximo;
- precio por kg positivo;
- productos no repetidos;
- mensajes por línea y resumen antes de submit;
- longitud visible de destino en logística;
- confirmación de cancelación de formulario con cambios;
- indicadores de catálogo vacío/inactivo y controles deshabilitados;
- prevención de doble submit mediante `isMutating`.

#### B. Autoridad de PostgreSQL

- usuario activo, rol y permisos;
- proveedor activo para una nueva relación;
- producto existente/activo y rango configurado;
- pesos dentro del snapshot;
- producto y `displayOrder` únicos;
- constraints numéricos;
- snapshots;
- `referenceAmount`/`referenceTotal`;
- identidad y código;
- `commercialVersion` y conflictos;
- granja perteneciente al proveedor;
- transportista/granja activos para relaciones nuevas;
- estados completado/cancelado.

La UI puede anticipar estas reglas, pero siempre procesa la entidad o el error
confirmado por la RPC.

#### C. Retirar posteriormente del flujo Cloud

- generación local de `PED-*`;
- generación `LEGACY-*`;
- `localStorage` como persistencia de Pedidos;
- subtotal/total local como fuente de verdad;
- `status` inventado o escrito desde UI de Compras;
- `routesAsigned` embebido;
- resolución por nombre;
- modificación de carga real sobre `order.products`;
- campos logísticos dentro del formulario Buyer.

## 8. Totales

### Cálculos actuales

| Valor | Implementación legacy |
|---|---|
| Total jabas | `getOrderTotalJabas`: suma `jabas || requested`. |
| Programado | Suma `Route.loadLines.programmedJabas` por `orderId`. |
| Real | Suma `realJabas` de rutas no programadas/canceladas. |
| Pendiente | `max(0, pedido - programado/real)`. |
| Subtotal de línea | `jabas × density × price`. |
| Total estimado | Suma de subtotales; muestra `$`. |
| Peso | `selectedWeight` se valida, pero no participa en el importe. |
| Aves | No hay total explícito; sería jabas × densidad. |

Cloud calcula:

```text
referenceAmount =
  round(crates × birdsPerCrate × requestedMinWeight × pricePerKg, 2)
referenceTotal = suma de referenceAmount
```

Los cálculos UI pueden mantenerse como preview inmediata siempre que usen la
misma fórmula y muestren `S/`/`PEN`. Nunca se persisten ni deciden el éxito. Al
crear o editar, la UI debe sustituir previews, totales y líneas por la entidad
devuelta por PostgreSQL.

Cantidad programada, real, disponible y excedida seguirán perteneciendo al
dominio de Rutas, no al total comercial confirmado de Pedidos.

## 9. Estados de UI y errores

### Estado legacy → hook

| Necesidad | Legacy | Fuente futura |
|---|---|---|
| Carga inicial | No existe | `status`, `isLoading`, `hasLoaded`. |
| Error de lectura | No existe | `error`. |
| Vacío | Tabla sin fila especial | `hasLoaded && status === "success" && orders.length === 0`. |
| Refresco | Botones decorativos | `refresh`. |
| Guardando | No existe | `mutationStatus`, `isMutating`. |
| Error de escritura | `alert` | `mutationError`. |
| Limpiar error | Cierre/alert | `clearMutationError`. |
| Éxito | Cierre inmediato | `mutationStatus === "success"` y entidad confirmada. |
| Modal | `showOrderModal` | Estado local de página/modal. |
| Edición | `editingOrder` | `supabaseId` + entidad/draft versionado. |
| Filtros | `searchQuery`; select inerte | Estado local de página. |

`status` y `mutationStatus` deben mostrarse por separado: un refresh fallido
después de create no convierte la creación en fallida. Una lista vacía es un
resultado válido, no error.

### Tratamiento provisional de errores

| Código | Mensaje/acción propuesta |
|---|---|
| `unavailable` | “Pedidos Cloud no está disponible en este modo.” Mantener pantalla mock cuando corresponda. |
| `connection` | Indicar problema de conexión y ofrecer `refresh`; conservar datos visibles/draft. |
| `unauthenticated` | Informar sesión expirada y dejar que Auth gestione reingreso. |
| `forbidden` | Informar falta de permiso; no ocultar como conexión. |
| `invalid_response` | Error seguro de datos; ofrecer recarga y registrar diagnóstico técnico fuera de UI. |
| `invalid_supplier` | Solicitar seleccionar un proveedor válido/activo y refrescar catálogo. |
| `invalid_product` | Marcar la línea y refrescar Productos. |
| `inactive_product` | Conservar draft; exigir sustituir el producto para nueva relación. |
| `duplicate_product` | Marcar líneas duplicadas; no reenviar automáticamente. |
| `requested_weight_out_of_range` | Mostrar rango confirmado y mantener los valores ingresados. |
| `commercial_version_conflict` | Informar cambio remoto; no retry; ofrecer recargar con `getById`. |
| `logistics_version_conflict` | Igual que el conflicto comercial, en modal logístico. |
| `already_completed` | Cerrar escritura, conservar draft y ofrecer recargar detalle. |
| `already_cancelled` | Bloquear escritura y recargar estado confirmado. |
| `unknown` | Mensaje seguro general y reintento explícito del usuario. |

También deben mapearse de forma coherente los códigos ya existentes
`invalid_id`, `invalid_dispatch_date`, `invalid_farm`,
`farm_supplier_mismatch`, `invalid_carrier`, `invalid_destination`,
`invalid_items`, `empty_items`, `missing_product_weight_range`,
`invalid_crates`, `invalid_birds_per_crate`, `invalid_requested_weight`,
`invalid_price_per_kg`, `invalid_commercial_version`, `no_result` y
`code_sequence_exhausted`.

## 10. Edición y versiones

El legacy no conserva una versión. `editingOrder` solo guarda los campos
visibles; un refactor que copie esos campos a un draft sin
`commercialVersion` perdería la protección de concurrencia.

Contrato futuro:

1. abrir edición desde una entidad confirmada;
2. guardar `supabaseId` y `commercialVersion` junto al draft, fuera de inputs
   editables;
3. enviar esa versión como `expectedCommercialVersion`;
4. no incrementarla en frontend;
5. tras éxito, reemplazar la entidad completa por la respuesta;
6. tras conflicto, mantener draft y versión originales;
7. informar que el pedido cambió;
8. ofrecer `getById(supabaseId)` para revisar la versión nueva;
9. permitir al usuario decidir si descarta o readapta su draft;
10. no hacer retry automático.

La misma versión comercial protege `updateLogistics`; el modal operativo debe
capturar la versión de la entidad operativa que lo abrió.

## 11. Dependencias y decisiones estructurales de Rutas

### Usos actuales

- `Route.orderId` apunta a `PurchaseOrder.id`;
- `routesAsigned` se añade/quita al guardar o eliminar rutas;
- el listado Traslado lee todos los pedidos legacy;
- crear ruta copia proveedor a punto de carga y destino;
- `Route.loadLines` copia nombre, categoría, jabas, densidad, peso y precio;
- asignado y pendiente se calculan por nombre de producto;
- crear una ruta bloquea hoy cantidades mayores al pendiente;
- completar ruta puede escribir `order.status`;
- “Sincronizar carga” puede sobrescribir jabas/precio del pedido y marcarlo
  `Completa`;
- estados `Programado`, `Parcial`, `Completado` y `Con diferencia` se derivan
  localmente desde rutas;
- no existe validación que bloquee una ruta para un pedido de día anterior;
- no existe relación Cloud ni transacción entre pedido y ruta.

### Decisión A: cardinalidad

```text
purchase_order 1 ─── N routes
route          N ─── 1 purchase_order
```

Cada ruta pertenece exactamente a un pedido. No se diseñará many-to-many,
porque mezclar pedidos en una ruta contaminaría cantidades, estado,
concurrencia y auditoría.

### Decisión B: fecha

La creación de ruta debe bloquearse si:

```text
purchase_order.dispatch_date <
fecha operativa actual en America/Lima
```

Se permiten pedidos de hoy y futuros hasta otra decisión. Esta regla pertenece
al futuro puente/Rutas y no se implementará dentro de Pedidos 6C.

La futura RPC de creación de Rutas —o una frontera servidor confiable que se
defina para esa operación— será la autoridad y calculará la fecha operativa en
`America/Lima`. No usará UTC puro ni dependerá del reloj, locale o zona horaria
del navegador. La UI podrá anticipar el bloqueo por experiencia de usuario,
pero esa validación visual nunca sustituirá la validación servidor. No se fija
todavía un nombre definitivo de RPC.

### Decisión C: exceso de cantidades

Se permitirá superar lo pedido:

- mostrar pedido, asignado, disponible, nueva cantidad y excedente;
- advertir y solicitar confirmación;
- no bloquear;
- PostgreSQL no impondrá `assigned <= ordered`.

La validación legacy actual hace lo contrario: agrega un error cuando
`programmedJabas > pending`. Debe cambiar solo en la fase de Rutas autorizada,
no en 6C.

## 12. Estrategia de aislamiento de Rutas

La convivencia más segura es mantener dos dominios explícitos durante 6C:

```text
Pantalla Compras en modo Cloud
  └── entidades Cloud + hooks Cloud

Traslado / Programación / Mi Carga
  └── orders legacy + routes legacy + localStorage
```

Reglas de aislamiento:

- no alimentar Rutas con `CommercialPurchaseOrder` u
  `OperationalPurchaseOrder` todavía;
- no convertir ni escribir entidades Cloud dentro de `STORAGE_KEYS.ORDERS`;
- no retirar `orders` ni `routesAsigned` de `App.tsx` durante 6C.2–6C.4;
- no cambiar handlers de asignación, carga, estados o eliminación de rutas;
- no derivar `operationalStatus` Cloud desde rutas legacy;
- no sincronizar automáticamente Cloud ↔ legacy;
- no crear pedidos Cloud de QA hasta disponer del puente operativo autorizado;
- ProductList, `isSupplierUsed` e `isCarrierUsed` seguirán consumiendo pedidos
  legacy hasta definir para cada uno una fuente Cloud o RPC específica que no
  dependa de nombres;
- el corte de fuente de la pantalla Compras será por modo, pero el estado
  legacy seguirá vivo para Rutas y los demás consumidores legacy;
- no escribir entidades Cloud en `orders` para sostener esos indicadores;
- retirar `orders` únicamente cuando ProductList, `isSupplierUsed`,
  `isCarrierUsed` y Rutas hayan sido reemplazados o aislados explícitamente.

Esto evita una doble fuente editable para el mismo pedido: durante la
transición, los pedidos Cloud visibles no deben ser copias editables en Rutas
legacy. La futura fase 6E deberá crear el enlace explícito por UUID/código y
definir la activación transaccional.

## 13. Activación y checkpoints 6C.2–6C.6

### Activación

Se reutilizará el mecanismo actual:

```text
VITE_AUTH_MODE === "supabase"
+ VITE_SUPABASE_URL
+ VITE_SUPABASE_PUBLISHABLE_KEY
```

`isPurchaseOrdersSupabaseMode()` ya expresa esa condición. No se introducirá
un segundo feature flag. En mock, la UI legacy y `localStorage` seguirán
funcionando. En Supabase, la página elegirá la proyección por rol y los hooks
deshabilitados no harán solicitudes.

### 6C.2 — Lectura Cloud extraída

- crear página/lista/resumen Cloud;
- integrar solo lectura, refresh, loading, error y vacío;
- elegir hook por rol;
- mantener la UI mock legacy;
- no habilitar create/update Cloud ni dejar accesible create/update legacy
  desde la pantalla Cloud;
- en modo Supabase, `App.tsx` no entregará `onOpenNewOrderModal` a
  `AppSidebar`, por lo que “Nueva Solicitud” legacy no aparecerá;
- `AppSidebar.tsx` no necesita modificarse: la prop ya es opcional;
- en modo mock/legacy se conserva la entrada existente;
- no tocar Rutas.

Commit reversible: retirar el montaje Cloud devuelve la pantalla anterior.

### 6C.3 — Formulario comercial Cloud

- integrar catálogos Cloud de productos y proveedores;
- adaptar create/update comercial;
- añadir pesos mínimo/máximo y aves por jaba enteras;
- manejar `commercialVersion`, conflictos y errores;
- usar entidad confirmada y totales PostgreSQL;
- mantener logística fuera del Buyer;
- no tocar Rutas.

### 6C.4 — Logística operativa

- formulario Admin/T1 para granja, transportista y destino;
- habilitar de forma controlada `compras` para `t1_programmer` en
  `src/config/navigation.ts`;
- filtrar granjas por proveedor;
- conservar relaciones históricas inactivas;
- integrar `updateLogistics` y conflictos;
- Admin/T1 usan proyección operativa; Buyer nunca la recibe;
- T1 solo ve acciones logísticas y no recibe create/update comercial;
- este acceso no usa ni modifica el módulo legacy de Rutas.

### 6C.5 — Retirada controlada de la pantalla legacy

- eliminar `orders` legacy como fuente de la pantalla Compras en Supabase;
- mantener el estado legacy aislado mientras lo necesiten ProductList,
  `isSupplierUsed`, `isCarrierUsed` o Rutas;
- retirar formulario/modal legacy de Compras en Supabase;
- migrar cada consumidor legacy a una fuente Cloud o RPC específica antes de
  retirar `orders`;
- no sincronizar Cloud hacia `orders` como solución provisional;
- evitar props Cloud hacia Rutas;
- documentar el punto único de convivencia temporal.

### 6C.6 — QA de Pedidos Cloud

- matriz de roles y proyecciones;
- responsive/mobile, focus y controles;
- estados carga/error/vacío/éxito;
- create/update y conflictos;
- catálogos activos/inactivos;
- builds mock/Supabase;
- regresión de Rutas legacy;
- gating de la entrada legacy en modo Supabase;
- navegación de T1 y ausencia de acciones comerciales para ese rol;
- confirmar ausencia de DML directo y de IDs locales.

## 14. Plan de archivos

### Estructura propuesta

```text
src/features/purchaseOrders/
├── PurchaseOrdersPage.tsx
├── PurchaseOrderList.tsx
├── PurchaseOrderSummary.tsx
├── PurchaseOrderCommercialFormModal.tsx
├── PurchaseOrderLogisticsModal.tsx
├── purchaseOrderUiAdapters.ts
├── purchaseOrderPermissions.ts
└── purchaseOrderMessages.ts
```

### Cambios por checkpoint

| Checkpoint | Crear | Modificar |
|---|---|---|
| 6C.2 | `PurchaseOrdersPage.tsx`, `PurchaseOrderList.tsx`, `PurchaseOrderSummary.tsx`, `purchaseOrderPermissions.ts`, `purchaseOrderMessages.ts` | `App.tsx` para montar la página por modo/rol y no entregar `onOpenNewOrderModal` en modo Supabase. `AppSidebar.tsx` no cambia. |
| 6C.3 | `PurchaseOrderCommercialFormModal.tsx`, `purchaseOrderUiAdapters.ts` | Página/lista/mensajes para create/update comercial Cloud. |
| 6C.4 | `PurchaseOrderLogisticsModal.tsx` | Página/lista/adapters/mensajes y `src/config/navigation.ts` para habilitar de forma controlada `compras` a T1. |
| 6C.5 | Extracciones específicas solo si se justifican | `App.tsx`, `ProductList.tsx` y los consumidores `isSupplierUsed`/`isCarrierUsed`; conservar Rutas legacy. |
| 6C.6 | Tests/harness según infraestructura disponible | Solo correcciones verificadas de los componentes 6C. |

Reutilizable:

- shell visual, estilos, iconos y patrones accesibles actuales;
- helpers Cloud, hooks y catálogos existentes;
- conceptos de tabla, detalle expandible y búsqueda;
- fórmula de preview, corregida para igualar PostgreSQL.

Debe adaptarse o sustituirse:

- JSX embebido de Compras;
- modal create/edit legacy;
- modal de carga real como acción de pedido;
- identidad por `id`, nombre o índice;
- filtros sin estado;
- KPIs con moneda/fórmula legacy;
- callback global de sidebar;
- dependencia de ProductList con pedidos por nombre.

Los componentes de Rutas no se extraen en 6C solo para “limpiar” código; se
mantienen estables hasta su checkpoint propio.

## 15. Riesgos

| Riesgo | Probabilidad | Impacto | Mitigación | Checkpoint |
|---|---|---|---|---|
| Pérdida de pedidos legacy | Media | Alta | No borrar ni reescribir `aveliza_orders`; mantener fallback mock. | 6C.2–6C.5 |
| Doble fuente de verdad o modal legacy activo durante lectura Cloud | Alta | Alta | Separar pantalla Cloud de Rutas legacy, omitir `onOpenNewOrderModal` en Supabase y no sincronizar implícitamente. | 6C.2–6C.5 |
| Mezcla comercial/operativa | Alta | Alta | Proyección/hook por rol y modales separados. | 6C.2–6C.4 |
| Conflicto de versión oculto | Media | Alta | Enviar versión cargada, no retry, conservar draft y recargar explícitamente. | 6C.3–6C.4 |
| Rutas rotas | Alta | Alta | No cambiar `orders`, `routesAsigned` ni handlers de Rutas en 6C inicial. | Todos |
| Fecha operativa validada solo visualmente o con zona incorrecta | Media | Alta | RPC/frontera servidor calcula `America/Lima`; la UI solo anticipa y se prueban bordes. | Fase Rutas/6E |
| Permisos solo visuales | Alta | Alta | RPC como autoridad; permisos UI centralizados por operación. | 6C.2–6C.4 |
| Navegación T1 inaccesible o con acciones comerciales | Alta | Alta | Cambio controlado de `navigation.ts` en 6C.4, proyección operativa y botones logísticos por rol. | 6C.4 |
| Consumidores indirectos de `orders` rotos | Media | Alta | Mantener `orders` hasta migrar ProductList, `isSupplierUsed`, `isCarrierUsed` y Rutas a fuentes explícitas. | 6C.5/6E |
| Catálogo inactivo/histórico | Media | Media | Separar nueva selección de conservación histórica. | 6C.3–6C.4 |
| Cálculos y moneda divergentes | Alta | Alta | Cloud muestra siempre `PEN` y usa importes PostgreSQL; no interpreta `$` legacy como USD ni convierte moneda. | 6C.3/migración de datos |
| Ruptura del modo mock | Media | Alta | Reusar modo existente; builds y QA de ambos modos por checkpoint. | Todos |
| Create exitoso + refresh fallido | Media | Media | Mantener éxito de mutación, mostrar error de lectura y permitir refresh manual. | 6C.3 |
| `App.tsx` demasiado acoplado | Alta | Media | Extracción incremental con props pequeñas y commits reversibles. | 6C.2–6C.5 |
| Resolución por nombre ambiguo | Alta | Alta | UUID Cloud obligatorio en adaptadores y selects. | 6C.3–6C.4 |
| Densidad decimal legacy | Alta | Alta | Input entero 1–15; no redondear datos legacy silenciosamente. | 6C.3 |
| Peso único legacy | Alta | Media | Añadir rango solicitado y definir política para históricos. | 6C.3 |
| Exceso de rutas bloqueado | Alta | Media | Mover cambio a fase Rutas con advertencia/confirmación. | 6E/Rutas |

## 16. Criterios de aceptación futuros

- Buyer solo llama y recibe la proyección comercial.
- en 6C.4, T1 puede navegar a Pedidos desde `compras`, solo obtiene la
  proyección operativa y solo dispone de acciones logísticas;
- T1 no crea ni edita datos comerciales y no necesita entrar al módulo legacy
  de Rutas para editar logística;
- Administrator usa la proyección operativa con sus acciones permitidas;
  Driver no llama ningún hook de Pedidos;
- Administrator no ejecuta listados comercial y operativo duplicados.
- en modo Supabase, la pantalla muestra pedidos Cloud, “Nueva Solicitud”
  legacy no aparece y ningún handler create/update legacy queda accesible
  desde Compras;
- ningún UUID, código `PED-*` o ID de línea se genera localmente.
- todas las claves de RPC son `supabaseId`; `code` es solo comercial/display.
- create/update envían una RPC transaccional y usan la entidad confirmada.
- `referenceAmount`, `referenceTotal` y `totalCrates` vienen de PostgreSQL.
- previews usan la misma fórmula y moneda `PEN`, pero no son autoridad.
- toda entidad, preview e importe confirmado Cloud se muestra como `PEN`; el
  símbolo `$` legacy no se interpreta como USD ni se convierte automáticamente;
- `expectedCommercialVersion` procede del pedido cargado.
- los conflictos conservan el draft, no hacen retry y ofrecen recarga.
- una lista vacía se presenta como estado válido.
- errores de lectura y mutación se muestran por separado.
- `isMutating` evita doble submit.
- catálogos se resuelven por UUID y no por nombre.
- productos/proveedores/granjas/transportistas inactivos no se ofrecen como
  relaciones nuevas; históricos válidos pueden conservarse.
- el formulario Buyer no contiene granja, zona, transportista ni destino.
- no existe `.from().insert/update/delete` en la UI/repositorio de Pedidos.
- build mock y build Supabase funcionan en cada checkpoint.
- Rutas legacy, `routesAsigned`, Mi Carga y `localStorage` no cambian durante
  6C.2–6C.4.
- `orders` legacy no se elimina mientras ProductList, `isSupplierUsed`,
  `isCarrierUsed` o Rutas sigan consumiéndolo.
- no se crean pedidos Cloud reales antes del puente/QA autorizado.
- la futura ruta tiene exactamente un pedido, permite exceso con advertencia y
  su RPC/frontera servidor bloquea pedidos anteriores a la fecha operativa
  calculada en `America/Lima`, sin depender del navegador.

## 17. Preguntas pendientes reales

### Antes de 6C.2

No queda una pregunta funcional adicional. Sí es obligatorio implementar y
verificar el gating de `onOpenNewOrderModal` al ejecutar 6C.2.

### Antes de 6C.3

1. ¿Qué UUID o códigos canónicos identificarán inequívocamente Pollo Macho y
   Pollo Hembra para precargar líneas?
2. ¿Cómo se tratarán los pedidos legacy cuyo `density` es decimal o menor que
   1, dado que Cloud exige aves por jaba enteras entre 1 y 15?
3. ¿Cómo se migrará un `selectedWeight` único al rango
   `requestedMinWeight`/`requestedMaxWeight` sin inventar información?
4. ¿Qué mecanismo persistirá el draft durante la resolución manual de un
   conflicto de versión?

### Antes de 6C.4

5. Confirmar el cambio controlado de `src/config/navigation.ts` que permitirá a
   T1 entrar a `compras` con proyección operativa y sin acciones comerciales.
6. ¿Los tres destinos legacy seguirán como sugerencias de texto o habrá un
   catálogo aprobado?

### Puede esperar a Rutas

7. ¿Cuál será el identificador técnico del enlace Rutas–Pedidos: UUID de pedido
   más `code` de display, y dónde se persistirá en la ruta?
8. ¿Qué instante define la fecha operativa actual de `America/Lima` para
   operaciones nocturnas o turnos cruzados y cómo lo implementará la futura
   frontera servidor?
9. ¿Cuándo se implementarán las RPC de sincronización, estados y cancelación
   que la fundación dejó para el puente?

### Migración de datos y consumidores legacy

10. ¿Qué plan de migración o archivo histórico se aplicará a los tres seeds y
    a los pedidos existentes en `aveliza_orders`?
11. ¿Cómo se tratarán los importes legacy sin `currency`, cuyo símbolo `$` no
    prueba que sean USD, frente a Cloud fijado en `PEN`?
12. ¿Cuándo ProductList, `isSupplierUsed` e `isCarrierUsed` dejarán de depender
    de `orders` legacy y qué fuentes Cloud o RPC específicas determinarán cada
    relación de uso?
