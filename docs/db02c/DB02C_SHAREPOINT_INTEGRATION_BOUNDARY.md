# DB-02-C | Frontera comercial SharePoint → T2, sin sincronización productiva

**Fecha:** 2026-11-20 (Perú).  
**Estado:** CONTRATO DE INTEGRACIÓN DOCUMENTAL Y QA SINTÉTICA. No se consulta Graph, SharePoint, Power Apps, Power BI ni Supabase para ejecutar estas pruebas.

**Fuentes inspeccionadas:**
- [Descubrimiento de Pedido de Venta](../WAREHOUSE_T2_SALES_ORDER_SOURCE_DISCOVERY.md).
- [Elegibilidad por estado](../WAREHOUSE_T2_SALES_ORDER_ELIGIBILITY.md).
- [Validación física de seis cantidades en Power Apps](../WAREHOUSE_T2_R3_SHAREPOINT_QUANTITY_DISCOVERY.md).
- Código vigente: `src/features/warehouseT2/warehouseT2SalesRecordAdapter.ts`, `warehouseT2SalesOrderSource.ts`, `warehouseT2SalesOrderMapping.ts`, `warehouseT2SalesOrderEligibility.ts`.

## 1. Identidades y relación entre listas

| Concepto | Fuente física observada | Significado y precaución |
|---|---|---|
| Cabecera de Pedido de Venta | SharePoint `TBR_CLIENTES` | Graph `item.id` → `externalId` **texto literal**, identidad técnica |
| Detalle de Pedido de Venta | SharePoint `TBR_CLIENTES_DETALLE` | Graph `item.id` → `externalLineId` **texto literal**, identidad técnica de fila |
| Referencia de enlace | `fields.Title` en ambas listas | El `Title` funcional une cabecera y detalles si hay cabecera única; **NO** es PK ni se debe generar/normalizar como ID |
| Estado elegible | `TBR_CLIENTES.Estado_venta` | Exactamente `Confirmado` = elegible **por estado**; `Pre-venta` no; otros valores o tipos son diagnóstico |
| Cliente | `cliente` de cabecera/detalle | Diagnosticar discordancia, no corregir silenciosamente |
| Parada/dirección | Otra dimensión de despacho no derivada automáticamente de `Title` | Dos pedidos o clientes pueden compartir dirección; nunca fusionarlos por ubicación |

El adapter TypeScript de la aplicación **acepta nulos** de cantidades opcionales y solo transporta números finitos reales, sin coerción de strings. Una cantidad Confirmado ausente **no se reconstruye** a partir de Preventa. Elegibilidad de estado ≠ cantidad válida para pesaje ≠ autorización Auxiliar.

## 2. Mapping exacto de cantidades

| Familia funcional | Propiedad normalizada | SharePoint internal `DataField` de Power Apps |
|---|---|---|
| Confirmado | `quantity` | `cantidad` |
| Confirmado hembra | `femaleQuantity` | `cantidadhembra` |
| Confirmado macho | `maleQuantity` | `cantidadmacho` |
| Preventa | `presaleQuantity` | `Cantidad_confirmada` |
| Preventa hembra | `presaleFemaleQuantity` | `Hembra_Confirmado` |
| Preventa macho | `presaleMaleQuantity` | `Macho_confirmado` |

**Precaución:** los nombres internos de la familia Preventa contienen `Confirmado` pero su semántica fue verificada en las DataCards. No invertir. Ninguna de las seis cantidades se deriva de las demás. El circuito de pesaje utiliza **cantidades Confirmado** cuando la operación sea elegible; no usar Preventa como sustituto.

## 3. Contrato de coherencia comercial previo a T2

