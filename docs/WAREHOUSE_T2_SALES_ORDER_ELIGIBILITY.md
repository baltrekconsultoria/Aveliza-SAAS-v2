# Warehouse T2 - Elegibilidad local de Pedido de Venta por estado

## Regla funcional confirmada

Un Pedido de Venta cumple el criterio de estado para el flujo T2 cuando `TBR_CLIENTES.Estado_venta` es exactamente `Confirmado`.

Los estados observados son `Confirmado` y `Pre-venta`. La presencia de estos valores no convierte a `Pre-venta` en el único estado posible del origen.

## Clasificación local

| Valor literal de `Estado_venta` | Clasificación | `eligibleByStatus` |
| --- | --- | --- |
| `Confirmado` | `eligible_by_status` | `true` |
| `Pre-venta` | `ineligible_presale` | `false` |
| ausente o `null` | `unresolved_missing` | `false` |
| string no confirmado, incluido vacío, cambios de mayúsculas o espacios | `unresolved_unrecognized` | `false` |
| número, booleano, array u objeto | `unresolved_invalid_type` | `false` |

La evaluación no normaliza mayúsculas, espacios ni acentos, ni convierte valores no string a texto.

## Arquitectura y límites

`warehouseT2SalesOrderEligibility.ts` es una proyección local, pura y sin estado sobre `WarehouseT2GraphListItem`. Lee exclusivamente `fields.Estado_venta` y transporta `item.id` de forma literal para diagnóstico técnico de presencia/tipo. No deriva identidad desde `Title`.

No amplía el raw contract 3B ni el pedido normalizado, y no muta el adapter Graph, el mapper, las cantidades, sus issues ni el listado de pedidos. Las seis cantidades de 4A.7-A permanecen independientes.

`eligibleByStatus` significa solamente que se cumple el criterio de estado. No autoriza despacho, recepción, pesadas, movimientos, stock, asignación a lista ni persistencia.

## QA y snapshots

La QA cubre todos los resultados de clasificación, identificador técnico ausente o inválido, inmutabilidad y compatibilidad con adapter/mapper. Los snapshots A/B con el mismo `item.id` y estados `Pre-venta`/`Confirmado` se evalúan independientemente: B no conserva la clasificación de A.

## STOP GATE productivo

Este incremento no ejecuta Graph, no lee ni escribe SharePoint, no modifica Power Apps, Supabase, funciones Edge, UI ni flujos operativos. La aplicación productiva de esta condición, su auditoría y las condiciones adicionales de autorización requieren diseño y aprobación posteriores. No se ha validado aquí ninguna transición mediante `SubmitForm`, `Patch` u `OnSuccess`, ni se afirma auditado el proceso completo de confirmación.

## Reconciliación de programación 2026-10-27

La guía v1, pp. 13, 16-17 (P38-P48), describe crear despacho desde "pedidos aprobados", programar/agrupar cargas y que el Supervisor Logístico autoriza la salida. Esto es **DESCRITO POR LA GUÍA**: no establece una equivalencia entre "Pedido aprobado" y `Estado_venta = Confirmado`.

Por tanto, la regla existente se conserva literalmente: `eligibleByStatus` confirma exclusivamente el criterio local de estado. No habilita programación, carga ni salida. Quedan pendientes el congelamiento comercial, modificaciones posteriores y la autorización logística real. No se modifica `eligibleByStatus`.
