# Spec — Purchase Orders

Ver también: [../PURCHASE_ORDERS.md](../PURCHASE_ORDERS.md) (detalle) · [../BUSINESS_RULES.md](../BUSINESS_RULES.md)

**Problem.** El negocio necesita registrar acuerdos comerciales con proveedores (qué producto, cuánto, a qué precio, para cuándo) de forma separada de cómo se ejecuta logísticamente el traslado.

**Business requirements.** Ver [BUSINESS_RULES.md §Pedidos de Compra](../BUSINESS_RULES.md#pedidos-de-compra-purchase-orders). Buyer administra el lado comercial; no administra logística de Ruta. Un Pedido puede cubrirse con múltiples Rutas (cobertura parcial).

**Non-functional requirements.** Concurrencia optimista (`commercial_version`) para evitar sobrescribir ediciones comerciales concurrentes.

**Roles.** administrator y t1_programmer: comercial + logística. buyer: solo comercial. driver: sin acceso.

**Acceptance criteria.**
- Crear un Pedido con líneas válidas (producto, jabas, rango de peso, precio) lo deja en `operational_status = 'unrouted'`.
- Una Ruta que cubre parcialmente el Pedido recalcula su `operational_status` automáticamente.
- `buyer` no puede ver ni editar farm/carrier/destino de ninguna Ruta asociada.
- `t1_programmer` nunca ve `price_per_kg` en `route_detail`.

**Data model impact.** `purchase_orders`, `purchase_order_items`. RPCs: `create_purchase_order_commercial`, `update_purchase_order_commercial`, `update_purchase_order_logistics`, `purchase_order_commercial_list/detail`, `purchase_order_operational_list/detail`, `purchase_order_latest_supplier_product_price`, `recompute_purchase_order_operational_status`.

**Security / RLS impact.** SELECT: administrator + t1_programmer + buyer. Toda escritura vía RPC — sin política de INSERT/UPDATE directa en la tabla.

**Offline impact.** Ninguno — Pedidos no forma parte del alcance offline (solo Mi Carga/Kilometraje del Chofer lo tienen).

**Migration impact.** Ya aplicado; ver `supabase/migrations/` para el historial (fundación + evoluciones posteriores de logística por Ruta).

**QA checklist.** Crear Pedido → cubrir con 2 Rutas parciales → verificar `operational_status` → verificar que buyer no ve farm/carrier/destino → verificar que t1_programmer no ve precios en el detalle de Ruta.

**Definition of Done.** Cumplido — funcionalidad en producción.
