import {
  confirmMockDispatchReservation, previewMockDispatchReservation, readMockDispatchBalances, reverseMockDispatchReservation,
  type DispatchReservationRequest, type MockDispatchAvailabilityLedger,
} from "../features/warehouseT2/warehouseT2SharedAvailabilityLedger";
import { boardCapacityExcess } from "../features/warehouseT2/warehouseT2BoardLedger";
import { createExperimentLedger, experimentOrders, experimentTrucks } from "./dispatchExperimentFixtures";

type Source = (typeof experimentOrders)[number]["options"][number];
type TruckId = (typeof experimentTrucks)[number]["id"];
type Balances = ReturnType<typeof readMockDispatchBalances>;

interface Draft {
  readonly sourceKey: string;
  readonly truckId: TruckId;
  readonly amount: string;
  readonly opened: Balances;
  readonly acceptedCapacity: string | null;
}

export interface DispatchExperimentState {
  readonly ledger: MockDispatchAvailabilityLedger;
  readonly draft: Draft;
  readonly nextKey: number;
  readonly targets: ReadonlyMap<string, TruckId>;
  readonly notice: string;
}

export type DispatchExperimentAction =
  | { type: "source"; key: string }
  | { type: "truck"; id: TruckId }
  | { type: "amount"; value: string }
  | { type: "accept_capacity"; checked: boolean }
  | { type: "refresh" | "cancel" | "confirm" | "compete" }
  | { type: "undo"; key: string };

const sources = /* @__PURE__ */ experimentOrders.flatMap(order => order.options);
const byKey = /* @__PURE__ */ new Map<string, Source>(/* @__PURE__ */ sources.map(source => [source.key, source]));
const balancesFor = (ledger: MockDispatchAvailabilityLedger, source: Source): Balances =>
  source.demand ? readMockDispatchBalances(ledger, source.demand) : null;

function draftFor(ledger: MockDispatchAvailabilityLedger, source: Source, truckId: TruckId): Draft {
  return { sourceKey: source.key, truckId, amount: "", opened: balancesFor(ledger, source), acceptedCapacity: null };
}

export function createDispatchExperiment(): DispatchExperimentState {
  const ledger = createExperimentLedger();
  return { ledger, draft: draftFor(ledger, sources[0], experimentTrucks[0].id), nextKey: 1, targets: new Map(), notice: "" };
}

export function experimentReservations(state: DispatchExperimentState) {
  return [...state.ledger.attempts.values()].flatMap(({ outcome }) =>
    outcome.status === "confirmed" && !state.ledger.reversals.has(outcome.key)
      ? [{ ...outcome, truckId: state.targets.get(outcome.key) ?? null }] : []);
}

function crateFactor(source: Source) {
  if (source.unit === "JABAS") return 1;
  return source.unit === "UND" && source.line.birdsPerCrate.state === "accredited" ? source.line.birdsPerCrate.value : null;
}

function requestFor(state: DispatchExperimentState, source: Source, quantity: number, opened: Balances): DispatchReservationRequest | null {
  if (!source.demand || !opened || opened.availability.state !== "positive") return null;
  return {
    key: `b3-reserva-${state.nextKey}`, snapshot: state.ledger.snapshot,
    lines: [{
      demand: source.demand, unit: opened.pending.unit, quantity, availability: opened.availability.ref,
      expectedDemandVersion: opened.pending.version, expectedAvailabilityVersion: opened.availability.version,
    }],
  };
}

