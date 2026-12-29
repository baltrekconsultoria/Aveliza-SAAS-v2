import { equivalentCrates, INITIAL_DISPATCH_BOARD_ORDERS, INITIAL_DISPATCH_BOARD_TRUCKS } from './warehouseT2DispatchBoardModel';
import { assignPartial, availableQuantity, truckAllocations, type PartialAllocation, type PartialLedger, type PartialLine } from './warehouseT2PartialDispatchModel';
import {undoDispatchEntries} from './undoDispatchEntries';

export const BOARD_PROJECTION_ID = 'qa-board-projection';
export const BOARD_LINE_ID = 'confirmed-birds';

export type BoardInputUnit = 'aves' | 'jabas';
type BoardBirdType = 'M' | 'H' | 'R' | 'D';
export type BoardLine = PartialLine & {
  readonly supplier: string;
  readonly product: string;
  readonly unit: BoardInputUnit;
  readonly birdType: BoardBirdType | null;
};
export type BoardSource =
  | { kind: 'zone'; id: string }
  | { kind: 'order'; id: string }
  | { kind: 'line'; id: string; lineId: string };

export type BoardLedger = Omit<PartialLedger, 'lines'> & {
  readonly lines: readonly BoardLine[];
  readonly lastAssignment?: { readonly truckId: string; readonly allocationIds: readonly string[] };
};

type BoardFixtureLine = Pick<BoardLine, 'lineId' | 'total' | 'supplier' | 'product' | 'unit' | 'birdType'>;

// Explicit QA data. Type codes are supplied per line, never inferred from product names.
// The two bird lines of MOCK-PED-002 retain their original totals and density.
const fixtureLines: Readonly<Record<string, readonly Partial<BoardFixtureLine>[]>> = {
  'mock-order-001': [{ birdType: 'M' }],
  'mock-order-002': [
    { birdType: 'H', total: 40 },
    { birdType: 'M', total: 50, lineId: 'supplier-b-birds', supplier: 'Proveedor B QA', product: 'Pollo seleccionado QA' },
  ],
  'mock-order-004': [{ birdType: 'H' }],
  'mock-order-005': [
    { birdType: 'M' },
    { birdType: 'R', total: 2, unit: 'jabas', lineId: 'hen-r', product: 'Gallinas QA' },
    { birdType: 'D', total: 1, unit: 'jabas', lineId: 'hen-d', product: 'Gallinas QA' },
  ],
};

export const boardLines: readonly BoardLine[] = INITIAL_DISPATCH_BOARD_ORDERS.flatMap(order => {
  const base: BoardLine = {
    projectionId: BOARD_PROJECTION_ID, orderId: order.id, lineId: BOARD_LINE_ID,
    unit: 'aves', supplier: 'Proveedor A QA', product: 'Pollo QA', birdType: null, total: order.confirmedQuantity,
  };
  return (fixtureLines[order.id] ?? [{}]).map(line => ({ ...base, ...line }));
});

export function createBoardLedger(): BoardLedger {
  return { lines: boardLines, truckIds: INITIAL_DISPATCH_BOARD_TRUCKS.map(truck => truck.id), allocations: [] };
}

function boardOrder(orderId: string) {
  return INITIAL_DISPATCH_BOARD_ORDERS.find(order => order.id === orderId);
}

export function boardLineEquivalentCrates(line: BoardLine, quantity: number): number | null {
  if (line.unit === 'jabas') return quantity;
  return equivalentCrates({ confirmedQuantity: quantity, birdsPerCrate: boardOrder(line.orderId)?.birdsPerCrate });
}

function boardLine(state: BoardLedger, orderId: string, lineId: string) {
  const source = boardLines.find(line => line.orderId === orderId && line.lineId === lineId);
  return source && state.lines.find(line => line.projectionId === BOARD_PROJECTION_ID && line.orderId === orderId
    && line.lineId === lineId && line.total === source.total && line.unit === source.unit);
}

