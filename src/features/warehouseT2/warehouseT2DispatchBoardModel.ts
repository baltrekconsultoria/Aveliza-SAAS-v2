/** F2-R1.1 UI-only mock. No external source or persistence; reload starts over.
 * UX assumption, not a product rule: retain precision for capacity math and round
 * only the displayed equivalent crates to two decimals. */
export interface DispatchBoardOrder { readonly id: string; readonly code: string; readonly customer: string; readonly zone: string; readonly deliveryGroup: string; readonly deliveryTime: string; readonly confirmedQuantity: number; readonly birdsPerCrate?: number; readonly assignedTruckId?: string; }
export interface DispatchBoardTruck { readonly id: string; readonly code: string; readonly plate?: string; readonly driver?: string; readonly nominalCapacityEquivalentCrates: number; }
export interface DispatchBoardZone { readonly name: string; readonly customerCount: number; readonly orderCount: number; readonly pendingEquivalentCrates: number; readonly hasIncompleteData: boolean; }

export const INITIAL_DISPATCH_BOARD_ORDERS: readonly DispatchBoardOrder[] = [
  { id: "mock-order-001", code: "MOCK-PED-001", customer: "Mercado Norte", zone: "Zona Norte", deliveryGroup: "Grupo A", deliveryTime: "08:00", confirmedQuantity: 96, birdsPerCrate: 8 },
  { id: "mock-order-002", code: "MOCK-PED-002", customer: "Bodega Miraflores", zone: "Zona Norte", deliveryGroup: "Grupo A", deliveryTime: "08:20", confirmedQuantity: 90, birdsPerCrate: 10 },
  { id: "mock-order-003", code: "MOCK-PED-003", customer: "Mercado Central", zone: "Zona Centro", deliveryGroup: "Grupo B", deliveryTime: "09:00", confirmedQuantity: 72 },
  { id: "mock-order-004", code: "MOCK-PED-004", customer: "Restaurante Alameda", zone: "Zona Centro", deliveryGroup: "Grupo B", deliveryTime: "09:25", confirmedQuantity: 84, birdsPerCrate: 7 },
  { id: "mock-order-005", code: "MOCK-PED-005", customer: "Distribuidora Sur", zone: "Zona Sur", deliveryGroup: "Grupo C", deliveryTime: "10:00", confirmedQuantity: 88, birdsPerCrate: 8 },
] as const;
export const INITIAL_DISPATCH_BOARD_TRUCKS: readonly DispatchBoardTruck[] = [
  { id: "mock-t2-01", code: "T2-MOCK-01", plate: "QA-101", driver: "Chofer QA 01", nominalCapacityEquivalentCrates: 20 }, { id: "mock-t2-02", code: "T2-MOCK-02", plate: "QA-102", driver: "Chofer QA 02", nominalCapacityEquivalentCrates: 24 }, { id: "mock-t2-03", code: "T2-MOCK-03", nominalCapacityEquivalentCrates: 18 },
] as const;
export function equivalentCrates(order: Pick<DispatchBoardOrder, "confirmedQuantity" | "birdsPerCrate">): number | null { return !order.birdsPerCrate || order.birdsPerCrate <= 0 ? null : order.confirmedQuantity / order.birdsPerCrate; }
export function displayEquivalentCrates(value: number): string { return value.toFixed(2); }
export function pendingOrders(orders: readonly DispatchBoardOrder[]) { return orders.filter((order) => !order.assignedTruckId); }
export function derivePendingZones(orders: readonly DispatchBoardOrder[]): DispatchBoardZone[] {
  const grouped = new Map<string, DispatchBoardOrder[]>();
  for (const order of pendingOrders(orders)) grouped.set(order.zone, [...(grouped.get(order.zone) ?? []), order]);
  return [...grouped.entries()].map(([name, zoneOrders]) => { const equivalents = zoneOrders.map(equivalentCrates); const hasIncompleteData = equivalents.some((value) => value === null); return { name, customerCount: new Set(zoneOrders.map((order) => order.customer)).size, orderCount: zoneOrders.length, pendingEquivalentCrates: equivalents.reduce((total, value) => total + (value ?? 0), 0), hasIncompleteData }; });
}
export function assignedEquivalentCrates(orders: readonly DispatchBoardOrder[], truckId: string) { return orders.filter((order) => order.assignedTruckId === truckId).reduce((total, order) => total + (equivalentCrates(order) ?? 0), 0); }
export function assignedOrders(orders: readonly DispatchBoardOrder[], truckId: string) { return orders.filter((order) => order.assignedTruckId === truckId); }
export function assignOrdersToTruck(orders: readonly DispatchBoardOrder[], orderIds: readonly string[], truckId: string) { const ids = new Set(orderIds); return orders.map((order) => ids.has(order.id) && !order.assignedTruckId ? { ...order, assignedTruckId: truckId } : order); }
export function unassignTruckOrders(orders: readonly DispatchBoardOrder[], truckId: string) { return orders.map((order) => order.assignedTruckId === truckId ? { ...order, assignedTruckId: undefined } : order); }
