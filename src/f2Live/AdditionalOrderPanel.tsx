import {useState} from 'react';
import type {ScaleReading} from '../features/warehouseT2/types';
import {warehouseT2QaCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import {birds,crateButtons} from './WeighingBoard';
import {draftWeighing,summarize,type AdditionalCustomer,type AdditionalOrderPort,type AdditionalTruck,type DraftWeighing} from './additionalOrder';

type Props={key?:string;day:string;customers:readonly AdditionalCustomer[];trucks:readonly AdditionalTruck[];products:readonly string[];readings:readonly ScaleReading[];
 port?:AdditionalOrderPort;onClose:()=>void};
const field='block min-h-11 w-full rounded border border-zinc-400 bg-white px-2 text-sm';
const action='min-h-11 rounded border border-zinc-500 bg-white px-3 text-sm font-bold text-zinc-950 disabled:opacity-40';
const cell='border border-zinc-300 px-1';
const kg=(n:number)=>n.toFixed(2);
export function AdditionalOrderPanel(p:Props){
 const [customer,setCustomer]=useState(''),[truck,setTruck]=useState(''),[product,setProduct]=useState(''),[bird,setBird]=useState(''),[crate,setCrate]=useState('');
 const [crates,setCrates]=useState(''),[scale,setScale]=useState(''),[rows,setRows]=useState<DraftWeighing[]>([]),[next,setNext]=useState(1);
 const [notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[discard,setDiscard]=useState(false),[done,setDone]=useState(false);
 const chosen=p.customers.find(c=>c.key===customer),open=p.trucks.find(t=>t.id===truck),started=rows.length>0;
 const closedMeanwhile=started&&!open;
 const summary=summarize(rows);
 function add(){
  if(!chosen){setNotice('Seleccione el cliente.');return;}
  if(!open){setNotice('Seleccione un camión confirmado y abierto.');return;}
  const result=draftWeighing({row:next,product,bird,crate,crates:/^\d+$/.test(crates)?Number(crates):0,tarePerCrate:warehouseT2QaCrateTypes.find(c=>c.code===crate)?.tareKg,
   reading:p.readings.find(r=>r.scaleId===scale),at:new Date().toISOString()});
  if(typeof result==='string'){setNotice(result);return;}
  setRows(all=>[...all,result]);setNext(n=>n+1);setCrates('');setScale('');setNotice('Pesada agregada al borrador. No está guardada.');
 }
 async function register(){
  if(!p.port||!chosen||!open||!rows.length||busy)return;
  setBusy(true);
  try{const reply=await p.port.register({day:p.day,truck:open.id,customer:chosen,weighings:rows});setNotice(reply.message);if(reply.ok)setDone(true);}
  catch{setNotice('No se pudo confirmar el registro. Verifique antes de repetirlo.');}
  finally{setBusy(false);}
 }
 return <section data-f2-additional-order aria-label="Pedido adicional" className="space-y-2 rounded border-2 border-violet-700 bg-violet-50 p-2 text-sm text-zinc-950">
  <header className="flex flex-wrap items-center gap-2"><b className="rounded bg-violet-700 px-2 py-1 text-white">PEDIDO ADICIONAL</b><span className="mr-auto">Sin referencia comercial · {p.day}</span>
   {discard?<><span>Se perderán {rows.length} pesada(s).</span><button type="button" className={action} onClick={p.onClose}>Descartar borrador</button><button type="button" className={action} onClick={()=>setDiscard(false)}>Seguir</button></>
    :<button type="button" className={action} onClick={()=>started&&!done?setDiscard(true):p.onClose()}>Cerrar</button>}</header>
  {!p.port&&<p role="status" className="rounded border border-amber-500 bg-amber-50 p-2 font-semibold">Borrador en pantalla: todavía no se guarda, no reserva existencias y no emite ticket. Se pierde al salir de Pesadas.</p>}
  <div className="grid gap-2 md:grid-cols-2">
   <label>Cliente<select aria-label="Cliente del pedido adicional" className={field} value={customer} disabled={started} onChange={e=>setCustomer(e.target.value)}><option value="">Seleccione cliente</option>{p.customers.map(c=><option key={c.key} value={c.key}>{c.name}</option>)}</select>
    <span className="text-xs">Clientes de los pedidos leídos en esta jornada.</span></label>
   <label>Camión confirmado y abierto<select aria-label="Camión del pedido adicional" className={field} value={open?truck:''} disabled={started&&!closedMeanwhile} onChange={e=>setTruck(e.target.value)}><option value="">Seleccione camión</option>{p.trucks.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select>
    {!p.trucks.length&&<span className="text-xs">No hay camiones confirmados y abiertos.</span>}</label>
  </div>
  {closedMeanwhile&&<p role="alert" className="font-semibold text-red-800">El camión elegido ya no está abierto. Seleccione otro o descarte el borrador.</p>}
  <div className="grid gap-2 md:grid-cols-4">
   <label>Producto<select aria-label="Producto del pedido adicional" className={field} value={product} onChange={e=>setProduct(e.target.value)}><option value="">Seleccione producto</option>{p.products.map(x=><option key={x}>{x}</option>)}</select></label>
   <label>Ave y densidad<select aria-label="Ave y densidad del pedido adicional" className={field} value={bird} onChange={e=>setBird(e.target.value)}><option value="">Sin indicar</option>{birds.map(x=><option key={x}>{x}</option>)}</select></label>
   <label>Envase<select aria-label="Envase del pedido adicional" className={field} value={crate} onChange={e=>setCrate(e.target.value)}><option value="">Seleccione envase</option>{crateButtons.filter(c=>warehouseT2QaCrateTypes.some(x=>x.code===c)).map(x=><option key={x}>{x}</option>)}</select></label>
   <label>Jabas<input aria-label="Jabas de la pesada adicional" inputMode="numeric" className={field} value={crates} onChange={e=>setCrates(e.target.value)}/></label>
  </div>
  <div className="flex flex-wrap items-center gap-2">
   {p.readings.map(r=><button key={r.scaleId} type="button" aria-pressed={scale===r.scaleId} disabled={!r.online||!r.stable} className={action+(scale===r.scaleId?' bg-sky-200':'')} onClick={()=>setScale(r.scaleId)}>{r.scaleId} · {r.weightKg.toFixed(1)} kg{r.source==='simulator'?' simulados':''}</button>)}
   {!p.readings.length&&<span>No hay lecturas de balanza activas.</span>}
   <button type="button" className={action+' ml-auto'} disabled={closedMeanwhile||done} onClick={add}>Agregar pesada</button>
  </div>
  {notice&&<p role="status" className="font-semibold">{notice}</p>}
  {started&&<>
   <table aria-label="Pesadas del pedido adicional" className="w-full border-collapse bg-white text-center"><thead className="bg-zinc-100"><tr>{['Producto','Ave','Envase','Jabas','Bruto kg','Neto kg','Balanza',''].map((h,i)=><th key={i} className={cell}>{h}</th>)}</tr></thead>
    <tbody>{rows.map(w=><tr key={w.row}><td className={cell}>{w.product}</td><td className={cell}>{w.bird||'—'}</td><td className={cell}>{w.crate}</td><td className={cell}>{w.crates}</td><td className={cell}>{kg(w.gross)}</td><td className={cell}>{kg(w.net)}</td><td className={cell}>{w.scaleId}</td>
     <td className={cell}><button type="button" aria-label={'Quitar pesada adicional '+w.row} className="min-h-9 px-2 font-bold text-red-700" disabled={done||busy} onClick={()=>setRows(all=>all.filter(x=>x.row!==w.row))}>Quitar</button></td></tr>)}</tbody></table>
   <table aria-label="Cantidades pesadas del pedido adicional" className="w-full border-collapse bg-white text-center"><caption className="text-left font-bold">Cantidades efectivamente pesadas</caption><thead className="bg-zinc-100"><tr>{['Producto','Ave','Pesadas','Jabas','Aves','Bruto kg','Neto kg'].map(h=><th key={h} className={cell}>{h}</th>)}</tr></thead>
    <tbody>{summary.map(s=><tr key={s.product+s.bird}><td className={cell}>{s.product}</td><td className={cell}>{s.bird||'—'}</td><td className={cell}>{s.weighings}</td><td className={cell}>{s.crates}</td><td className={cell}>{s.units??'—'}</td><td className={cell}>{kg(s.gross)}</td><td className={cell}>{kg(s.net)}</td></tr>)}</tbody></table></>}
  <div className="flex flex-wrap items-center gap-2"><button type="button" className="min-h-12 rounded bg-violet-700 px-4 font-bold text-white disabled:opacity-40" disabled={!p.port||!chosen||!open||!rows.length||busy||done} onClick={()=>void register()}>Registrar pedido adicional</button>
   {!p.port&&<span className="text-xs">Pendiente: el registro, su disponibilidad y su ticket se conectan con el contrato de pedidos adicionales.</span>}</div>
 </section>;
}
