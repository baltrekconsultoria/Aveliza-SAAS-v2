import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';
import {describeChange,isAdditionalOrder,parseCommercialChanges,type CommercialChange} from './historicOrders';

/** Confirmed loads against the commercial order as verified now. It only informs: nothing in the session changes. */
export function CommercialChanges({day,revision,busy,compact=false}:{key?:string;day:string;revision:number|null;busy:boolean;compact?:boolean}){
 const [changes,setChanges]=useState<CommercialChange[]|null>(null),[failed,setFailed]=useState(false),[attempt,setAttempt]=useState(0);
 useEffect(()=>{
  if(busy||revision===null)return;let live=true;
  void Promise.resolve(supabase.rpc('f2_eval_commercial_changes' as never,{p_day:day} as never)).then(reply=>{
   if(!live)return;const parsed=reply.error?null:parseCommercialChanges(reply.data);setFailed(!parsed);setChanges(parsed);
  }).catch(()=>{if(live){setFailed(true);setChanges(null);}});
  return()=>{live=false;};
 },[day,revision,busy,attempt]);
 const relevant=(changes??[]).filter(c=>c.state!=='unchanged'&&!isAdditionalOrder(c.orderId));
 if(!failed&&!relevant.length)return null;
 const changed=relevant.filter(c=>c.state==='changed');
 return <details data-f2-commercial-changes open={!compact&&changed.length>0} className={'rounded border p-2 text-sm '+(changed.length?'border-amber-500 bg-amber-50':'border-zinc-300 bg-white')}>
  <summary className="cursor-pointer font-semibold">{failed?'Cambios comerciales: no se pudieron consultar':changed.length?`${changed.length} asignación(es) confirmada(s) con cambios comerciales`:`${relevant.length} asignación(es) confirmada(s) sin comparación comercial`}</summary>
  <ul className="mt-1 list-disc pl-5">{relevant.map(c=><li key={c.assignmentId}>Pedido {c.orderId}{c.original?.customer?` · ${c.original.customer}`:''}: {c.state==='changed'?describeChange(c).join('; '):c.state==='verification_unavailable'?'sin verificación comercial vigente; actualice la consulta de pedidos.':'no se registró la referencia comercial al confirmar.'}</li>)}</ul>
  <p className="mt-1">La carga confirmada, sus pesadas y sus tickets no se modifican.</p>
  <button type="button" className="mt-1 rounded border px-2" onClick={()=>setAttempt(n=>n+1)}>Volver a comparar</button>
 </details>;
}
