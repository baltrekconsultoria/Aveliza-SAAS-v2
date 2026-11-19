import type {
  WarehouseT2RawSalesOrderHeader,
  WarehouseT2RawSalesOrderLine,
} from "../features/warehouseT2/warehouseT2SalesOrderMapping.ts";

export interface QaDiagnostic {
  code: string;
  message: string;
  headerId?: string;
  detailExternalId?: string;
  displayLabel?: string;
}

export interface QaOriginFields {
  readonly invalidFields?: Readonly<Record<string, string>>;
}

export interface QaSalesLine extends Readonly<WarehouseT2RawSalesOrderLine>, QaOriginFields {}

export interface QaSalesOrder extends Readonly<WarehouseT2RawSalesOrderHeader>, QaOriginFields {
  readonly salesStatus: string | null;
  readonly lines: readonly QaSalesLine[];
}

export interface QaSnapshot {
  readonly source: "fixture" | "sharepoint";
  readonly queriedAt: string;
  readonly coverage: "complete" | "partial";
  readonly orders: readonly QaSalesOrder[];
  readonly diagnostics: readonly Readonly<QaDiagnostic>[];
}

function freezeOriginFields<T extends QaOriginFields>(record: T): Readonly<T> {
  return Object.freeze({ ...record, invalidFields: record.invalidFields && Object.freeze({ ...record.invalidFields }) });
}

export function freezeSnapshot(snapshot: QaSnapshot): QaSnapshot {
  return Object.freeze({
    ...snapshot,
    orders: Object.freeze(snapshot.orders.map((order) => Object.freeze({
      ...freezeOriginFields(order),
      lines: Object.freeze(order.lines.map(freezeOriginFields)),
    }))),
    diagnostics: Object.freeze(snapshot.diagnostics.map((issue) => Object.freeze({ ...issue }))),
  });
}

export const quantityGroups = [
  {
    label: "Confirmado",
    fields: [
      { key: "quantity", label: "Cantidad", internalName: "cantidad" },
      { key: "femaleQuantity", label: "Hembra", internalName: "cantidadhembra" },
      { key: "maleQuantity", label: "Macho", internalName: "cantidadmacho" },
    ],
  },
  {
    label: "Preventa",
    fields: [
      { key: "presaleQuantity", label: "Cantidad", internalName: "Cantidad_confirmada" },
      { key: "presaleFemaleQuantity", label: "Hembra", internalName: "Hembra_Confirmado" },
      { key: "presaleMaleQuantity", label: "Macho", internalName: "Macho_confirmado" },
    ],
  },
] as const;

export const quantityFields = quantityGroups.flatMap((group) => [...group.fields]);
type QuantityField = typeof quantityFields[number]["key"];
export type Quantities = Record<QuantityField, number | null>;
export type QuantityDraft = Record<QuantityField, string>;

export function readQuantities(value: Quantities): Quantities {
  return {
    quantity: value.quantity,
    femaleQuantity: value.femaleQuantity,
    maleQuantity: value.maleQuantity,
    presaleQuantity: value.presaleQuantity,
    presaleFemaleQuantity: value.presaleFemaleQuantity,
    presaleMaleQuantity: value.presaleMaleQuantity,
  };
}

export function makeDraft(value: Quantities): QuantityDraft {
  return Object.fromEntries(quantityFields.map(({ key }) => [key, value[key] === null ? "" : String(value[key])])) as QuantityDraft;
}

export function parseDraft(draft: QuantityDraft): Quantities | null {
  const result = {} as Quantities;
  for (const { key } of quantityFields) {
    const entry = draft[key].trim();
    if (entry === "") {
      result[key] = null;
      continue;
    }
    // The source contract accepts finite numbers. No commercial range or rounding is imposed.
    const numeric = Number(entry.replace(",", "."));
    if (!/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(entry) || !Number.isFinite(numeric)) return null;
    result[key] = numeric;
  }
  return result;
}
