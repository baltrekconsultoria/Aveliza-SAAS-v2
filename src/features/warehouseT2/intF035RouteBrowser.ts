import type {RouteOperationalListItem, RouteOperationalListResult} from '../../types/routesCloud';
import {createT1ReadCandidate, type T1ReadPorts} from './intF035T1Read';

export type RouteBrowserPorts = Omit<T1ReadPorts,'routes'> & {list:(date:string,offset:number)=>Promise<RouteOperationalListResult>};
let busy=false;
export function createT1RouteBrowser({actor,ports}:{actor:string;ports:RouteBrowserPorts}) {
 let page:RouteOperationalListResult|null=null, sessionKey:string|null=null;
 const check=async(signal?:AbortSignal)=>{if(signal?.aborted)throw Error('READ_CANCELLED');const s=await ports.session();if(signal?.aborted)throw Error('READ_CANCELLED');if(!s || s.actor!==actor || !s.sessionKey || !['administrator','t1_programmer'].includes(s.role) || sessionKey!==null && sessionKey!==s.sessionKey)throw Error('SESSION_DENIED');return s.sessionKey;};
 const exclusive=async<T>(fn:()=>Promise<T>)=>{if(busy)throw Error('READ_IN_FLIGHT');busy=true;try{return await fn();}finally{busy=false;}};
 return {
  async list(date:string,offset:number,signal?:AbortSignal){return exclusive(async()=>{
   page=null;sessionKey=null;
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date+'T00:00:00Z')) || new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date || !Number.isInteger(offset) || offset<0 || offset>180 || offset%20!==0)throw Error('FILTER_INVALID');
   sessionKey=await check(signal);const result=await ports.list(date,offset);await check(signal);
   if(result.pagination.limit!==20 || result.pagination.offset!==offset || result.pagination.returned!==result.items.length || result.items.length>20 || result.items.some(x=>x.routeDate!==date) || new Set(result.items.map(x=>x.supabaseId)).size!==result.items.length)throw Error('PAGE_INVALID');
   page=result;return result;
  });},
  async select(id:string,signal?:AbortSignal){return exclusive(async()=>{
   const summary:RouteOperationalListItem|undefined=page?.items.find(x=>x.supabaseId===id);
   if(!summary || !sessionKey)throw Error('ROUTE_NOT_SELECTED');
   await check(signal);
   const source=createT1ReadCandidate({enabled:true,actor,ports:{...ports,session:async()=>{await check(signal);return ports.session();},routes:async()=>({items:[summary],pagination:{limit:20,offset:0,returned:1,hasMore:false}})}});
   const rows=await source.read(summary.purchaseOrderId,signal);await check(signal);
   const selected=rows.filter(row=>row.routeId===summary.supabaseId);
   if(!selected.length)throw Error('ROUTE_DETAIL_UNAVAILABLE_OR_EMPTY');
   return selected.map(row=>({...row,coverage:'partial' as const,diagnostics:[...(row.diagnostics ?? []),'Cobertura limitada a la ruta seleccionada']}));
  });}
 };
}
