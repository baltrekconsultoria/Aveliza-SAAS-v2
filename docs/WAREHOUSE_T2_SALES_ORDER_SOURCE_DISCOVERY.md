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

## Pendiente

1. Mecanismo productivo de acceso: Microsoft Graph/backend, Edge Function o sincronización SharePoint -> Supabase.
2. Frecuencia de sincronización/lectura.
3. Credenciales, permisos y propiedad operativa.
4. Política funcional frente a registros inválidos; existe conceptualmente una continuación futura mediante autorización o corrección, pero todavía no se definen roles, workflow, lugar de corrección ni auditoría.
5. Relación Pedido de Venta <-> llegada/camión/T1.
6. Semántica operativa de cantidades, unidades y campos hembra/macho/preventa. No se infieren sumas ni conversiones.
7. Fecha exacta del cambio de lógica de Power Apps y su implementación Power Fx exacta.
8. Que cada caso UUID observado en la muestra reciente corresponda necesariamente a una actualización incompleta.
9. Que la forma ID-vendedor sea una regla contractual permanente.

## No recomendado

Usar scraping del iframe de Power BI como fuente operativa.
