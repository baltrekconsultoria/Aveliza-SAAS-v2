# Fundación Cloud proyectada: Pedidos de compra

> **Historical document.** Pre-migration technical schema projection ("No existe una migración de Pedidos aplicada a Cloud"). Also models farm/carrier/destino as Pedido-level fields, which changed — see [ROUTES_AND_LOGISTICS.md](ROUTES_AND_LOGISTICS.md). For the current source of truth see [docs/PURCHASE_ORDERS.md](PURCHASE_ORDERS.md) and [docs/DATABASE.md](DATABASE.md).

## Estado y alcance

Este es el contrato técnico previo a la migración. Proyecta `public.purchase_orders`
y `public.purchase_order_items`, pero no crea tablas, vistas, funciones,
secuencias ni datos. No existe una migración de Pedidos aplicada a Cloud.

## Tablas proyectadas

### `public.purchase_orders`

| Columna | Tipo PostgreSQL | Null | Default / constraint | Responsabilidad | Modifica |
|---|---|---:|---|---|---|
| `id` | `uuid` | No | PK, `gen_random_uuid()` | Identidad técnica | Servidor |
| `code` | `text` | No | Único, inmutable, `PED-*` | Identificador comercial | Trigger servidor |
| `dispatch_date` | `date` | No | Fecha válida | Comercial | Admin/Buyer RPC |
| `supplier_id` | `uuid` | No | FK `suppliers.id` | Relación vigente | Admin/Buyer RPC |
| `supplier_code_snapshot` | `text` | No | No vacío | Histórico | RPC servidor |
| `supplier_name_snapshot` | `text` | No | No vacío | Histórico | RPC servidor |
| `farm_id` | `uuid` | Sí | FK `farms.id` | Relación logística | Admin/T1 RPC |
| `farm_code_snapshot` | `text` | Sí | Consistente con `farm_id` | Histórico | RPC servidor |
| `farm_name_snapshot` | `text` | Sí | Consistente con `farm_id` | Histórico | RPC servidor |
| `farm_zone_snapshot` | `text` | Sí | Copia de `farms.zone` | Histórico | RPC servidor |
| `carrier_id` | `uuid` | Sí | FK `carriers.id` | Relación logística | Admin/T1 RPC |
| `carrier_code_snapshot` | `text` | Sí | Consistente con `carrier_id` | Histórico | RPC servidor |
| `carrier_name_snapshot` | `text` | Sí | Consistente con `carrier_id` | Histórico | RPC servidor |
| `destination` | `text` | Sí | Límite Unicode pendiente | Logística | Admin/T1 RPC |
| `currency_code` | `char(3)` | No | `'PEN'`, solo `PEN` | Moneda | RPC servidor |
| `operational_status` | `text` | No | Lista cerrada | Operación | Admin/T1 RPC o puente |
| `commercial_version` | `integer` | No | `1`, positivo | Concurrencia | RPC servidor |
| `synced_commercial_version` | `integer` | No | `0`, entre 0 y versión comercial | Sincronización | RPC de sync |
| `synchronized_at` | `timestamptz` | Sí | — | Auditoría sync | RPC de sync |
| `synchronized_by` | `uuid` | Sí | FK `auth.users.id` | Auditoría sync | RPC de sync |
| `cancelled_at` | `timestamptz` | Sí | Requerido si `cancelled` | Auditoría cancelación | RPC cancel |
| `cancelled_by` | `uuid` | Sí | FK `auth.users.id`, requerido si `cancelled` | Auditoría cancelación | RPC cancel |
| `cancellation_reason` | `text` | Sí | 1–500 caracteres Unicode si `cancelled` | Motivo histórico | RPC cancel |
| `created_at`, `updated_at` | `timestamptz` | No | Servidor | Auditoría | Trigger/RPC |
| `created_by`, `updated_by` | `uuid` | Sí | FK `auth.users.id` | Auditoría | Trigger/RPC |

`programmed_at` no se incluye: su significado depende aún de Rutas Cloud. La
cancelación sí incluye actor, fecha y razón desde la fundación porque es un
estado persistente; razón, fecha y actor serán nulos mientras no esté
`cancelled` y obligatorios al cancelar.

### `public.purchase_order_items`

