import type { DispatchSnapshotRef } from "./warehouseT2DispatchProjection";
import type { DispatchMockLoadGroupResult } from "./warehouseT2DispatchLoadConversion";
import type { DispatchReservationRequest } from "./warehouseT2SharedAvailabilityLedger";
import {
  mockT2WindowsOverlap, sameMockT2FleetScope, selectMockT2Fleet,
  type MockT2CapacityAmount, type MockT2FleetCatalog, type MockT2FleetScope, type MockT2FleetSelection,
  type MockT2LoadWindow, type MockT2UnitRef,
} from "./warehouseT2MockFleet";

export interface MockT2LoadDraft {
  readonly id: string;
  readonly code: string;
  readonly unit: MockT2UnitRef;
  readonly window: MockT2LoadWindow | null;
  /** B1 reference and B2 receipt keys only. The upstream inventory and reservations remain authoritative. */
  readonly demandSnapshot: DispatchSnapshotRef & { readonly origin: "mock" };
  readonly reservationKeys: readonly DispatchReservationRequest["key"][];
  /** Read-only calculation results from cut 1, grouped for this load. */
  readonly groups: readonly DispatchMockLoadGroupResult[];
  /** Accredited weight of the whole load, if available. It is never added to group weights. */
  readonly loadWeight: MockT2CapacityAmount | null;
}

type Dimension = "crates" | "kilograms";
type CalculatedLoad = Readonly<Record<Dimension, number | null>>;

interface CapacityDiagnostic {
  readonly code: "capacity_indeterminate";
  readonly dimension: Dimension;
  readonly missing: "effective_capacity" | "calculated_load" | "both";
}

interface OverloadWarning {
  readonly dimension: Dimension;
  readonly capacity: number;
  readonly load: number;
  readonly excess: number;
}

interface LoadProjection {
  readonly id: string;
  readonly code: string;
  readonly scope: MockT2FleetScope;
  readonly window: MockT2LoadWindow;
  readonly catalogRevision: string;
  readonly resources: MockT2FleetSelection;
  readonly demandSnapshot: MockT2LoadDraft["demandSnapshot"];
  readonly reservationKeys: MockT2LoadDraft["reservationKeys"];
  readonly calculated: CalculatedLoad;
  readonly loadWeight: MockT2CapacityAmount | null;
  readonly diagnostics: readonly CapacityDiagnostic[];
  readonly warnings: readonly OverloadWarning[];
}

export interface MockT2OverloadAcceptance {
  readonly key: string;
  readonly acceptedBy: string;
  readonly acceptedAt: number;
}

export interface MockT2FixedLoad extends LoadProjection {
  readonly overloadAcceptance: MockT2OverloadAcceptance | null;
}

type FleetIssue = Extract<ReturnType<typeof selectMockT2Fleet>, { status: "review" }>["issue"];
type LoadReview = { readonly status: "review"; readonly issue: FleetIssue | "invalid_draft" | "duplicate_load" | "resource_overlap";
  readonly conflictingLoadId?: string };
type LoadInspection = LoadReview
  | { readonly status: "proposed"; readonly projection: LoadProjection; readonly confirmationKey: string | null };

const present = (value: string) => typeof value === "string" && value.trim().length > 0;
const validCrates = (value: number) => Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
const validKilograms = (value: number) => Number.isFinite(value) && value >= 0;

function calculateLoad(draft: MockT2LoadDraft): CalculatedLoad | null {
  const groupIds = new Set<string>();
  let crates: number | null = draft.groups.length ? 0 : null;
  let kilograms: number | null = crates;
  for (const group of draft.groups) {
    if (group.status === "unresolved") {
      crates = null;
      kilograms = null;
      continue;
    }
    if (group.group.loadId !== draft.id || !present(group.group.groupId) || groupIds.has(group.group.groupId)) return null;
    groupIds.add(group.group.groupId);
    crates = crates === null || group.crates === null ? null : crates + group.crates;
    kilograms = kilograms === null || group.kilograms === null ? null : kilograms + group.kilograms;
  }
  if (draft.loadWeight !== null) {
    const { value, evidence } = draft.loadWeight;
    if (!validKilograms(value) || !present(evidence?.reference) || !present(evidence?.version)) return null;
    kilograms = value;
  }
  if (crates !== null && !validCrates(crates)) return null;
  if (kilograms !== null && !validKilograms(kilograms)) return null;
  return { crates, kilograms };
}

