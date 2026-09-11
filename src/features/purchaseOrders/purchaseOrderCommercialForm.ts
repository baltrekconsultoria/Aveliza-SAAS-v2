import type { ProductMaster } from "../../types/products";
import type {
  CommercialPurchaseOrder,
  CreatePurchaseOrderCommercialInput,
  CreatePurchaseOrderItemInput,
  UpdatePurchaseOrderCommercialInput,
  UpdatePurchaseOrderItemInput,
} from "../../types/purchaseOrdersCloud";
import type { SupplierMaster } from "../../types/suppliers";
import type { BuyingLegalEntity } from "../../types/buyingLegalEntities";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const CRATES_PATTERN = /^[1-9][0-9]{0,8}$/;
const POSITIVE_INTEGER_PATTERN = /^[1-9][0-9]*$/;
const WEIGHT_PATTERN = /^(?:0\.[0-9]{1,3}|[1-9][0-9]{0,3}(?:\.[0-9]{1,3})?)$/;
const PRICE_PATTERN = /^(?:0\.[0-9]{1,4}|[1-9][0-9]{0,9}(?:\.[0-9]{1,4})?)$/;
const CIVIL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export interface PurchaseOrderCommercialDraftLine {
  draftKey: string;
  itemId?: string;
  productId: string;
  crates: string;
  birdsPerCrate: string;
  requestedMinWeight: string;
  requestedMaxWeight: string;
  pricePerKg: string;
}

export interface PurchaseOrderCommercialDraft {
  supplierId: string;
  buyingLegalEntityId: string;
  dispatchDate: string;
  /** El orden de este arreglo es el orden visual y origina displayOrder. */
  items: PurchaseOrderCommercialDraftLine[];
}

export interface PurchaseOrderCommercialHistoricalItem {
  itemId: string;
  productId: string;
  productName: string;
  configuredMinWeight: number;
  configuredMaxWeight: number;
}

export interface PurchaseOrderCommercialEditBase {
  purchaseOrderId: string;
  expectedCommercialVersion: number;
  originalSupplierId: string;
  originalSupplierName: string;
  originalBuyingLegalEntityId: string | null;
  historicalItems: readonly PurchaseOrderCommercialHistoricalItem[];
}

export interface PurchaseOrderCommercialEditState {
  draft: PurchaseOrderCommercialDraft;
  base: PurchaseOrderCommercialEditBase;
}

export interface PurchaseOrderCommercialLineErrors {
  productId?: string;
  crates?: string;
  birdsPerCrate?: string;
  requestedMinWeight?: string;
  requestedMaxWeight?: string;
  pricePerKg?: string;
}

export interface PurchaseOrderCommercialFormErrors {
  supplierId?: string;
  buyingLegalEntityId?: string;
  dispatchDate?: string;
  items?: string;
  form?: string;
  lines: Record<string, PurchaseOrderCommercialLineErrors>;
}

export interface PurchaseOrderCommercialFormCatalogs {
  suppliers: readonly SupplierMaster[];
  products: readonly ProductMaster[];
  buyingLegalEntities: readonly BuyingLegalEntity[];
}

export interface PurchaseOrderCommercialProductContext {
  source: "historical" | "current";
  productId: string;
  productName: string;
  minWeight: number;
  maxWeight: number;
}

export type PurchaseOrderCommercialBuildResult<T> =
  | { ok: true; input: T }
  | { ok: false; errors: PurchaseOrderCommercialFormErrors };

interface ParsedDraftLine {
  itemId?: string;
  productId: string;
  crates: number;
  birdsPerCrate: number;
  requestedMinWeight: number;
  requestedMaxWeight: number;
  pricePerKg: number;
}

function hasTechnicalUuid(value: string | undefined): value is string {
  return typeof value === "string" && value === value.trim() && UUID_PATTERN.test(value);
}

