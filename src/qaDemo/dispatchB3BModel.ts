import { projectMockDispatchLoadGroup } from "../features/warehouseT2/warehouseT2DispatchLoadConversion";
import type { DispatchLoadProduct, DispatchMockDensityInputs } from "../features/warehouseT2/warehouseT2DispatchLoadConversion";
import { previewMockDispatchReservation, readMockDispatchBalances } from "../features/warehouseT2/warehouseT2SharedAvailabilityLedger";
import { applyMockT2InventorySessionEvent, readMockT2InventoryAvailability, reserveMockT2Inventory } from "../features/warehouseT2/warehouseT2MockInventoryAvailability";
import { fixMockT2Load, inspectMockT2Load } from "../features/warehouseT2/warehouseT2MockFleetLoad";
import type { MockT2LoadDraft } from "../features/warehouseT2/warehouseT2MockFleetLoad";
import { applyMockDispatchCycleCommand, readMockDispatchAuthorizationManifest } from "../features/warehouseT2/warehouseT2MockDispatchLifecycle";
import type { MockDispatchCycle, MockDispatchCycleCommand, MockDispatchCycleLoad } from "../features/warehouseT2/warehouseT2MockDispatchLifecycle";
import { b3bCode, b3bEvidence, b3bFleet, b3bOrders, b3bSnapshot, b3bWhen, createB3BCycle, type B3BSource } from "./dispatchB3BFixtures";

const actor = "Operador QA";
const permissionRef = "Permiso de salida MOCK · Operador QA";
const policy = { canAuthorize: (command: { authorizationRef: string; actorId: string }) =>
  command.actorId === actor && command.authorizationRef === permissionRef };
const sources = /* @__PURE__ */ b3bOrders.flatMap(order => order.lines);
const findSource = (key: string) => sources.find(source => source.key === key)!;
const findDemandSource = (line: { demand: { externalLineId: string } }) => findSource(line.demand.externalLineId);
const quantityFrom = (raw: string) => /^\d+$/.test(raw) && Number.isSafeInteger(Number(raw)) && Number(raw) > 0 ? Number(raw) : null;

interface Draft {
  readonly lineKey: string;
  readonly unitId: string;
  readonly mode: "partial" | "whole";
  readonly amount: string;
  readonly opened: ReadonlyMap<string, { demand: number; availability: number }>;
  readonly accepted: string | null;
}

export interface B3BState {
  readonly cycle: MockDispatchCycle;
  readonly draft: Draft;
  readonly serial: number;
  readonly operation: number;
  readonly selectedLoadId: string | null;
  readonly notice: string;
  readonly lastCommand: MockDispatchCycleCommand | null;
}

export type B3BAction =
  | { type: "source"; lineKey: string }
  | { type: "unit"; unitId: string }
  | { type: "mode"; mode: Draft["mode"] }
  | { type: "amount"; value: string }
  | { type: "accept_overload"; checked: boolean }
  | { type: "refresh" | "discard" | "receive_stock" | "replay" }
  | { type: "reserve"; serial: number }
  | { type: "choose_load"; id: string }
  | ({ loadId: string; version: number } & (
    { type: "close" | "undo" | "cancel" | "depart" } | { type: "authorize"; permit: boolean }
    | { type: "register_return"; lineId: string; amount: string; reason: string }
    | { type: "register_full_return"; reason: string }
    | { type: "receive_return"; returnId: string; destination: "stock" | "temporary" }
  ));

function openBalances(cycle: MockDispatchCycle) {
  const opened = new Map<string, { demand: number; availability: number }>();
  for (const source of sources) {
    const balance = readMockDispatchBalances(cycle.inventorySession.ledger, source.demand);
    if (balance && "version" in balance.availability) {
      opened.set(source.key, { demand: balance.pending.version, availability: balance.availability.version });
    }
  }
  return opened;
}

export function createB3BState(): B3BState {
  const cycle = createB3BCycle();
  return { cycle, serial: 1, operation: 1, selectedLoadId: null, notice: "", lastCommand: null,
    draft: { lineKey: sources[0].key, unitId: b3bFleet.units[0].id, mode: "partial", amount: "", opened: openBalances(cycle), accepted: null } };
}

