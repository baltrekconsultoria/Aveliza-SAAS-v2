import type { DispatchEvidence } from "./warehouseT2DispatchProjection";

type FleetCodeKind = "unit" | "trailer" | "driver" | "load";
export interface MockT2FleetCodeConvention {
  readonly prefix: string;
  readonly separator: ":" | "-";
  readonly tags: Readonly<Record<FleetCodeKind, string>>;
  readonly digits: number;
}

/** Provisional labels for the MOCK catalog. Technical IDs are independent of these labels. */
export const mockT2FleetCodeConvention: MockT2FleetCodeConvention = {
  prefix: "MOCK:T2", separator: ":", tags: { unit: "UNIDAD", trailer: "CARRETA", driver: "CHOFER", load: "CARGA" }, digits: 2,
};

export function formatMockT2FleetCode(convention: MockT2FleetCodeConvention, kind: FleetCodeKind, serial: number): string {
  const tags = Object.values(convention.tags);
  if (!/^[A-Z0-9]+([:-][A-Z0-9]+)*$/.test(convention.prefix) || ![":", "-"].includes(convention.separator)
    || tags.some(tag => !/^[A-Z0-9]+$/.test(tag)) || new Set(tags).size !== 4
    || !Number.isInteger(convention.digits) || convention.digits < 1 || convention.digits > 12
    || !Number.isSafeInteger(serial) || serial <= 0 || String(serial).length > convention.digits) {
    throw new Error("Convención o secuencia de código de flota MOCK inválida.");
  }
  return [convention.prefix, convention.tags[kind], String(serial).padStart(convention.digits, "0")].join(convention.separator);
}

export interface MockT2FleetScope {
  readonly origin: "mock";
  readonly program: "T2";
  readonly namespace: string;
}

export interface MockT2UnitRef extends MockT2FleetScope {
  readonly id: string;
}

export interface MockT2LoadWindow {
  /** Explicit half-open interval in Unix epoch milliseconds. No shifts are inferred. */
  readonly from: number;
  readonly until: number;
  readonly evidence: DispatchEvidence;
}

export interface MockT2CapacityAmount {
  readonly value: number;
  readonly evidence: DispatchEvidence;
}

export interface MockT2NominalCapacity {
  readonly crates: MockT2CapacityAmount | null;
  readonly kilograms: MockT2CapacityAmount | null;
}

interface Resource {
  readonly id: string;
  readonly code: string;
  readonly label: string;
  readonly revision: string;
  readonly active: boolean;
}

export interface MockT2MotorUnit extends Resource {
  readonly kind: "truck" | "tractor";
  readonly nominal: MockT2NominalCapacity;
}

export interface MockT2Trailer extends Resource {
  readonly nominal: MockT2NominalCapacity;
}

export type MockT2Driver = Resource;

export interface MockT2FleetAssignment {
  readonly id: string;
  readonly revision: string;
  readonly unitId: string;
  readonly trailerId: string | null;
  readonly driverId: string;
  readonly validity: { readonly from: number; readonly until: number | null; readonly evidence: DispatchEvidence };
  readonly assignedBy: string;
}

export interface MockT2TrailerCompatibility {
  readonly unitId: string;
  readonly trailerId: string;
  readonly rule: "sum" | "trailer_only";
  readonly evidence: DispatchEvidence;
}

export interface MockT2FleetCatalog {
  readonly scope: MockT2FleetScope;
  readonly revision: string;
  readonly units: readonly MockT2MotorUnit[];
  readonly trailers: readonly MockT2Trailer[];
  readonly drivers: readonly MockT2Driver[];
  readonly assignments: readonly MockT2FleetAssignment[];
  readonly compatibility: readonly MockT2TrailerCompatibility[];
}

type EffectiveAmount = { readonly value: number; readonly sources: readonly DispatchEvidence[] };
export interface MockT2EffectiveCapacity {
  readonly rule: "unit_only" | "sum" | "trailer_only";
  readonly crates: EffectiveAmount | null;
  readonly kilograms: EffectiveAmount | null;
}

export interface MockT2FleetSelection {
  readonly unit: MockT2MotorUnit;
  readonly trailer: MockT2Trailer | null;
  readonly driver: MockT2Driver;
  readonly assignment: MockT2FleetAssignment;
  readonly compatibility: MockT2TrailerCompatibility | null;
  readonly effectiveCapacity: MockT2EffectiveCapacity;
}

type FleetSelectionIssue = "scope_mismatch" | "window_unaccredited" | "unit_unavailable" | "no_current_driver"
  | "assignment_conflict" | "trailer_required" | "trailer_unavailable" | "trailer_compatibility_unaccredited";

const present = (value: string) => typeof value === "string" && value.trim().length > 0;
const evidenced = (evidence: DispatchEvidence) => !!evidence && present(evidence.reference) && present(evidence.version);
const timestamp = (value: number) => Number.isSafeInteger(value) && value >= 0;
const validWindow = ({ from, until, evidence }: MockT2FleetAssignment["validity"]) =>
  timestamp(from) && (until === null || (timestamp(until) && from < until)) && evidenced(evidence);
const validCapacity = ({ crates, kilograms }: MockT2NominalCapacity) =>
  (crates === null || (Number.isSafeInteger(crates.value) && crates.value >= 0 && evidenced(crates.evidence)))
  && (kilograms === null || (Number.isFinite(kilograms.value) && kilograms.value >= 0 && evidenced(kilograms.evidence)));
