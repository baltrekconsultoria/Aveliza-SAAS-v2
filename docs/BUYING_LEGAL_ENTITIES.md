# RS_COMPRA — razones sociales compradoras

`RS_COMPRA` es la razón social del grupo Aveliza que realiza la compra o el pago. Es un dato comercial del `purchase_order`; no representa proveedor, granja, transportista ni destino.

El catálogo canónico es `public.buying_legal_entities`. Sus códigos `BLE-*` son estables, los registros no se eliminan por la aplicación y una baja se expresa con `is_active = false`. El catálogo inicial se cargará sólo con valores aprobados por negocio; esta fundación no inserta ejemplos históricos ni deduce valores desde los datos SaaS existentes.

`purchase_orders.buying_legal_entity_id` es la autoridad relacional y sus snapshots de código y nombre congelan el valor comercial seleccionado. Las RPC comerciales aceptan opcionalmente `buying_legal_entity_id`: en una edición, omitir la clave conserva la asignación; enviar `null` la elimina durante la transición; seleccionar otra entidad actualiza ambos snapshots y cuenta como un único cambio de `commercial_version`.

Al crear una ruta, el trigger de `routes` copia el id y snapshots desde el pedido. Después la ruta conserva esos valores aunque se renombre o inactive el catálogo, o cambie posteriormente el pedido. La fuente futura para `REG_ASIG_RUTA.RS_COMPRA` es `routes.buying_legal_entity_name_snapshot`, sin join vivo al catálogo.

Las órdenes y rutas existentes quedan deliberadamente con los tres campos `NULL`: no existe evidencia determinista para un backfill seguro.

## Integración de la aplicación durante la transición

El cliente de pedidos ya preserva el contrato RPC: `buying_legal_entity_id` se añade al payload de creación o edición sólo cuando su valor está definido. En actualización, `undefined` omite la clave y conserva la asignación; `null` queda reservado para una acción explícita de limpiar; un UUID cambia la razón social y permite que la RPC refresque los snapshots.

El detalle comercial admite snapshots `NULL` y también la ausencia temporal de esas claves mientras el remoto siga anterior a la migration, por lo que los pedidos históricos abren como **Sin asignar**.

El selector de **Razón social compradora** y la obligatoriedad para nuevos pedidos quedan bloqueados hasta aplicar la migration y regenerar `src/types/database.ts`: la tabla `public.buying_legal_entities` no está en los tipos Supabase generados actuales y no existe una RPC de catálogo tipada equivalente. No se usa `any`, casts ni tipos generados editados manualmente para sortearlo. Una vez regenerados los tipos, el selector debe cargar sólo registros `is_active = true`, enviar el UUID al crear y conservar la compatibilidad de pedidos históricos con `NULL`.
