import {useState} from 'react';
import {createPortal} from 'react-dom';
import './dispatchWorkspace.css';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {ReturnRecord} from './operationRecords';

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
/** Printable ticket of one closed list. Weights and counts only: never prices or amounts. */
export function TicketSheet({day,list,captures,annulled,returns}:{day:string;list:DispatchList;captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;returns:readonly ReturnRecord[]}){
 const own=captures.filter(c=>list.captureIds.includes(c.id)),valid=own.filter(c=>!annulled.has(c.id));
 const groups=new Map<string,EvaluationCapture[]>();
 valid.forEach(c=>{const key=c.assignmentLabel.split(' · ').slice(1).join(' · ')||c.assignmentLabel;const full=key+(c.originLabel?' · '+c.originLabel:'');groups.set(full,[...(groups.get(full)??[]),c]);});
 const back=returns.filter(r=>list.captureIds.includes(r.captureId));
 return <article data-f2-ticket aria-label={'Ticket '+list.code} className="f2-light bg-white p-2 font-mono text-xs text-black">
  <p className="text-sm font-bold">{list.code}</p><p>Jornada {day} · {new Date(list.closedAt).toLocaleString('es-PE')}</p><p>Cliente: {list.customer}</p>
  {[...groups].map(([name,items])=><section key={name} className="mt-1 border-t border-black"><p className="font-bold">{name}</p><table className="w-full text-right"><thead><tr><th className="text-left">Ave</th><th>Envase</th><th>Cant.</th><th>Bruto</th><th>Tara</th><th>Neto</th></tr></thead><tbody>{items.map(c=><tr key={c.id}><td className="text-left">{(c as {bird?:string}).bird??'—'}</td><td>{c.crate}</td><td>{c.crates}</td><td>{c.gross.toFixed(2)}</td><td>{(c.tarePerCrate*c.crates).toFixed(2)}</td><td>{c.net.toFixed(2)}</td></tr>)}</tbody></table></section>)}
  <p className="mt-1 border-t border-black font-bold">{totals(valid)} · aves {valid.reduce((n,c)=>n+((c as {units?:number}).units??0),0)||'sin registrar'}</p>
  {own.length>valid.length&&<p>Pesadas anuladas o repesadas: {own.filter(c=>annulled.has(c.id)).map(c=>c.gross.toFixed(2)+' kg').join(', ')}</p>}
  {back.map(r=><p key={r.id}>Devolución: {r.crates} jabas · neto {r.net.toFixed(2)} kg · {r.reason}</p>)}
 </article>;
}
const button='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950';
function totals(items:readonly EvaluationCapture[]){
 const sum=(f:(c:EvaluationCapture)=>number)=>items.reduce((n,c)=>n+f(c),0);
 return sum(c=>c.crates)+' jabas · bruto '+sum(c=>c.gross).toFixed(2)+' · tara '+sum(c=>c.tarePerCrate*c.crates).toFixed(2)+' · neto '+sum(c=>c.net).toFixed(2)+' kg';
}
export function DispatchLists({day,captures,annulled,lists,onClose,returns=[]}:{returns?:readonly ReturnRecord[];day:string;captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;lists:readonly DispatchList[];onClose:(next:DispatchList)=>void}){
 const [notice,setNotice]=useState(''),[printing,setPrinting]=useState('');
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
  {lists.map(list=>{const items=captures.filter(c=>list.captureIds.includes(c.id));return <article key={list.code} className="mt-2 rounded border border-zinc-400 bg-zinc-50 p-2"><b>{list.code} · {list.customer} · cerrada {list.closedAt}</b><ul>{items.map(line)}</ul><p>{totals(items.filter(c=>!annulled.has(c.id)))}</p><button type="button" className={button} onClick={()=>setPrinting(printing===list.code?'':list.code)}>{printing===list.code?'Ocultar ticket':'Ver ticket '+list.code}</button>{printing===list.code&&<><TicketSheet day={day} list={list} captures={captures} annulled={annulled} returns={returns}/>{createPortal(<div data-f2-print><TicketSheet day={day} list={list} captures={captures} annulled={annulled} returns={returns}/></div>,document.body)}<button type="button" className={button} onClick={()=>window.print()}>Imprimir ticket</button></>}</article>;})}
  <p className="text-xs">Listas de evaluación: no acreditan despacho ni modifican el pedido.</p>
  {notice&&<p role="status">{notice}</p>}
 </details>;
}
