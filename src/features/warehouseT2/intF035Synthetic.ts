// Datos y proyección de ensayo: no se derivan viajes de rutas T1.
import type { PurchaseRow } from './intF035PurchaseTypes';
export type { PurchaseRow } from './intF035PurchaseTypes';
export const syntheticRows: readonly PurchaseRow[] = [
 {id:'linea-a',unitId:'tractor-qa',tripId:'viaje-qa-1',plate:'QA-123',trailer:'REM-QA-1',order:'PC-QA-01',route:'R-QA-01',supplier:'Proveedor QA',product:'Producto A QA',crates:10,density:10,coverage:'complete'},
 {id:'linea-b',unitId:'tractor-qa',tripId:'viaje-qa-1',plate:'QA-123',trailer:'REM-QA-1',order:'PC-QA-01',route:'R-QA-02',supplier:'Proveedor QA',product:'Producto B QA',crates:14,density:12,coverage:'complete'},
 {id:'linea-c',unitId:'tractor-qa',tripId:'viaje-qa-2',plate:'QA-123',trailer:'REM-QA-2',order:'PC-QA-02',route:'R-QA-03',supplier:'Proveedor QA',product:'Producto C QA',crates:8,density:null,coverage:'complete'},
 {id:'linea-d',unitId:'tractor-qa-2',tripId:null,plate:null,trailer:'REM-QA-3',order:'PC-QA-03',route:'R-QA-04',supplier:'Proveedor QA',product:'Producto D QA',crates:null,density:null,coverage:'complete'},
];
export {groupKey,subtotal} from './intF035PurchaseTypes';