function convert(source: B3BSource, quantity: number, loadId: string) {
  const unit = source.component.unit;
  const product: DispatchLoadProduct = {
    productId: source.line.product.value!, variantId: source.line.variant.value, sex: source.line.sex.value!,
    sizeId: "TAMAÑO-MOCK",
  };
  const lot = { kind: "lot" as const, id: source.availability.id };
  const common = { product, evidence: b3bEvidence.density, recordedBy: actor, recordedAt: b3bWhen };
  const densities: DispatchMockDensityInputs = {
    programmed: source.offer.programmed === null ? null
      : { ...common, kind: "programmed", densityId: source.key + "-plan", scope: lot, birdsPerCrate: source.offer.programmed },
    actual: source.offer.actual === null ? null
      : { ...common, kind: "actual", densityId: source.key + "-real", scope: { kind: "load", id: loadId }, birdsPerCrate: source.offer.actual },
    adjustment: null,
  };
  return projectMockDispatchLoadGroup({ snapshot: b3bSnapshot, phase: "planning", lines: [{
    source: source.demand, original: { quantity: source.component.quantity, unit: source.line.original.unit },
    quantity, unit,
    product: { state: "accredited", value: product, evidence: b3bEvidence.demand },
    group: { state: "accredited", value: { loadId, groupId: source.key }, evidence: b3bEvidence.operation }, densityScopes: [lot], densities,
  }] });
}

export function inspectB3B(state: B3BState) {
  const { draft, cycle, serial } = state;
  const source = findSource(draft.lineKey);
  const order = b3bOrders.find(item => item.id === source.demand.externalOrderId)!;
  const ledger = cycle.inventorySession.ledger;
  const requested = draft.mode === "whole" ? order.lines : [source];
  const entries = requested.map(row => {
    const balance = readMockDispatchBalances(ledger, row.demand)!;
    const opened = draft.opened.get(row.key)!;
    const amount = draft.mode === "whole" ? balance.pending.remaining : quantityFrom(draft.amount);
    return { row, balance, opened, amount };
  });
  const stale = entries.some(({ balance, opened }) => balance.pending.version !== opened.demand
    || ("version" in balance.availability && balance.availability.version !== opened.availability));
  const active = entries.filter(entry => entry.amount !== null && entry.amount > 0);
  const loadId = b3bCode("load", serial);
  const key = "QA-B3B-RES-" + serial;
  const start = Date.parse(b3bWhen) + (serial - 1) * 3_600_000;
  const loadDraft: MockT2LoadDraft = {
    id: loadId, code: loadId, unit: { ...b3bFleet.scope, id: draft.unitId },
    window: { from: start, until: start + 3_600_000, evidence: b3bEvidence.fleet },
    demandSnapshot: b3bSnapshot, reservationKeys: [key],
    groups: active.map(({ row, amount }) => convert(row, amount!, loadId)), loadWeight: null,
  };
  const request = { key, snapshot: b3bSnapshot, lines: active.map(({ row, opened, amount }) => ({
    demand: row.demand, availability: row.availability, unit: row.component.unit, quantity: amount!,
    expectedDemandVersion: opened.demand, expectedAvailabilityVersion: opened.availability,
  })) };
  const reservation = active.length ? previewMockDispatchReservation(ledger, request) : null;
  const loads = [...cycle.loads.values()].filter(load => load.phase !== "cancelled").map(load => load.fleet);
  const assessed = inspectMockT2Load(b3bFleet, loads, loadDraft);
  const needsAcceptance = assessed.status === "proposed" && assessed.confirmationKey !== null;
  const accepted = needsAcceptance && draft.accepted === assessed.confirmationKey;
  const inventory = readMockT2InventoryAvailability(cycle.inventorySession, source.availability,
    active.find(item => item.row.key === source.key)?.amount ?? undefined)!;
  const pending = readMockDispatchBalances(ledger, source.demand)!.pending;
  const canReserve = !stale && reservation?.status === "ready" && assessed.status === "proposed" && (!needsAcceptance || accepted);
  return { source, order, entries, inventory, pending, stale, reservation, loadDraft, assessed, loads, request, accepted, canReserve };
}

