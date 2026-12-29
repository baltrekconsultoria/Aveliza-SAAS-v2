export type PurchaseRow = { id: string; unitId: string | null; vehicleCode?:string|null; storedActualCrates?:number|null; tripId: string | null; plate: string | null; trailer: string | null; order: string; route: string; supplier: string; product: string; crates: number | null; density: number | null; priceCategory?: number | null; driver?: string | null; coverage: 'complete' | 'partial'; orderId?:string; orderLineId?:string|null; routeId?:string|null; trailerId?:string|null; supplierId?:string; productId?:string|null; actualCrates?:number|null; observedDensity?:number|null; purchaseStatus?:string; routeStatus?:string|null; commercialVersion?:number|null; syncedCommercialVersion?:number|null; routeVersion?:number|null; sourceCommercialVersion?:number|null; diagnostics?:readonly string[] };
export function groupKey(row: PurchaseRow): string | null { return row.unitId?.trim() && row.tripId?.trim() ? JSON.stringify([row.unitId,row.tripId]) : null; }
export function subtotal(rows: readonly PurchaseRow[], key: string | null): number | null {
 if (!key || rows.some(row => row.coverage !== 'complete')) return null;
 const group = rows.filter(row => groupKey(row) === key);
 if (!group.length || group.some(row => !row.id || rows.filter(other => other.id === row.id).length !== 1 || row.crates === null || !Number.isSafeInteger(row.crates) || row.crates < 0)) return null;
 const sum = group.reduce((n,row) => n + row.crates!,0); return Number.isSafeInteger(sum) ? sum : null;
}
