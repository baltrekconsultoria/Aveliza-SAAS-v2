import {useState} from 'react';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';

/** A list is the departure ticket of one customer. Closed lists are never split; a customer may have several. */
export type DispatchList={code:string;customer:string;captureIds:string[];closedAt:string};
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=200;
export function parseDispatchLists(raw:unknown,captureIds:ReadonlySet<string>):DispatchList[]|null{
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>500)return null;
 const out:DispatchList[]=[],used=new Set<string>();
 for(const item of raw){
  const x=item as Partial<DispatchList>|null;
  if(!x||!text(x.code)||!text(x.customer)||!text(x.closedAt)||!Array.isArray(x.captureIds)||!x.captureIds.length||out.some(o=>o.code===x.code)||x.captureIds.some(id=>typeof id!=='string'||!captureIds.has(id)||used.has(id)))return null;
  x.captureIds.forEach(id=>used.add(id));
  out.push({code:x.code,customer:x.customer,captureIds:x.captureIds,closedAt:x.closedAt});
 }
 return out;
}
const name=(c:EvaluationCapture)=>c.customer?.trim()||c.assignmentLabel;
const button='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950';
function totals(items:readonly EvaluationCapture[]){
 const sum=(f:(c:EvaluationCapture)=>number)=>items.reduce((n,c)=>n+f(c),0);
 return sum(c=>c.crates)+' jabas · bruto '+sum(c=>c.gross).toFixed(2)+' · tara '+sum(c=>c.tarePerCrate*c.crates).toFixed(2)+' · neto '+sum(c=>c.net).toFixed(2)+' kg';
}
export function DispatchLists({day,captures,annulled,lists,onClose}:{day:string;captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;lists:readonly DispatchList[];onClose:(next:DispatchList)=>void}){
 const [notice,setNotice]=useState('');
 if(!captures.length)return null;
 const listed=new Set(lists.flatMap(l=>l.captureIds)),open=new Map<string,EvaluationCapture[]>();
 captures.filter(c=>!listed.has(c.id)&&!annulled.has(c.id)).forEach(c=>open.set(name(c),[...(open.get(name(c))??[]),c]));
 function close(customer:string,items:EvaluationCapture[]){
  const code='TKT-'+day.replaceAll('-','')+'-'+String(lists.length+1).padStart(2,'0');
  onClose({code,customer,captureIds:items.map(c=>c.id),closedAt:new Date().toISOString()});setNotice('Lista '+code+' cerrada. Guarde la evaluación para conservarla.');
 }
 const line=(c:EvaluationCapture)=><li key={c.id} className={annulled.has(c.id)?'line-through':''}>{c.assignmentLabel} · {c.crates} jabas · bruto {c.gross.toFixed(2)} · neto {c.net.toFixed(2)} kg{annulled.has(c.id)&&' (anulada)'}</li>;
 return <details aria-label="Listas de despacho" className="rounded border border-zinc-300 bg-white p-2 text-sm text-zinc-950">
  <summary className="cursor-pointer font-semibold">Listas por cliente · {open.size} abierta(s) · {lists.length} cerrada(s)</summary>
  {[...open].map(([customer,items])=><article key={customer} className="mt-2 rounded border border-cyan-700 p-2"><b>{customer} · abierta</b><ul>{items.map(line)}</ul><p>{totals(items)}</p><button type="button" className={button} onClick={()=>close(customer,items)}>Cerrar lista de {customer}</button></article>)}
  {lists.map(list=>{const items=captures.filter(c=>list.captureIds.includes(c.id));return <article key={list.code} className="mt-2 rounded border border-zinc-400 bg-zinc-50 p-2"><b>{list.code} · {list.customer} · cerrada {list.closedAt}</b><ul>{items.map(line)}</ul><p>{totals(items.filter(c=>!annulled.has(c.id)))}</p></article>;})}
  <p className="text-xs">Listas de evaluación: no acreditan despacho ni modifican el pedido.</p>
  {notice&&<p role="status">{notice}</p>}
 </details>;
}
