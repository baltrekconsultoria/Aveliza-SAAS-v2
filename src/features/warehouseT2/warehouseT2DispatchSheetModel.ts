/**
 * Ephemeral UI-only model for the Warehouse T2 QA dispatch sheet.
 * It is intentionally independent from T1, SharePoint and persistence.
 */
export const DISPATCH_SHEET_CATEGORIES = ["Macho", "Hembra", "Mixto"] as const;
export const DISPATCH_SHEET_SUPPLIERS = ["Proveedor demo A", "Proveedor demo B", "Alternativo demo"] as const;

export type DispatchSheetCategory = typeof DISPATCH_SHEET_CATEGORIES[number];
export type DispatchSheetSupplier = typeof DISPATCH_SHEET_SUPPLIERS[number];
export type DispatchSheetEditableField = "adjustedQuantity" | "category" | "supplier";

export interface DispatchSheetLine {
  id: string;
  orderReference: string;
  customer: string;
  confirmedQuantity: number;
  adjustedQuantity: number;
  category: DispatchSheetCategory;
  supplier: DispatchSheetSupplier;
  mockHistory: readonly string[];
}

export const INITIAL_DISPATCH_SHEET_LINES: readonly DispatchSheetLine[] = [
  {
    id: "qa-dispatch-001",
    orderReference: "QA-PED-001",
    customer: "Cliente demostración Norte",
    confirmedQuantity: 40,
    adjustedQuantity: 40,
    category: "Macho",
    supplier: "Proveedor demo A",
    mockHistory: ["Confirmado mock: 40 jabas"],
  },
  {
    id: "qa-dispatch-002",
    orderReference: "QA-PED-002",
    customer: "Cliente demostración Centro",
    confirmedQuantity: 30,
    adjustedQuantity: 24,
    category: "Hembra",
    supplier: "Proveedor demo B",
    mockHistory: ["Ajuste mock de reducción: 30 → 24 jabas"],
  },
  {
    id: "qa-dispatch-003",
    orderReference: "QA-PED-003",
    customer: "Cliente demostración Sur",
    confirmedQuantity: 20,
    adjustedQuantity: 23,
    category: "Mixto",
    supplier: "Alternativo demo",
    mockHistory: ["Ajuste mock de incremento: 20 → 23 jabas"],
  },
] as const;

export function dispatchSheetDelta(line: Pick<DispatchSheetLine, "confirmedQuantity" | "adjustedQuantity">): number {
  return line.adjustedQuantity - line.confirmedQuantity;
}

export function hasDispatchSheetWarning(line: Pick<DispatchSheetLine, "confirmedQuantity" | "adjustedQuantity">): boolean {
  return dispatchSheetDelta(line) !== 0;
}

export function updateDispatchSheetLine(
  lines: readonly DispatchSheetLine[],
  id: string,
  field: DispatchSheetEditableField,
  value: number | DispatchSheetCategory | DispatchSheetSupplier,
): DispatchSheetLine[] {
  return lines.map((line) => line.id === id ? { ...line, [field]: value } : line);
}
