import type { WarehouseT2SalesOrderQaProjection } from "./warehouseT2SalesOrderQaProjection";
import type { WarehouseT2SalesOrderLine } from "./warehouseT2SalesOrderSource";

export type DispatchResolutionState = "accredited" | "ambiguous" | "unaccredited";
export type DispatchUnit = "UND" | "JABAS" | "KG";
export type DispatchSex = "male" | "female" | "mixed" | "not_applicable";
export type DispatchFamily = "confirmed" | "presale";
export type DispatchQuantityField = "quantity" | "femaleQuantity" | "maleQuantity"
  | "presaleQuantity" | "presaleFemaleQuantity" | "presaleMaleQuantity";
export type DispatchDemandBasis = "total" | "female" | "male" | "male_female_partition";

export interface DispatchEvidence {
  readonly reference: string;
  readonly version: string;
}

export type DispatchResolution<T> =
  | { readonly state: "accredited"; readonly value: T; readonly evidence: DispatchEvidence }
  | { readonly state: "ambiguous" | "unaccredited"; readonly value: null };

export interface DispatchSnapshotRef {
  readonly origin: "mock" | "commercial";
  readonly namespace: string;
  readonly revision: string;
}

export interface DispatchLineRef {
  readonly externalOrderId: string;
  readonly externalLineId: string;
}

export type DispatchSourceLabels = Pick<WarehouseT2SalesOrderLine, "supplierName" | "productName" | "birdType" | "unit">;

export interface DispatchLineMapping extends DispatchLineRef {
  readonly labels: Readonly<DispatchSourceLabels>;
  readonly evidence: DispatchEvidence;
  readonly productId?: string;
  /** null explicitly represents a product without a variant. Omission leaves it unresolved. */
  readonly variantId?: string | null;
  readonly sex?: DispatchSex;
  readonly units?: Readonly<Partial<Record<DispatchQuantityField, DispatchUnit>>>;
  readonly birdsPerCrate?: number;
  readonly basis?: Readonly<Partial<Record<DispatchFamily, DispatchDemandBasis>>>;
}

export interface DispatchMapping {
  readonly snapshot: DispatchSnapshotRef;
  readonly suppliers: readonly { readonly literal: string; readonly supplierId: string; readonly evidence: DispatchEvidence }[];
  readonly lines: readonly DispatchLineMapping[];
}

const familyFields = {
  confirmed: ["quantity", "femaleQuantity", "maleQuantity"],
  presale: ["presaleQuantity", "presaleFemaleQuantity", "presaleMaleQuantity"],
} as const;

const commercialFields = {
  quantity: "cantidad", femaleQuantity: "cantidadhembra", maleQuantity: "cantidadmacho",
  presaleQuantity: "Cantidad_confirmada", presaleFemaleQuantity: "Hembra_Confirmado", presaleMaleQuantity: "Macho_confirmado",
} as const;

export interface DispatchObservedQuantity {
  readonly sourceField: typeof commercialFields[DispatchQuantityField];
  readonly value: number | null;
  readonly sourceUnit: string | null;
  readonly unit: DispatchResolution<DispatchUnit>;
  readonly status: "reported" | "missing" | "invalid";
}

export interface DispatchDemandComponent {
  readonly field: DispatchQuantityField;
  readonly quantity: number;
  readonly unit: DispatchUnit;
}

export interface DispatchDemand {
  readonly total: DispatchObservedQuantity;
  readonly female: DispatchObservedQuantity;
  readonly male: DispatchObservedQuantity;
  readonly basis: DispatchResolution<DispatchDemandBasis>;
  /** The single accredited representation for this family. Alternative observations stay outside this list. */
  readonly components: readonly DispatchDemandComponent[];
}

export interface DispatchProjectionDiagnostic {
  readonly field: "identity" | "mapping" | "supplier" | "product" | "variant" | "sex" | "birdsPerCrate"
    | DispatchQuantityField | DispatchFamily;
  readonly code: "missing" | "invalid" | "ambiguous" | "snapshot_mismatch" | "labels_mismatch"
    | "basis_unaccredited" | "basis_inconsistent";
  readonly message: string;
}

export interface DispatchProjectedLine {
  readonly ref: DispatchLineRef;
  readonly identity: DispatchResolutionState;
  readonly original: Readonly<WarehouseT2SalesOrderLine>;
  readonly supplier: DispatchResolution<string>;
  readonly product: DispatchResolution<string>;
  readonly variant: DispatchResolution<string | null>;
  readonly sex: DispatchResolution<DispatchSex>;
  readonly birdsPerCrate: DispatchResolution<number>;
  readonly demand: Readonly<Record<DispatchFamily, DispatchDemand>>;
  readonly diagnostics: readonly DispatchProjectionDiagnostic[];
}

type CommercialOrder = WarehouseT2SalesOrderQaProjection["orders"][number];

