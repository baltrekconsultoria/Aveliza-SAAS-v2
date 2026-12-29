import {useEffect,useState} from 'react';
import type {ExcessSource} from './desContract';
import type {AccreditReply,CoverageRow} from './coverage';

const labels={cubierta:'Cobertura acreditada',pendiente:'Pendiente de cobertura',comprobando:'Comprobando cobertura',sin_guardar:'Sin guardar',sin_lectura:'Cobertura sin consultar'};
/**
 * AVZ-INT-03/04 · estado de cobertura por pesada y vinculación de su fuente. Las fuentes se obtienen con `f2_eval_excess_sources`,
 * la única lectura del contrato sobre las mismas fuentes que acepta la vinculación; se filtran por el origen de la pesada.
 */
export function Accredit({capture,onAccredit}:{capture:string;onAccredit:(captureId:string,receipt:string|null)=>Promise<AccreditReply>}){
 const [reply,setReply]=useState<AccreditReply|null>(null),[receipt,setReceipt]=useState(''),[busy,setBusy]=useState(false);
 const run=(chosen:string|null)=>{setBusy(true);void onAccredit(capture,chosen).then(next=>{setReply(cur=>chosen===null?next:{...next,options:cur?.options??[]});setBusy(false);});};
 const button='min-h-11 rounded border border-cyan-800 bg-white px-3 text-sm font-semibold text-cyan-950 disabled:text-zinc-400';
 return <span data-f2-accredit className="flex w-full flex-wrap items-center gap-2">
  <button type="button" className={button} disabled={busy||reply?.missing} onClick={()=>run(null)}>Consultar recepciones</button>
  {!!reply?.options.length&&<><select aria-label={'Recepción para la pesada '+capture} className="min-h-11 rounded border p-1" value={receipt} onChange={e=>setReceipt(e.target.value)}><option value="">Seleccione recepción</option>{reply.options.map(o=><option key={o.receipt} value={o.receipt}>{o.receipt} · {o.product} · {o.category}</option>)}</select>
   <button type="button" className={button+' bg-sky-100'} disabled={busy||!receipt} onClick={()=>run(receipt)}>Acreditar pesada (reserva ahora)</button></>}
  {busy?<span>Consultando al servidor…</span>:reply?.message&&<span role="status" className="font-semibold">{reply.message}</span>}
 </span>;
}
export function CoveragePanel({rows,sources,onBind,onRefresh,onAccredit,label}:{onAccredit?:(captureId:string,receipt:string|null)=>Promise<AccreditReply>;onRefresh:()=>void;rows:readonly CoverageRow[];sources:(assignmentId:string)=>Promise<ExcessSource[]>;onBind:(captureId:string,sourceId:string)=>void;label:(assignmentId:string)=>string}){
 const [lists,setLists]=useState<Record<string,{rows:ExcessSource[];error:string}>>({}),[picked,setPicked]=useState<Record<string,string>>({});
 const wanted=[...new Set(rows.filter(r=>r.state==='pendiente'||r.state==='cubierta'&&r.held.length>0).map(r=>r.capture.assignmentId))].sort().join('\n'),stamp=wanted+'|'+rows.map(r=>r.state).join();
 useEffect(()=>{if(!wanted)return;let live=true;
  for(const id of wanted.split('\n'))sources(id).then(found=>{if(live)setLists(cur=>({...cur,[id]:{rows:found,error:''}}));},(error:unknown)=>{if(live)setLists(cur=>({...cur,[id]:{rows:[],error:error instanceof Error?error.message:'No se pudieron consultar las fuentes.'}}));});
  return()=>{live=false;};
 },[stamp]);
 if(!rows.length)return null;
 const pending=rows.filter(r=>r.state!=='cubierta').length;
 return <section data-f2-coverage aria-label="Cobertura de disponibilidad" className="rounded border border-zinc-300 bg-white p-2 text-sm text-zinc-950">
  <p className="font-semibold">Cobertura de disponibilidad · {rows.length-pending} de {rows.length} pesada(s) acreditada(s)</p>
  <p className="text-xs">Disponibilidad sintética de QA: no acredita lotes reales. Sin cobertura acreditada el servidor rechaza el ticket y la salida.</p>
  <ul>{rows.map(r=>{const list=lists[r.capture.assignmentId],options=(list?.rows??[]).filter(s=>s.originId===(r.capture.originId??null)),chosen=picked[r.capture.id]??r.requested??'',name=(id:string)=>list?.rows.find(s=>s.id===id)?.originRef??'reservada …'+id.slice(-6);
   return <li key={r.capture.id} data-f2-coverage-row={r.state} data-f2-capture={r.capture.id} className="mt-1 flex flex-wrap items-center gap-2 border-t border-zinc-200 pt-1 text-xs">
    <span>{r.capture.trailer} · {label(r.capture.assignmentId)} · {r.capture.crates} jaba(s){r.excess>0?' ('+r.ordinary+' ordinaria, '+r.excess+' exceso)':''}</span>
    <b className={'rounded px-1 '+(r.state==='cubierta'?'bg-emerald-100 text-emerald-950':'bg-amber-100 text-amber-950')}>{labels[r.state]}</b><span>{r.detail}</span>{r.held.length>0&&<span data-f2-held-source>Fuente: {r.held.map(name).join(' · ')}{list&&r.held.some(id=>list.rows.some(s=>s.id===id))?' · saldo '+list.rows.filter(s=>r.held.includes(s.id)).map(s=>s.available).join(' / '):''}</span>}
    {r.state==='sin_lectura'&&<button type="button" className="min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950" onClick={onRefresh}>Reintentar consulta</button>}
    {r.state==='pendiente'&&<><select aria-label={'Fuente de la pesada '+r.capture.id} className="rounded border p-1" value={chosen} onChange={e=>setPicked(cur=>({...cur,[r.capture.id]:e.target.value}))}><option value="">{!list?'Consultando fuentes…':options.length?'Seleccione':'Sin fuentes elegibles'}</option>{r.requested&&!options.some(s=>s.id===r.requested)&&<option value={r.requested}>Fuente solicitada antes …{r.requested.slice(-6)}</option>}{options.map(s=><option key={s.id} value={s.id}>{s.originRef} · disponibles {s.available}</option>)}</select>
     <button type="button" className="min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950 disabled:text-zinc-400" disabled={!chosen} onClick={()=>onBind(r.capture.id,chosen)}>{r.requested?'Reintentar vinculación':'Vincular fuente'}</button>{list?.error&&<span role="alert" className="font-bold text-red-800">{list.error}</span>}</>}
    {r.state==='pendiente'&&onAccredit&&<Accredit capture={r.capture.id} onAccredit={onAccredit}/>}
   </li>;})}</ul>
 </section>;
}