export function remainingB3BReturns(load: MockDispatchCycleLoad) {
  const recognized = new Map<string, number>();
  for (const returned of load.returns.values()) {
    for (const line of returned.lines) recognized.set(line.lineId, (recognized.get(line.lineId) ?? 0) + line.quantity);
  }
  return (load.authorization?.lines ?? []).map(line => ({
    ...line, quantity: line.quantity - (recognized.get(line.lineId) ?? 0),
  })).filter(line => line.quantity > 0);
}

const messages = {
  close: "Carga cerrada. Todavía se puede deshacer.",
  undo: "Reserva deshecha. Pendiente y disponible restituidos.",
  cancel: "Carga cancelada. Reservas restituidas.",
  authorize: "Salida autorizada. El deshacer simple quedó bloqueado.",
  depart: "Salida física registrada. Reserva consumida y existencia actualizada.",
  register_return: "Devolución registrada. Existencia física pendiente de recepción.",
  register_full_return: "Devolución completa registrada. Existencia física pendiente de recepción.",
  receive_return: "Devolución recibida. Existencia física actualizada.",
};

function stepLoad(state: B3BState, action: Extract<B3BAction, { loadId: string }>): B3BState {
  const load = state.cycle.loads.get(action.loadId);
  if (!load) return { ...state, notice: "Carga no encontrada." };
  if (action.version !== load.version) return { ...state, notice: "La versión de la carga cambió. Revise su estado." };
  const trace = { key: "QA-B3B-OP-" + state.operation, loadId: action.loadId, expectedVersion: action.version,
    actorId: actor, occurredAt: b3bWhen, evidence: b3bEvidence.operation };
  const placement = (line: { lineId: string; demand: { externalLineId: string } }, destination = "stock") => {
    const source = findDemandSource(line);
    const positionId = destination === "temporary" ? source.temporaryId : source.stockId;
    return { lineId: line.lineId, positionId, expectedVersion: state.cycle.inventorySession.inventory.positions.get(positionId)!.version };
  };
  let command: MockDispatchCycleCommand;
  switch (action.type) {
    case "close": command = { ...trace, kind: "close" }; break;
    case "undo": command = { ...trace, kind: "reverse", reservationKeys: load.reservationKeys, reason: "Deshacer en QA" }; break;
    case "cancel": command = { ...trace, kind: "cancel", reason: "Cancelar carga en QA" }; break;
    case "authorize": {
      const reviewed = readMockDispatchAuthorizationManifest(state.cycle, action.loadId);
      if (!action.permit || !reviewed) return { ...state, notice: "Se requiere permiso MOCK y un manifiesto vigente para autorizar." };
      command = { ...trace, kind: "authorize", authorizationRef: permissionRef, reviewed };
      break;
    }
    case "depart":
      command = { ...trace, kind: "depart", placements: (load.authorization?.lines ?? []).map(line => placement(line)) }; break;
    case "register_return":
    case "register_full_return": {
      const amount = action.type === "register_return" ? quantityFrom(action.amount) : null;
      const lines = action.type === "register_full_return"
        ? remainingB3BReturns(load).map(({ lineId, quantity }) => ({ lineId, quantity }))
        : amount ? [{ lineId: action.lineId, quantity: amount }] : [];
      if (!lines.length || !action.reason.trim() || !load.departureId) return { ...state, notice: "Ingrese una cantidad válida y el motivo de devolución." };
      command = { ...trace, kind: "register_return", returnId: "QA-B3B-DEV-" + state.operation, departureId: load.departureId,
        reason: action.reason, lines };
      break;
    }
    case "receive_return": {
      const record = load.returns.get(action.returnId);
      if (!record) return { ...state, notice: "Devolución no encontrada." };
      command = { ...trace, kind: "receive_return", returnId: action.returnId, receiptRef: "QA-B3B-REC-" + state.operation,
        condition: "Recepción física acreditada en QA", placements: record.lines.map(line => placement(line, action.destination)) };
      break;
    }
  }
  const result = applyMockDispatchCycleCommand(state.cycle, command, policy);
  if (result.status === "rejected") return { ...state, notice: result.issue === "return_exceeds_departed"
    ? "La devolución supera la cantidad despachada pendiente de devolver." : "Operación rechazada · " + result.issue };
  return { ...state, cycle: result.cycle, operation: state.operation + 1, lastCommand: command, notice: messages[action.type] };
}

