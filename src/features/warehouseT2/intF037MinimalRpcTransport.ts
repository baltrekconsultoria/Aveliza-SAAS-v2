import type {MinimalPage, MinimalRouteDetail, MinimalRoutePort} from './intF037MinimalRoute';

// Propuesta exclusivamente local; nombres y parámetros sujetos a aprobación de Data.
export const MINIMAL_T1_RPC = {
 list: {name:'t1_ro_routes_by_date_v1',date:'p_route_date',limit:'p_limit',offset:'p_offset'},
 detail: {name:'t1_ro_route_detail_v1',route:'p_route_id',limit:'p_line_limit'},
} as const;
export type InjectedRpcClient={rpc:(name:string,params:Record<string,unknown>)=>Promise<{data:unknown;error:unknown|null}>};
type Session=MinimalRoutePort['session'];
const id=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const text=(v:unknown):v is string=>typeof v==='string'&&v.trim().length>0;
const nullableText=(v:unknown)=>v===null||text(v);
const nullableId=(v:unknown)=>v===null||typeof v==='string'&&id.test(v);
const uint=(v:unknown)=>v===null||typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
const density=(v:unknown)=>v===null||typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<100000&&Math.abs(v*1000-Math.round(v*1000))<1e-7;
const record=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const keys=(v:unknown,names:readonly string[]):v is Record<string,unknown>=>record(v)&&Object.keys(v).length===names.length&&names.every(k=>Object.hasOwn(v,k));
const pageKeys=['items','limit','offset','hasMore','navigationLimitReached'] as const;
const summaryKeys=['id','code','date','purchaseCode','vehicleId','vehicleCode','plate','status','version'] as const;
const detailKeys=['id','code','status','version','purchaseCode','purchaseStatus','supplier','vehicleId','vehicleCode','plate','trailer','commercialVersion','syncedCommercialVersion','sourceCommercialVersion','lines','linesHasMore'] as const;
const lineKeys=['id','productCode','product','assigned','actual','density'] as const;
const summary=(v:unknown,date:string)=>keys(v,summaryKeys)&&typeof v.id==='string'&&id.test(v.id)&&text(v.code)&&v.date===date&&text(v.purchaseCode)&&nullableId(v.vehicleId)&&nullableText(v.vehicleCode)&&nullableText(v.plate)&&text(v.status)&&uint(v.version);
const line=(v:unknown)=>(keys(v,lineKeys)||keys(v,[...lineKeys,'priceCategory'])&&uint(v.priceCategory))&&typeof v.id==='string'&&id.test(v.id)&&text(v.productCode)&&text(v.product)&&uint(v.assigned)&&uint(v.actual)&&density(v.density);
const validDate=(v:string)=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
async function call(client:InjectedRpcClient,name:string,params:Record<string,unknown>):Promise<unknown>{
 let result:{data:unknown;error:unknown|null};try{result=await client.rpc(name,params);}catch{throw Error('RPC_UNAVAILABLE');}
 if(!record(result)||result.error!==null)throw Error('RPC_UNAVAILABLE');return result.data;
}
/** No cliente real, fallback, reintento ni efectos de sesión: ambos puertos se inyectan. */
export function createProvisionalMinimalRouteTransport(client:InjectedRpcClient,session:Session):MinimalRoutePort {
 return {session,
  async list(date,limit,offset){
   if(typeof date!=='string'||!validDate(date)||limit!==20||!Number.isInteger(offset)||offset<0||offset>180||offset%20!==0)throw Error('FILTER_INVALID');
   const data=await call(client,MINIMAL_T1_RPC.list.name,{[MINIMAL_T1_RPC.list.date]:date,[MINIMAL_T1_RPC.list.limit]:limit,[MINIMAL_T1_RPC.list.offset]:offset});
   if(!keys(data,pageKeys)||data.limit!==limit||data.offset!==offset||typeof data.hasMore!=='boolean'||typeof data.navigationLimitReached!=='boolean'||data.navigationLimitReached!==(data.hasMore&&offset===180)||!Array.isArray(data.items)||data.items.length>20||data.hasMore&&data.items.length!==20||!data.items.every(x=>summary(x,date))||new Set(data.items.map(x=>x.id)).size!==data.items.length)throw Error('RESPONSE_INVALID');
   return data as MinimalPage;
  },
  async detail(route,limit){
   if(typeof route!=='string'||!id.test(route)||limit!==50)throw Error('FILTER_INVALID');
   const data=await call(client,MINIMAL_T1_RPC.detail.name,{[MINIMAL_T1_RPC.detail.route]:route,[MINIMAL_T1_RPC.detail.limit]:limit});
   if(!(keys(data,detailKeys)||keys(data,[...detailKeys,'driver'])&&nullableText(data.driver))||data.id!==route||!text(data.code)||!text(data.status)||!uint(data.version)||!text(data.purchaseCode)||!nullableText(data.purchaseStatus)||!text(data.supplier)||!nullableId(data.vehicleId)||!nullableText(data.vehicleCode)||!nullableText(data.plate)||!nullableText(data.trailer)||![data.commercialVersion,data.syncedCommercialVersion,data.sourceCommercialVersion].every(uint)||typeof data.linesHasMore!=='boolean'||!Array.isArray(data.lines)||data.lines.length>50||data.linesHasMore&&data.lines.length!==50||!data.lines.every(line)||new Set(data.lines.map(x=>x.id)).size!==data.lines.length)throw Error('RESPONSE_INVALID');
   return data as MinimalRouteDetail;
  },
 };
}
