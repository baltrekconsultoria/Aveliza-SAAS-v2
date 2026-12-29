import type { RecordQa } from './warehouseT2BalanceQaModel';

export type ScheduledPurchaseRecord = Readonly<Omit<RecordQa, 'unit' | 'quantity'> & {
  unit?: RecordQa['unit'] | null;
  quantity?: number | null;
}>;

export const PURCHASE_DIMENSIONS = ['Macho', 'Hembra', 'No aplica'] as const;

// Documented T1 purchase labels, not a mapping from a QA product or dimension.
// See docs/PURCHASE_ORDERS_CLOUD_DECISIONS.md and docs/CATALOG_PRODUCTS.md.
const T1_PURCHASE_PRODUCT_NAMES = ['Pollo Macho', 'Pollo Hembra'] as const;

export function purchaseReceptionProducts(records: readonly ScheduledPurchaseRecord[]) {
  return [...new Set([...T1_PURCHASE_PRODUCT_NAMES, ...records.filter(record => record.kind === 'programado').map(record => record.product)])];
}

export type PurchaseReceptionCorrection = Readonly<{
  product: string;
  sex: RecordQa['sex'];
  crates: number | null;
  density: number | null;
}>;
export type PurchaseReceptionCorrections = ReadonlyMap<string, PurchaseReceptionCorrection>;
export type PurchaseReceptionDraft = {
  product: string;
  sex: RecordQa['sex'];
  crates: string;
  density: string;
};

type DraftErrors = Partial<Record<keyof PurchaseReceptionDraft, string>>;
type DraftResult =
  | { ok: false; errors: DraftErrors }
  | { ok: true; correction: PurchaseReceptionCorrection | null };

export function scheduledCrates(record: ScheduledPurchaseRecord) {
  const quantity = record.quantity;
  return record.unit === 'JABAS' && typeof quantity === 'number' && Number.isSafeInteger(quantity) && quantity >= 0 ? quantity : null;
}

export function crateReadOnlyReason(record: ScheduledPurchaseRecord) {
  if (record.unit === 'JABAS') return null;
  return record.unit === 'UND'
    ? 'Cantidad en UND de solo lectura. La conversión a jabas requiere una regla validada.'
    : 'Cantidad de solo lectura. Falta acreditar la unidad.';
}

export function createPurchaseReceptionDraft(record: ScheduledPurchaseRecord, correction?: PurchaseReceptionCorrection): PurchaseReceptionDraft {
  const crates = correction ? correction.crates : scheduledCrates(record);
  return {
    product: correction?.product ?? record.product,
    sex: correction?.sex ?? record.sex,
    crates: crates === null ? '' : String(crates),
    density: correction?.density == null ? '' : String(correction.density),
  };
}

export function validatePurchaseReceptionDraft(
  record: ScheduledPurchaseRecord,
  draft: PurchaseReceptionDraft,
  products: readonly string[],
): DraftResult {
  const errors: DraftErrors = {};
  if (!products.includes(draft.product)) errors.product = 'Seleccione un producto de la lista.';
  if (!PURCHASE_DIMENSIONS.includes(draft.sex)) errors.sex = 'Seleccione una dimensión de la lista.';

  const originalCrates = scheduledCrates(record);
  const cratesText = draft.crates.trim();
  const crates = cratesText === '' ? null : Number(cratesText);
  const readOnlyReason = crateReadOnlyReason(record);
  if (readOnlyReason && crates !== null) errors.crates = readOnlyReason;
  else if (!readOnlyReason && (crates === null ? originalCrates !== null : !/^\d+$/.test(cratesText) || !Number.isSafeInteger(crates))) {
    errors.crates = 'Ingrese un número entero de jabas entre 0 y 9007199254740991.';
  }

  const densityText = draft.density.trim().replace(',', '.');
  const density = densityText === '' ? null : Number(densityText);
  // The T1 purchase range covers planned orders. The observed QA value follows
  // the earlier synthetic reception contract while its operational range is pending.
  if (density !== null && (!/^(?:\d+(?:\.\d+)?|\.\d+)(?:e[+-]?\d+)?$/i.test(densityText)
    || !Number.isFinite(density) || density <= 0 || density > Number.MAX_SAFE_INTEGER)) {
    errors.density = 'Ingrese un valor numérico positivo y finito o deje el campo vacío.';
  }
  if (Object.keys(errors).length) return { ok: false, errors };

  if (draft.product === record.product && draft.sex === record.sex && crates === originalCrates && density === null) {
    return { ok: true, correction: null };
  }
  return { ok: true, correction: { product: draft.product, sex: draft.sex, crates, density } };
}

export function updatePurchaseReceptionCorrection(current: PurchaseReceptionCorrections, id: string, correction: PurchaseReceptionCorrection | null) {
  const next = new Map(current);
  if (correction) next.set(id, correction);
  else next.delete(id);
  return next;
}
