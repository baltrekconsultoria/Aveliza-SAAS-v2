/** Preparación de integración: sin endpoint, credenciales ni fixtures. */
export type OperationalFailure =
 | {kind:'unavailable';message:string}
 | {kind:'unauthorized';message:string}
 | {kind:'conflict';message:string}
 | {kind:'network';message:string};
export type OperationalResult<T> = {ok:true;value:T}|{ok:false;error:OperationalFailure};
/** Proposed programming transport only; never treat a role as an authorization result. */
export function classifyProgramError(error:{status?:number;code?:string}):OperationalFailure{
 if(error.status===401||error.status===403||error.code==='42501'||error.code==='PGRST301')return {kind:'unauthorized',message:'La sesión o el alcance ya no están autorizados.'};
 if(error.status===409||error.code==='40001')return {kind:'conflict',message:'La programación cambió. Consulte la revisión vigente antes de continuar.'};
 return {kind:'network',message:'No se pudo consultar el servicio. Vuelva a intentarlo.'};
}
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

/** UI isolation only. The server must enforce identity, scope and all permissions. */
export type OperationalScope={actorId:string;generation:number};
export function sessionBoundOperationalServices(
 upstream:OperationalServices,
 currentScope:()=>OperationalScope|null,
 onAuthorizationLost:()=>void,
):OperationalServices {
 const denied=():OperationalResult<never>=>({ok:false,error:{kind:'unauthorized',message:'La sesión o el alcance ya no están disponibles.'}});
 async function guarded<T>(operation:()=>Promise<OperationalResult<T>>):Promise<OperationalResult<T>>{
  const before=currentScope();
  if(!before?.actorId||!Number.isSafeInteger(before.generation))return denied();
  const actorId=before.actorId,generation=before.generation;
  const same=()=>{const now=currentScope();return !!now&&now.actorId===actorId&&now.generation===generation;};
  try{
   const result=await operation();
   if(!same())return denied();
   if(result.ok===false&&result.error.kind==='unauthorized')onAuthorizationLost();
   return result;
  }catch{
   if(!same())return denied();
   return {ok:false,error:{kind:'network',message:'No se pudo consultar el servicio. Vuelva a intentarlo.'}};
  }
 }
 return {
  purchases:day=>guarded(()=>upstream.purchases(day)),
  program:day=>guarded(()=>upstream.program(day)),
  changeProgram:(context,command)=>guarded(()=>upstream.changeProgram(context,command)),
 };
}