export function inspectMockT2Load(
  catalog: MockT2FleetCatalog, fixedLoads: readonly MockT2FixedLoad[], draft: MockT2LoadDraft,
): LoadInspection {
  if (!present(draft.id) || !present(draft.code) || draft.demandSnapshot.origin !== "mock"
    || !present(draft.demandSnapshot.namespace) || !present(draft.demandSnapshot.revision)
    || draft.reservationKeys.some(key => !present(key)) || new Set(draft.reservationKeys).size !== draft.reservationKeys.length) {
    return { status: "review", issue: "invalid_draft" };
  }
  const picked = selectMockT2Fleet(catalog, draft.unit, draft.window);
  if (picked.status === "review") return picked;
  const { selection } = picked;
  const window = draft.window!;
  const sameScope = fixedLoads.filter(load => sameMockT2FleetScope(load.scope, catalog.scope));
  const code = draft.code.trim().toUpperCase();
  if (sameScope.some(load => load.id === draft.id || load.code.trim().toUpperCase() === code)) {
    return { status: "review", issue: "duplicate_load" };
  }
  const conflicting = sameScope.find(load => mockT2WindowsOverlap(load.window, window) && (
    load.resources.unit.id === selection.unit.id || load.resources.driver.id === selection.driver.id
    || (selection.trailer !== null && load.resources.trailer?.id === selection.trailer.id)
  ));
  if (conflicting) return { status: "review", issue: "resource_overlap", conflictingLoadId: conflicting.id };

  const calculated = calculateLoad(draft);
  if (!calculated) return { status: "review", issue: "invalid_draft" };
  const diagnostics: CapacityDiagnostic[] = [];
  const warnings: OverloadWarning[] = [];
  for (const dimension of ["crates", "kilograms"] as const) {
    const capacity = selection.effectiveCapacity[dimension]?.value ?? null;
    const load = calculated[dimension];
    if (capacity === null || load === null) {
      diagnostics.push({ code: "capacity_indeterminate", dimension,
        missing: capacity === null ? (load === null ? "both" : "effective_capacity") : "calculated_load" });
    } else if (load > capacity) warnings.push({ dimension, capacity, load, excess: load - capacity });
  }
  const projection: LoadProjection = {
    id: draft.id, code: draft.code, scope: catalog.scope, window, catalogRevision: catalog.revision,
    resources: selection, demandSnapshot: draft.demandSnapshot, reservationKeys: draft.reservationKeys,
    calculated, loadWeight: draft.loadWeight, diagnostics, warnings,
  };
  // Bind acceptance to what was reviewed, including conversion provenance and density revisions.
  const confirmationKey = warnings.length ? JSON.stringify([projection, draft.groups]) : null;
  return { status: "proposed", projection, confirmationKey };
}

/** Fixes a fleet snapshot only. Discarding a draft, inspection and fixing are independent of stock and reservations. */
export function fixMockT2Load(
  catalog: MockT2FleetCatalog, fixedLoads: readonly MockT2FixedLoad[], draft: MockT2LoadDraft,
  acceptance: MockT2OverloadAcceptance | null = null,
): { readonly status: "review"; readonly review: LoadReview; readonly loads: readonly MockT2FixedLoad[] }
  | { readonly status: "confirmation_required"; readonly inspection: Extract<LoadInspection, { status: "proposed" }>;
      readonly loads: readonly MockT2FixedLoad[] }
  | { readonly status: "fixed"; readonly load: MockT2FixedLoad; readonly loads: readonly MockT2FixedLoad[] } {
  const inspection = inspectMockT2Load(catalog, fixedLoads, draft);
  if (inspection.status === "review") return { status: "review", review: inspection, loads: fixedLoads };
  const { projection, confirmationKey } = inspection;
  if (confirmationKey !== null && (acceptance === null || acceptance.key !== confirmationKey
    || !present(acceptance.acceptedBy) || !Number.isSafeInteger(acceptance.acceptedAt) || acceptance.acceptedAt < 0)) {
    return { status: "confirmation_required", inspection, loads: fixedLoads };
  }
  const load = structuredClone({ ...projection, overloadAcceptance: confirmationKey === null ? null : acceptance });
  return { status: "fixed", load, loads: [...fixedLoads, load] };
}