function parseCanonicalInteger(
  value: string,
  pattern: RegExp,
): number | null {
  const normalized = value.trim();
  if (!pattern.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

function parsePositiveDecimal(value: string, pattern: RegExp): number | null {
  const normalized = value.trim();
  if (!pattern.test(normalized)) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function parseCrates(value: string): number | null {
  return parseCanonicalInteger(value, CRATES_PATTERN);
}

function parseBirdsPerCrate(value: string): number | null {
  const parsed = parseCanonicalInteger(value, POSITIVE_INTEGER_PATTERN);
  return parsed !== null && parsed <= 15 ? parsed : null;
}

function parseWeight(value: string): number | null {
  return parsePositiveDecimal(value, WEIGHT_PATTERN);
}

function parsePrice(value: string): number | null {
  return parsePositiveDecimal(value, PRICE_PATTERN);
}

function isValidCivilDate(value: string): boolean {
  const match = CIVIL_DATE_PATTERN.exec(value);
  if (!match) return false;
  const yearText = match[1];
  const monthText = match[2];
  const dayText = match[3];
  if (!yearText || !monthText || !dayText) return false;
  const year = Number(yearText);
  const month = Number(monthText);
  const day = Number(dayText);
  const date = new Date(year, month - 1, day);
  return (
    date.getFullYear() === year &&
    date.getMonth() === month - 1 &&
    date.getDate() === day
  );
}

export function numberAsDraftText(value: number): string {
  return String(value);
}

function hasLineErrors(errors: PurchaseOrderCommercialLineErrors): boolean {
  return Object.keys(errors).length > 0;
}

function hasFormErrors(errors: PurchaseOrderCommercialFormErrors): boolean {
  return (
    Boolean(errors.supplierId || errors.buyingLegalEntityId || errors.dispatchDate || errors.items || errors.form) ||
    Object.keys(errors.lines).length > 0
  );
}

function parsedLinesFromValidDraft(
  draft: PurchaseOrderCommercialDraft,
): ParsedDraftLine[] {
  return draft.items.map((line) => ({
    ...(line.itemId ? { itemId: line.itemId } : {}),
    productId: line.productId,
    crates: Number(line.crates.trim()),
    birdsPerCrate: Number(line.birdsPerCrate.trim()),
    requestedMinWeight: Number(line.requestedMinWeight.trim()),
    requestedMaxWeight: Number(line.requestedMaxWeight.trim()),
    pricePerKg: Number(line.pricePerKg.trim()),
  }));
}

function createItemInput(
  line: ParsedDraftLine,
  displayOrder: number,
): CreatePurchaseOrderItemInput {
  return {
    productId: line.productId,
    crates: line.crates,
    birdsPerCrate: line.birdsPerCrate,
    requestedMinWeight: line.requestedMinWeight,
    requestedMaxWeight: line.requestedMaxWeight,
    pricePerKg: line.pricePerKg,
    displayOrder,
  };
}

function createUpdateItemInput(
  line: ParsedDraftLine,
  displayOrder: number,
): UpdatePurchaseOrderItemInput {
  return {
    ...(line.itemId ? { id: line.itemId } : {}),
    ...createItemInput(line, displayOrder),
  };
}

function productOccurrences(
  items: readonly PurchaseOrderCommercialDraftLine[],
): ReadonlyMap<string, number> {
  const occurrences = new Map<string, number>();
  items.forEach((line) => {
    if (!line.productId) return;
    occurrences.set(line.productId, (occurrences.get(line.productId) ?? 0) + 1);
  });
  return occurrences;
}

export function formatLocalCivilDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function createEmptyPurchaseOrderCommercialLine(
  draftKey: string,
): PurchaseOrderCommercialDraftLine {
  return {
    draftKey,
    productId: "",
    crates: "",
    birdsPerCrate: "",
    requestedMinWeight: "",
    requestedMaxWeight: "",
    pricePerKg: "",
  };
}

export function createEmptyPurchaseOrderCommercialDraft(
  draftKey: string,
  dispatchDate: string,
): PurchaseOrderCommercialDraft {
  return {
    supplierId: "",
    buyingLegalEntityId: "",
    dispatchDate,
    items: [createEmptyPurchaseOrderCommercialLine(draftKey)],
  };
}

export function createPurchaseOrderCommercialEditState(
  order: CommercialPurchaseOrder,
  draftKeys: readonly string[],
): PurchaseOrderCommercialEditState {
  return {
    draft: {
      supplierId: order.supplierId,
      buyingLegalEntityId: order.buyingLegalEntityId ?? "",
      dispatchDate: order.dispatchDate,
      items: order.items.map((item, index) => ({
        draftKey: draftKeys[index] ?? `draft-line-${index + 1}`,
        itemId: item.id,
        productId: item.productId,
        crates: numberAsDraftText(item.crates),
        birdsPerCrate: numberAsDraftText(item.birdsPerCrate),
        requestedMinWeight: numberAsDraftText(item.requestedMinWeight),
        requestedMaxWeight: numberAsDraftText(item.requestedMaxWeight),
        pricePerKg: numberAsDraftText(item.pricePerKg ?? 0),
      })),
    },
    base: {
      purchaseOrderId: order.supabaseId,
      expectedCommercialVersion: order.commercialVersion,
      originalSupplierId: order.supplierId,
      originalSupplierName: order.supplierName,
      originalBuyingLegalEntityId: order.buyingLegalEntityId,
      historicalItems: order.items.map((item) => ({
        itemId: item.id,
        productId: item.productId,
        productName: item.productName,
        configuredMinWeight: item.configuredMinWeight,
        configuredMaxWeight: item.configuredMaxWeight,
      })),
    },
  };
}

export function isSelectablePurchaseOrderProduct(
  product: ProductMaster,
): product is ProductMaster & { supabaseId: string } {
  return product.activo && hasTechnicalUuid(product.supabaseId);
}

export function isSelectablePurchaseOrderSupplier(
  supplier: SupplierMaster,
): boolean {
  return supplier.activo && hasTechnicalUuid(supplier.supabaseId);
}

export function getPurchaseOrderHistoricalItem(
  line: PurchaseOrderCommercialDraftLine,
  base: PurchaseOrderCommercialEditBase | null,
): PurchaseOrderCommercialHistoricalItem | null {
  if (!line.itemId || !base) return null;
  return base.historicalItems.find((item) => item.itemId === line.itemId) ?? null;
}

export function isPreservedHistoricalPurchaseOrderProduct(
  line: PurchaseOrderCommercialDraftLine,
  base: PurchaseOrderCommercialEditBase | null,
): boolean {
  const historicalItem = getPurchaseOrderHistoricalItem(line, base);
  return historicalItem !== null && line.productId === historicalItem.productId;
}

export function resolvePurchaseOrderProductContext(
  line: PurchaseOrderCommercialDraftLine,
  catalogs: PurchaseOrderCommercialFormCatalogs,
  base: PurchaseOrderCommercialEditBase | null,
): PurchaseOrderCommercialProductContext | null {
  const historicalItem = getPurchaseOrderHistoricalItem(line, base);
  if (historicalItem && line.productId === historicalItem.productId) {
    return {
      source: "historical",
      productId: historicalItem.productId,
      productName: historicalItem.productName,
      minWeight: historicalItem.configuredMinWeight,
      maxWeight: historicalItem.configuredMaxWeight,
    };
  }
  const product = catalogs.products.find(
    (candidate) => candidate.supabaseId === line.productId,
  );
  if (!product || !isSelectablePurchaseOrderProduct(product)) return null;
  return {
    source: "current",
    productId: product.supabaseId,
    productName: product.producto,
    minWeight: product.pesoMin,
    maxWeight: product.pesoMax,
  };
}

export function applyPurchaseOrderProductSelection(
  line: PurchaseOrderCommercialDraftLine,
  product: (ProductMaster & { supabaseId: string }) | null,
): PurchaseOrderCommercialDraftLine {
  if (!product || !isSelectablePurchaseOrderProduct(product)) {
    return {
      ...line,
      productId: "",
      requestedMinWeight: "",
      requestedMaxWeight: "",
    };
  }
  return {
    ...line,
    productId: product.supabaseId,
    requestedMinWeight: numberAsDraftText(product.pesoMin),
    requestedMaxWeight: numberAsDraftText(product.pesoMax),
  };
}

export function applyPurchaseOrderHistoricalProductSelection(
  line: PurchaseOrderCommercialDraftLine,
  historicalItem: PurchaseOrderCommercialHistoricalItem,
): PurchaseOrderCommercialDraftLine {
  return {
    ...line,
    productId: historicalItem.productId,
    requestedMinWeight: numberAsDraftText(historicalItem.configuredMinWeight),
    requestedMaxWeight: numberAsDraftText(historicalItem.configuredMaxWeight),
  };
}

function supplierSelectionError(
  supplierId: string,
  catalogs: PurchaseOrderCommercialFormCatalogs,
  base: PurchaseOrderCommercialEditBase | null,
): string | undefined {
  if (!supplierId) return "Seleccione un proveedor.";
  if (base && supplierId === base.originalSupplierId) return undefined;
  const supplier = catalogs.suppliers.find(
    (candidate) => candidate.supabaseId === supplierId,
  );
  if (!supplier) return "El proveedor seleccionado ya no está disponible.";
  if (!isSelectablePurchaseOrderSupplier(supplier)) {
    return "Seleccione un proveedor activo disponible.";
  }
  return undefined;
}

function buyingLegalEntitySelectionError(
  buyingLegalEntityId: string,
  catalogs: PurchaseOrderCommercialFormCatalogs,
  base: PurchaseOrderCommercialEditBase | null,
): string | undefined {
  if (!buyingLegalEntityId) {
    return base?.originalBuyingLegalEntityId === null ? undefined : "Seleccione una razón social compradora.";
  }
  if (base && buyingLegalEntityId === base.originalBuyingLegalEntityId) return undefined;
  return catalogs.buyingLegalEntities.some((entity) => entity.supabaseId === buyingLegalEntityId)
    ? undefined
    : "Seleccione una razón social compradora activa disponible.";
}

function productSelectionError(
  line: PurchaseOrderCommercialDraftLine,
  catalogs: PurchaseOrderCommercialFormCatalogs,
  base: PurchaseOrderCommercialEditBase | null,
  occurrences: ReadonlyMap<string, number>,
): string | undefined {
  if (!line.productId) return "Seleccione un producto.";
  if (!isPreservedHistoricalPurchaseOrderProduct(line, base)) {
    const product = catalogs.products.find(
      (candidate) => candidate.supabaseId === line.productId,
    );
    if (!product) return "El producto seleccionado ya no está disponible.";
    if (!isSelectablePurchaseOrderProduct(product)) {
      return "Seleccione un producto activo disponible.";
    }
  }
  if ((occurrences.get(line.productId) ?? 0) > 1) {
    return "Este producto está repetido en el pedido.";
  }
  return undefined;
}

export function revalidatePurchaseOrderProductSelectionErrors(
  draft: PurchaseOrderCommercialDraft,
  catalogs: PurchaseOrderCommercialFormCatalogs,
  base: PurchaseOrderCommercialEditBase | null,
  currentErrors: PurchaseOrderCommercialFormErrors,
): PurchaseOrderCommercialFormErrors {
  const occurrences = productOccurrences(draft.items);
  const lines: Record<string, PurchaseOrderCommercialLineErrors> = {};
  draft.items.forEach((line) => {
    const nextLineErrors = { ...(currentErrors.lines[line.draftKey] ?? {}) };
    delete nextLineErrors.productId;
    const nextProductError = productSelectionError(
      line,
      catalogs,
      base,
      occurrences,
    );
    if (nextProductError) nextLineErrors.productId = nextProductError;
    if (hasLineErrors(nextLineErrors)) lines[line.draftKey] = nextLineErrors;
  });
  return { ...currentErrors, lines, form: undefined };
}

export function validatePurchaseOrderCommercialDraft(
  draft: PurchaseOrderCommercialDraft,
  catalogs: PurchaseOrderCommercialFormCatalogs,
  base: PurchaseOrderCommercialEditBase | null = null,
): PurchaseOrderCommercialFormErrors {
  const errors: PurchaseOrderCommercialFormErrors = { lines: {} };
  errors.supplierId = supplierSelectionError(draft.supplierId, catalogs, base);
  errors.buyingLegalEntityId = buyingLegalEntitySelectionError(draft.buyingLegalEntityId, catalogs, base);

  if (!draft.dispatchDate) {
    errors.dispatchDate = "Seleccione la fecha de despacho.";
  } else if (!isValidCivilDate(draft.dispatchDate)) {
    errors.dispatchDate = "La fecha de despacho no es válida.";
  }

  if (draft.items.length === 0) {
    errors.items = "Agregue al menos una línea de producto.";
  }

  const occurrences = productOccurrences(draft.items);
  draft.items.forEach((line) => {
    const lineErrors: PurchaseOrderCommercialLineErrors = {};
    const crates = parseCrates(line.crates);
    const birdsPerCrate = parseBirdsPerCrate(line.birdsPerCrate);
    const requestedMinWeight = parseWeight(line.requestedMinWeight);
    const requestedMaxWeight = parseWeight(line.requestedMaxWeight);
    const pricePerKg = parsePrice(line.pricePerKg);
    const context = resolvePurchaseOrderProductContext(line, catalogs, base);

    lineErrors.productId = productSelectionError(
      line,
      catalogs,
      base,
      occurrences,
    );
    if (crates === null) {
      lineErrors.crates = "Ingrese entre 1 y 999999999 jabas, sin ceros iniciales.";
    }
    if (birdsPerCrate === null) {
      lineErrors.birdsPerCrate = "Ingrese un entero de 1 a 15 aves por jaba.";
    }
    if (requestedMinWeight === null) {
      lineErrors.requestedMinWeight = "Ingrese un peso positivo con hasta 4 enteros y 3 decimales.";
    }
    if (requestedMaxWeight === null) {
      lineErrors.requestedMaxWeight = "Ingrese un peso positivo con hasta 4 enteros y 3 decimales.";
    }
    if (pricePerKg === null) {
      lineErrors.pricePerKg = "Ingrese un precio positivo con hasta 10 enteros y 4 decimales.";
    }

    if (requestedMinWeight !== null && requestedMaxWeight !== null) {
      if (requestedMinWeight > requestedMaxWeight) {
        lineErrors.requestedMinWeight = "El peso mínimo no puede superar al máximo.";
        lineErrors.requestedMaxWeight = "El peso máximo no puede ser menor que el mínimo.";
      } else if (context) {
        if (requestedMinWeight < context.minWeight) {
          lineErrors.requestedMinWeight = `El mínimo permitido es ${context.minWeight} kg.`;
        }
        if (requestedMaxWeight > context.maxWeight) {
          lineErrors.requestedMaxWeight = `El máximo permitido es ${context.maxWeight} kg.`;
        }
      }
    }

    Object.keys(lineErrors).forEach((key) => {
      const field = key as keyof PurchaseOrderCommercialLineErrors;
      if (lineErrors[field] === undefined) delete lineErrors[field];
    });
    if (hasLineErrors(lineErrors)) errors.lines[line.draftKey] = lineErrors;
  });

  if (errors.supplierId === undefined) delete errors.supplierId;
  if (errors.buyingLegalEntityId === undefined) delete errors.buyingLegalEntityId;
  return errors;
}

export function buildCreatePurchaseOrderCommercialInput(
  draft: PurchaseOrderCommercialDraft,
  catalogs: PurchaseOrderCommercialFormCatalogs,
): PurchaseOrderCommercialBuildResult<CreatePurchaseOrderCommercialInput> {
  const errors = validatePurchaseOrderCommercialDraft(draft, catalogs);
  if (hasFormErrors(errors)) return { ok: false, errors };
  const lines = parsedLinesFromValidDraft(draft);
  return {
    ok: true,
    input: {
      supplierId: draft.supplierId,
      buyingLegalEntityId: draft.buyingLegalEntityId,
      dispatchDate: draft.dispatchDate,
      items: lines.map((line, index) => createItemInput(line, index)),
    },
  };
}

export function buildUpdatePurchaseOrderCommercialInput(
  draft: PurchaseOrderCommercialDraft,
  base: PurchaseOrderCommercialEditBase,
  catalogs: PurchaseOrderCommercialFormCatalogs,
): PurchaseOrderCommercialBuildResult<UpdatePurchaseOrderCommercialInput> {
  const errors = validatePurchaseOrderCommercialDraft(draft, catalogs, base);
  if (!hasTechnicalUuid(base.purchaseOrderId)) {
    errors.form = "El pedido no es válido para editarse.";
  } else if (
    !Number.isSafeInteger(base.expectedCommercialVersion) ||
    base.expectedCommercialVersion < 1
  ) {
    errors.form = "La versión comercial base del pedido no es válida.";
  }
  if (hasFormErrors(errors)) return { ok: false, errors };
  const lines = parsedLinesFromValidDraft(draft);
  return {
    ok: true,
    input: {
      purchaseOrderId: base.purchaseOrderId,
      expectedCommercialVersion: base.expectedCommercialVersion,
      supplierId: draft.supplierId,
      dispatchDate: draft.dispatchDate,
      items: lines.map((line, index) => createUpdateItemInput(line, index)),
      ...(draft.buyingLegalEntityId !== (base.originalBuyingLegalEntityId ?? "")
        ? { buyingLegalEntityId: draft.buyingLegalEntityId || null }
        : {}),
    },
  };
}

export function calculatePurchaseOrderLinePreview(
  line: PurchaseOrderCommercialDraftLine,
): number | null {
  const crates = parseCrates(line.crates);
  const birdsPerCrate = parseBirdsPerCrate(line.birdsPerCrate);
  const requestedMinWeight = parseWeight(line.requestedMinWeight);
  const pricePerKg = parsePrice(line.pricePerKg);
  if (
    crates === null ||
    birdsPerCrate === null ||
    requestedMinWeight === null ||
    pricePerKg === null
  ) {
    return null;
  }
  const preview = crates * birdsPerCrate * requestedMinWeight * pricePerKg;
  return Number.isFinite(preview) ? preview : null;
}

export function calculatePurchaseOrderTotalPreview(
  lines: readonly PurchaseOrderCommercialDraftLine[],
): number {
  return lines.reduce(
    (total, line) => total + (calculatePurchaseOrderLinePreview(line) ?? 0),
    0,
  );
}
