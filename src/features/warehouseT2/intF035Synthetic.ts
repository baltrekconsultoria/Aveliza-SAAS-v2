// Datos y proyección de ensayo: no se derivan viajes de rutas T1.
export type PurchaseRow = { id: string; unitId: string | null; tripId: string | null; plate: string | null; trailer: string | null; order: string; route: string; supplier: string; product: string; crates: number | null; density: number | null; coverage: 'complete' | 'partial' };
export const syntheticRows: readonly PurchaseRow[] = [
 {id:'linea-a',unitId:'tractor-qa',tripId:'viaje-qa-1',plate:'QA-123',trailer:'REM-QA-1',order:'PC-QA-01',route:'R-QA-01',supplier:'Proveedor QA',product:'Producto A QA',crates:10,density:10,coverage:'complete'},
 {id:'linea-b',unitId:'tractor-qa',tripId:'viaje-qa-1',plate:'QA-123',trailer:'REM-QA-1',order:'PC-QA-01',route:'R-QA-02',supplier:'Proveedor QA',product:'Producto B QA',crates:14,density:12,coverage:'complete'},
 {id:'linea-c',unitId:'tractor-qa',tripId:'viaje-qa-2',plate:'QA-123',trailer:'REM-QA-2',order:'PC-QA-02',route:'R-QA-03',supplier:'Proveedor QA',product:'Producto C QA',crates:8,density:null,coverage:'complete'},
 {id:'linea-d',unitId:'tractor-qa-2',tripId:null,plate:null,trailer:'REM-QA-3',order:'PC-QA-03',route:'R-QA-04',supplier:'Proveedor QA',product:'Producto D QA',crates:null,density:null,coverage:'complete'},
];
export function groupKey(row: PurchaseRow): string | null {
 return row.unitId?.trim() && row.tripId?.trim() ? JSON.stringify([row.unitId,row.tripId]) : null;
}
export function subtotal(rows: readonly PurchaseRow[], key: string | null): number | null {
 if (!key || rows.some(row => row.coverage !== 'complete')) return null;
 const group = rows.filter(row => groupKey(row) === key);
 if (!group.length || group.some(row => !row.id || rows.filter(other => other.id === row.id).length !== 1 || row.crates === null || !Number.isSafeInteger(row.crates) || row.crates < 0)) return null;
 const sum = group.reduce((n,row) => n + row.crates!,0);
 return Number.isSafeInteger(sum) ? sum : null;
}
