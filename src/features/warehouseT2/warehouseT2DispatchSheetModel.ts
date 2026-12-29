/** Ephemeral presentation model: local QA fixtures only; no T1, Graph, stock, or persistence. */
export const DISPATCH_SHEET_CATEGORIES = ["Macho", "Hembra", "Mixto"] as const;
export const DISPATCH_SHEET_SUBCOLUMNS = ["M", "H"] as const;
export type DispatchSheetCategory = typeof DISPATCH_SHEET_CATEGORIES[number];
export type DispatchSheetSubcolumn = typeof DISPATCH_SHEET_SUBCOLUMNS[number];
export type DispatchSheetDistribution = Record<string, Record<DispatchSheetSubcolumn, number>>;
export interface DispatchSheetSupplier { id: string; label: string; presentationOrder: number; }
export interface DispatchSheetZone { id: string; label: string; presentationOrder: number; }
export interface DispatchSheetLine { id: string; orderReference: string; zoneId: string; customerId: string; deliveryTime?: string; customer: string; category: DispatchSheetCategory; referenceQuantity: number; distribution: DispatchSheetDistribution; }
export const INITIAL_DISPATCH_SHEET_SUPPLIERS: readonly DispatchSheetSupplier[] = [{ id: "supplier-demo-a", label: "Proveedor demo A", presentationOrder: 1 }, { id: "supplier-demo-b", label: "Proveedor demo B", presentationOrder: 2 }, { id: "supplier-demo-c", label: "Proveedor demo C", presentationOrder: 3 }] as const;
export const INITIAL_DISPATCH_SHEET_ZONES: readonly DispatchSheetZone[] = [{ id: "zone-north", label: "Zona demo Norte", presentationOrder: 1 }, { id: "zone-center", label: "Zona demo Centro", presentationOrder: 2 }, { id: "zone-south", label: "Zona demo Sur", presentationOrder: 3 }] as const;
const distribution = (aM: number, aH: number, bM: number, bH: number, cM: number, cH: number): DispatchSheetDistribution => ({ "supplier-demo-a": { M: aM, H: aH }, "supplier-demo-b": { M: bM, H: bH }, "supplier-demo-c": { M: cM, H: cH } });
export const INITIAL_DISPATCH_SHEET_LINES: readonly DispatchSheetLine[] = [
  { id: "qa-dispatch-001", orderReference: "QA-PED-001", zoneId: "zone-north", customerId: "qa-customer-north", deliveryTime: "08:00", customer: "Cliente demostración Norte", category: "Mixto", referenceQuantity: 40, distribution: distribution(20, 10, 5, 5, 0, 0) },
  { id: "qa-dispatch-002", orderReference: "QA-PED-002", zoneId: "zone-north", customerId: "qa-customer-north", deliveryTime: "10:30", customer: "Cliente demostración Norte", category: "Macho", referenceQuantity: 30, distribution: distribution(15, 0, 10, 0, 5, 0) },
  { id: "qa-dispatch-003", orderReference: "QA-PED-003", zoneId: "zone-center", customerId: "qa-customer-center", deliveryTime: "09:15", customer: "Cliente demostración Centro", category: "Hembra", referenceQuantity: 24, distribution: distribution(0, 12, 0, 8, 0, 4) },
  { id: "qa-dispatch-004", orderReference: "QA-PED-004", zoneId: "zone-center", customerId: "qa-customer-center-2", customer: "Cliente demostración Centro 2", category: "Mixto", referenceQuantity: 18, distribution: distribution(8, 4, 3, 3, 0, 0) },
  { id: "qa-dispatch-005", orderReference: "QA-PED-005", zoneId: "zone-south", customerId: "qa-customer-south", deliveryTime: "11:00", customer: "Cliente demostración Sur", category: "Mixto", referenceQuantity: 20, distribution: distribution(6, 6, 4, 2, 0, 0) },
] as const;
export const cloneDispatchSheetLines = (lines: readonly DispatchSheetLine[]): DispatchSheetLine[] => lines.map((line) => ({ ...line, distribution: Object.fromEntries(Object.entries(line.distribution).map(([id, values]) => [id, { ...values }])) }));
export const dispatchSheetTotal = (line: DispatchSheetLine): number => Object.values(line.distribution).reduce((total, cells) => total + cells.M + cells.H, 0);
export const dispatchSheetDelta = (line: DispatchSheetLine): number => dispatchSheetTotal(line) - line.referenceQuantity;
export const hasDispatchSheetWarning = (line: DispatchSheetLine): boolean => dispatchSheetDelta(line) !== 0;
export const dispatchSheetSupplierTotal = (lines: readonly DispatchSheetLine[], supplierId: string): number => lines.reduce((total, line) => total + (line.distribution[supplierId]?.M ?? 0) + (line.distribution[supplierId]?.H ?? 0), 0);
export const dispatchSheetZoneTotal = (lines: readonly DispatchSheetLine[], zoneId: string): number => lines.filter((line) => line.zoneId === zoneId).reduce((total, line) => total + dispatchSheetTotal(line), 0);
export const dispatchSheetAccumulatedDelta = (lines: readonly DispatchSheetLine[]): number => lines.reduce((total, line) => total + dispatchSheetDelta(line), 0);
export const orderDispatchSheetLines = (lines: readonly DispatchSheetLine[], zones: readonly DispatchSheetZone[]): DispatchSheetLine[] => { const zoneOrder = new Map(zones.map((zone) => [zone.id, zone.presentationOrder])); return [...lines].sort((a, b) => (zoneOrder.get(a.zoneId) ?? Number.MAX_SAFE_INTEGER) - (zoneOrder.get(b.zoneId) ?? Number.MAX_SAFE_INTEGER) || (a.deliveryTime ?? "99:99").localeCompare(b.deliveryTime ?? "99:99") || a.orderReference.localeCompare(b.orderReference)); };
export const updateDispatchSheetDistribution = (lines: readonly DispatchSheetLine[], lineId: string, supplierId: string, subcolumn: DispatchSheetSubcolumn, value: number): DispatchSheetLine[] => lines.map((line) => line.id !== lineId ? line : { ...line, distribution: { ...line.distribution, [supplierId]: { ...line.distribution[supplierId], [subcolumn]: value } } });
export const isDispatchSheetInteger = (value: string): boolean => /^\d+$/.test(value) && Number.isSafeInteger(Number(value));
export const moveDispatchQaItem = (ids: readonly string[], id: string, direction: -1 | 1): string[] => {
  const index = ids.indexOf(id); const target = index + direction;
  if (index < 0 || target < 0 || target >= ids.length) return [...ids];
  const next = [...ids]; [next[index], next[target]] = [next[target], next[index]]; return next;
};
export type DispatchQaDropPosition = "before" | "after";
export const moveDispatchQaItemToDropPosition = (ids: readonly string[], id: string, targetId: string, position: DispatchQaDropPosition): string[] => {
  if (id === targetId || !ids.includes(id) || !ids.includes(targetId)) return [...ids];
  const remaining = ids.filter((item) => item !== id);
  const targetIndex = remaining.indexOf(targetId);
  const insertionIndex = targetIndex + (position === "after" ? 1 : 0);
  return [...remaining.slice(0, insertionIndex), id, ...remaining.slice(insertionIndex)];
};
export const moveDispatchQaRowToDropPosition = (
  rowIdsByZone: Readonly<Record<string, readonly string[]>>,
  lines: readonly DispatchSheetLine[],
  sourceZoneId: string,
  targetZoneId: string,
  lineId: string,
  targetLineId: string,
  position: DispatchQaDropPosition,
): Record<string, string[]> => {
  const clonedOrder = Object.fromEntries(Object.entries(rowIdsByZone).map(([zoneId, ids]) => [zoneId, [...ids]]));
  const line = lines.find((item) => item.id === lineId);
  const target = lines.find((item) => item.id === targetLineId);
  if (!line || !target || sourceZoneId !== targetZoneId || line.zoneId !== sourceZoneId || target.zoneId !== targetZoneId) return clonedOrder;
  return { ...clonedOrder, [sourceZoneId]: moveDispatchQaItemToDropPosition(rowIdsByZone[sourceZoneId] ?? [], lineId, targetLineId, position) };
};
export const initialDispatchQaZoneOrder = (): string[] => INITIAL_DISPATCH_SHEET_ZONES.slice().sort((a, b) => a.presentationOrder - b.presentationOrder).map((zone) => zone.id);
export const initialDispatchQaCustomerOrder = (lines: readonly DispatchSheetLine[] = INITIAL_DISPATCH_SHEET_LINES): Record<string, string[]> => Object.fromEntries(
  INITIAL_DISPATCH_SHEET_ZONES.map((zone) => [
    zone.id,
    [...new Set(orderDispatchSheetLines(lines.filter((line) => line.zoneId === zone.id), [zone]).map((line) => line.customerId))],
  ]),
);
export const initialDispatchQaRowOrder = (lines: readonly DispatchSheetLine[] = INITIAL_DISPATCH_SHEET_LINES): Record<string, string[]> => Object.fromEntries(
  INITIAL_DISPATCH_SHEET_ZONES.map((zone) => [zone.id, orderDispatchSheetLines(lines.filter((line) => line.zoneId === zone.id), [zone]).map((line) => line.id)]),
);
export const orderDispatchSheetLinesByRowsForQa = (lines: readonly DispatchSheetLine[], zoneIds: readonly string[], rowIdsByZone: Readonly<Record<string, readonly string[]>>): DispatchSheetLine[] => {
  const zoneIndex = new Map(zoneIds.map((id, index) => [id, index]));
  return [...lines].sort((a, b) => {
    const byZone = (zoneIndex.get(a.zoneId) ?? Number.MAX_SAFE_INTEGER) - (zoneIndex.get(b.zoneId) ?? Number.MAX_SAFE_INTEGER); if (byZone) return byZone;
    const rows = rowIdsByZone[a.zoneId] ?? []; const byRow = rows.indexOf(a.id) - rows.indexOf(b.id); if (byRow) return byRow;
    return a.orderReference.localeCompare(b.orderReference);
  });
};
export const orderDispatchSheetLinesForQa = (lines: readonly DispatchSheetLine[], zoneIds: readonly string[], customerIdsByZone: Readonly<Record<string, readonly string[]>>): DispatchSheetLine[] => {
  const zoneIndex = new Map(zoneIds.map((id, index) => [id, index]));
  return [...lines].sort((a, b) => {
    const byZone = (zoneIndex.get(a.zoneId) ?? Number.MAX_SAFE_INTEGER) - (zoneIndex.get(b.zoneId) ?? Number.MAX_SAFE_INTEGER); if (byZone) return byZone;
    const customers = customerIdsByZone[a.zoneId] ?? []; const byCustomer = customers.indexOf(a.customerId) - customers.indexOf(b.customerId); if (byCustomer) return byCustomer;
    return (a.deliveryTime ?? "99:99").localeCompare(b.deliveryTime ?? "99:99") || a.orderReference.localeCompare(b.orderReference);
  });
};
