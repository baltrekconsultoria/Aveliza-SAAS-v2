import {useState} from 'react';
import {TouchInput} from './TouchInput';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';

/** Annulment never removes a weighing: it is recorded apart and excluded from pending quantities. */
export type Annulment={captureId:string;reason:string;at:string;/** Quien anuló; ausente en las anulaciones anteriores. */by?:string};
export function parseAnnulments(raw:unknown,captureIds:ReadonlySet<string>):Annulment[]|null{
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>2000)return null;
 const out:Annulment[]=[];
 for(const item of raw){
  const x=item as Partial<Annulment>|null;
  if(!x||typeof x.captureId!=='string'||!captureIds.has(x.captureId)||typeof x.reason!=='string'||!x.reason.trim()||x.reason.length>200||typeof x.at!=='string'||out.some(o=>o.captureId===x.captureId))return null;
  if(x.by!==undefined&&(typeof x.by!=='string'||!x.by))return null;
  out.push({captureId:x.captureId,reason:x.reason,at:x.at,...(x.by!==undefined?{by:x.by}:{})});
 }
 return out;
}
export function activeCaptures(captures:readonly EvaluationCapture[],annulments:readonly Annulment[]){
 const gone=new Set(annulments.map(a=>a.captureId));
 return captures.filter(c=>!gone.has(c.id));
}
const button='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950';
export function CaptureHistory({captures,annulments,canAnnul,listed,onAnnul,supervisor=false}:{supervisor?:boolean;listed:ReadonlyMap<string,string>;captures:readonly EvaluationCapture[];annulments:readonly Annulment[];canAnnul:boolean;onAnnul:(captureId:string,reason:string)=>void}){
 const [target,setTarget]=useState(''),[reason,setReason]=useState(''),[notice,setNotice]=useState('');
 if(!captures.length||(!canAnnul&&!annulments.length))return null;
 function confirm(){
  if(!reason.trim()){setNotice('Indique el motivo de la anulación.');return;}
  onAnnul(target,reason.trim());setTarget('');setReason('');setNotice('Pesada anulada en la evaluación; el saldo se recalculó. Guarde para conservarlo.');
 }
 return <details aria-label="Historial de pesadas" className="rounded border border-zinc-300 bg-white p-2 text-sm text-zinc-950">
  <summary className="cursor-pointer font-semibold">Historial de pesadas · {captures.length} registrada(s) · {annulments.length} anulada(s)</summary>
  <ul>{captures.map(c=>{const gone=annulments.find(a=>a.captureId===c.id);return <li key={c.id} className="mt-1 flex flex-wrap items-center gap-2">
   <span className={gone?'line-through':''}>{(c as {replacesCaptureId?:string}).replacesCaptureId&&'Sustituye a una anulada · '}{c.assignmentLabel} · {c.crates} jabas · {c.net.toFixed(2)} kg · {c.capturedAt}</span>
   {gone?<strong className="rounded bg-amber-200 px-1">ANULADA · {gone.reason} · {gone.at}</strong>
    :canAnnul&&(listed.has(c.id)&&!supervisor?<span className="text-xs">En {listed.get(c.id)}, ya cerrada: anularla requiere Supervisor Logístico.</span>:target===c.id?<><label>Motivo <TouchInput label="Motivo de anulación" className="min-h-11 rounded border p-1" maxLength={200} value={reason} onChange={setReason}/></label><button type="button" className={button} onClick={confirm}>Confirmar anulación</button><button type="button" className={button} onClick={()=>setTarget('')}>Cancelar</button></>
     :<button type="button" className={button} onClick={()=>{setTarget(c.id);setReason('');setNotice('');}}>Anular pesada</button>)}
  </li>;})}</ul>
  {notice&&<p role="status">{notice}</p>}
 </details>;
}