export function boardTruckLoad(state: BoardLedger, truckId: string): number | null {
  if (!INITIAL_DISPATCH_BOARD_TRUCKS.some(truck => truck.id === truckId)) return null;
  let load = 0;
  for (const allocation of truckAllocations(state, truckId)) {
    const line = boardLine(state, allocation.orderId, allocation.lineId);
    if (allocation.projectionId !== BOARD_PROJECTION_ID || !line || allocation.unit !== line.unit
      || allocation.dimension !== 'total' || !Number.isSafeInteger(allocation.quantity) || allocation.quantity <= 0) return null;
    const crates = boardLineEquivalentCrates(line, allocation.quantity);
    if (crates === null) return null;
    load += crates;
  }
  return Number.isFinite(load) ? load : null;
}

function appendBoardQuantity(state: BoardLedger, entry: PartialAllocation): BoardLedger {
  const line = boardLine(state, entry.orderId, entry.lineId);
  if (!line || entry.dimension !== 'total') return state;
  const next = assignPartial(state, line, entry);
  return next === state ? state : { ...state, allocations: next.allocations };
}

export function assignBoardQuantity(state: BoardLedger, entry: PartialAllocation): BoardLedger {
  return applyBoardEntries(state, [entry]);
}

export function assignBoardPending(state: BoardLedger, entry: Omit<PartialAllocation, 'quantity'>): BoardLedger {
  const line = boardLine(state, entry.orderId, entry.lineId);
  const pending = line && availableQuantity(state, line, 'total');
  return pending ? assignBoardQuantity(state, { ...entry, quantity: pending }) : state;
}

export function boardEntry(line: BoardLine, truckId: string, id: string, quantity: number): PartialAllocation {
  return { id, truckId, quantity, orderId: line.orderId, lineId: line.lineId, projectionId: line.projectionId, dimension: 'total', unit: line.unit };
}

export function boardPendingLines(state: BoardLedger, source: BoardSource) {
  return state.lines.flatMap(line => {
    if (line.projectionId !== BOARD_PROJECTION_ID) return [];
    const matches = source.kind === 'zone' ? boardOrder(line.orderId)?.zone === source.id
      : line.orderId === source.id && (source.kind !== 'line' || line.lineId === source.lineId);
    const pending = matches && availableQuantity(state, line, 'total');
    return pending ? [{ line, pending }] : [];
  });
}

export function boardCrateSummary(rows: readonly { line: BoardLine; quantity: number }[]) {
  let crates = 0;
  let incomplete = false;
  for (const { line, quantity } of rows) {
    if (!quantity) continue;
    const equivalent = boardLineEquivalentCrates(line, quantity);
    if (equivalent === null) incomplete = true;
    else crates += equivalent;
  }
  return { crates, incomplete };
}

export type BoardCapacityPreview = {
  readonly truckId: string;
  readonly capacity: number;
  readonly currentLoad: number;
  readonly projectedLoad: number;
  readonly excess: number;
};

export function boardCapacityExcess(load: number, capacity: number) {
  const difference = load - capacity;
  return difference > Number.EPSILON * Math.max(capacity, load) * 4 ? difference : 0;
}

export function boardCapacityPreview(state: BoardLedger, truckId: string, rows: readonly { line: BoardLine; quantity: number }[]): BoardCapacityPreview | null {
  const capacity = INITIAL_DISPATCH_BOARD_TRUCKS.find(truck => truck.id === truckId)?.nominalCapacityEquivalentCrates;
  const currentLoad = boardTruckLoad(state, truckId);
  const { crates, incomplete } = boardCrateSummary(rows);
  if (!rows.length || capacity === undefined || currentLoad === null || incomplete) return null;
  const projectedLoad = currentLoad + crates;
  return { truckId, capacity, currentLoad, projectedLoad, excess: boardCapacityExcess(projectedLoad, capacity) };
}

