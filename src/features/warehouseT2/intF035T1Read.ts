import type { OperationalPurchaseOrder } from '../../types/purchaseOrdersCloud';
import type { RouteDetail,RouteOperationalListResult } from '../../types/routesCloud';
import type { PurchaseRow } from './intF035PurchaseTypes';

// Una compra explícita y un máximo de 20 rutas. Sin lectura previa ni fallback.
export type T1ReadPorts={ session:()=>Promise<{actor:string;role:string;sessionKey:string}|null>; order:(id:string)=>Promise<OperationalPurchaseOrder>; routes:(purchaseId:string,limit:number)=>Promise<RouteOperationalListResult>; route:(id:string)=>Promise<RouteDetail> };
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Compartido entre montajes de la candidata en esta pestaña; no es bloqueo entre pestañas.
let readInFlight=false;
export function createT1ReadCandidate({enabled,actor,ports}:{enabled:boolean;actor:string;ports:T1ReadPorts}) {
 return {async read(purchaseId:string,signal?:AbortSignal):Promise<PurchaseRow[]> {
  if(!enabled || !uuid.test(purchaseId))throw Error('READ_DISABLED_OR_INVALID_ID');
  if(readInFlight)throw Error('READ_IN_FLIGHT');
  readInFlight=true;
  try {
  let initialKey:string|null=null;
  const check=async()=>{if(signal?.aborted)throw Error('READ_CANCELLED');if(!uuid.test(actor))throw Error('READ_DISABLED');const s=await ports.session();if(signal?.aborted)throw Error('READ_CANCELLED');if(!s || s.actor!==actor || !s.sessionKey || !['administrator','t1_programmer'].includes(s.role) || initialKey!==null && initialKey!==s.sessionKey)throw Error('SESSION_DENIED');initialKey=s.sessionKey;};
  await check(); const order=await ports.order(purchaseId); await check();
  if(order.supabaseId!==purchaseId)throw Error('ORDER_MISMATCH');
  const page=await ports.routes(purchaseId,20); await check();
  if(page.pagination.limit!==20 || page.pagination.offset!==0 || page.items.length>20 || page.pagination.returned!==page.items.length)throw Error('PAGE_INVALID');
  const issues:string[]=[];
  if(page.pagination.hasMore)issues.push('Rutas incompletas: límite alcanzado');
  if(!Number.isSafeInteger(order.commercialVersion) || !Number.isSafeInteger(order.syncedCommercialVersion))issues.push('Versión de compra ausente');
  else if(order.commercialVersion!==order.syncedCommercialVersion)issues.push('Versión comercial no sincronizada');
  if(new Set(order.items.map(x=>x.id)).size!==order.items.length)issues.push('Líneas de compra duplicadas');
  if(new Set(page.items.map(x=>x.supabaseId)).size!==page.items.length)issues.push('Rutas duplicadas');
  const details:RouteDetail[]=[];
  for(const summary of page.items){
   if(summary.purchaseOrderId!==purchaseId){issues.push('Ruta ajena a la compra');continue;}
   await check(); let detail:RouteDetail; try{detail=await ports.route(summary.supabaseId);}catch{issues.push('Detalle de ruta no disponible');await check();continue;} await check();
   {
    if(detail.supabaseId!==summary.supabaseId || detail.purchaseOrderId!==purchaseId){issues.push('Identidad de ruta incoherente');continue;}
    if(!Number.isSafeInteger(summary.version)||!Number.isSafeInteger(detail.version)||!Number.isSafeInteger(detail.sourceCommercialVersion))issues.push('Versión de ruta ausente');
    else {
     if(summary.version!==detail.version || summary.status!==detail.status)issues.push('Versión o estado de ruta contradictorio');
     if(Number.isSafeInteger(order.commercialVersion) && detail.sourceCommercialVersion!==order.commercialVersion)issues.push('Versión comercial de origen de ruta divergente');
    }
    if(!detail.lines.length || detail.lines.reduce((n,x)=>n+x.assignedCrates,0)!==summary.assignedCratesTotal)issues.push('Detalle de ruta incompleto');
    details.push(detail);
   }
  }
  const allIds=details.flatMap(x=>x.lines.map(l=>l.supabaseId));
  if(new Set(allIds).size!==allIds.length)issues.push('Líneas de ruta duplicadas');
  for(const detail of details)for(const line of detail.lines){const matched=order.items.filter(x=>x.id===line.purchaseOrderItemId);if(matched.length!==1 || matched[0].productId!==line.productId || detail.supplierId!==order.supplierId)issues.push('Cruce de compra y ruta ambiguo');}
  const coverage=issues.length?'partial' as const:'complete' as const;
  const common={tripId:null,order:order.code,orderId:order.supabaseId,supplier:order.supplierName,supplierId:order.supplierId,purchaseStatus:order.operationalStatus,commercialVersion:order.commercialVersion??null,syncedCommercialVersion:order.syncedCommercialVersion??null,observedDensity:null,coverage,diagnostics:[...new Set(issues)]};
  const rows:PurchaseRow[]=details.flatMap(detail=>detail.lines.map(line=>({ ...common,id:detail.supabaseId+':'+line.supabaseId,route:detail.code,routeId:detail.supabaseId,orderLineId:line.purchaseOrderItemId,unitId:detail.fleetUnitId,plate:detail.fleetUnitPlate,trailerId:detail.trailerId,trailer:detail.trailerPlate,product:line.productName,productId:line.productId,crates:line.assignedCrates,actualCrates:null,storedActualCrates:line.actualCrates,density:line.birdsPerCrate,routeStatus:detail.status,routeVersion:detail.version??null,sourceCommercialVersion:detail.sourceCommercialVersion??null })));
  for(const item of order.items.filter(item=>!details.some(d=>d.lines.some(l=>l.purchaseOrderItemId===item.id)))) rows.push({...common,id:'pending:'+item.id,route:'Sin ruta acreditada',routeId:null,orderLineId:item.id,unitId:null,plate:null,trailer:null,trailerId:null,product:item.productName,productId:item.productId,crates:null,actualCrates:null,density:null,routeStatus:null,routeVersion:null,sourceCommercialVersion:null});
  return rows;
  } finally {readInFlight=false;}
 }};
}