| Columna | Tipo PostgreSQL | Null | Default / constraint | Responsabilidad | Modifica |
|---|---|---:|---|---|---|
| `id` | `uuid` | No | PK, `gen_random_uuid()` | Identidad técnica | Servidor |
| `purchase_order_id` | `uuid` | No | FK restrictiva | Pertenencia | RPC servidor |
| `product_id` | `uuid` | No | FK `products.id` | Relación vigente | RPC servidor |
| `product_code_snapshot` | `text` | No | No vacío | Histórico | RPC servidor |
| `product_name_snapshot` | `text` | No | No vacío | Histórico | RPC servidor |
| `configured_min_weight_snapshot` | `numeric(7,3)` | No | Positivo | Histórico | RPC servidor |
| `configured_max_weight_snapshot` | `numeric(7,3)` | No | Mayor o igual al mínimo | Histórico | RPC servidor |
| `crates` | `integer` | No | Mayor que cero | Comercial | Admin/Buyer RPC |
| `birds_per_crate` | `smallint` | No | Entre 1 y 15 | Comercial | Admin/Buyer RPC |
| `requested_min_weight` | `numeric(7,3)` | No | Positivo y dentro del snapshot | Comercial | Admin/Buyer RPC |
| `requested_max_weight` | `numeric(7,3)` | No | Positivo, dentro del snapshot y >= mínimo | Comercial | Admin/Buyer RPC |
| `price_per_kg` | `numeric(14,4)` | No | Mayor que cero | Comercial | Admin/Buyer RPC |
| `reference_amount` | `numeric(18,2)` | No | Calculado por servidor | Referencial | Generated/trigger |
| `display_order` | `integer` | No | No negativo, único por pedido | Presentación | RPC servidor |
| `created_at`, `updated_at` | `timestamptz` | No | Servidor | Auditoría técnica | Trigger/RPC |

Los items no duplican `created_by` ni `updated_by`: se escriben dentro de una
misma RPC transaccional de encabezado y la auditoría de este identifica la
operación. Si se requiere auditoría por línea, será una decisión posterior.

## Constraints conceptuales

La migración deberá expresar como SQL, con nombres de constraint estables, al
menos lo siguiente:

- unicidad de `code`; formato `PED-[0-9]{6,}` y no solo ceros;
- `dispatch_date` no nula;
- proveedor obligatorio y snapshots de proveedor no vacíos;
- `currency_code = 'PEN'`;
- `operational_status in ('unrouted', 'scheduled', 'partial', 'completed', 'cancelled')`;
- `commercial_version >= 1` y `0 <= synced_commercial_version <= commercial_version`;
- consistencia entre `cancelled` y fecha, actor y razón;
- límites con `char_length` para `destination` y razón. PostgreSQL cuenta
  caracteres, no bytes; el frontend debe aplicar la misma regla Unicode;
- un producto y un `display_order` únicos por pedido;
- jabas positivas; aves por jaba entre 1 y 15;
- rangos configurados positivos y mínimo menor o igual al máximo;
- pesos solicitados positivos, ordenados y dentro del snapshot;
- precio por kg positivo;
- `reference_amount` consistente con la fórmula del servidor.

La regla “un pedido tiene al menos un item” no puede garantizarse con una FK
simple. Se garantiza porque las únicas escrituras públicas son RPC
transaccionales que validan todos los items antes de crear o reconciliar el
encabezado; la migración puede añadir un constraint trigger diferido solo si
aporta una garantía adicional demostrable.

## Claves foráneas

| Tabla | FK | Acción al borrar |
|---|---|---|
| `purchase_orders` | `supplier_id → suppliers.id` | `ON DELETE RESTRICT` |
| `purchase_orders` | `farm_id → farms.id` | `ON DELETE RESTRICT` |
| `purchase_orders` | `carrier_id → carriers.id` | `ON DELETE RESTRICT` |
| `purchase_orders` | actores → `auth.users.id` | `ON DELETE SET NULL` para auditoría; la regla de cancelación debe admitir el actor histórico nulo solo si la política Auth lo permite |
| `purchase_order_items` | `purchase_order_id → purchase_orders.id` | `ON DELETE RESTRICT` |
| `purchase_order_items` | `product_id → products.id` | `ON DELETE RESTRICT` |

No habrá `CASCADE` público ni DELETE de aplicación.

## Código `PED`

La fundación proyecta una secuencia `bigint` independiente, sin `CYCLE`, y un
trigger `BEFORE INSERT` que genere `PED-000001`. El padding es mínimo: no
trunca `PED-1000000`. La generación usa `nextval`, admite huecos, no reutiliza
valores y no usa `MAX` ni `COUNT`.