export interface DispatchProjection {
  readonly snapshot: DispatchSnapshotRef;
  readonly orders: readonly (Omit<CommercialOrder, "lines"> & { readonly lines: readonly DispatchProjectedLine[] })[];
  readonly upstreamDiagnostics: Pick<WarehouseT2SalesOrderQaProjection, "adapterDiagnostics" | "mappingDiagnostics" | "unassociatedStatusEvaluations">;
}

const present = (value: string | null | undefined): value is string => typeof value === "string" && value.trim().length > 0;
const validEvidence = (evidence: DispatchEvidence) => present(evidence.reference) && present(evidence.version);
const unresolved = (state: "ambiguous" | "unaccredited" = "unaccredited"): DispatchResolution<never> => ({ state, value: null });
const accredited = <T>(value: T, evidence: DispatchEvidence): DispatchResolution<T> =>
  ({ state: "accredited", value, evidence: { ...evidence } });

function resolve<T>(matches: readonly { evidence: DispatchEvidence; value: T | undefined }[], isValid: (value: T) => boolean): DispatchResolution<T> {
  if (matches.length > 1) return unresolved("ambiguous");
  const match = matches[0];
  if (!match || match.value === undefined || !validEvidence(match.evidence) || !isValid(match.value)) return unresolved();
  return accredited(match.value, match.evidence);
}

function sameLabels(expected: DispatchSourceLabels, line: WarehouseT2SalesOrderLine) {
  return expected.supplierName === line.supplierName && expected.productName === line.productName
    && expected.birdType === line.birdType && expected.unit === line.unit;
}

