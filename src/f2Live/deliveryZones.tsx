import {useEffect,useRef,useState,type ButtonHTMLAttributes} from 'react';
import {supabase} from '../lib/supabase';
import {selectableCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import type {SalesOrder} from './SalesRead';

import {parseZones,zoneLabel,type ZoneInfo,type Zones} from './zoneModel';
/** Delivery zones of the individually verified orders already loaded. Nothing is stored. */
/** paused: the main order load is running or about to resume; zones wait so both do not compete for the same SharePoint quota. */
export function useDeliveryZones(orders:readonly SalesOrder[],day:string,paused=false,waits:readonly number[]=[5000,15000]){
 const [zones,setZones]=useState<Map<string,ZoneInfo>>(new Map()),[problem,setProblem]=useState(''),[attempt,setAttempt]=useState(0);
 const cache=useRef<{day:string;found:Map<string,ZoneInfo>}>({day:'',found:new Map()});
 const key=orders.filter(o=>o.verified_at&&/^[1-9]\d{0,9}$/.test(o.id)).map(o=>o.id).sort().join(',');
 useEffect(()=>{
  let active=true;setProblem('');
  if(cache.current.day!==day||!key)cache.current={day,found:new Map()};
  const known=cache.current.found;setZones(new Map(known));
  if(!key||!day||paused)return;
  const ids=key.split(',').filter(id=>/^\d+$/.test(id)&&!known.has(id));if(!ids.length)return;
  // Wait until the progressive order load settles before asking once for all of them.
  const timer=window.setTimeout(async()=>{
   const found=new Map<string,ZoneInfo>();
   for(let i=0;i<ids.length&&active;i+=100){
    let data:unknown=null,error:unknown=null;
    // Limit answered by SharePoint (429): up to two spaced retries, then the existing message.
    for(let tryNumber=0;;tryNumber++){
     ({data,error}=await supabase.functions.invoke('f2-delivery-zones-read',{body:{delivery_date:day,header_ids:ids.slice(i,i+100)}}).catch(()=>({data:null,error:true})));
     if(!error||tryNumber>=waits.length||!active)break;
     const body=await (error as {context?:{json?:()=>Promise<{code?:unknown}>}}).context?.json?.().catch(()=>null);
     if(typeof body?.code!=='string'||!/(_429|rate_limited)$/.test(body.code))break;
     await new Promise(r=>window.setTimeout(r,waits[tryNumber]));
    }
    if(!active)return;
    const page=error?null:parseZones(data,day);
    if(!page){
     // The function answers with a short cause code and no data; showing it allows diagnosis from a screenshot.
     const context=(error as {context?:{json?:()=>Promise<{code?:unknown}>}}|null)?.context;
     const code=await context?.json?.().then(body=>typeof body.code==='string'&&/^[a-z0-9_]{1,60}$/.test(body.code)?body.code:null).catch(()=>null);
     if(active)setProblem('No se pudieron consultar las zonas de entrega'+(code?' (causa: '+code+')':'')+'. Los pedidos siguen disponibles sin agrupar.');
     return;
    }
    page.forEach((v,k)=>found.set(k,v));
   }
   if(active){found.forEach((v,k)=>known.set(k,v));setZones(new Map(known));}
  },600);
  return()=>{active=false;window.clearTimeout(timer);};
 },[key,day,attempt,paused]);
 return {zones,problem,retry:()=>setAttempt(n=>n+1)};
}
const button='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950 disabled:opacity-50';
export function ZonePanel({orders,zones,problem,onRetry,selected,onSelect,trailers,onAssign,dragProps,dropped}:{orders:readonly SalesOrder[];zones:Zones;problem:string;onRetry:()=>void;selected:string;onSelect:(zone:string)=>void;trailers:readonly string[];onAssign:(zone:string,trailer:string,crate:string)=>string;dragProps?:(zone:string)=>ButtonHTMLAttributes<HTMLButtonElement>;dropped?:{trailer:string;seq:number}|null}){
 const [trailer,setTrailer]=useState(''),[crate,setCrate]=useState(''),[notice,setNotice]=useState('');
 useEffect(()=>{if(dropped){setTrailer(dropped.trailer);setNotice('Zona sobre '+dropped.trailer+': asigne; el tipo de jaba es opcional.');}},[dropped]);
 const groups=new Map<string,number>();orders.forEach(o=>{const z=zoneLabel(zones,o.id);groups.set(z,(groups.get(z)??0)+1);});
 return <div className="space-y-2 p-3 text-sm">
  {problem&&<p role="alert">{problem} <button type="button" className={button} onClick={onRetry}>Reintentar zonas</button></p>}
  {orders.length===0&&<p>Sin pedidos cargados.</p>}
  <ul>{[...groups].sort(([a],[b])=>a.localeCompare(b,'es')).map(([zone,count])=><li key={zone} className="flex gap-1">{dragProps&&<button type="button" className={button+' mb-1 min-h-11 min-w-11 touch-none'} aria-label={'Arrastrar zona '+zone} {...dragProps(zone)}>↕</button>}<button type="button" className={button+' mb-1 min-h-11 w-full text-left'} aria-pressed={selected===zone} onClick={()=>{onSelect(selected===zone?'':zone);setNotice('');}}>{zone} · {count} pedido(s)</button></li>)}</ul>
  {selected&&<div className="space-y-1 rounded border border-cyan-700 bg-cyan-50 p-2">
   <b>Asignar zona {selected}</b>
   <label className="block">Tráiler <select aria-label="Tráiler para la zona" className="block w-full rounded border p-1" value={trailer} onChange={e=>setTrailer(e.target.value)}><option value="">Seleccione</option>{trailers.map(t=><option key={t} value={t}>{t}</option>)}</select></label>
   <label className="block">Tipo de jaba (opcional) <select aria-label="Tipo de jaba para la zona" className="block w-full rounded border p-1" value={crate} onChange={e=>setCrate(e.target.value)}><option value="">Sin definir</option>{selectableCrateTypes.filter(x=>x.code!=='SE').map(x=><option key={x.code} value={x.code}>{x.code}</option>)}</select></label>
   <button type="button" className={button} disabled={!trailer} onClick={()=>setNotice(onAssign(selected,trailer,crate))}>Asignar saldo de la zona</button>
  </div>}
  {notice&&<p role="status">{notice}</p>}
 </div>;
}
