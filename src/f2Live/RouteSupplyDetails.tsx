import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {createRouteSupplyPort,readRouteSupply} from './routeSupplyTransport';
import type {RouteSupplyCandidate} from './routeSupplyCandidate';
import type {PurchaseRow} from '../features/warehouseT2/intF035PurchaseTypes';

/** Explicit read for a route already returned by the authorized list. */
export function RouteSupplyDetails({actor,day,routeId,code,rows}:{actor:string;day:string;routeId:string;code:string;rows:PurchaseRow[]}){
 const [state,setState]=useState<{status:'idle'|'loading'|'ready'|'error';value:RouteSupplyCandidate|null}>({status:'idle',value:null});
 const pending=useRef<AbortController|null>(null);
 useEffect(()=>()=>{pending.current?.abort();},[actor,day,routeId]);
 const load=async()=>{
  pending.current?.abort();const abort=new AbortController();pending.current=abort;setState({status:'loading',value:null});
  const result=await readRouteSupply(createRouteSupplyPort(supabase,actor,true),routeId,day,abort.signal);
  if(abort.signal.aborted||pending.current!==abort)return;
  if(!result.ok){setState({status:'error',value:null});return;}
  setState({status:'ready',value:result.value});
 };
 const value=state.value;
 return <div className="rounded border border-slate-500 p-2" aria-label={'Vínculos de abastecimiento '+code}>
  <button type="button" disabled={state.status==='loading'} onClick={()=>void load()}>Consultar vínculos y destino · {code}</button>
  {state.status==='loading'&&<p role="status">Consultando ruta autorizada…</p>}
  {state.status==='error'&&<p role="status">No fue posible verificar esta ruta. Revise su sesión y concesión.</p>}
  {value&&<><p>Destino: {value.destination==='bambues'?'Bambúes':value.destination==='excluded'?'Ica o Trapiche · fuera del abastecimiento de Bambúes':'no acreditado'} · versión {value.routeVersion}.</p>
   {(value.routeStatus==='cancelled'||value.routeStatus==='annulled')&&<p>Ruta cancelada o anulada: no computa como abastecimiento.</p>}
   <p>{value.linesHasMore?'Líneas incompletas: se muestran las primeras 50.':'Líneas de esta ruta; cobertura de jornada no acreditada.'} Producto de lectura de ruta, sin corte común. Cantidades previstas/observadas en ruta no acreditan recepción ni stock.</p>
   <ul>{value.lines.map((line,i)=>{const match=rows.filter(row=>row.routeId?.toLowerCase()===routeId.toLowerCase()&&row.id.toLowerCase()===line.routeLineId.toLowerCase()&&row.routeVersion===value.routeVersion&&!row.diagnostics?.some(d=>/diverg|ausente|no sincronizada/i.test(d)));return <li key={line.routeLineId}>Línea {i+1} · {match.length===1?match[0].product:'producto no acreditado'} · programadas {line.assignedCrates??'no informado'} · observadas en ruta {line.actualCrates??'no informado'} jabas</li>})}</ul>
  </>}
 </div>;
}
