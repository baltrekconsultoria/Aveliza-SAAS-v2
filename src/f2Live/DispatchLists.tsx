import {useState} from 'react';
import {createPortal} from 'react-dom';
import './dispatchWorkspace.css';
import type {EvaluationCapture} from '../features/warehouseT2/WarehouseT2ConnectedSimulation';
import type {ReturnRecord} from './operationRecords';
import {DISPATCH_MODULE,INTERNAL_NOTICE,categoryCode,pendingData,printDocument,provisionalCorrelative,unitsSummary,type DocCapture,type VehicleInfo} from './dispatchDocs';
import type {TicketIdentifier} from './t2Identity';
import {groupCaptures,listCode,parseListGroup,type ListGroup,type OpenGroup} from './listGrouping';

/** A list is the departure ticket of one customer. Closed lists are never split; a customer may have several. */
export type DispatchList={code:string;customer:string;captureIds:string[];closedAt:string;group?:ListGroup};
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=200;
export function parseDispatchLists(raw:unknown,captureIds:ReadonlySet<string>):DispatchList[]|null{
 if(raw===undefined)return [];
 if(!Array.isArray(raw)||raw.length>500)return null;
 const out:DispatchList[]=[],used=new Set<string>();
 for(const item of raw){
  const x=item as Partial<DispatchList>|null;
  if(!x||!text(x.code)||!text(x.customer)||!text(x.closedAt)||!Array.isArray(x.captureIds)||!x.captureIds.length||out.some(o=>o.code===x.code)||x.captureIds.some(id=>typeof id!=='string'||!captureIds.has(id)||used.has(id)))return null;
  if(x.group!==undefined&&!parseListGroup(x.group))return null;
  x.captureIds.forEach(id=>used.add(id));
  out.push({code:x.code,customer:x.customer,captureIds:x.captureIds,closedAt:x.closedAt,...(x.group!==undefined?{group:x.group}:{})});
 }
 return out;
}
/** Solo la categoría de precio del origen (código original). La placa y el chofer vienen de los maestros T2, no de la ruta T1. */
export type TicketDetail={category?:number|null};
type Weighed=DocCapture;
const hour=(iso:string)=>{const d=new Date(iso);return Number.isNaN(d.getTime())?'—':d.toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit',hour12:false});};
const blank='__________';
/**
 * Printable ticket of one closed list, adapted to the format in use (76 mm, bordered tables, blocks with their envase count).
 * Nothing is invented: no operator, no document type, no operation code, no VIVO homologation and no product equivalences until confirmed.
 * Identifier = sede · módulo · correlativo: se muestra el que entrega el servidor (`identifier`); sin él, correlativo provisional y sede pendiente.
 * Tare and net stay in the internal records and lists; the ticket does not print them. Data the app does not record stays blank.
 */
export function TicketSheet({day,list,captures,annulled,returns,detail,orderOf,zoneOf,vehicle,identifier}:{identifier?:TicketIdentifier|null;vehicle?:(trailer:string)=>VehicleInfo;day:string;list:DispatchList;captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;returns:readonly ReturnRecord[];detail?:(c:EvaluationCapture)=>TicketDetail;orderOf?:(c:EvaluationCapture)=>string|null;zoneOf?:(c:EvaluationCapture)=>string|null}){
 const own=captures.filter(c=>list.captureIds.includes(c.id)) as Weighed[],valid=own.filter(c=>!annulled.has(c.id));
 const info=(c:EvaluationCapture)=>detail?.(c)??{};
 const product=(c:EvaluationCapture)=>c.assignmentLabel.split(' · ').slice(1).join(' · ')||c.assignmentLabel;
 const by=(key:(c:Weighed)=>string)=>{const out=new Map<string,Weighed[]>();valid.forEach(c=>out.set(key(c),[...(out.get(key(c))??[]),c]));return [...out];};
 const sum=(items:readonly Weighed[],f:(c:Weighed)=>number)=>items.reduce((n,c)=>n+f(c),0);
 const listOf=(values:(string|null|undefined)[])=>[...new Set(values.filter(Boolean))].join(', ')||blank;
 const times=valid.map(c=>c.capturedAt).sort();
 const back=returns.filter(r=>list.captureIds.includes(r.captureId)),trucks=[...new Set(valid.map(c=>c.trailer))],vehicles=trucks.map(t=>vehicle?.(t)??{}),pending=pendingData(valid,info,{plate:vehicles.every(v=>v.plate)&&vehicles.length?vehicles[0].plate:null,driver:vehicles.every(v=>v.driver)&&vehicles.length?vehicles[0].driver:null});
 const issued=new Date(list.closedAt),stamp=Number.isNaN(issued.getTime())?null:issued;
 const orders=[...new Set(valid.map(c=>orderOf?.(c)).filter(Boolean))].join(', ');
 const zone=listOf(valid.map(c=>zoneOf?.(c)));
 const plate=listOf(vehicles.map(v=>v.plate)),driver=listOf(vehicles.map(v=>v.driver));
 return <article data-f2-ticket aria-label={'Ticket '+list.code} className="f2-ticket f2-light bg-white p-2 text-[11px] leading-tight text-black">
  <p className="f2-ticket-title">AVELIZA</p><p data-f2-internal-notice className="f2-ticket-notice">{INTERNAL_NOTICE}</p>
  <p data-f2-plate className="f2-ticket-plate">{plate===blank?'Placa pendiente':plate}</p><p className="f2-ticket-customer">{list.customer}</p>{zone!==blank&&<p className="f2-ticket-zone">{zone}</p>}
  <table className="f2-ticket-table"><tbody>
   <tr><th>FECHA</th><td>{stamp?stamp.toLocaleDateString('es-PE',{day:'2-digit',month:'2-digit',year:'numeric'}):'—'}</td><td>{stamp?stamp.toLocaleTimeString('es-PE',{hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false}):'—'}</td></tr>
   <tr data-f2-ticket-id={identifier?'servidor':'provisional'}><th>{identifier?identifier.site:'SEDE PEND.'}</th><td data-f2-module>{identifier?identifier.module:DISPATCH_MODULE}</td><td data-f2-correlative>{identifier?identifier.correlative:provisionalCorrelative(list.code)}</td></tr>
   <tr><th>JORNADA</th><td colSpan={2}>{day}{orders&&' · Pedido '+orders}</td></tr>
  </tbody></table>
  <p className="f2-ticket-vehicle">Camión: {trucks.join(', ')||blank} · Chofer: {driver}</p><p className="f2-ticket-note">{identifier?list.code+' · identificador del servidor'+(identifier.full?': '+identifier.full:''):list.code+' · correlativo y sede provisionales (sin identificador definitivo)'}</p>
  {by(c=>categoryCode(info(c).category).label+(c.originLabel?' · Ref. origen: '+c.originLabel:'')).map(([name,items])=><section key={name} data-f2-price-block={categoryCode(info(items[0]).category).known?'code':'pending'} className="f2-ticket-block">
   <table className="f2-ticket-table"><thead><tr><th colSpan={2} className="f2-ticket-block-name">{name}<small className="f2-ticket-products">{[...new Set(items.map(product))].join(' / ')}</small></th><th colSpan={3} className="f2-ticket-block-envases">ENVASES <b>{sum(items,c=>c.crates)}</b></th></tr><tr><th>Ave</th><th>Tipo</th><th>Cant.</th><th>P. Salida</th><th>Cont. Peso</th></tr></thead>
   <tbody>{items.map(c=><tr key={c.id}><td>{c.bird??'—'}</td><td>{c.crate||'—'}</td><td>{c.crates}</td><td>{c.gross.toFixed(1)}</td><td></td></tr>)}</tbody></table>
  </section>)}
  <table className="f2-ticket-table f2-ticket-times"><tbody>
   <tr><th>HORA DE LLEGADA</th><td></td></tr>
   <tr><th>HORA DE PESADO</th><td>{times.length?hour(times[0])+' a '+hour(times[times.length-1]):''}</td></tr>
   <tr><th>HORA DE SALIDA</th><td></td></tr>
   <tr><th>CONTROL DE BALANZA</th><td>{listOf(valid.map(c=>c.scaleId))===blank?'':listOf(valid.map(c=>c.scaleId))}</td></tr>
   <tr><th>MORTALIDAD REVISADO</th><td></td></tr>
  </tbody></table>
  <p className="f2-ticket-sign">FIRMA</p>
  <div className="f2-ticket-summary">
   <table className="f2-ticket-table"><thead><tr><th colSpan={3} className="f2-ticket-summary-title">Resumen Envases · Total {sum(valid,c=>c.crates)}</th></tr><tr><th>AVE</th><th>CANT. E.</th><th>UND</th></tr></thead><tbody>{by(c=>c.bird??product(c)).map(([name,items])=><tr key={name}><td>{name}</td><td>{sum(items,c=>c.crates)}</td><td>{unitsSummary(items)}</td></tr>)}</tbody></table>
   <table className="f2-ticket-table"><thead><tr><th>TIPO J.</th><th>CANT.</th></tr></thead><tbody>{by(c=>c.crate||'—').map(([name,items])=><tr key={name}><td>{name}</td><td>{sum(items,c=>c.crates)}</td></tr>)}</tbody></table>
  </div>
  <p data-f2-provenance className="f2-ticket-note">Categoría: código original, sin homologar a VIVO. Ref. origen: referencia de evaluación, no lote acreditado. Aves: «calc.» calculadas, «sin proc.» procedencia desconocida, «?» sin dato.</p>
  {identifier?.full&&<p data-f2-correlative-note className="f2-ticket-note">Correlativo a seis dígitos: presentación propuesta. El identificador oficial es {identifier.full}.</p>}
  {own.length>valid.length&&<p className="f2-ticket-note">Pesadas anuladas o repesadas: {own.filter(c=>annulled.has(c.id)).map(c=>c.gross.toFixed(2)+' kg').join(', ')}</p>}
  {back.map(r=><p key={r.id} className="f2-ticket-note">Devolución: {r.crates} jabas · neto {r.net.toFixed(2)} kg · {r.reason}</p>)}
  {pending.length>0&&<p data-f2-pending className="f2-ticket-note">Datos pendientes de registrar: {pending.join(', ')}.</p>}
 </article>;
}
const button='min-h-9 rounded border border-cyan-800 bg-white px-2 text-sm font-semibold text-cyan-950';
function totals(items:readonly EvaluationCapture[]){
 const sum=(f:(c:EvaluationCapture)=>number)=>items.reduce((n,c)=>n+f(c),0);
 return sum(c=>c.crates)+' jabas · bruto '+sum(c=>c.gross).toFixed(2)+' · tara '+sum(c=>c.tarePerCrate*c.crates).toFixed(2)+' · neto '+sum(c=>c.net).toFixed(2)+' kg';
}
export function DispatchLists({day,captures,annulled,lists,onClose,returns=[],detail,orderOf,zoneOf,vehicle,identifierOf,server}:{server?:{busy:boolean;modules:readonly string[];modulesStatus?:string;onRefreshModules?:()=>void;blocked?:(listCode:string)=>string|null;onEmit:(listCode:string,moduleCode:string)=>void};identifierOf?:(list:DispatchList)=>TicketIdentifier|null;vehicle?:(trailer:string)=>VehicleInfo;zoneOf?:(c:EvaluationCapture)=>string|null;orderOf?:(c:EvaluationCapture)=>string|null;detail?:(c:EvaluationCapture)=>TicketDetail;returns?:readonly ReturnRecord[];day:string;captures:readonly EvaluationCapture[];annulled:ReadonlySet<string>;lists:readonly DispatchList[];onClose:(next:DispatchList)=>void}){
 const [notice,setNotice]=useState(''),[moduleCode,setModuleCode]=useState(''),[printing,setPrinting]=useState(''),[left,setLeft]=useState<ReadonlySet<string>>(new Set());
 if(!captures.length)return null;
 const listed=new Set(lists.flatMap(l=>l.captureIds)),open=groupCaptures(day,captures.filter(c=>!listed.has(c.id)&&!annulled.has(c.id)));
 /** El cliente basta como nombre salvo que tenga más de un grupo abierto (otro camión, pedido, producto u origen). */
 const title=(g:OpenGroup)=>open.filter(o=>o.customer===g.customer).length<2?g.customer:[g.customer,g.group.trailer,g.label.split(' · ')[1],g.originLabel||'sin origen'].filter(Boolean).join(' · ');
 /** Cada pesada va en un solo ticket: solo se ofrecen las que no están en ninguna lista y se revalida al emitir. */
 const toggle=(id:string)=>setLeft(cur=>{const next=new Set(cur);if(next.has(id))next.delete(id);else next.add(id);return next;});
 function close(g:OpenGroup){
  const all=g.items,items=all.filter(c=>!left.has(c.id)&&!listed.has(c.id)&&!annulled.has(c.id));
  if(!items.length){setNotice('Seleccione al menos una pesada para emitir el ticket.');return;}
  const code=listCode(day,lists.length+1);
  onClose({code,customer:g.customer,captureIds:items.map(c=>c.id),closedAt:new Date().toISOString(),group:g.group});setLeft(cur=>{const next=new Set(cur);all.forEach(c=>next.delete(c.id));return next;});setNotice('Lista '+code+' cerrada con '+items.length+' pesada(s)'+(items.length<all.length?'; el cliente conserva '+(all.length-items.length)+' pesada(s) abiertas para otro ticket':'')+'. Guarde la evaluación para conservarla.');
 }
 const line=(c:EvaluationCapture)=><li key={c.id} className={annulled.has(c.id)?'line-through':''}>{c.assignmentLabel} · {c.crates} jabas · bruto {c.gross.toFixed(2)} · neto {c.net.toFixed(2)} kg{annulled.has(c.id)&&' (anulada)'}</li>;
 return <details aria-label="Listas de despacho" className="rounded border border-zinc-300 bg-white p-2 text-sm text-zinc-950">
  <summary className="cursor-pointer font-semibold">Listas por cliente · {open.length} abierta(s) · {lists.length} cerrada(s)</summary>
  {open.map(g=>{const items=g.items,customer=title(g),chosen=items.filter(c=>!left.has(c.id));return <article key={g.key} data-f2-open-list={customer} className="mt-2 rounded border border-cyan-700 p-2"><b>{customer} · abierta</b>
    <ul>{items.map(c=><li key={c.id}><label className="flex items-center gap-2"><input type="checkbox" aria-label={'Incluir en el ticket: '+c.assignmentLabel+' '+c.crates+' jabas'} checked={!left.has(c.id)} onChange={()=>toggle(c.id)}/><span>{c.assignmentLabel} · {c.crates} jabas · bruto {c.gross.toFixed(2)} · neto {c.net.toFixed(2)} kg</span></label></li>)}</ul>
    <p>{chosen.length===items.length?totals(items):'Seleccionadas '+chosen.length+' de '+items.length+': '+totals(chosen)}</p>
    <button type="button" className={button} disabled={!chosen.length} onClick={()=>close(g)}>{chosen.length===items.length?'Cerrar lista de '+customer:'Emitir ticket de '+customer+' con '+chosen.length+' pesada(s)'}</button></article>;})}
  {lists.map(list=>{const items=captures.filter(c=>list.captureIds.includes(c.id));return <article key={list.code} className="mt-2 rounded border border-zinc-400 bg-zinc-50 p-2"><b>{list.code} · {list.customer} · cerrada {list.closedAt}</b><ul>{items.map(line)}</ul><p>{totals(items.filter(c=>!annulled.has(c.id)))}</p>{server&&(identifierOf?.(list)?<p data-f2-issued={list.code} className="font-semibold">Ticket emitido por el servidor: {identifierOf(list)!.full}</p>:<div className="flex flex-wrap items-center gap-2"><label>Módulo de despacho <select aria-label={'Módulo del ticket '+list.code} className="rounded border p-1" value={server.modules.includes(moduleCode)?moduleCode:''} onChange={e=>setModuleCode(e.target.value)}><option value="">{server.modules.length?'Seleccione':'Sin módulos autorizados'}</option>{server.modules.map(m=><option key={m} value={m}>{m}</option>)}</select></label>{server.onRefreshModules&&<button type="button" className={button} aria-label={'Actualizar módulos para '+list.code} onClick={server.onRefreshModules}>Actualizar módulos</button>}{server.modulesStatus&&<span data-f2-modules-status className="text-xs font-semibold text-red-800">{server.modulesStatus}</span>}{server.blocked?.(list.code)&&<span data-f2-emit-blocked={list.code} className="text-xs font-semibold text-amber-900">{server.blocked(list.code)}</span>}<button type="button" className={button} disabled={server.busy||!server.modules.includes(moduleCode)||!!server.blocked?.(list.code)} onClick={()=>server.onEmit(list.code,moduleCode)}>Emitir ticket en el servidor de {list.code}</button></div>)}<button type="button" className={button} onClick={()=>setPrinting(printing===list.code?'':list.code)}>{printing===list.code?'Ocultar ticket':'Ver ticket '+list.code}</button>{printing===list.code&&<><TicketSheet day={day} list={list} captures={captures} annulled={annulled} returns={returns} detail={detail} orderOf={orderOf} zoneOf={zoneOf} vehicle={vehicle} identifier={identifierOf?.(list)??null}/>{createPortal(<div data-f2-print={list.code}><TicketSheet day={day} list={list} captures={captures} annulled={annulled} returns={returns} detail={detail} orderOf={orderOf} zoneOf={zoneOf} vehicle={vehicle} identifier={identifierOf?.(list)??null}/></div>,document.body)}<button type="button" className={button} onClick={()=>printDocument(list.code)}>Imprimir ticket</button></>}</article>;})}
  <p className="text-xs">Listas de evaluación: no acreditan despacho ni modifican el pedido.</p>
  {notice&&<p role="status">{notice}</p>}
 </details>;
}
