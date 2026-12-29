import type {PurchaseRow} from './intF035PurchaseTypes';

// Contrato propuesto, aún sin transporte ni RPC desplegadas.
export type MinimalRouteSummary={id:string;code:string;date:string;purchaseCode:string;vehicleId:string|null;vehicleCode:string|null;plate:string|null;status:string;version:number|null};
export type MinimalLine={id:string;productCode:string;product:string;assigned:number|null;actual:number|null;density:number|null;priceCategory?:number|null};
export type MinimalRouteDetail={id:string;code:string;status:string;version:number|null;purchaseCode:string;purchaseStatus:string|null;supplier:string;vehicleId:string|null;vehicleCode:string|null;plate:string|null;trailer:string|null;commercialVersion:number|null;syncedCommercialVersion:number|null;sourceCommercialVersion:number|null;lines:MinimalLine[];linesHasMore:boolean;driver?:string|null};
export type MinimalPage={items:MinimalRouteSummary[];limit:number;offset:number;hasMore:boolean;navigationLimitReached:boolean};
export type MinimalRoutePort={session:()=>Promise<{actor:string;role:string;sessionKey:string}|null>;list:(date:string,limit:number,offset:number)=>Promise<MinimalPage>;detail:(id:string,limit:number)=>Promise<MinimalRouteDetail>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const str=(x:unknown):x is string=>typeof x==='string'&&x.trim().length>0;
const nullableString=(x:unknown)=>x===null||str(x);
const num=(x:unknown)=>x===null || Number.isSafeInteger(x)&&Number(x)>=0;
const densityValue=(x:unknown)=>x===null || typeof x==='number' && Number.isFinite(x) && x>=0 && x<100000 && Math.abs(x*1000-Math.round(x*1000))<1e-7;
const nullableId=(x:unknown)=>x===null || typeof x==='string' && uuid.test(x);
let inFlight=false;
export function createMinimalRouteCandidate(actor:string,port:MinimalRoutePort){
 let selectedPage:MinimalPage|null=null,key:string|null=null;
 const check=async(signal?:AbortSignal)=>{if(signal?.aborted)throw Error('READ_CANCELLED');const s=await port.session();if(signal?.aborted)throw Error('READ_CANCELLED');if(!uuid.test(actor)||!s||s.actor!==actor||(s.role!=='net09_viewer'&&s.role!=='administrator')||!s.sessionKey||key!==null&&key!==s.sessionKey)throw Error('SESSION_DENIED');return s.sessionKey;};
 const exclusive=async<T>(action:()=>Promise<T>)=>{if(inFlight)throw Error('READ_IN_FLIGHT');inFlight=true;try{return await action();}finally{inFlight=false;}};
 return {
 async list(date:string,offset:number,signal?:AbortSignal){return exclusive(async()=>{
  selectedPage=null;key=null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date||!Number.isInteger(offset)||offset<0||offset>180||offset%20!==0)throw Error('FILTER_INVALID');
  key=await check(signal);const page=await port.list(date,20,offset);await check(signal);
  if(!page||page.limit!==20||page.offset!==offset||typeof page.hasMore!=='boolean'||typeof page.navigationLimitReached!=='boolean'||page.navigationLimitReached!==(page.hasMore&&offset>=180)||!Array.isArray(page.items)||page.items.length>20||page.hasMore&&page.items.length!==20||page.items.some(x=>!uuid.test(x.id)||!str(x.code)||x.date!==date||!str(x.purchaseCode)||!nullableId(x.vehicleId)||!nullableString(x.vehicleCode)||!nullableString(x.plate)||!str(x.status)||!num(x.version))||new Set(page.items.map(x=>x.id)).size!==page.items.length)throw Error('PAGE_INVALID');
  selectedPage=page;return {items:page.items.map(x=>({supabaseId:x.id,code:x.code,purchaseOrderCode:x.purchaseCode,fleetUnitPlate:x.plate,status:x.status})),pagination:{limit:20,offset,returned:page.items.length,hasMore:page.hasMore,navigationLimitReached:page.navigationLimitReached}};
 });},
 async select(id:string,signal?:AbortSignal):Promise<PurchaseRow[]>{return exclusive(async()=>{
  const summary=selectedPage?.items.find(x=>x.id===id);if(!summary||!key)throw Error('ROUTE_NOT_SELECTED');await check(signal);const d=await port.detail(id,50);await check(signal);
  if(!d||d.id!==id||!str(d.code)||!str(d.status)||!str(d.purchaseCode)||!str(d.supplier)||!nullableId(d.vehicleId)||!nullableString(d.vehicleCode)||!nullableString(d.purchaseStatus)||!nullableString(d.plate)||!nullableString(d.trailer)||![d.version,d.commercialVersion,d.syncedCommercialVersion,d.sourceCommercialVersion].every(num)||typeof d.linesHasMore!=='boolean'||!Array.isArray(d.lines)||d.lines.length>50||d.linesHasMore&&d.lines.length!==50||d.lines.some(l=>!uuid.test(l.id)||!str(l.productCode)||!str(l.product)||![l.assigned,l.actual].every(num)||!densityValue(l.density))||new Set(d.lines.map(l=>l.id)).size!==d.lines.length)throw Error('DETAIL_INVALID');
  const diagnostics=['Cobertura limitada a la ruta seleccionada'];if(d.linesHasMore)diagnostics.push('Líneas incompletas: límite alcanzado');diagnostics.push('Cantidad almacenada no acredita recepción física');
  if(summary.version===null||d.version===null||d.sourceCommercialVersion===null)diagnostics.push('Versión de ruta ausente');
  if(summary.version!==null&&d.version!==null&&summary.version!==d.version||summary.status!==d.status||summary.code!==d.code||summary.purchaseCode!==d.purchaseCode||summary.plate!==d.plate||summary.vehicleId!==d.vehicleId||summary.vehicleCode!==d.vehicleCode)diagnostics.push('Resumen y detalle de ruta divergentes');
  if(d.commercialVersion===null||d.syncedCommercialVersion===null)diagnostics.push('Versión de compra ausente');else if(d.commercialVersion!==d.syncedCommercialVersion)diagnostics.push('Versión comercial no sincronizada');
  if(d.sourceCommercialVersion!==null&&d.commercialVersion!==null&&d.sourceCommercialVersion!==d.commercialVersion)diagnostics.push('Versión comercial de origen de ruta divergente');
  return d.lines.map(l=>({id:l.id,routeId:id,unitId:d.vehicleId,vehicleCode:d.vehicleCode,tripId:null,plate:d.plate,trailer:d.trailer,driver:d.driver??null,order:d.purchaseCode,route:d.code,supplier:d.supplier,product:`${l.productCode} · ${l.product}`,purchaseStatus:d.purchaseStatus,crates:l.assigned,actualCrates:null,storedActualCrates:l.actual,density:l.density,priceCategory:l.priceCategory??null,observedDensity:null,coverage:'partial' as const,routeStatus:d.status,commercialVersion:d.commercialVersion,syncedCommercialVersion:d.syncedCommercialVersion,routeVersion:d.version,sourceCommercialVersion:d.sourceCommercialVersion,diagnostics}));
 });}
 };
}
