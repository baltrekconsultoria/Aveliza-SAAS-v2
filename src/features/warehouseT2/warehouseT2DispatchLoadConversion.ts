import type {
  DispatchEvidence, DispatchLineRef, DispatchQuantityField, DispatchResolution, DispatchSex, DispatchSnapshotRef, DispatchUnit,
} from "./warehouseT2DispatchProjection";

export interface DispatchLoadProduct {
  readonly productId: string;
  readonly variantId: string | null;
  readonly sizeId: string | null;
  readonly sex: DispatchSex;
}

export interface DispatchPhysicalGroup {
  readonly loadId: string;
  readonly groupId: string;
}

export interface DispatchDensityScope {
  readonly kind: "farm" | "arrival" | "lot" | "load";
  readonly id: string;
}

interface DispatchDensityRecord {
  readonly densityId: string;
  readonly birdsPerCrate: number;
  readonly product: DispatchLoadProduct;
  readonly scope: DispatchDensityScope;
  readonly evidence: DispatchEvidence;
  readonly recordedBy: string;
  readonly recordedAt: string;
}

type DispatchProgrammedDensity = DispatchDensityRecord & { readonly kind: "programmed" };
type DispatchActualDensity = DispatchDensityRecord & { readonly kind: "actual" };
type DispatchAdjustedDensity = DispatchDensityRecord & {
  readonly kind: "adjusted";
  readonly reason: string;
  readonly supersedes: { readonly densityId: string; readonly version: string };
};
export type DispatchAppliedDensity = DispatchProgrammedDensity | DispatchActualDensity | DispatchAdjustedDensity;

export interface DispatchMockDensityInputs {
  readonly programmed: DispatchProgrammedDensity | null;
  readonly actual: DispatchActualDensity | null;
  readonly adjustment: DispatchAdjustedDensity | null;
  readonly priorAdjustments?: readonly DispatchAdjustedDensity[];
}

export interface DispatchMockLoadLine {
  /** An accredited B1 component. Consolidate portions of one component within this group before calling. */
  readonly source: DispatchLineRef & { readonly field: DispatchQuantityField };
  readonly original: { readonly quantity: number; readonly unit: string | null };
  readonly quantity: number;
  readonly unit: DispatchUnit;
  readonly product: DispatchResolution<DispatchLoadProduct>;
  readonly group: DispatchResolution<DispatchPhysicalGroup>;
  /** Farm, arrival or lot links expressly applicable to this line. The load comes from the group. */
  readonly densityScopes: readonly DispatchDensityScope[];
  readonly densities: DispatchMockDensityInputs;
}

export interface DispatchMockLoadGroupRequest {
  readonly snapshot: DispatchSnapshotRef & { readonly origin: "mock" };
  readonly phase: "planning" | "loading";
  readonly lines: readonly DispatchMockLoadLine[];
}

type ConversionIssue = "invalid_snapshot" | "empty_group" | "group_ambiguous" | "group_unaccredited"
  | "product_ambiguous" | "product_unaccredited" | "duplicate_component" | "overlapping_demand" | "invalid_quantity"
  | "density_missing" | "density_invalid" | "density_incompatible" | "adjustment_unaccredited" | "group_incompatible";

export type DispatchMockLoadGroupResult =
  | { readonly status: "unresolved"; readonly issue: ConversionIssue; readonly lines: readonly DispatchMockLoadLine[] }
  | {
    readonly status: "calculated";
    readonly group: DispatchPhysicalGroup;
    readonly lines: readonly DispatchMockLoadLine[];
    readonly native: { readonly quantity: number; readonly unit: DispatchUnit };
    readonly appliedDensity: DispatchAppliedDensity | null;
    readonly crates: number | null;
    readonly kilograms: number | null;
  };

const present = (value: string) => typeof value === "string" && value.trim().length > 0;
const evidenced = (value: DispatchEvidence) => present(value.reference) && present(value.version);
const sameEvidence = (a: DispatchEvidence, b: DispatchEvidence) => a.reference === b.reference && a.version === b.version;
const sameProduct = (a: DispatchLoadProduct, b: DispatchLoadProduct) =>
  a.productId === b.productId && a.variantId === b.variantId && a.sizeId === b.sizeId && a.sex === b.sex;
const sameScope = (a: DispatchDensityScope, b: DispatchDensityScope) => a.kind === b.kind && a.id === b.id;
const sameDensity = (a: DispatchAppliedDensity, b: DispatchAppliedDensity) => a.kind === b.kind
  && a.densityId === b.densityId && a.birdsPerCrate === b.birdsPerCrate
  && sameScope(a.scope, b.scope) && sameEvidence(a.evidence, b.evidence)
  && a.recordedAt === b.recordedAt && a.recordedBy === b.recordedBy
  && (a.kind !== "adjusted" || (b.kind === "adjusted" && a.reason === b.reason
    && a.supersedes.densityId === b.supersedes.densityId && a.supersedes.version === b.supersedes.version));

function validQuantity(quantity: number, unit: DispatchUnit) {
  return Number.isFinite(quantity) && quantity >= 0 && quantity <= Number.MAX_SAFE_INTEGER
    && (unit !== "UND" || Number.isSafeInteger(quantity));
}

function roundedCrates(birds: number, birdsPerCrate: number) {
  // Use the decimal represented by the supplied number to avoid rounding an exact quotient up twice.
  const [mantissa, exponent = "0"] = birdsPerCrate.toString().split("e");
  const [whole, fraction = ""] = mantissa.split(".");
  const scale = Number(exponent) - fraction.length;
  const denominator = BigInt(whole + fraction) * 10n ** BigInt(Math.max(scale, 0));
  const numerator = BigInt(birds) * 10n ** BigInt(Math.max(-scale, 0));
  return Number((numerator + denominator - 1n) / denominator);
}

