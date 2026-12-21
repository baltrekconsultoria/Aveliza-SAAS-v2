import {useState} from 'react';
import {createPortal} from 'react-dom';
import './dispatchWorkspace.css';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {ReturnRecord} from './operationRecords';
import {INTERNAL_NOTICE,pendingData,printDocument} from './dispatchDocs';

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
export type TicketDetail={category?:number|null;driver?:string|null;plate?:string|null};
type Weighed=EvaluationCapture&{bird?:string;units?:number};
const hour=(iso:string)=>{const d=new Date(iso);return Number.isNaN(d.getTime())?'—':d.toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit',hour12:false});};
const blank='__________';
/** Printable ticket of one closed list, following the sample in use. Data the app does not record stays blank; never prices or amounts. */
export function TicketSheet({day,list,captures,annulled,returns,detail,orderOf}:{day:string;list:DispatchList;captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;returns:readonly ReturnRecord[];detail?:(c:EvaluationCapture)=>TicketDetail;orderOf?:(c:EvaluationCapture)=>string|null}){
 const own=captures.filter(c=>list.captureIds.includes(c.id)) as Weighed[],valid=own.filter(c=>!annulled.has(c.id));
 const info=(c:EvaluationCapture)=>detail?.(c)??{};
 const product=(c:EvaluationCapture)=>c.assignmentLabel.split(' · ').slice(1).join(' · ')||c.assignmentLabel;
 const by=(key:(c:Weighed)=>string)=>{const out=new Map<string,Weighed[]>();valid.forEach(c=>out.set(key(c),[...(out.get(key(c))??[]),c]));return [...out];};
 const sum=(items:readonly Weighed[],f:(c:Weighed)=>number)=>items.reduce((n,c)=>n+f(c),0);
 const units=(items:readonly Weighed[])=>sum(items,c=>c.units??0)||'—';
 const listOf=(values:(string|null|undefined)[])=>[...new Set(values.filter(Boolean))].join(', ')||blank;
 const times=valid.map(c=>c.capturedAt).sort();
 const back=returns.filter(r=>list.captureIds.includes(r.captureId)),pending=pendingData(valid,info);
 return <article data-f2-ticket aria-label={'Ticket '+list.code} className="f2-light bg-white p-2 font-mono text-[11px] leading-tight text-black">
  <p className="text-center text-sm font-bold">AVELIZA · TICKET DE DESPACHO</p><p data-f2-internal-notice className="border border-black text-center text-[10px] font-bold uppercase">{INTERNAL_NOTICE}</p><p className="text-sm font-bold">{list.code}</p>
  <p>Jornada {day} · emitido {hour(list.closedAt)}</p><p>Cliente: {list.customer}</p>
  <p>Camión: {listOf(valid.map(c=>info(c).plate??c.trailer))} · Chofer: {listOf(valid.map(c=>info(c).driver))}</p>
  {by(c=>'Cat. precio '+(info(c).category??'—')+' · '+product(c)+(c.originLabel?' · '+c.originLabel:'')).map(([name,items])=><section key={name} className="mt-1 border-t border-black"><p className="font-bold">{name}</p><table className="w-full text-right"><thead><tr>{orderOf&&<th className="text-left">Pedido</th>}<th className="text-left">Ave</th><th>Envase</th><th>Cant.</th><th>P.Salida</th><th>Tara</th><th>Neto</th><th>Control</th></tr></thead><tbody>{items.map(c=><tr key={c.id}>{orderOf&&<td className="text-left">{orderOf(c)??'—'}</td>}<td className="text-left">{c.bird??'—'}</td><td>{c.crate}</td><td>{c.crates}</td><td>{c.gross.toFixed(2)}</td><td>{(c.tarePerCrate*c.crates).toFixed(2)}</td><td>{c.net.toFixed(2)}</td><td>____</td></tr>)}</tbody></table></section>)}
  <p className="mt-1 border-t border-black">Llegada: {blank} · Pesaje: {times.length?hour(times[0])+' a '+hour(times[times.length-1]):blank} · Salida: {blank}</p>
  <p>Balanza de control: {listOf(valid.map(c=>c.scaleId))}</p><p>Mortalidad: {blank}</p>
  <section className="mt-1 border-t border-black"><p className="font-bold">Resumen por ave</p>{by(product).map(([name,items])=><p key={name}>{name}: {sum(items,c=>c.crates)} envases · unidades {units(items)} · neto {sum(items,c=>c.net).toFixed(2)} kg</p>)}</section>
  <section className="mt-1 border-t border-black"><p className="font-bold">Resumen por tipo de jaba</p>{by(c=>c.crate).map(([name,items])=><p key={name}>{name}: {sum(items,c=>c.crates)} · tara {sum(items,c=>c.tarePerCrate*c.crates).toFixed(2)} kg</p>)}</section>
  <p className="mt-1 border-t border-black font-bold">Total: {totals(valid)} · aves {sum(valid,c=>c.units??0)||'sin registrar'}</p>
  {own.length>valid.length&&<p>Pesadas anuladas o repesadas: {own.filter(c=>annulled.has(c.id)).map(c=>c.gross.toFixed(2)+' kg').join(', ')}</p>}
  {back.map(r=><p key={r.id}>Devolución: {r.crates} jabas · neto {r.net.toFixed(2)} kg · {r.reason}</p>)}
  {pending.length>0&&<p data-f2-pending className="mt-1 border-t border-black">Datos pendientes de registrar: {pending.join(', ')}.</p>}
  <p className="mt-6 border-t border-black text-center">Firma</p>
 </article>;
}
const button='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950';
function totals(items:readonly EvaluationCapture[]){
 const sum=(f:(c:EvaluationCapture)=>number)=>items.reduce((n,c)=>n+f(c),0);
 return sum(c=>c.crates)+' jabas · bruto '+sum(c=>c.gross).toFixed(2)+' · tara '+sum(c=>c.tarePerCrate*c.crates).toFixed(2)+' · neto '+sum(c=>c.net).toFixed(2)+' kg';
}
export function DispatchLists({day,captures,annulled,lists,onClose,returns=[],detail,orderOf}:{orderOf?:(c:EvaluationCapture)=>string|null;detail?:(c:EvaluationCapture)=>TicketDetail;returns?:readonly ReturnRecord[];day:string;captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;lists:readonly DispatchList[];onClose:(next:DispatchList)=>void}){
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
  {lists.map(list=>{const items=captures.filter(c=>list.captureIds.includes(c.id));return <article key={list.code} className="mt-2 rounded border border-zinc-400 bg-zinc-50 p-2"><b>{list.code} · {list.customer} · cerrada {list.closedAt}</b><ul>{items.map(line)}</ul><p>{totals(items.filter(c=>!annulled.has(c.id)))}</p><button type="button" className={button} onClick={()=>setPrinting(printing===list.code?'':list.code)}>{printing===list.code?'Ocultar ticket':'Ver ticket '+list.code}</button>{printing===list.code&&<><TicketSheet day={day} list={list} captures={captures} annulled={annulled} returns={returns} detail={detail} orderOf={orderOf}/>{createPortal(<div data-f2-print={list.code}><TicketSheet day={day} list={list} captures={captures} annulled={annulled} returns={returns} detail={detail} orderOf={orderOf}/></div>,document.body)}<button type="button" className={button} onClick={()=>printDocument(list.code)}>Imprimir ticket</button></>}</article>;})}
  <p className="text-xs">Listas de evaluación: no acreditan despacho ni modifican el pedido.</p>
  {notice&&<p role="status">{notice}</p>}
 </details>;
}