function countIds(ids: readonly string[]) {
  const counts = new Map<string, number>();
  for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

function projectLine(
  line: WarehouseT2SalesOrderLine, ref: DispatchLineRef, identity: DispatchResolutionState,
  mapping: DispatchMapping | null,
): DispatchProjectedLine {
  const diagnostics: DispatchProjectionDiagnostic[] = [];
  if (identity !== "accredited") diagnostics.push({
    field: "identity", code: identity === "ambiguous" ? "ambiguous" : "missing",
    message: "La identidad o asociación comercial de la línea requiere revisión.",
  });
  if (!mapping) diagnostics.push({ field: "mapping", code: "snapshot_mismatch", message: "La correspondencia no acredita esta versión de origen." });
  const candidates = mapping?.lines.filter(item => item.externalOrderId === ref.externalOrderId && item.externalLineId === ref.externalLineId) ?? [];
  const matches = candidates.filter(item => sameLabels(item.labels, line));
  if (candidates.length && !matches.length) diagnostics.push({
    field: "mapping", code: "labels_mismatch", message: "Los valores originales difieren de la correspondencia registrada.",
  });
  const mapped = <T>(value: (item: DispatchLineMapping) => T | undefined, isValid: (result: T) => boolean) =>
    resolve(matches.map(item => ({ evidence: item.evidence, value: value(item) })), isValid);
  const supplier = resolve(mapping?.suppliers.filter(item => present(line.supplierName) && item.literal === line.supplierName)
    .map(item => ({ evidence: item.evidence, value: item.supplierId })) ?? [], present);
  const product = mapped(item => item.productId, id => present(line.productName) && present(id));
  const variant = mapped(item => item.variantId, id => product.state === "accredited" && (id === null || present(id)));
  const sex = mapped(item => item.sex, value => ["male", "female", "mixed", "not_applicable"].includes(value));
  const birdsPerCrate = mapped(item => item.birdsPerCrate, value => Number.isFinite(value) && value > 0);
  const report = (field: DispatchProjectionDiagnostic["field"], result: DispatchResolution<unknown>, label: string) => {
    if (result.state === "accredited") return;
    const ambiguous = result.state === "ambiguous";
    diagnostics.push({ field, code: ambiguous ? "ambiguous" : "missing", message: ambiguous
      ? `Hay más de una correspondencia para ${label}.`
      : `Falta acreditar ${label}.` });
  };
  report("supplier", supplier, "el proveedor");
  report("product", product, "el producto");
  report("variant", variant, "la variante");
  report("sex", sex, "el sexo");
  report("birdsPerCrate", birdsPerCrate, "el factor aves/jaba");

  const observe = (field: DispatchQuantityField): DispatchObservedQuantity => {
    const value = line[field];
    const unit = mapped(item => item.units?.[field], value => present(line.unit) && ["UND", "JABAS", "KG"].includes(value));
    const sourceField = commercialFields[field];
    if (value === null) return { sourceField, value, sourceUnit: line.unit, unit, status: "missing" };
    report(field, unit, `la unidad de ${sourceField}`);
    const valid = Number.isFinite(value) && value >= 0 && (!Number.isInteger(value) || Number.isSafeInteger(value));
    if (!valid) diagnostics.push({ field, code: "invalid", message: `La cantidad de ${sourceField} es inválida.` });
    return { sourceField, value, sourceUnit: line.unit, unit, status: valid ? "reported" : "invalid" };
  };

  const demand = (family: DispatchFamily): DispatchDemand => {
    const [totalField, femaleField, maleField] = familyFields[family];
    const total = observe(totalField);
    const female = observe(femaleField);
    const male = observe(maleField);
    let basis = mapped(item => item.basis?.[family], value => ["total", "female", "male", "male_female_partition"].includes(value));
    const components: DispatchDemandComponent[] = [];
    const component = (field: DispatchQuantityField, observed: DispatchObservedQuantity) =>
      observed.status === "reported" && observed.value !== null && observed.unit.state === "accredited"
        ? { field, quantity: observed.value, unit: observed.unit.value } : null;

    if (basis.state === "accredited") {
      const whole = component(totalField, total);
      const femalePart = component(femaleField, female);
      const malePart = component(maleField, male);
      const single = { total: whole, female: femalePart, male: malePart };
      const selected = basis.value === "male_female_partition" ? null : single[basis.value];
      if (selected) components.push(selected);
      else if (basis.value === "male_female_partition" && whole && femalePart && malePart
        && whole.unit === femalePart.unit && whole.unit === malePart.unit
        && whole.quantity === femalePart.quantity + malePart.quantity) {
        components.push(femalePart, malePart);
      } else {
        basis = unresolved();
        diagnostics.push({ field: family, code: "basis_inconsistent", message: "La base acreditada requiere cantidades válidas y unidades compatibles. Las particiones deben conciliar con el total informado." });
      }
    } else if (basis.state === "ambiguous") {
      report(family, basis, "la base de demanda");
    } else if ([total, female, male].some(quantity => quantity.status !== "missing")) {
      diagnostics.push({ field: family, code: "basis_unaccredited", message: "Falta acreditar qué cantidades representan la demanda. Los valores se conservan por separado." });
    }
    return { total, female, male, basis, components: identity === "accredited" ? components : [] };
  };

  return {
    ref, identity, original: { ...line }, supplier, product, variant, sex, birdsPerCrate,
    demand: { confirmed: demand("confirmed"), presale: demand("presale") }, diagnostics,
  };
}

/** Projects commercial observations using exact, versioned evidence supplied by the caller. */
export function projectWarehouseT2Dispatch(
  commercial: WarehouseT2SalesOrderQaProjection,
  snapshot: DispatchSnapshotRef,
  mapping: DispatchMapping,
): DispatchProjection {
  const sameSnapshot = present(snapshot.namespace) && present(snapshot.revision) && snapshot.origin === mapping.snapshot.origin
    && snapshot.namespace === mapping.snapshot.namespace && snapshot.revision === mapping.snapshot.revision;
  const orderCounts = countIds(commercial.orders.map(order => order.technicalIdentity.externalId));
  const lineCounts = countIds(commercial.orders.flatMap(order => order.lines.map(line => line.externalLineId)));
  const orders = commercial.orders.map(({ lines, ...order }) => {
    const externalOrderId = order.technicalIdentity.externalId;
    const mappedLines = lines.map(line => {
      const externalLineId = line.externalLineId;
      const ambiguous = (orderCounts.get(externalOrderId) ?? 0) > 1 || (lineCounts.get(externalLineId) ?? 0) > 1
        || order.associationStatus === "ambiguous_header_identity" || order.associationStatus === "ambiguous_evaluation";
      const mismatch = order.mappingDiagnostics.some(issue => issue.code === "customer_mismatch" && issue.detailExternalId === externalLineId);
      const identity = ambiguous ? "ambiguous"
        : !present(snapshot.namespace) || !present(snapshot.revision) || !present(externalOrderId) || !present(externalLineId)
          || order.associationStatus !== "matched" || mismatch ? "unaccredited" : "accredited";
      return projectLine(line, { externalOrderId, externalLineId }, identity, sameSnapshot ? mapping : null);
    });
    return {
      ...order,
      technicalIdentity: { ...order.technicalIdentity },
      orderReference: { ...order.orderReference },
      status: order.status && { ...order.status },
      mappingDiagnostics: order.mappingDiagnostics.map(issue => ({ ...issue })),
      lines: mappedLines,
    };
  });
  return {
    snapshot: { ...snapshot }, orders,
    upstreamDiagnostics: {
      adapterDiagnostics: commercial.adapterDiagnostics.map(issue => ({ ...issue })),
      mappingDiagnostics: commercial.mappingDiagnostics.map(issue => ({ ...issue })),
      unassociatedStatusEvaluations: commercial.unassociatedStatusEvaluations.map(item => ({ ...item, evaluation: { ...item.evaluation } })),
    },
  };
}
