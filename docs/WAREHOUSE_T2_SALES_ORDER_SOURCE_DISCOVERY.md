# Warehouse T2 — Discovery de fuente de Pedido de Venta

## Confirmado

- El pesador parte de un Pedido de Venta externo.
- El Pedido de Venta proviene funcionalmente de Power Apps y hoy se visualiza en Power BI.
- Cada Pedido de Venta tiene un cliente, según la reunión con Data.
- T1 no es el pedido principal del pesador; permanece como contexto logístico/abastecimiento complementario.

## Hallazgo técnico del repositorio

- `src/features/power-bi/` solo embebe un reporte mediante iframe.
- `PUBLIC_POWER_BI_URL` es una URL de visualización.
- No existe actualmente un repository ni API de datos de Pedido de Venta.

Por ello no existe una vía programática confirmada para leer Pedidos de Venta. El iframe público de Power BI no es una API de datos.

## Pendiente descubrir

1. El datasource real de Power Apps: Dataverse, SharePoint, SQL, Excel, API u otro.
2. La tabla, lista o entidad exacta.
3. El identificador estable del Pedido de Venta.
4. El campo cliente.
5. Las líneas, productos y cantidades que necesita Pesadas.
6. La frecuencia de actualización.
7. La autenticación y acceso.
8. Si Aveliza leerá upstream directamente, mediante backend/Edge Function, o mediante réplica/sincronización a Supabase.
9. La relación entre Pedido de Venta y T1, camión y Ruta.

## No recomendado

Usar scraping del iframe de Power BI como fuente operativa.