export function b3bReducer(state: B3BState, action: B3BAction): B3BState {
  const changeDraft = (patch: Partial<Draft>) => ({ ...state, draft: { ...state.draft, accepted: null, ...patch }, notice: "" });
  switch (action.type) {
    case "source": return changeDraft({ lineKey: action.lineKey, amount: "", mode: "partial", opened: openBalances(state.cycle) });
    case "unit": return changeDraft({ unitId: action.unitId });
    case "mode": return changeDraft({ mode: action.mode, opened: openBalances(state.cycle) });
    case "amount": return changeDraft({ amount: action.value });
    case "refresh": return changeDraft({ opened: openBalances(state.cycle) });
    case "discard": return changeDraft({ amount: "", mode: "partial", opened: openBalances(state.cycle) });
    case "choose_load": return { ...state, selectedLoadId: action.id, notice: "" };
    case "accept_overload": {
      const assessment = inspectB3B(state).assessed;
      return changeDraft({ accepted: action.checked && assessment.status === "proposed" ? assessment.confirmationKey : null });
    }
    case "receive_stock": {
      const session = state.cycle.inventorySession;
      const source = findSource(state.draft.lineKey);
      const position = session.inventory.positions.get(source.stockId)!;
      const id = "QA-B3B-ENTRADA-" + state.operation;
      const updated = applyMockT2InventorySessionEvent(session, {
        id, kind: "receipt", origin: "mock_system", operationRef: id, occurredAt: b3bWhen, actor: { id: actor, role: "warehouse_operator" },
        evidence: b3bEvidence.inventory, lines: [{ positionId: position.id, expectedVersion: position.version, receiptLineRef: id, quantity: 12 }],
      });
      if (updated.status === "rejected") return { ...state, notice: "Recepción rechazada · " + updated.issue };
      return { ...state, cycle: { ...state.cycle, inventorySession: updated.session }, operation: state.operation + 1,
        notice: "Recepción de 12 " + source.component.unit + " acreditada en almacén MOCK. Revise saldos." };
    }
    case "reserve": {
      if (action.serial !== state.serial) return state;
      const view = inspectB3B(state);
      if (!view.canReserve) return { ...state, notice: view.stale ? "Los saldos cambiaron. Revise saldos antes de reservar." : "Revise la propuesta de reserva." };
      const fixed = fixMockT2Load(b3bFleet, view.loads, view.loadDraft, state.draft.accepted === null ? null : {
        key: state.draft.accepted, acceptedBy: actor, acceptedAt: Date.parse(b3bWhen),
      });
      const reserved = reserveMockT2Inventory(state.cycle.inventorySession, view.request);
      if (fixed.status !== "fixed" || reserved.outcome.status !== "confirmed") return { ...state, notice: "No se pudo fijar la reserva y la carga juntas." };
      const prepared = applyMockDispatchCycleCommand({ ...state.cycle, inventorySession: reserved.session }, {
        key: "QA-B3B-OP-" + state.operation, kind: "prepare", loadId: fixed.load.id, expectedVersion: 0,
        actorId: actor, occurredAt: b3bWhen, evidence: b3bEvidence.operation, fleet: fixed.load,
      }, policy);
      if (prepared.status === "rejected") return { ...state, notice: "No se pudo preparar la carga · " + prepared.issue };
      return { ...state, cycle: prepared.cycle, serial: state.serial + 1, operation: state.operation + 1, selectedLoadId: fixed.load.id,
        draft: { ...state.draft, mode: "partial", amount: "", accepted: null, opened: openBalances(prepared.cycle) },
        notice: "Reserva confirmada. Carga en preparación." };
    }
    case "replay": {
      if (!state.lastCommand) return state;
      const result = applyMockDispatchCycleCommand(state.cycle, state.lastCommand, policy);
      return { ...state, notice: result.status === "applied" && result.replayed ? "Reintento idempotente · Saldos conservados." : "Reintento rechazado." };
    }
    default: return stepLoad(state, action);
  }
}
