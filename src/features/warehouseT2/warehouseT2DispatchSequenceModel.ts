/** F2-FEEDBACK03 · QA-only presentation sequence for the dispatch Board (zones and orders).
 * Pure helpers. The sequence references Board ids/names only; it never carries assignments,
 * capacity or any link to the Sheet's QA-PED-* fixtures. Ephemeral: reload restarts it. */
import { moveDispatchQaItemToDropPosition, type DispatchQaDropPosition } from "./warehouseT2DispatchSheetModel";
import type { DispatchBoardOrder } from "./warehouseT2DispatchBoardModel";

export type DispatchSequencePosition = DispatchQaDropPosition;
export interface DispatchBoardSequence { readonly zones: readonly string[]; readonly ordersByZone: Readonly<Record<string, readonly string[]>>; }
export interface DispatchCustomerBlock { readonly key: string; readonly customer: string; readonly zone: string; readonly position: number; readonly orderCodes: readonly string[]; readonly orderIds: readonly string[]; }
export interface DispatchZoneAccent { readonly label: string; readonly stripe: string; readonly badge: string; }

/** Zone colours are identity cues only; amber/red stay reserved for capacity and data warnings. The zone name is always printed. */
const ZONE_ACCENTS: Readonly<Record<string, DispatchZoneAccent>> = {
  "Zona Norte": { label: "Norte", stripe: "border-l-sky-600", badge: "border-sky-400 bg-sky-100 text-sky-950" },
  "Zona Centro": { label: "Centro", stripe: "border-l-emerald-600", badge: "border-emerald-400 bg-emerald-100 text-emerald-950" },
  "Zona Sur": { label: "Sur", stripe: "border-l-teal-600", badge: "border-teal-400 bg-teal-100 text-teal-950" },
};
const NEUTRAL_ACCENT: DispatchZoneAccent = { label: "Sin color", stripe: "border-l-gray-500", badge: "border-gray-400 bg-gray-100 text-gray-900" };
export const dispatchZoneAccent = (zone: string): DispatchZoneAccent => ZONE_ACCENTS[zone] ?? NEUTRAL_ACCENT;

export function initialDispatchBoardSequence(orders: readonly Pick<DispatchBoardOrder, "id" | "zone">[]): DispatchBoardSequence {
  const zones: string[] = []; const ordersByZone: Record<string, string[]> = {};
  for (const order of orders) { if (!ordersByZone[order.zone]) { zones.push(order.zone); ordersByZone[order.zone] = []; } ordersByZone[order.zone].push(order.id); }
  return { zones, ordersByZone };
}
const cloneSequence = (sequence: DispatchBoardSequence): DispatchBoardSequence => ({ zones: [...sequence.zones], ordersByZone: Object.fromEntries(Object.entries(sequence.ordersByZone).map(([zone, ids]) => [zone, [...ids]])) });

export function moveDispatchBoardZoneToDrop(sequence: DispatchBoardSequence, zone: string, targetZone: string, position: DispatchSequencePosition): DispatchBoardSequence {
  return { ...cloneSequence(sequence), zones: moveDispatchQaItemToDropPosition(sequence.zones, zone, targetZone, position) };
}
/** Orders only move inside their own zone: both ids must belong to `sourceZone`, and `targetZone` must equal it. */
export function moveDispatchBoardOrderToDrop(sequence: DispatchBoardSequence, sourceZone: string, targetZone: string, orderId: string, targetOrderId: string, position: DispatchSequencePosition): DispatchBoardSequence {
  const ids = sequence.ordersByZone[sourceZone];
  if (sourceZone !== targetZone || !ids || !ids.includes(orderId) || !ids.includes(targetOrderId)) return cloneSequence(sequence);
  return { ...cloneSequence(sequence), ordersByZone: { ...cloneSequence(sequence).ordersByZone, [sourceZone]: moveDispatchQaItemToDropPosition(ids, orderId, targetOrderId, position) } };
}
/** Keyboard/button alternative: swaps with the neighbour among the currently visible ids, so the change is always perceptible. */
const stepAmongVisible = (all: readonly string[], visible: readonly string[], id: string, direction: -1 | 1): string[] => {
  const at = visible.indexOf(id); const neighbour = visible[at + direction];
  if (at < 0 || neighbour === undefined) return [...all];
  return moveDispatchQaItemToDropPosition(all, id, neighbour, direction === -1 ? "before" : "after");
};
export const stepDispatchBoardZone = (sequence: DispatchBoardSequence, zone: string, direction: -1 | 1, visibleZones: readonly string[] = sequence.zones): DispatchBoardSequence => ({ ...cloneSequence(sequence), zones: stepAmongVisible(sequence.zones, visibleZones, zone, direction) });
export function stepDispatchBoardOrder(sequence: DispatchBoardSequence, zone: string, orderId: string, direction: -1 | 1, visibleOrderIds?: readonly string[]): DispatchBoardSequence {
  const ids = sequence.ordersByZone[zone]; if (!ids) return cloneSequence(sequence);
  return { ...cloneSequence(sequence), ordersByZone: { ...cloneSequence(sequence).ordersByZone, [zone]: stepAmongVisible(ids, visibleOrderIds ?? ids, orderId, direction) } };
}

/** Orders by zone sequence, then in-zone sequence. Unknown ids (not in the sequence) keep their relative order at the end: nothing is dropped or duplicated. */
export function orderDispatchBoardOrders<T extends Pick<DispatchBoardOrder, "id" | "zone">>(orders: readonly T[], sequence: DispatchBoardSequence): T[] {
  const byId = new Map(orders.map((order) => [order.id, order])); const seen = new Set<string>(); const result: T[] = [];
  for (const zone of sequence.zones) for (const id of sequence.ordersByZone[zone] ?? []) { const order = byId.get(id); if (order && order.zone === zone && !seen.has(id)) { seen.add(id); result.push(order); } }
  for (const order of orders) if (!seen.has(order.id)) result.push(order);
  return result;
}
export function orderDispatchBoardZoneNames(zoneNames: readonly string[], sequence: DispatchBoardSequence): string[] {
  const known = sequence.zones.filter((zone) => zoneNames.includes(zone)); return [...known, ...zoneNames.filter((zone) => !known.includes(zone))];
}

/** Customer blocks for the HMI: one block per (zone, customer) in Board sequence order; several orders of the same customer list all their references. */
export function deriveDispatchCustomerBlocks(orders: readonly Pick<DispatchBoardOrder, "id" | "code" | "customer" | "zone">[], sequence: DispatchBoardSequence): DispatchCustomerBlock[] {
  const blocks: { key: string; customer: string; zone: string; orderCodes: string[]; orderIds: string[] }[] = [];
  for (const order of orderDispatchBoardOrders(orders, sequence)) {
    const key = `${order.zone}::${order.customer}`; const existing = blocks.find((block) => block.key === key);
    if (existing) { existing.orderCodes.push(order.code); existing.orderIds.push(order.id); } else blocks.push({ key, customer: order.customer, zone: order.zone, orderCodes: [order.code], orderIds: [order.id] });
  }
  return blocks.map((block, index) => ({ ...block, position: index + 1 }));
}
