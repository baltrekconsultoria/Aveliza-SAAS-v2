import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {createMinimalRouteCandidate} from '../features/warehouseT2/intF037MinimalRoute';
import {createProvisionalMinimalRouteTransport,MINIMAL_T1_RPC,type InjectedRpcClient} from '../features/warehouseT2/intF037MinimalRpcTransport';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';
import {isCurrentEvaluationDay} from './authorizedDayScope';
import {RouteSupplyDetails} from './RouteSupplyDetails';

/** Read the existing individually authorized NET-09 channel; never infer receipt or stock. */
export function T1SupplyContext({actor,role,date,onRows}:{actor:string;role:string;date:string;onRows?:(rows:PurchaseRow[])=>void}){
 const [attempt,setAttempt]=useState(0);
 const [state,setState]=useState<{status:'loading'|'ready'|'error'|'unavailable'|'date_required';rows:PurchaseRow[];routes:number;partial:boolean}>({status:'loading',rows:[],routes:0,partial:false});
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
   const page=await source.list(date,0,abort.signal);const rows:PurchaseRow[]=[];const seen=new Map<string,PurchaseRow>();
   for(const route of page.items){const result=await source.select(route.supabaseId,abort.signal);for(const row of result){const old=seen.get(row.id);if(old){if(JSON.stringify(old)!==JSON.stringify(row))throw Error('DUPLICATE_CONFLICT');continue;}seen.set(row.id,row);rows.push(row);}}
   if(active)setState({status:'ready',rows,routes:page.items.length,partial:page.pagination.hasMore||rows.some(row=>row.diagnostics?.includes('Líneas incompletas: límite alcanzado'))});
  }catch{if(active)setState({status:'error',rows:[],routes:0,partial:false});}})();
  return()=>{active=false;abort.abort();subscription.unsubscribe();};
 },[actor,role,date,attempt]);
 useEffect(()=>{onRows?.(state.rows);},[state.rows,onRows]);
 return <section className="mt-1 text-xs" aria-label="Abastecimiento T1 de la jornada"><p className="font-bold">Abastecimiento T1 · {state.status==='loading'?'consultando':state.status==='ready'?`${state.routes} rutas visibles${state.partial?' · parcial':''}`:state.status==='error'?'consulta no disponible':state.status==='date_required'?'seleccione 01/12/2026 para esta evaluación':'sin alcance acreditado'}</p>
  {state.status==='ready'&&<><p>Programación de rutas autorizadas; no acredita recepción, compra completa ni stock. {state.partial?'Consulta limitada a la primera página.':'Cobertura limitada a las concesiones vigentes.'}</p>{state.rows.length===0?<p>No hay líneas de ruta visibles en esta consulta; esto no acredita que no existan rutas ni que el acceso esté vigente.</p>:<div className="mt-1 flex max-w-full gap-2 overflow-x-auto">{state.rows.map(row=><article key={row.id} className="min-w-56 rounded border border-slate-600 bg-slate-950 px-2 py-1"><b>{row.supplier} · {row.product}</b><p>Tipo de ave: no informado</p><p>{row.crates===null?'Jabas programadas: no informadas':`Jabas programadas en ruta: ${row.crates}`}</p><p>Ruta {row.route} · compra {row.order}</p></article>)}</div>}<p>La recepción física no está acreditada.</p></>}
  {state.status==='ready'&&[...new Map<string,string>(state.rows.flatMap(row=>row.routeId?[[row.routeId,row.route] as [string,string]]:[])).entries()].map(([routeId,code])=><div key={routeId}><RouteSupplyDetails actor={actor} day={date} routeId={routeId} code={code} rows={state.rows}/></div>)}
  {state.status==='error'&&<p>No se pudo consultar T1; revise sesión, concesiones y conexión. No se muestran datos de reemplazo. <button type="button" className="rounded border px-2" onClick={()=>setAttempt(n=>n+1)}>Reintentar T1</button></p>}
 </section>;
}
