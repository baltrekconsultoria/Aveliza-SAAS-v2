/** Local QA allocation ledger. Quantities are safe integers in the source unit. */
export type QuantityDimension = 'total' | 'M' | 'H';
export interface PartialLine { readonly projectionId: string; readonly orderId: string; readonly lineId: string; readonly unit: string; readonly total: number; readonly breakdown?: { readonly M: number; readonly H: number }; }
export interface PartialAllocation { readonly id: string; readonly projectionId: string; readonly orderId: string; readonly lineId: string; readonly dimension: QuantityDimension; readonly truckId: string; readonly unit: string; readonly quantity: number; }
export interface PartialLedger { readonly lines: readonly PartialLine[]; readonly truckIds: readonly string[]; readonly allocations: readonly PartialAllocation[]; }
const quantity = (n: number) => Number.isSafeInteger(n) && n >= 0;
const identity = (s: string) => typeof s === 'string' && s.trim().length > 0;
const sameLine = (a: Pick<PartialLine, 'projectionId' | 'orderId' | 'lineId'>, b: Pick<PartialLine, 'projectionId' | 'orderId' | 'lineId'>) => a.projectionId === b.projectionId && a.orderId === b.orderId && a.lineId === b.lineId;
export function lineDiagnostic(line: PartialLine): string | null {
  if (![line.projectionId, line.orderId, line.lineId, line.unit].every(identity)) return 'Identidad o unidad insuficiente';
  if (!quantity(line.total)) return 'Cantidad original inválida o precisión no acreditada';
  if (line.breakdown && (!quantity(line.breakdown.M) || !quantity(line.breakdown.H) || !Number.isSafeInteger(line.breakdown.M + line.breakdown.H) || line.breakdown.M + line.breakdown.H !== line.total)) return 'Total y desglose M/H no conciliables';
  return null;
}
export function lineAllocations(state: PartialLedger, line: PartialLine): readonly PartialAllocation[] { return state.allocations.filter(a => sameLine(a, line)); }
export function truckAllocations(state: PartialLedger, truckId: string): readonly PartialAllocation[] { return state.allocations.filter(a => a.truckId === truckId); }
export function availableQuantity(state: PartialLedger, line: PartialLine, dimension: QuantityDimension): number | null {
  if (lineDiagnostic(line)) return null;
  const matches = state.lines.filter(item => sameLine(item, line));
  if (matches.length !== 1 || matches[0] !== line) return null;
  const original = line.breakdown ? dimension === 'M' || dimension === 'H' ? line.breakdown[dimension] : null : dimension === 'total' ? line.total : null;
  if (original === null) return null;
  const entries = lineAllocations(state, line).filter(a => a.dimension === dimension);
  if (entries.some(a => a.unit !== line.unit || !quantity(a.quantity))) return null;
  const allocated = entries.reduce((sum, a) => sum + a.quantity, 0);
  return Number.isSafeInteger(allocated) && allocated <= original ? original - allocated : null;
}
export function assignPartial(state: PartialLedger, line: PartialLine, entry: PartialAllocation): PartialLedger {
  const available = availableQuantity(state, line, entry.dimension);
  if (available === null || !sameLine(line, entry) || entry.unit !== line.unit || !identity(entry.id) || state.allocations.some(a => a.id === entry.id) || !identity(entry.truckId) || !state.truckIds.includes(entry.truckId) || !quantity(entry.quantity) || entry.quantity === 0 || entry.quantity > available) return state;
  return { ...state, allocations: [...state.allocations, { ...entry }] };
}
export function reducePartial(state: PartialLedger, id: string, newQuantity: number): PartialLedger {
  const matches = state.allocations.filter(a => a.id === id);
  if (matches.length !== 1 || !quantity(newQuantity) || newQuantity >= matches[0].quantity) return state;
  return { ...state, allocations: newQuantity === 0 ? state.allocations.filter(a => a.id !== id) : state.allocations.map(a => a.id === id ? { ...a, quantity: newQuantity } : a) };
}
export function removePartial(state: PartialLedger, id: string): PartialLedger { return reducePartial(state, id, 0); }