1. Graph `item.id` de cabecera y detalle son **strings**, no números inferidos. El adapter real descarta IDs faltantes o de otro tipo y emite diagnóstico.
2. Solo realizar join cuando existe **una** cabecera con el `Title` exacto. Duplicados, blancos y huérfanos tienen diagnósticos distintos; no hacer `Table.Distinct` ni deduplicación silenciosa como el reporte Power BI.
3. `Estado_venta = Confirmado` es una clasificación comercial: por sí sola **no** crea carga, no pesa y no autoriza despacho. Aprobación de salida funcional corresponde al Auxiliar y sigue sin mapeo técnico confirmado.
4. Cambios de cantidades/estado posteriores a la carga pueden alterar la propuesta comercial. Política de versionamiento, reserva, congelamiento y sincronización faltan acordar; no sobrescribir movimientos históricos.
5. Varias órdenes a misma dirección mantienen **pedido y pesada/entrega individual**. La excepción de provincia descuenta ventas de la **carga asociada al cliente genérico**, sin inventar comprador, pedido ni comprobantes; el proceso fiscal y la regularización están pendientes.
6. Una corrección de Supervisor en Aveliza **no escribe automáticamente** hacia SharePoint. Se conservan referencia de origen y auditoría, no se intenta `Patch` de Power Apps ni `Graph PATCH`.

## 4. Frontera propuesta para una integración futura (NO API habilitada)

```text
Power Apps -> TBR_CLIENTES / TBR_CLIENTES_DETALLE (datos fuente)
  -> Microsoft Graph lectura autenticada y acotada
  -> adapter Graph -> raws (IDs literales, fields)
  -> mapper con issues explícitas de duplicidad/huérfanos
  -> evaluación Estado_venta exactamente "Confirmado"
  -> validación de cantidades Confirmado y contexto comercial
  -> snapshot de pedido con fuente, IDs técnicos, versión/tiempo si disponible
  -> autorización funcional de carga y salida (por actor asignado)
  -> movimientos T2 auditables (NUNCA como write-back SharePoint implícito)
```

Esta es una **secuencia conceptual**, no un pipeline implementado. El spike Edge Function existente hace lectura diagnóstica acotada, **no** garantiza sincronización completa de las dos listas ni persistencia productiva. El uso de `deltaLink` Graph sigue candidato sin implementación.

No insertar FKs de pedido de venta T2 hacia `public.purchase_orders` o `public.routes` porque se refieren a compras/rutas T1.

## 5. Pruebas sintéticas incluidas

`tools/db02c/commercial-contract.qa.cjs` verifica:
- Identidades externas Graph tipo **string** transportadas sin coerción.
- Join por `Title`, diagnósticos ante duplicación u orfandad.
- Las seis cantidades independientes con nombres internos correctos, sin fallback de Preventa.
- `Confirmado` elegible por estado **sin** fijar `departureAuthorized`.
- `Pre-venta` inelegible por estado, valores no numéricos rechazados y ausencias representables sin inventar cero medido.
- Pedidos separados aun cuando la dirección comercial es la misma (no fusionar por domicilio).

**Límite:** pruebas puras sobre objetos sintéticos, sin llamar al adapter real en CI, sin Playwright, sin Graph ni base de datos; no demuestra calidad del sistema comercial ni precisión de SharePoint en runtime. Una futura QA de integración real requerirá permiso de Data y ambiente aprobado.

## 6. Dependencias abiertas

- IDs de lista/sitio y permisos Graph de lectura aprobados para staging.
- Estrategia de sincronización incremental, paginación/latencia y mutabilidad/tombstones.
- Cómo congelar/snapshottar una orden `Confirmado` editable sin perder trazabilidad.
- Mapeo de `productName`/catálogo T1/T2, unidad comercial y jabas/aves/kg.
- Identidad del responsable comercial y del Auxiliar para autorizar salida.
- Provincia: cuándo, cómo y bajo qué documentación se identifica comprador final del cliente genérico.
- No entrar a producción con datos reales ni dar por validado el ciclo `SubmitForm`/`OnSuccess` de Power Apps.

**Próxima revisión:** comparar el contrato de dominio con el adapter existente, documentar errores faltantes sin cambiar el frontend QA/hardware y obtener aprobación funcional/comercial para la persistencia T2.
