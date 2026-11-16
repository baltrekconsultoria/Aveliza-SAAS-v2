import { toWarehouseT2RawHeader, toWarehouseT2RawLine, type WarehouseT2GraphListItem } from "./warehouseT2SharePointSalesOrderAdapter";
import type { OperationalPurchaseOrder, PurchaseOrderItem, PurchaseOrderItemCoverage } from "../../types/purchaseOrdersCloud";

export type DemoPurchase = Pick<OperationalPurchaseOrder, "supabaseId" | "code" | "supplierName" | "operationalStatus" | "items" | "itemCoverage"> & Partial<OperationalPurchaseOrder>;
export interface DemoPurchaseRow { order: DemoPurchase; item: PurchaseOrderItem; coverage: PurchaseOrderItemCoverage | null; diagnostic: string | null }
export function projectDemoPurchaseRows(orders: readonly DemoPurchase[]): DemoPurchaseRow[] {
  return orders.flatMap(order => order.items.map(item => {
    const matches = order.items.filter(other => other.id === item.id).length > 1 ? [] : order.itemCoverage.filter(coverage => coverage.purchaseOrderItemId === item.id);
    return { order, item, coverage: matches.length === 1 ? matches[0] : null, diagnostic: order.items.filter(other => other.id === item.id).length > 1 ? "ID de línea repetido; cobertura ambigua" : matches.length === 0 ? "Cobertura no disponible" : matches.length > 1 ? "Cobertura ambigua" : null };
  }));
}

export interface DemoSalesIncident { type: string; field: string; description: string; effect: string }
export interface DemoSalesLine { original: WarehouseT2GraphListItem; orderIndex: number | null; state: "provisional" | "no asociada" | "ambigua" | "inválida"; incidents: DemoSalesIncident[] }
/** One entry per source record, including records rejected by the shared adapter. */
export function projectDemoSalesLines(headers: readonly WarehouseT2GraphListItem[], details: readonly WarehouseT2GraphListItem[]): DemoSalesLine[] {
  const adaptedHeaders = headers.map(toWarehouseT2RawHeader).filter(result => result.raw !== null).map(result => result.raw!);
  return details.map(item => {
    const adapted = toWarehouseT2RawLine(item);
    const title = adapted.raw?.displayLabel ?? (typeof item.fields?.Title === "string" ? item.fields.Title : null);
    const sourceMatches = title && title.trim() ? headers.filter(h => h.fields?.Title === title) : [];
    const matches = title && title.trim() ? adaptedHeaders.map((header, index) => ({header, index})).filter(x => x.header.displayLabel === title) : [];
    const duplicateId = typeof item.id === "string" && details.filter(other => other.id === item.id).length > 1;
    const duplicateHeaderId = matches.length === 1 && adaptedHeaders.filter(h => h.externalId === matches[0].header.externalId).length > 1;
    const state: DemoSalesLine["state"] = !adapted.raw ? "inválida" : sourceMatches.length > 1 || duplicateHeaderId ? "ambigua" : matches.length === 1 && sourceMatches.length === 1 ? "provisional" : "no asociada";
    const incidents: DemoSalesIncident[] = adapted.issues.map(issue => ({type: "Campo de origen inválido o ausente", field: issue.field, description: `El adaptador detectó ${issue.code}.`, effect: issue.field === "id" ? "No se asocia el registro." : "Se conserva el valor original para revisión."}));
    if (!title || !title.trim()) incidents.push({type:"Title ausente", field:"Title", description:"La línea no tiene un Title utilizable.", effect:"No se puede asociar una cabecera."});
    else if (sourceMatches.length === 0) incidents.push({type:"Línea huérfana: cabecera ausente", field:"Title", description:"No existe una cabecera con este Title.", effect:"La línea permanece sin asociación."});
    else if (sourceMatches.length > 1 || duplicateHeaderId) incidents.push({type:"Asociación ambigua", field:sourceMatches.length > 1 ? "Title" : "ID de cabecera", description:"Hay varias cabeceras candidatas o un ID de cabecera repetido.", effect:"No se elige una cabecera."});
    if (sourceMatches.length === 1 && matches.length === 0) incidents.push({type:"Cabecera inválida", field:"id", description:"La cabecera candidata no tiene un ID utilizable.", effect:"No se asocia la línea."});
    if (duplicateId) incidents.push({type:"ID de línea repetido", field:"id", description:"Otro registro tiene el mismo ID de línea.", effect:"Se conservan ambos registros por separado."});
    if (state === "provisional" && adapted.raw?.customerName && matches[0].header.customerName && adapted.raw.customerName !== matches[0].header.customerName) incidents.push({type:"Discrepancia de cliente", field:"cliente", description:"El cliente de la línea difiere del de la cabecera.", effect:"La asociación sigue siendo provisional y requiere revisión."});
    return {original:item, orderIndex: state === "provisional" ? matches[0].index : null, state, incidents};
  });
}

/** Display projection keeps transport names out of the component. */
export function demoSalesLineDisplay(line: DemoSalesLine) {
  const f = line.original.fields;
  return {id:line.original.id, title:f?.Title, customer:f?.cliente, product:f?.Producto0, quantity:f?.cantidad, female:f?.cantidadhembra, male:f?.cantidadmacho, unit:f?.unidades, presale:f?.Cantidad_confirmada, presaleFemale:f?.Hembra_Confirmado, presaleMale:f?.Macho_confirmado};
}
export function demoHeaderIncidents(headers: readonly WarehouseT2GraphListItem[]) {
  return headers.flatMap(header => toWarehouseT2RawHeader(header).issues.map(issue => ({id:header.id, field:issue.field, code:issue.code})));
}