El código será inmutable. `authenticated` no tendrá privilegios sobre la
secuencia; el trigger administrará el acceso y emitirá un error estable de
agotamiento. El formato y la seguridad seguirán el patrón de los catálogos
Cloud existentes, sin generación desde frontend.

## Cálculo del monto referencial

La expresión proyectada es:

```sql
round(
  crates::numeric
  * birds_per_crate::numeric
  * requested_min_weight
  * price_per_kg,
  2
)
```

PostgreSQL permite columnas generated `STORED` cuando la expresión usa solo la
fila actual y funciones inmutables. Esta fórmula usa aritmética `numeric` y
`round(numeric, integer)`, por lo que es candidata a `GENERATED ALWAYS AS (...)
STORED`; la migración debe comprobarlo mediante una prueba local del DDL antes
de consolidar el SQL. Si la plataforma o la expresión concreta no la aceptara,
la alternativa aprobada es un trigger `BEFORE INSERT OR UPDATE` que calcule el
campo y prohíba al cliente suministrarlo.

## Totales y contratos de lectura

`total_crates`, `reference_total`, `item_count` y el estado de sincronización
se derivarán, no se duplicarán inicialmente en el encabezado. La lectura podrá
usar vistas `security_invoker` o RPCs, pero Buyer no puede recibir columnas
logísticas.

Se proyectan dos contratos separados:

- `purchase_order_commercial_list` y `purchase_order_commercial_detail`: sin
  granja, zona, transportista, destino, `synchronized_by` ni internals de
  cancelación no necesarios.
- `purchase_order_operational_list` y `purchase_order_operational_detail`:
  todos los comerciales, logística, sincronización y auditoría operativa
  necesaria para Admin/T1.

Una vista por defecto puede eludir RLS; si se usa una, deberá declararse con
`security_invoker = true` y probarse por rol. De lo contrario, las RPC de
lectura devolverán proyecciones explícitas.

## RPC proyectadas

| RPC conceptual | Roles | Responsabilidad |
|---|---|---|
| `create_purchase_order_commercial(dispatch_date, supplier_id, currency_code, items)` | Admin, Buyer | Valida payload, snapshots, producto activo/rangos y crea encabezado e items. |
| `update_purchase_order_commercial(purchase_order_id, expected_commercial_version, dispatch_date, supplier_id, items)` | Admin, Buyer | Bloquea, comprueba versión, reconcilia items e incrementa versión. |
| `update_purchase_order_logistics(purchase_order_id, expected_commercial_version, farm_id, carrier_id, destination)` | Admin, T1 | Conserva comercial, valida relación granja-proveedor y crea snapshots. |
| `synchronize_purchase_order(purchase_order_id, expected_commercial_version)` | Admin, T1 | Fija versión sincronizada y actor/fecha solo si la versión coincide. |
| `set_purchase_order_operational_status(purchase_order_id, expected_commercial_version, new_status)` | Admin, T1 | Aplica transiciones autorizadas; el puente de Rutas será fuente de verdad para estados operativos. |
| `cancel_purchase_order(purchase_order_id, expected_commercial_version, reason)` | Buyer limitado, Admin, T1 | Verifica transición, rutas y razón; conserva la historia. |

Las firmas SQL finales pueden usar un item `jsonb` compuesto. Todas deben
validar estructura y totalidad de items antes de escribir, ejecutar en una
transacción, bloquear encabezado, verificar usuario activo y rol, preservar
campos ajenos al rol y devolver el pedido confirmado completo.

## Escritura y reconciliación de items

La primera versión recomienda diff por UUID para items existentes: inserta
líneas nuevas, actualiza las existentes y retira internamente las eliminadas.
Ese borrado solo existe dentro de la RPC privilegiada, tras validar el payload;
no equivale a exponer DELETE al frontend, no puede mover un item a otro pedido
y no puede dejar huérfanos.

Alternativamente, borrar y reinsertar todo el conjunto simplifica el código,
pero dificulta futuras referencias a items. Por ello no es la recomendación
inicial.

## RLS, ACL y defensa en capas

1. RLS habilitado en ambas tablas.
2. Sin DML directo de `authenticated`; las RPC son la única escritura.
3. Lecturas comercial y operativa separadas.
4. `GRANT` explícitos: no depender de exposición automática de Data API.
5. `anon` sin acceso y sin grants de tabla, secuencia ni función.
6. `service_role` no recibe grants públicos adicionales.
7. Una función `SECURITY DEFINER` solo se usará cuando sea necesaria para la
   transacción o para separar proyecciones; será propiedad de `postgres`, con
   `SET search_path = ''`, nombres completamente calificados, sin SQL dinámico,
   `auth.uid()`, perfil activo y rol explícito. Una función que no necesite
   privilegios elevados será `SECURITY INVOKER`.
