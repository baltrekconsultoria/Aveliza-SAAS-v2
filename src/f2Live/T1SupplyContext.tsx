import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {createMinimalRouteCandidate} from '../features/warehouseT2/intF037MinimalRoute';
import {createProvisionalMinimalRouteTransport,MINIMAL_T1_RPC,type InjectedRpcClient} from '../features/warehouseT2/intF037MinimalRpcTransport';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {isCurrentEvaluationDay} from './authorizedDayScope';
import {RouteSupplyDetails} from './RouteSupplyDetails';
import {createRouteSupplyPort,readRouteSupply} from './routeSupplyTransport';
import {syncT1Reads} from './syncT1Reads';
import {belongsToSite,operationalSite,type Site} from './sites';

/** Read the existing individually authorized NET-09 channel; never infer receipt or stock. */
export function T1SupplyContext({actor,role,date,onRows,site=operationalSite}:{actor:string;role:string;date:string;onRows?:(rows:PurchaseRow[])=>void;site?:Site}){
 const [attempt,setAttempt]=useState(0);
 const [state,setState]=useState<{status:'loading'|'ready'|'error'|'unavailable'|'date_required';rows:PurchaseRow[];routes:number;partial:boolean;others?:number;unverified?:number}>({status:'loading',rows:[],routes:0,partial:false});
 useEffect(()=>{
  const abort=new AbortController();let active=true;
  if(!isCurrentEvaluationDay(date)){setState({status:'date_required',rows:[],routes:0,partial:false});return()=>{active=false;abort.abort();};}
  if(role!=='net09_viewer'&&role!=='administrator'){setState({status:'unavailable',rows:[],routes:0,partial:false});return()=>{active=false;abort.abort()};}
  const client:InjectedRpcClient={rpc:async(name,params)=>{if(name!==MINIMAL_T1_RPC.list.name&&name!==MINIMAL_T1_RPC.detail.name)throw Error('RPC_DISABLED');const {data,error}=await supabase.rpc(name as never,params as never);return {data,error};}};
  const port=createProvisionalMinimalRouteTransport(client,async()=>{const {data,error}=await supabase.auth.getSession();const s=data.session;if(error||!s||s.user.id!==actor||s.user.role!=='authenticated'||s.user.is_anonymous===true||!s.access_token)return null;return {actor,role,sessionKey:s.access_token};});
  const source=createMinimalRouteCandidate(actor,port);
  const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{if(event==='SIGNED_OUT'||!session||session.user.id!==actor||session.user.role!=='authenticated'||session.user.is_anonymous===true){active=false;abort.abort();setState({status:'unavailable',rows:[],routes:0,partial:false});}else if(event==='TOKEN_REFRESHED'||event==='USER_UPDATED'){active=false;abort.abort();setState({status:'loading',rows:[],routes:0,partial:false});setAttempt(n=>n+1);}});
  setState({status:'loading',rows:[],routes:0,partial:false});
  void (async()=>{try{
   await syncT1Reads(supabase,date,import.meta.env.VITE_F2_SITE_DAY_READ==='true');if(!active)return;
   const page=await source.list(date,0,abort.signal);const rows:PurchaseRow[]=[];const seen=new Map<string,PurchaseRow>();
   // Solo se muestran las rutas cuyo destino, leído ruta por ruta, es el de la sede; sin destino verificado no se muestran.
   const destinations=createRouteSupplyPort(supabase,actor,true);
   const places=await Promise.all(page.items.map(async route=>{const read=await readRouteSupply(destinations,route.supabaseId,date,abort.signal);
    return !read.ok||!read.value.destinationId?'unverified':belongsToSite(site,read.value.destinationId)?'site':'other';}));
   const own=page.items.filter((_,i)=>places[i]==='site');
   for(const route of own){const result=await source.select(route.supabaseId,abort.signal);for(const row of result){const old=seen.get(row.id);if(old){if(JSON.stringify(old)!==JSON.stringify(row))throw Error('DUPLICATE_CONFLICT');continue;}seen.set(row.id,row);rows.push(row);}}
   if(active)setState({status:'ready',rows,routes:own.length,others:places.filter(p=>p==='other').length,unverified:places.filter(p=>p==='unverified').length,partial:page.pagination.hasMore||rows.some(row=>row.diagnostics?.includes('Líneas incompletas: límite alcanzado'))});
  }catch{if(active)setState({status:'error',rows:[],routes:0,partial:false});}})();
  return()=>{active=false;abort.abort();subscription.unsubscribe();};
 },[actor,role,date,attempt]);
 useEffect(()=>{onRows?.(state.rows);},[state.rows,onRows]);
 return <section className="mt-1 text-xs" aria-label="Abastecimiento T1 de la jornada"><p className="font-bold">Abastecimiento T1 · Sede {site.name} · {state.status==='loading'?'consultando':state.status==='ready'?`${state.routes} rutas visibles${state.partial?' · parcial':''}`:state.status==='error'?'consulta no disponible':state.status==='date_required'?'seleccione una jornada habilitada':'sin alcance acreditado'}</p>
  {state.status==='ready'&&!!state.others&&<p>{state.others} ruta(s) con destino a otra sede, no mostradas.</p>}
  {state.status==='ready'&&!!state.unverified&&<p role="alert" className="font-bold text-red-800">{state.unverified} ruta(s) sin destino verificado, ocultas: pulse «Actualizar».</p>}
  {state.status==='ready'&&<><p>{state.partial?'Consulta limitada a la primera página.':'Rutas de la sede autorizadas para esta jornada.'} La programación no acredita recepción ni stock.</p>{state.rows.length===0&&<p>No hay líneas de ruta visibles en esta consulta; esto no acredita que no existan rutas ni que el acceso esté vigente.</p>}<button type="button" className="min-h-11 rounded border border-blue-800 bg-blue-700 px-4 font-bold text-white" onClick={()=>setAttempt(n=>n+1)}>Actualizar</button></>}
  {state.status==='ready'&&state.rows.length>0&&<details><summary className="min-h-11 cursor-pointer font-semibold">Destino y vínculos por ruta</summary>{[...new Map<string,string>(state.rows.flatMap(row=>row.routeId?[[row.routeId,row.route] as [string,string]]:[])).entries()].map(([routeId,code])=><div key={routeId}><RouteSupplyDetails actor={actor} day={date} routeId={routeId} code={code} rows={state.rows}/></div>)}</details>}
  {state.status==='error'&&<p>No se pudo consultar T1; revise la sesión, la jornada autorizada y la conexión. No se muestran datos de reemplazo. <button type="button" className="rounded border px-2" onClick={()=>setAttempt(n=>n+1)}>Reintentar T1</button></p>}
 </section>;
}
