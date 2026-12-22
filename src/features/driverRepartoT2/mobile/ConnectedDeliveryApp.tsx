import {Fragment,useCallback,useEffect,useMemo,useState} from 'react';
import {DeliveryMobileApp,type RouteServer} from './DeliveryMobileApp';
import {closeRoute,fetchRoutes,projectionFromRoute,serverTransport,type Rpc,type ServerDay} from './serverTransport';
import type {MobileStore} from './types';

/**
 * AVZ-INT-05 · reparto del chofer autenticado. La última ruta leída se guarda en el dispositivo para trabajar sin conexión.
 * Solo se opera una ruta que el servidor declare disponible para QA sintético; la disponibilidad operativa sigue cerrada.
 */
export function ConnectedDeliveryApp({userId,day,rpc,openStore,online:forcedOnline}:{userId:string;day:string;rpc:Rpc;openStore:(ownerId:string)=>Promise<MobileStore>;online?:boolean}){
 const key='aveliza-f2-route::'+userId+'::'+day;
 const read=()=>{try{return JSON.parse(localStorage.getItem(key)??'null') as ServerDay|null;}catch{return null;}};
 const [data,setData]=useState<ServerDay|null>(read),[selected,setSelected]=useState(''),[problem,setProblem]=useState('');
 const [browserOnline,setBrowserOnline]=useState(navigator.onLine),online=forcedOnline??browserOnline;
 useEffect(()=>{const on=()=>setBrowserOnline(true),off=()=>setBrowserOnline(false);window.addEventListener('online',on);window.addEventListener('offline',off);return()=>{window.removeEventListener('online',on);window.removeEventListener('offline',off);};},[]);
 const load=useCallback(async()=>{
  try{const next=await fetchRoutes(rpc,day);if(next.ownerId!==userId)throw new Error('La sesión no corresponde.');localStorage.setItem(key,JSON.stringify(next));setData(next);setProblem('');}
  catch(error){setProblem(error instanceof Error?error.message:'No se pudo leer la ruta.');}
 },[rpc,day,userId,key]);
 useEffect(()=>{if(online)void load();},[online,load]);

 const route=data?.routes.find(r=>r.routeId===selected)??data?.routes[0];
 // La ruta no cambia tras la salida: se reconstruye solo al cambiar de ruta, no en cada lectura de saldos.
 const projection=useMemo(()=>route&&projectionFromRoute(day,[userId,day,route.routeId].join('::'),route),[day,userId,route?.routeId]);
 const transport=useMemo(()=>projection&&serverTransport(rpc,day,projection),[rpc,day,projection]);
 const owner=useMemo(()=>projection&&{id:projection.driver.id,name:projection.driver.displayName},[projection]);

 if(!route||!projection||!transport||!owner)return <p role="status" data-f2-route-state className="m-3 rounded border border-slate-400 bg-white p-3 text-sm">{problem?'No hay ruta disponible: '+problem:online?'Buscando su ruta…':'Sin conexión y sin una ruta guardada en este dispositivo.'}</p>;
 if(!route.qaReady)return <p role="status" data-f2-route-state className="m-3 rounded border border-amber-400 bg-amber-50 p-3 text-sm">La ruta {route.closure.trailer} no está disponible: la disponibilidad operativa no está habilitada y su carga no está acreditada como QA sintético.</p>;
 const server:RouteServer={closed:!!route.routeClosure,synced:load,
  close:async store=>{const r=await closeRoute(rpc,day,store,projection);if('blockers' in r)return r.blockers;await load();return 'Ruta cerrada'+(r.replayed?' (ya estaba confirmada)':'')+'. Retorno pendiente de recepción en almacén.';}};
 return <div className="space-y-2">
  <p data-f2-availability className="rounded border border-amber-400 bg-amber-50 p-2 text-xs">QA sintético autorizado · disponibilidad operativa: no habilitada{problem&&' · última lectura fallida: '+problem}</p>
  {data!.routes.length>1&&<label className="block text-sm">Ruta <select aria-label="Ruta" value={route.routeId} onChange={e=>setSelected(e.target.value)}>{data!.routes.map(r=><option key={r.routeId} value={r.routeId}>Tráiler {r.closure.trailer} · {r.routeId}</option>)}</select></label>}
  <Fragment key={owner.id}><DeliveryMobileApp owner={owner} openStore={openStore} transport={transport} projection={projection} server={server} online={online}/></Fragment>
 </div>;
}