function checkDensity(
  density: DispatchAppliedDensity, line: DispatchMockLoadLine, product: DispatchLoadProduct, loadId: string,
): ConversionIssue | null {
  if (!Number.isFinite(density.birdsPerCrate) || density.birdsPerCrate <= 0
    || !present(density.densityId) || !evidenced(density.evidence)
    || !present(density.recordedBy) || !Number.isFinite(Date.parse(density.recordedAt))) return "density_invalid";
  const inScope = density.scope.kind === "load"
    ? density.scope.id === loadId
    : present(density.scope.id) && line.densityScopes.some(scope => sameScope(scope, density.scope));
  return sameProduct(density.product, product) && inScope ? null : "density_incompatible";
}

function validAdjustmentHistory(
  current: DispatchAdjustedDensity, line: DispatchMockLoadLine, product: DispatchLoadProduct, loadId: string,
) {
  const { actual, programmed, priorAdjustments = [] } = line.densities;
  const records = [actual, programmed, ...priorAdjustments, current];
  const visited = new Set<DispatchAppliedDensity>();
  let revision: DispatchAppliedDensity = current;
  while (revision.kind === "adjusted") {
    if (visited.has(revision) || !present(revision.reason)) return false;
    visited.add(revision);
    const { densityId, version } = revision.supersedes;
    const predecessors = records.filter(candidate =>
      candidate && candidate.densityId === densityId && candidate.evidence.version === version);
    if (predecessors.length !== 1 || checkDensity(predecessors[0], line, product, loadId)) return false;
    revision = predecessors[0];
  }
  return true;
}

const isTotal = (field: DispatchQuantityField) => field === "quantity" || field === "presaleQuantity";

/** Calculates one explicitly accredited physical group. It never infers membership or changes balances. */
export function projectMockDispatchLoadGroup(request: DispatchMockLoadGroupRequest): DispatchMockLoadGroupResult {
  const { lines, snapshot } = request;
  const unresolved = (issue: ConversionIssue): DispatchMockLoadGroupResult => ({ status: "unresolved", issue, lines });
  if (snapshot.origin !== "mock" || !present(snapshot.namespace) || !present(snapshot.revision)) return unresolved("invalid_snapshot");
  const first = lines[0];
  if (!first) return unresolved("empty_group");
  const group = first.group;
  const product = first.product;
  const sourceFields = new Map<string, DispatchQuantityField[]>();
  let quantity = 0;
  let appliedDensity: DispatchAppliedDensity | null = null;

  for (const line of lines) {
    if (line.group.state !== "accredited") return unresolved(line.group.state === "ambiguous" ? "group_ambiguous" : "group_unaccredited");
    if (!present(line.group.value.loadId) || !present(line.group.value.groupId) || !evidenced(line.group.evidence)) {
      return unresolved("group_unaccredited");
    }
    if (line.product.state !== "accredited") return unresolved(line.product.state === "ambiguous" ? "product_ambiguous" : "product_unaccredited");
    const identity = line.product.value;
    if (!evidenced(line.product.evidence) || !present(identity.productId)
      || (identity.variantId !== null && !present(identity.variantId)) || (identity.sizeId !== null && !present(identity.sizeId))
      || !["male", "female", "mixed", "not_applicable"].includes(identity.sex)) return unresolved("product_unaccredited");
    if (group.state !== "accredited" || product.state !== "accredited"
      || line.group.value.loadId !== group.value.loadId || line.group.value.groupId !== group.value.groupId
      || !sameEvidence(line.group.evidence, group.evidence) || !sameProduct(identity, product.value)
      || line.unit !== first.unit) return unresolved("group_incompatible");
    const { externalOrderId, externalLineId, field } = line.source;
    if (!present(externalOrderId) || !present(externalLineId)) return unresolved("invalid_snapshot");
    const key = JSON.stringify([externalOrderId, externalLineId]);
    const fields = sourceFields.get(key) ?? [];
    if (fields.includes(field)) return unresolved("duplicate_component");
    if (fields.some(previous => isTotal(previous) || isTotal(field)
      || previous.startsWith("presale") !== field.startsWith("presale"))) return unresolved("overlapping_demand");
    fields.push(field);
    sourceFields.set(key, fields);
    if (!["UND", "JABAS", "KG"].includes(line.unit)
      || !validQuantity(line.quantity, line.unit) || !validQuantity(line.original.quantity, line.unit)
      || line.quantity > line.original.quantity) return unresolved("invalid_quantity");

    if (line.unit === "UND") {
      const { programmed, actual, adjustment } = line.densities;
      const density = adjustment ?? actual ?? (request.phase === "planning" ? programmed : null);
      if (!density) return unresolved("density_missing");
      const issue = checkDensity(density, line, identity, group.value.loadId);
      if (issue) return unresolved(issue);
      if (density.kind === "adjusted" && !validAdjustmentHistory(density, line, identity, group.value.loadId)) {
        return unresolved("adjustment_unaccredited");
      }
      if (appliedDensity && !sameDensity(appliedDensity, density)) return unresolved("group_incompatible");
      appliedDensity = density;
    }
    quantity += line.quantity;
  }
  if (!validQuantity(quantity, first.unit)) return unresolved("invalid_quantity");
  const crates = appliedDensity ? roundedCrates(quantity, appliedDensity.birdsPerCrate) : first.unit === "JABAS" ? quantity : null;
  if (crates !== null && !validQuantity(crates, appliedDensity ? "UND" : "JABAS")) return unresolved("invalid_quantity");
  return {
    status: "calculated", group: group.value, lines, native: { quantity, unit: first.unit },
    appliedDensity, crates, kilograms: first.unit === "KG" ? quantity : null,
  };
}
