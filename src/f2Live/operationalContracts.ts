/** Preparación de integración: sin endpoint, credenciales ni fixtures. */
export type OperationalFailure =
 | {kind:'unavailable';message:string}
 | {kind:'unauthorized';message:string}
 | {kind:'conflict';message:string}
 | {kind:'network';message:string};
export type OperationalResult<T> = {ok:true;value:T}|{ok:false;error:OperationalFailure};
export type RevisionContext = {day:string;expectedRevision:string};
/** Las identidades de compra, ruta y línea deben provenir de un contrato acreditado. */
export type PurchaseRouteLink = {purchaseId:string;purchaseItemId:string;routeId:string;routeLineId:string;trailerPlate:string|null};
export type Coverage = 'partial'|'unverified';
export type PurchasePage = {items:PurchaseRouteLink[];coverage:Coverage;hasMore:boolean;linksHaveMore:boolean;snapshot:'per_request'};
export type ProgramSnapshot = {day:string;revision:string;previousRevision:string|null;payload:unknown};
export interface OperationalServices {
 purchases(day:string):Promise<OperationalResult<PurchasePage>>;
 program(day:string):Promise<OperationalResult<ProgramSnapshot>>;
 changeProgram(context:RevisionContext,command:unknown):Promise<OperationalResult<ProgramSnapshot>>;
}
/** Fail-closed hasta que exista un proveedor certificado con autorización server-side. */
export function unavailableOperationalServices():OperationalServices {
 const unavailable=async <T>():Promise<OperationalResult<T>>=>({ok:false,error:{kind:'unavailable',message:'Operación pendiente de contrato y autorización acreditados.'}});
 return {purchases:unavailable,program:unavailable,changeProgram:unavailable};
}
