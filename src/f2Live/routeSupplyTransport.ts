import type {SupabaseClient} from '@supabase/supabase-js';
import {isOperationalDate} from './operationalDay';
import {parseRouteSupplyCandidate,type RouteSupplyCandidate} from './routeSupplyCandidate';

/** Only client-side lifecycle; the RPC must enforce authenticated per-route scope. */
type Session={actor:string;token:string};
export type RouteSupplyPort={enabled:boolean;actor:string;session:()=>Promise<Session|null>;read:(routeId:string,signal:AbortSignal)=>Promise<{status:number;data:unknown}>};
export type RouteSupplyResult={ok:true;value:RouteSupplyCandidate}|{ok:false;reason:'disabled'|'denied'|'cancelled'|'error'};
export async function readRouteSupply(port:RouteSupplyPort,routeId:string,day:string,signal:AbortSignal):Promise<RouteSupplyResult>{
 if(!port.enabled)return {ok:false,reason:'disabled'};
 if(!isOperationalDate(day)||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(routeId))return {ok:false,reason:'error'};
 const fail=(reason:'denied'|'cancelled'|'error'):RouteSupplyResult=>({ok:false,reason});
 try{
  const initial=await port.session();if(signal.aborted)return fail('cancelled');
  if(!initial||initial.actor!==port.actor||!initial.token)return fail('denied');
  const reply=await port.read(routeId,signal);
  if(signal.aborted)return fail('cancelled');
  const current=await port.session();
  if(signal.aborted)return fail('cancelled');
  if(!current||current.actor!==initial.actor||current.token!==initial.token)return fail('denied');
  if(reply.status===401||reply.status===403)return fail('denied');
  if(reply.status!==200)return fail('error');
  const value=parseRouteSupplyCandidate(reply.data,routeId,day);
  return value?{ok:true,value}:fail('error');
 }catch{return fail(signal.aborted?'cancelled':'error');}
}
/** Disabled by default; do not mount until the server contract and scope are enabled. */
export function createRouteSupplyPort(client:SupabaseClient,actor:string,enabled=false):RouteSupplyPort{
 return {actor,enabled,
  session:async()=>{const {data,error}=await client.auth.getSession();const s=data.session;if(error||!s||s.user.id!==actor||s.user.role!=='authenticated'||s.user.is_anonymous===true||!s.access_token)return null;return {actor,token:s.access_token}},
  read:async(routeId,signal)=>{if(!enabled||signal.aborted)return {status:403,data:null};const {data,error,status}=await client.rpc('t1_ro_route_supply_v1' as never,{p_route_id:routeId,p_line_limit:50} as never).abortSignal(signal);return {data,status:error?(error.code==='42501'||error.code==='PGRST301'?403:status||500):status}}
 };
}