8. `REVOKE EXECUTE` a `PUBLIC` y `anon`; `GRANT EXECUTE TO authenticated` solo
   en funciones públicas aprobadas.

RLS no oculta columnas: por eso Buyer debe leer exclusivamente su proyección
comercial. Las políticas y RPC no autorizan por metadatos de usuario editables.

## Matriz de RPC por rol

| Operación | Admin | Buyer | T1 | Driver |
|---|---:|---:|---:|---:|
| Crear comercial | Sí | Sí | No | No |
| Editar comercial | Sí | Sí | No | No |
| Editar logística | Sí | No | Sí | No |
| Sincronizar | Sí | No | Sí | No |
| Estado operativo | Sí | No | Sí | No |
| Cancelar | Sí | Regla limitada | Sí | No |
| Lectura comercial | Sí | Sí | Sí | No |
| Lectura operativa | Sí | No | Sí | No |

## Errores estables

El repositorio futuro debe mapear SQLSTATE o identificadores internos estables,
sin mostrar constraint, `detail`, `hint` ni stack crudos:

`invalid_id`, `invalid_dispatch_date`, `invalid_supplier`, `invalid_farm`,
`farm_supplier_mismatch`, `invalid_carrier`, `invalid_destination`,
`invalid_currency`, `invalid_operational_status`, `invalid_transition`,
`invalid_items`, `empty_items`, `duplicate_product`, `invalid_product`,
`inactive_product`, `missing_product_weight_range`, `invalid_crates`,
`invalid_birds_per_crate`, `invalid_requested_weight`,
`requested_weight_out_of_range`, `invalid_price_per_kg`,
`commercial_version_conflict`, `already_completed`, `already_cancelled`,
`cannot_cancel_with_routes`, `sync_version_conflict`, `unauthenticated`,
`forbidden`, `no_result`, `code_sequence_exhausted`, `connection`,
`unavailable` y `unknown`.

## Versionado

| Escenario | Resultado |
|---|---|
| Crear | `commercial_version = 1`; sincronizada `0`. |
| Primera sincronización | La versión sincronizada iguala a la comercial. |
| Editar un pedido sincronizado | Aumenta la comercial; la sincronizada conserva su valor y la lectura deriva `resync_required`. |
| Dos ediciones | Una confirma; la otra recibe `commercial_version_conflict`. |
| Sincronización concurrente | Falla si la versión esperada ya no coincide. |

## Índices y triggers proyectados

Índices iniciales justificados: código único, `dispatch_date`, `supplier_id`,
`farm_id`, `carrier_id`, `operational_status`, `purchase_order_id` y
`product_id` en items. Un compuesto para un listado frecuente solo se añadirá
si la consulta final lo justifica; no se agregarán índices especulativos.

Triggers proyectados: generación de código, `updated_at`, auditoría e
invariantes de cancelación. Los snapshots deben resolverse dentro de RPC contra
los maestros; nunca se aceptan como texto confiable del cliente.

## Integración con Rutas y activación

El puente futuro tendrá este contrato:

| Dirección | Regla |
|---|---|
| Cloud → legacy | Expone código `PED-*`, fecha, snapshot de proveedor, código/nombre de item, jabas, aves por jaba, pesos solicitados, precio por kg, monto referencial y estado operativo. |
| Legacy Rutas → Cloud | No modifica comercial; informa programación parcial/completa, sincroniza una versión exacta y cambia estado mediante RPC. No escribe `routesAsigned` en `purchase_orders`. |

La creación de tablas no activa la UI Cloud. La UI puede desarrollarse sin
sustituir el origen legacy, pero no se permitirán pedidos Cloud reales hasta
que puedan programarse. El cambio de fuente debe ser explícito y reversible
durante QA.

## Plan de implementación

1. **6A.1:** estos documentos.
2. **6A.2:** migración SQL.
3. **6A.3:** revisión y aplicación Cloud autorizada.
4. **6B:** tipos, repositorios y hooks.
5. **6C:** UI comercial.
6. **6D:** logística, detalle y sincronización.
7. **6E:** puente con Rutas.