const end = (window: MockT2FleetAssignment["validity"]) => window.until ?? Infinity;

export const sameMockT2FleetScope = (a: MockT2FleetScope, b: MockT2FleetScope) =>
  a.origin === "mock" && b.origin === "mock" && a.program === "T2" && b.program === "T2" && a.namespace === b.namespace;

export const mockT2WindowsOverlap = (a: MockT2FleetAssignment["validity"], b: MockT2FleetAssignment["validity"]) =>
  a.from < end(b) && b.from < end(a);

export function createMockT2FleetCatalog(input: MockT2FleetCatalog): MockT2FleetCatalog {
  if (!sameMockT2FleetScope(input.scope, input.scope) || !present(input.scope.namespace) || !present(input.revision)) {
    throw new Error("Ámbito o revisión de flota MOCK T2 inválidos.");
  }
  const codes = new Set<string>();
  for (const resources of [input.units, input.trailers, input.drivers]) {
    const ids = new Set<string>();
    for (const resource of resources) {
      const code = resource.code.trim().toUpperCase();
      if (!present(resource.id) || !code || !present(resource.label) || !present(resource.revision) || ids.has(resource.id)
        || codes.has(code)) throw new Error("Identidad o código de flota MOCK inválido o duplicado.");
      ids.add(resource.id);
      codes.add(code);
    }
  }
  if (input.units.some(unit => !["truck", "tractor"].includes(unit.kind) || !validCapacity(unit.nominal))
    || input.trailers.some(trailer => !validCapacity(trailer.nominal))) throw new Error("Capacidad nominal MOCK inválida.");
  const assignmentIds = new Set<string>();
  for (const assignment of input.assignments) {
    if (!present(assignment.id) || assignmentIds.has(assignment.id) || !present(assignment.revision)
      || !present(assignment.unitId) || !present(assignment.driverId)
      || (assignment.trailerId !== null && !present(assignment.trailerId)) || !present(assignment.assignedBy)
      || !validWindow(assignment.validity)) throw new Error("Asignación de flota MOCK inválida o duplicada.");
    assignmentIds.add(assignment.id);
  }
  return structuredClone(input);
}

function composeCapacity(
  rule: MockT2EffectiveCapacity["rule"], unit: MockT2MotorUnit, trailer: MockT2Trailer | null,
): MockT2EffectiveCapacity {
  const sources = rule === "unit_only" ? [unit.nominal]
    : rule === "trailer_only" ? [trailer!.nominal] : [unit.nominal, trailer!.nominal];
  function dimension(key: keyof MockT2NominalCapacity): EffectiveAmount | null {
    const amounts = sources.map(source => source[key]);
    if (amounts.some(amount => amount === null)) return null;
    const value = amounts.reduce((total, amount) => total + amount.value, 0);
    if (!Number.isFinite(value) || (key === "crates" && !Number.isSafeInteger(value))) return null;
    return { value, sources: amounts.map(amount => amount.evidence) };
  }
  return { rule, crates: dimension("crates"), kilograms: dimension("kilograms") };
}

export function selectMockT2Fleet(
  catalog: MockT2FleetCatalog, ref: MockT2UnitRef, window: MockT2LoadWindow | null,
): { readonly status: "review"; readonly issue: FleetSelectionIssue }
  | { readonly status: "selected"; readonly selection: MockT2FleetSelection } {
  if (!sameMockT2FleetScope(catalog.scope, ref)) return { status: "review", issue: "scope_mismatch" };
  if (!window || window.until === null || !validWindow(window)) return { status: "review", issue: "window_unaccredited" };
  const unit = catalog.units.find(item => item.id === ref.id && item.active);
  if (!unit) return { status: "review", issue: "unit_unavailable" };
  const inWindow = catalog.assignments.filter(assignment => mockT2WindowsOverlap(assignment.validity, window));
  const candidates = inWindow.filter(assignment => assignment.unitId === unit.id);
  if (candidates.length > 1) return { status: "review", issue: "assignment_conflict" };
  const assignment = candidates[0];
  const driver = assignment && catalog.drivers.find(item => item.id === assignment.driverId && item.active);
  if (!driver || assignment.validity.from > window.from || end(assignment.validity) < window.until) {
    return { status: "review", issue: "no_current_driver" };
  }
  if (inWindow.some(other => other.id !== assignment.id && (other.driverId === driver.id
    || (assignment.trailerId !== null && other.trailerId === assignment.trailerId)))) {
    return { status: "review", issue: "assignment_conflict" };
  }
  if (assignment.trailerId === null && unit.kind === "tractor") return { status: "review", issue: "trailer_required" };
  const trailer = catalog.trailers.find(item => item.id === assignment.trailerId && item.active) ?? null;
  if (assignment.trailerId !== null && !trailer) return { status: "review", issue: "trailer_unavailable" };
  const expectedRule = unit.kind === "truck" ? "sum" : "trailer_only";
  const matches = trailer ? catalog.compatibility.filter(row => row.unitId === unit.id && row.trailerId === trailer.id) : [];
  const compatibility = matches[0] ?? null;
  if (trailer && (matches.length !== 1 || compatibility.rule !== expectedRule || !evidenced(compatibility.evidence))) {
    return { status: "review", issue: "trailer_compatibility_unaccredited" };
  }
  return { status: "selected", selection: {
    unit, trailer, driver, assignment, compatibility,
    effectiveCapacity: composeCapacity(trailer ? expectedRule : "unit_only", unit, trailer),
  } };
}
