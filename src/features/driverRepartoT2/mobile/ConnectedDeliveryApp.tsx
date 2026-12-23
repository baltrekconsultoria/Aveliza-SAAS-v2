import {Fragment,useCallback,useEffect,useMemo,useState} from 'react';
import {DeliveryMobileApp,type RouteServer} from './DeliveryMobileApp';
import {rememberQueue} from './deviceMemory';
import {fetchRoutes,settleRoute,projectionFromRoute,serverTransport,type Rpc,type ServerDay} from './serverTransport';
import type {MobileStore} from './types';

type ReadProblem={kind:'denied'|'network'|'server';message:string};
/** AVZ-EST-02 · por qué no se pudo leer la ruta: permiso, conexión o respuesta del servidor. */
function readProblem(error:unknown):ReadProblem{
 const message=error instanceof Error?error.message:'No se pudo leer la ruta.',status=(error as {status?:number}|null)?.status;
 if(status===401||status===403||/DENIED|sesión no corresponde/.test(message))return {kind:'denied',message};
 return {kind:status?'server':'network',message};
}
const problemText={denied:'Acceso denegado: su usuario no tiene permiso para esta jornada o su sesión venció. Verifique la fecha o cierre sesión e ingrese de nuevo.',network:'Error de conexión: no se pudo consultar su ruta. Revise la señal y vuelva a intentar.',server:'El servidor no pudo entregar la ruta. Vuelva a intentar; si persiste, avise a despacho.'} as const;

/**
 * AVZ-INT-05 · reparto del chofer autenticado. La última ruta leída se guarda en el dispositivo para trabajar sin conexión.
 * Solo se opera una ruta que el servidor declare disponible para QA sintético; la disponibilidad operativa sigue cerrada.
 */
export function ConnectedDeliveryApp({userId,day,rpc,openStore,online:forcedOnline}:{userId:string;day:string;rpc:Rpc;openStore:(ownerId:string)=>Promise<MobileStore>;online?:boolean}){
 const key='aveliza-f2-route::'+userId+'::'+day;
 const read=()=>{try{return JSON.parse(localStorage.getItem(key)??'null') as ServerDay|null;}catch{return null;}};
 const [data,setData]=useState<ServerDay|null>(read),[selected,setSelected]=useState(''),[problem,setProblem]=useState<ReadProblem|null>(null),[loading,setLoading]=useState(false);
 const [browserOnline,setBrowserOnline]=useState(navigator.onLine),online=forcedOnline??browserOnline;
 useEffect(()=>{const on=()=>setBrowserOnline(true),off=()=>setBrowserOnline(false);window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off);};},[]);
 const load=useCallback(async()=>{
  setLoading(true);
  try{const next=await fetchRoutes(rpc,day);if(next.ownerId!==userId)throw new Error('La sesión no corresponde.');localStorage.setItem(key,JSON.stringify(next));setData(next);setProblem(null);}
  catch(error){setProblem(readProblem(error));}
  finally{setLoading(false);}
 },[rpc,day,userId,key]);
 useEffect(()=>{if(online)void load();},[online,load]);

 const route=data?.routes.find(r=>r.routeId===selected)??data?.routes[0];
 // La ruta no cambia tras la salida: se reconstruye solo al cambiar de ruta, no en cada lectura de saldos.
 const projection=useMemo(()=>route&&projectionFromRoute(day,[userId,day,route.routeId].join('::'),route),[day,userId,route?.routeId]);
 const transport=useMemo(()=>projection&&serverTransport(rpc,day,projection),[rpc,day,projection]);
 const owner=useMemo(()=>projection&&{id:projection.driver.id,name:projection.driver.displayName},[projection]);

 const routeId=route?.routeId;
 const onQueue=useCallback((pending:number,rejected:number)=>{if(routeId)rememberQueue(userId,{day,routeId,pending,rejected});},[userId,day,routeId]);

 if(!route||!projection||!transport||!owner){
  // AVZ-EST-02: consultar, sin conexión, acceso denegado, error y «sin ruta» son situaciones distintas.
  const state=!online?'offline':loading?'loading':problem?problem.kind:data?'none':'loading';
  return <div role="status" data-f2-route-state={state} className="m-3 space-y-2 rounded border border-slate-400 bg-white p-3 text-sm">
   <p>{state==='offline'?'Sin conexión y sin una ruta guardada en este dispositivo.':state==='loading'?'Buscando su ruta…':state==='none'?'No tiene una ruta asignada en esta jornada. Aparece cuando despacho autoriza la salida de su camión; verifique también la fecha.':problemText[state]}</p>
   {problem&&state!=='offline'&&state!=='loading'&&<p className="text-xs text-slate-600">Detalle: {problem.message}</p>}
   {online&&state!=='loading'&&<button type="button" className="min-h-12 w-full rounded border border-cyan-800 bg-white px-3 text-base font-semibold text-cyan-950" onClick={()=>void load()}>Volver a consultar</button>}
  </div>;
 }
 if(!route.qaReady)return <p role="status" data-f2-route-state className="m-3 rounded border border-amber-400 bg-amber-50 p-3 text-sm">La ruta {route.closure.trailer} no está disponible: la disponibilidad operativa no está habilitada y su carga no está acreditada como QA sintético.</p>;
 const server:RouteServer={closed:!!route.routeClosure,synced:load,
  settle:async store=>{const state=await settleRoute(rpc,day,store,projection);if(state.finish?.state==='confirmed')await load();}};
 return <div className="space-y-2">
  <p data-f2-availability className="rounded border border-amber-400 bg-amber-50 p-2 text-xs">QA sintético autorizado · disponibilidad operativa: no habilitada{problem&&' · última lectura fallida: '+(problem.kind==='denied'?'acceso denegado':problem.kind==='network'?'sin respuesta del servidor':problem.message)}</p>
  {data!.routes.length>1&&<label className="block text-sm">Ruta <select aria-label="Ruta" value={route.routeId} onChange={e=>setSelected(e.target.value)}>{data!.routes.map(r=><option key={r.routeId} value={r.routeId}>Tráiler {r.closure.trailer} · {r.routeId}</option>)}</select></label>}
  <Fragment key={owner.id}><DeliveryMobileApp owner={owner} openStore={openStore} transport={transport} projection={projection} server={server} online={online} onQueue={onQueue}/></Fragment>
 </div>;
}