export function inspectDispatchExperiment(state: DispatchExperimentState) {
  const source = byKey.get(state.draft.sourceKey)!;
  const truck = experimentTrucks.find(item => item.id === state.draft.truckId)!;
  const balances = balancesFor(state.ledger, source);
  const opened = state.draft.opened;
  const liveStock = balances?.availability;
  const oldStock = opened?.availability;
  const changed = balances?.pending.version !== opened?.pending.version
    || (liveStock && "version" in liveStock ? liveStock.version : null) !== (oldStock && "version" in oldStock ? oldStock.version : null);
  const quantity = /^\d+$/.test(state.draft.amount) ? Number(state.draft.amount) : 0;
  const validQuantity = Number.isSafeInteger(quantity) && quantity > 0;
  const request = validQuantity ? requestFor(state, source, quantity, opened) : null;
  const preview = request ? previewMockDispatchReservation(state.ledger, request) : null;
  const factor = crateFactor(source);
  const load = experimentReservations(state).filter(reservation => reservation.truckId === truck.id)
    .flatMap(reservation => reservation.lines)
    .reduce((sum, line) => {
      const reservedSource = sources.find(item => item.demand?.externalOrderId === line.demand.externalOrderId
        && item.demand?.externalLineId === line.demand.externalLineId && item.demand?.field === line.demand.field)!;
      // Every reservation with a simulated truck passed the capacity gate.
      return sum + line.quantity / crateFactor(reservedSource)!;
    }, 0);
  const projected = factor !== null && validQuantity ? load + quantity / factor : null;
  const excess = projected === null ? 0 : boardCapacityExcess(projected, truck.capacity);
  const capacityKey = excess > 0 ? JSON.stringify([truck.id, load, projected]) : null;
  const accepted = capacityKey !== null && capacityKey === state.draft.acceptedCapacity;
  const canConfirm = preview?.status === "ready" && !changed && factor !== null && (!capacityKey || accepted);
  const competitor = source.supply === "roja"
    ? sources.find(item => item.supply === "roja" && item.key !== source.key)
    : undefined;
  const canCompete = competitor !== undefined && requestFor(state, competitor, 1, balancesFor(state.ledger, competitor)) !== null;
  return { source, truck, balances, changed, quantity, validQuantity, factor, load, projected, excess, capacityKey, accepted,
    canConfirm, request, competitor, canCompete };
}

export function dispatchExperimentReducer(state: DispatchExperimentState, action: DispatchExperimentAction): DispatchExperimentState {
  switch (action.type) {
    case "source": {
      const source = byKey.get(action.key);
      return source ? { ...state, draft: draftFor(state.ledger, source, state.draft.truckId), notice: "" } : state;
    }
    case "truck":
      return { ...state, draft: { ...state.draft, truckId: action.id, acceptedCapacity: null }, notice: "" };
    case "amount":
      return { ...state, draft: { ...state.draft, amount: action.value, acceptedCapacity: null }, notice: "" };
    case "undo": {
      const result = reverseMockDispatchReservation(state.ledger, action.key);
      return result.status === "reversed" ? { ...state, ledger: result.ledger, notice: "Reserva deshecha. Se restituyeron el pendiente y el saldo compartido." } : state;
    }
  }

  const view = inspectDispatchExperiment(state);
  switch (action.type) {
    case "refresh":
      return { ...state, draft: { ...state.draft, opened: view.balances, acceptedCapacity: null }, notice: "Saldos revisados. La cantidad solicitada se conserva." };
    case "cancel":
      return { ...state, draft: draftFor(state.ledger, view.source, state.draft.truckId), notice: "Borrador cancelado. Los saldos se conservan." };
    case "accept_capacity":
      return { ...state, draft: { ...state.draft, acceptedCapacity: action.checked ? view.capacityKey : null } };
    case "compete":
    case "confirm": {
      const competing = action.type === "compete";
      const other = view.competitor;
      const request = competing
        ? other && requestFor(state, other, 1, balancesFor(state.ledger, other))
        : view.canConfirm && view.request;
      if (!request) return state;
      const result = confirmMockDispatchReservation(state.ledger, request);
      if (result.outcome.status === "rejected") return {
        ...state, ledger: result.ledger, nextKey: state.nextKey + 1,
        notice: "La reserva se rechazó. Revise el pendiente y el saldo compartido.",
      };
      if (result.replayed) return state;
      const targets = competing ? state.targets : new Map(state.targets).set(request.key, state.draft.truckId);
      return {
        ...state, ledger: result.ledger, targets, nextKey: state.nextKey + 1,
        draft: competing ? state.draft : draftFor(result.ledger, view.source, state.draft.truckId),
        notice: competing ? "Otro despacho QA reservó 1 JABAS del saldo compartido." : "Reserva MOCK confirmada.",
      };
    }
  }
}