export function boardOverloadAcknowledged(preview: BoardCapacityPreview, acknowledged: BoardCapacityPreview | null | undefined) {
  return acknowledged?.truckId === preview.truckId && acknowledged.capacity === preview.capacity && acknowledged.currentLoad === preview.currentLoad
    && acknowledged.projectedLoad === preview.projectedLoad;
}

export function getAssignmentLimit(state: BoardLedger, line: BoardLine, truckId: string, pending: number) {
  const unitsPerCrate = line.unit === 'jabas' ? 1 : boardOrder(line.orderId)?.birdsPerCrate;
  const truck = INITIAL_DISPATCH_BOARD_TRUCKS.find(item => item.id === truckId);
  const load = boardTruckLoad(state, truckId);
  if (!unitsPerCrate || !truck || load === null) return 0;
  // Validate both the rounded candidate and its predecessor at the source-unit boundary.
  const limit = Math.min(pending, Math.ceil((truck.nominalCapacityEquivalentCrates - load) * unitsPerCrate));
  const fits = (quantity: number) => assignBoardQuantity(state, boardEntry(line, truckId, 'board-limit-probe', quantity)) !== state;
  if (limit < 1) return 0;
  if (fits(limit)) return limit;
  return limit > 1 && fits(limit - 1) ? limit - 1 : 0;
}

export function boardInputQuantity(line: BoardLine, unit: BoardInputUnit, quantity: number): number | null {
  if (!Number.isSafeInteger(quantity) || quantity < 1) return null;
  if (unit === line.unit) return quantity;
  if (line.unit === 'jabas') return null;
  // Only the existing fixture density can convert whole crates into birds.
  const density = boardOrder(line.orderId)?.birdsPerCrate;
  if (!density || !Number.isSafeInteger(density)) return null;
  const birds = quantity * density;
  return Number.isSafeInteger(birds) ? birds : null;
}

function applyBoardEntries(state: BoardLedger, entries: readonly PartialAllocation[], acknowledged?: BoardCapacityPreview): BoardLedger {
  const truckId = entries[0]?.truckId;
  if (!truckId) return state;
  const rows = entries.flatMap(entry => {
    const line = boardLine(state, entry.orderId, entry.lineId);
    return line && entry.truckId === truckId ? [{ line, quantity: entry.quantity }] : [];
  });
  if (rows.length !== entries.length) return state;
  const preview = boardCapacityPreview(state, truckId, rows);
  if (!preview || (preview.excess > 0 && !boardOverloadAcknowledged(preview, acknowledged))) return state;
  let next = state;
  for (const entry of entries) {
    const result = appendBoardQuantity(next, entry);
    if (result === next) return state;
    next = result;
  }
  return next;
}

export function commitBoardEntries(state: BoardLedger, entries: readonly PartialAllocation[], acknowledged?: BoardCapacityPreview): BoardLedger {
  const next = applyBoardEntries(state, entries, acknowledged);
  if (next === state) return state;
  return { ...next, lastAssignment: { truckId: entries[0].truckId, allocationIds: entries.map(entry => entry.id) } };
}

export function boardSourceEntries(state: BoardLedger, source: BoardSource, truckId: string, operationId: string) {
  return boardPendingLines(state, source).map(({ line, pending }, index) =>
    boardEntry(line, truckId, `${operationId}-${index}`, pending));
}

export function assignBoardSource(state: BoardLedger, source: BoardSource, truckId: string, operationId: string): BoardLedger {
  if (source.kind === 'line') return state;
  return commitBoardEntries(state, boardSourceEntries(state, source, truckId, operationId));
}

export function undoBoardAssignment(state: BoardLedger): BoardLedger {
  if (!state.lastAssignment) return state;
  return {
    ...state,
    allocations: undoDispatchEntries(state.allocations,state.lastAssignment.allocationIds),
    lastAssignment: undefined,
  };
}
