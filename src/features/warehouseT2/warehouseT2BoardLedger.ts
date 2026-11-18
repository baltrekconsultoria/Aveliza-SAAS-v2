import { INITIAL_DISPATCH_BOARD_ORDERS, INITIAL_DISPATCH_BOARD_TRUCKS } from './warehouseT2DispatchBoardModel';
import { assignPartial, availableQuantity, truckAllocations, type PartialAllocation, type PartialLedger, type PartialLine } from './warehouseT2PartialDispatchModel';

export const BOARD_PROJECTION_ID = 'qa-board-projection';
export const BOARD_LINE_ID = 'confirmed-birds';

export type BoardLine = PartialLine & { readonly supplier: string; readonly product: string };
export type BoardSource =
  | { kind: 'zone'; id: string }
  | { kind: 'order'; id: string }
  | { kind: 'line'; id: string; lineId: string };

export type BoardLedger = Omit<PartialLedger, 'lines'> & {
  readonly lines: readonly BoardLine[];
  readonly lastAssignment?: { readonly truckId: string; readonly allocationIds: readonly string[] };
};

// Synthetic QA identities. The two lines of MOCK-PED-002 preserve its R3 total and density.
export const boardLines: readonly BoardLine[] = INITIAL_DISPATCH_BOARD_ORDERS.flatMap(order => {
  const base = { projectionId: BOARD_PROJECTION_ID, orderId: order.id, unit: 'aves', lineId: BOARD_LINE_ID, supplier: 'Proveedor A QA', product: 'Pollo QA' };
  return order.id === 'mock-order-002'
    ? [{ ...base, total: 40 }, { ...base, lineId: 'supplier-b-birds', supplier: 'Proveedor B QA', product: 'Pollo seleccionado QA', total: 50 }]
    : [{ ...base, total: order.confirmedQuantity }];
});

export function createBoardLedger(): BoardLedger {
  return { lines: boardLines, truckIds: INITIAL_DISPATCH_BOARD_TRUCKS.map(truck => truck.id), allocations: [] };
}

function boardOrder(orderId: string) {
  return INITIAL_DISPATCH_BOARD_ORDERS.find(order => order.id === orderId);
}

function densityFor(orderId: string) {
  const density = boardOrder(orderId)?.birdsPerCrate;
  return density && Number.isFinite(density) && density > 0 ? density : null;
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
    const density = densityFor(allocation.orderId);
    if (allocation.projectionId !== BOARD_PROJECTION_ID || !boardLine(state, allocation.orderId, allocation.lineId)
      || allocation.unit !== 'aves' || allocation.dimension !== 'total' || !Number.isSafeInteger(allocation.quantity)
      || allocation.quantity <= 0 || density === null) return null;
    load += allocation.quantity / density;
  }
  return Number.isFinite(load) ? load : null;
}

export function assignBoardQuantity(state: BoardLedger, entry: PartialAllocation): BoardLedger {
  const line = boardLine(state, entry.orderId, entry.lineId);
  const truck = INITIAL_DISPATCH_BOARD_TRUCKS.find(item => item.id === entry.truckId);
  const density = densityFor(entry.orderId);
  const load = boardTruckLoad(state, entry.truckId);
  if (!line || !truck || density === null || load === null || entry.unit !== 'aves' || entry.dimension !== 'total'
    || load + entry.quantity / density > truck.nominalCapacityEquivalentCrates) return state;
  const next = assignPartial(state, line, entry);
  return next === state ? state : { ...state, allocations: next.allocations };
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

export function getAssignmentLimit(state: BoardLedger, line: BoardLine, truckId: string, pending: number) {
  const density = densityFor(line.orderId);
  const truck = INITIAL_DISPATCH_BOARD_TRUCKS.find(item => item.id === truckId);
  const load = boardTruckLoad(state, truckId);
  if (!density || !truck || load === null) return 0;
  // Preserve the R3 capacity check at the whole-bird boundary.
  const limit = Math.min(pending, Math.ceil((truck.nominalCapacityEquivalentCrates - load) * density));
  const fits = (quantity: number) => assignBoardQuantity(state, boardEntry(line, truckId, 'board-limit-probe', quantity)) !== state;
  if (limit < 1) return 0;
  if (fits(limit)) return limit;
  return limit > 1 && fits(limit - 1) ? limit - 1 : 0;
}

export type BoardInputUnit = 'aves' | 'jabas';

export function boardInputBirds(line: BoardLine, unit: BoardInputUnit, quantity: number): number | null {
  if (!Number.isSafeInteger(quantity) || quantity < 1) return null;
  if (unit === 'aves') return quantity;
  // QA only: exact inverse of the existing aves/jaba factor. Operational conversion is pending T1/T2 validation.
  const density = densityFor(line.orderId);
  if (density === null || !Number.isSafeInteger(density)) return null;
  const birds = quantity * density;
  return Number.isSafeInteger(birds) ? birds : null;
}

export function commitBoardEntries(state: BoardLedger, entries: readonly PartialAllocation[]): BoardLedger {
  if (!entries.length) return state;
  let next = state;
  for (const entry of entries) {
    const result = assignBoardQuantity(next, entry);
    if (result === next) return state;
    next = result;
  }
  return { ...next, lastAssignment: { truckId: entries[0].truckId, allocationIds: entries.map(entry => entry.id) } };
}

export function assignBoardSource(state: BoardLedger, source: BoardSource, truckId: string, operationId: string): BoardLedger {
  if (source.kind === 'line') return state;
  return commitBoardEntries(state, boardPendingLines(state, source).map(({ line, pending }, index) =>
    boardEntry(line, truckId, `${operationId}-${index}`, pending)));
}

export function undoBoardAssignment(state: BoardLedger): BoardLedger {
  if (!state.lastAssignment) return state;
  return {
    ...state,
    allocations: state.allocations.filter(entry => !state.lastAssignment?.allocationIds.includes(entry.id)),
    lastAssignment: undefined,
  };
}
