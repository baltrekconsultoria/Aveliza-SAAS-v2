# Warehouse T2 — Discovery de fuente de Pedido de Venta

## Confirmado

- El pesador parte de un Pedido de Venta externo.
- El datasource es **SharePoint Lists**, alimentado por Power Apps.
- `TBR_CLIENTES` es la cabecera de Pedido de Venta y `TBR_CLIENTES_DETALLE` es el detalle.
- El modelo de Power BI auditado relaciona `TBR_CLIENTES[Título]` 1:* `TBR_CLIENTES_DETALLE[Título]`.
- El Power Query del PBIP auditado aplica `Table.Distinct(..., {"Título"})`. Aveliza no replicará ese dedupe silencioso en el dominio operacional: las duplicidades se diagnosticarán explícitamente.
- `Título` es el nombre visible/modelado utilizado en Power BI; `Title` es el nombre interno de SharePoint observado en el esquema.
- `TBR_CLIENTES.ID` es la identidad técnica externa y se mapea a `externalId`.
- `TBR_CLIENTES.Title` es la referencia funcional que relaciona el detalle y se mapea a `displayLabel`; no es la PK técnica de Aveliza.
- En la muestra moderna de 2026, la cabecera presenta unicidad de `Title` (30,000 registros/IDs/Titles únicos), pero SharePoint no impone ese constraint.
- **Confirmado por Data:** el flujo de Power Apps, conceptualmente, crea primero la cabecera y posteriormente la busca/edita. El patrón general está respaldado por recuerdo de Data; el detalle exacto de implementación no ha sido auditado en Power Apps.
- **Confirmado por Data:** en el histórico existen títulos repetidos e incluso blancos. Data indica que posteriormente modificó la lógica para evitar repeticiones.
- Existen excepciones vigentes de calidad de datos: Titles de detalle vacíos, relaciones en que la cabecera aún usa UUID mientras el detalle usa otra referencia y un huérfano adicional. Aveliza las detectará sin reparación automática.
- `Title` se consume literalmente como dato externo. No se genera, parsea ni repara a partir de ID, vendedor u otro patrón.
- No se usará iframe de Power BI como fuente operativa.
- T1 no es el pedido principal del pesador; permanece como contexto logístico/abastecimiento complementario.
- **Confirmado por Data:** no existe relación directa entre Pedido de Venta y Compras T1; las compras cubren lotes/categorías amplias y los pedidos son menores por cliente. No se inferirá una FK Pedido de Venta -> `purchase_order` T1.
- **Confirmado por Data:** pedidos y detalles se editan sobre la misma fila; una edición no crea una fila de reemplazo. `Title` permanece estable después de crear el pedido, aunque cambien producto o cantidades.
- **Confirmado por Data:** existe transición de Estado de venta PRE-VENTA -> CONFIRMADO. No se infiere que CONFIRMADO sea el gate de elegibilidad para Pesadas.
- El export 2026 de `ListSchema` confirma los siguientes nombres visibles/internos actuales:

  | Lista | DisplayName | Internal Name |
  | --- | --- | --- |
  | `TBR_CLIENTES_DETALLE` | `cantidad` | `cantidad` |
  | `TBR_CLIENTES_DETALLE` | `Cantidad_preventa` | `Cantidad_confirmada` |
  | `TBR_CLIENTES_DETALLE` | `Hembra_preventa` | `Hembra_Confirmado` |
  | `TBR_CLIENTES_DETALLE` | `Macho_preventa` | `Macho_confirmado` |
  | `TBR_CLIENTES` | `Estado_venta` | `Estado_venta` |

- Los valores observados de `Estado_venta` son `Pre-venta` y `Confirmado`.
- **Confirmado por Data:** existen conceptualmente cantidad de preventa y cantidad confirmada, pero la nomenclatura histórica visible/interna es contraintuitiva. Permanece pendiente únicamente su correspondencia semántica: no se afirma que `cantidad` sea preventa ni que `Cantidad_preventa` sea confirmada hasta validación funcional/técnica.
- **Confirmado por Data:** Power Apps no ofrece al usuario una eliminación normal, pero SharePoint directo puede eliminar técnicamente una fila. Es una excepción de origen que requerirá reconciliación futura.
- **Confirmado por Data:** la expectativa operativa es latencia mínima/casi inmediata. El lag aproximado actual de dos minutos en tableros es una referencia, no un SLA definitivo.

## Pendiente

1. Mecanismo productivo de acceso: Microsoft Graph/backend, Edge Function o sincronización SharePoint -> Supabase.
2. SLA definitivo de frescura y frecuencia de sincronización/lectura; Data validará el ticket con Roberto.
3. Credenciales, permisos y propiedad operativa.
4. Cómo Pesadas asocia Pedido de Venta con pesada, lote o camión, si aplica; no se infiere relación con T1.
5. La correspondencia semántica entre los campos confirmados y los conceptos de preventa/confirmada; no se infiere desde nombres visibles o internos.
6. Qué cantidad gobierna Pesadas y si CONFIRMADO es el gate de elegibilidad para Pesadas.
7. Fecha exacta del cambio de lógica de Power Apps y su implementación Power Fx exacta.
8. Que cada caso UUID observado en la muestra reciente corresponda necesariamente a una actualización incompleta.
9. Que la forma ID-vendedor sea una regla contractual permanente.

## No recomendado

Usar scraping del iframe de Power BI como fuente operativa.
