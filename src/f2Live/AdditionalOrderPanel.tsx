import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import type {ScaleReading} from '../features/warehouseT2/types';
import {warehouseT2QaCrateTypes} from '../features/warehouseT2/warehouseT2QaCrateTypes';
import {birds,crateButtons} from './WeighingBoard';
import {TouchInput} from './TouchInput';
import {parseAdditionalOrders,parseCustomers,summarize,weighingInput,type AdditionalCustomer,type AdditionalOrders,type AdditionalTruck,type SavedWeighing,type WeighingInput} from './additionalOrder';
import type {DesResult} from './desContract';

type Props={key?:string;initialTruck?:string;day:string;revision:number|null;trucks:readonly AdditionalTruck[];readings:readonly ScaleReading[];busy:boolean;result:DesResult|null;
 /** Pesadas guardadas de un pedido adicional, tal como están en la sesión del servidor. */
 weighingsOf:(orderId:string)=>SavedWeighing[];ticketOf:(captureIds:readonly string[])=>string|null;
 onWeigh:(input:WeighingInput)=>void;onClose:()=>void};
const field='block min-h-11 w-full rounded border border-zinc-400 bg-white px-2 text-sm';
const action='min-h-11 rounded border border-zinc-500 bg-white px-3 text-sm font-bold text-zinc-950 disabled:opacity-40';
const cell='border border-zinc-300 px-1';
const searchErrors:Record<string,string>={index_unverified:'La búsqueda por nombre no está disponible en el maestro. Busque por código de cliente.',forbidden:'Su usuario no tiene sede autorizada para buscar clientes en esta jornada.',unauthorized:'Sesión vencida: vuelva a ingresar.'};
export function AdditionalOrderPanel(p:Props){
 const [data,setData]=useState<AdditionalOrders|null>(null),[loadFailed,setLoadFailed]=useState(false),[loading,setLoading]=useState(true),[attempt,setAttempt]=useState(0);
 const [truck,setTruck]=useState(p.initialTruck??''),[searchBy,setSearchBy]=useState<'name'|'id'>('name'),[query,setQuery]=useState(''),[found,setFound]=useState<AdditionalCustomer[]>([]),[customer,setCustomer]=useState<AdditionalCustomer|null>(null),[searching,setSearching]=useState(false);
 const [product,setProduct]=useState(''),[bird,setBird]=useState(''),[crate,setCrate]=useState(''),[crates,setCrates]=useState(''),[scale,setScale]=useState(''),[notice,setNotice]=useState('');
 const sent=useRef(p.result?.id??0);
 useEffect(()=>{let live=true;setLoading(true);
  void Promise.resolve(supabase.rpc('f2_eval_additional_orders' as never,{p_day:p.day} as never)).then(reply=>{
   if(!live)return;const parsed=reply.error?null:parseAdditionalOrders(reply.data,p.day);setLoadFailed(!parsed);setData(parsed);setLoading(false);
  }).catch(()=>{if(live){setLoadFailed(true);setData(null);setLoading(false);}});
  return()=>{live=false;};
 },[p.day,p.revision,attempt]);
 useEffect(()=>{if(!p.result||p.result.id===sent.current)return;sent.current=p.result.id;if(p.result.state==='ok'){setCrates('');setScale('');setNotice('');}setAttempt(n=>n+1);},[p.result]);
 const open=p.trucks.find(t=>t.id===truck),orders=data?.orders??[];
 // Un pedido adicional por cliente y camión: una nueva pesada del mismo cliente continúa el que ya existe.
 const order=customer?orders.find(o=>o.trailer===truck&&o.customerId===customer.id):undefined;
 const rows=order?p.weighingsOf(order.id):[],summary=summarize(rows),ticket=order?p.ticketOf(rows.filter(r=>!r.annulled).map(r=>r.id)):null;
 const products=data?.availableProducts??[];
 async function search(){
  const value=query.trim();
  if(searchBy==='id'?!/^[1-9]\d{0,9}$/.test(value):value.length<3){setNotice(searchBy==='id'?'Ingrese el código numérico del cliente.':'Ingrese al menos tres letras del nombre.');return;}
  setSearching(true);setFound([]);setNotice('');
  try{
   const reply=await supabase.functions.invoke('f2-customer-search',{body:{day:p.day,searchBy,query:value}});
   const parsed=reply.error?null:parseCustomers(reply.data,p.day);
   if(!parsed){const code=await (reply.error as {context?:{json?:()=>Promise<{code?:unknown}>}}|null)?.context?.json?.().then(b=>String(b.code??'')).catch(()=>'')??'';setNotice(searchErrors[code]??'No se pudo consultar el maestro de clientes.'+(code?' ['+code+']':''));return;}
   setFound(parsed.customers);setNotice(!parsed.customers.length?'Sin clientes con ese criterio.':parsed.hasMore?'Hay más resultados: escriba más letras del nombre.':'');
  }catch{setNotice('No se pudo consultar el maestro de clientes.');}
  finally{setSearching(false);}
 }
 function weigh(){
  const input=weighingInput({trailer:open?.id??'',orderId:order?.id??'',customerId:customer?.id??'',product,bird,crate,crates,tarePerCrate:warehouseT2QaCrateTypes.find(c=>c.code===crate)?.tareKg,
   reading:p.readings.find(r=>r.scaleId===scale),at:new Date().toISOString()});
  if(typeof input==='string'){setNotice(input);return;}
  setNotice('');p.onWeigh(input);
 }
 const state=p.busy?'Guardando':p.result&&p.result.state!=='ok'?'Operación bloqueada':ticket?'Ticket emitido':!loading&&!products.length?'Disponibilidad pendiente':rows.length?'Guardado · pesadas acreditadas':'Sin guardar';
 return <section data-f2-additional-order aria-label="Pedido adicional de Pesadas" className="space-y-2 rounded border-2 border-violet-700 bg-violet-50 p-2 text-sm text-zinc-950">
  <header className="flex flex-wrap items-center gap-2"><b className="rounded bg-violet-700 px-2 py-1 text-white">PEDIDO ADICIONAL DE PESADAS</b><span data-f2-additional-state className="rounded border border-violet-700 bg-white px-2 py-1 font-bold">{state}</span><span className="mr-auto">Sin referencia comercial · {p.day}</span>
   <button type="button" className={action} onClick={p.onClose}>Cerrar</button></header>
  {loadFailed&&<p role="alert" className="font-semibold text-red-800">No se pudieron consultar los pedidos adicionales. <button type="button" className="underline" onClick={()=>setAttempt(n=>n+1)}>Reintentar</button></p>}
  {!loading&&data&&!products.length&&<p role="status" className="rounded border border-amber-500 bg-amber-50 p-2 font-semibold">No hay disponibilidad acreditada para pedidos adicionales en esta jornada y sede: no se pueden registrar pesadas.</p>}
  <div className="grid gap-2 md:grid-cols-2">
   <label>Camión confirmado y abierto<select aria-label="Camión del pedido adicional" className={field} value={open?truck:''} disabled={p.busy} onChange={e=>setTruck(e.target.value)}><option value="">Seleccione camión</option>{p.trucks.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}</select>
    {!p.trucks.length&&<span className="text-xs">No hay camiones confirmados y abiertos.</span>}</label>
   <label>Pedidos adicionales del camión<select aria-label="Pedido adicional existente" className={field} value={order?.id??''} disabled={p.busy||!open} onChange={e=>{const o=orders.find(x=>x.id===e.target.value);setCustomer(o?{id:o.customerId,name:o.customerName}:null);}}><option value="">{customer&&!order?'Nuevo pedido de '+customer.name:'Nuevo pedido'}</option>{orders.filter(o=>o.trailer===truck).map(o=><option key={o.id} value={o.id}>{o.customerName}</option>)}</select></label>
  </div>
  <div className="flex flex-wrap items-end gap-2">
   <label>Buscar cliente por<select aria-label="Criterio de búsqueda de cliente" className={field} value={searchBy} onChange={e=>{setSearchBy(e.target.value==='id'?'id':'name');setFound([]);}}><option value="name">Nombre</option><option value="id">Código</option></select></label>
   <label className="min-w-48 flex-1">{searchBy==='id'?'Código del cliente':'Nombre (inicio)'}<TouchInput label="Texto de búsqueda de cliente" numeric={searchBy==='id'} maxLength={80} className={field} value={query} onChange={setQuery} onEnter={()=>void search()}/></label>
   <button type="button" className={action} disabled={searching||p.busy} onClick={()=>void search()}>{searching?'Buscando…':'Buscar'}</button>
  </div>
  {!!found.length&&<ul aria-label="Clientes encontrados" className="max-h-40 overflow-auto rounded border border-zinc-300 bg-white">{found.map(c=><li key={c.id}><button type="button" className="min-h-10 w-full px-2 text-left hover:bg-violet-100" onClick={()=>{setCustomer(c);setFound([]);}}>{c.name} <span className="text-xs text-zinc-600">· {c.id}</span></button></li>)}</ul>}
  {customer&&<p data-f2-additional-customer className="font-bold">Cliente: {customer.name}</p>}
  <div className="grid gap-2 md:grid-cols-4">
   <label>Producto<select aria-label="Producto del pedido adicional" className={field} value={products.includes(product)?product:''} onChange={e=>setProduct(e.target.value)}><option value="">Seleccione producto</option>{products.map(x=><option key={x}>{x}</option>)}</select></label>
   <label>Ave y densidad<select aria-label="Ave y densidad del pedido adicional" className={field} value={bird} onChange={e=>setBird(e.target.value)}><option value="">Sin indicar</option>{birds.map(x=><option key={x}>{x}</option>)}</select></label>
   <label>Envase<select aria-label="Envase del pedido adicional" className={field} value={crate} onChange={e=>setCrate(e.target.value)}><option value="">Seleccione envase</option>{crateButtons.filter(c=>warehouseT2QaCrateTypes.some(x=>x.code===c)).map(x=><option key={x}>{x}</option>)}</select></label>
   <label>Jabas<TouchInput label="Jabas de la pesada adicional" numeric maxLength={4} className={field} value={crates} onChange={setCrates}/></label>
  </div>
  <div className="flex flex-wrap items-center gap-2">
   {p.readings.map(r=><button key={r.scaleId} type="button" aria-pressed={scale===r.scaleId} disabled={!r.online||!r.stable} className={action+(scale===r.scaleId?' bg-sky-200':'')} onClick={()=>setScale(r.scaleId)}>{r.scaleId} · {r.weightKg.toFixed(1)} kg simulados</button>)}
   {!p.readings.length&&<span>No hay lecturas de balanza activas.</span>}
   <button type="button" className="ml-auto min-h-12 rounded bg-violet-700 px-4 font-bold text-white disabled:opacity-40" disabled={p.busy||loading||!open||!products.length} onClick={weigh}>Guardar pesada</button>
  </div>
  {notice&&<p role="status" className="font-semibold">{notice}</p>}
  {p.result&&<p role={p.result.state==='ok'?'status':'alert'} className={'rounded border p-2 font-semibold '+(p.result.state==='ok'?'border-emerald-600 bg-emerald-50 text-emerald-950':'border-red-600 bg-red-50 text-red-900')}>{p.result.message}</p>}
  {!!rows.length&&<>
   <table aria-label="Pesadas guardadas del pedido adicional" className="w-full border-collapse bg-white text-center"><thead className="bg-zinc-100"><tr>{['Producto','Envase','Jabas','Bruto kg','Neto kg','Balanza','Estado'].map(h=><th key={h} className={cell}>{h}</th>)}</tr></thead>
    <tbody>{rows.map(w=><tr key={w.id} className={w.annulled?'line-through text-zinc-500':''}><td className={cell}>{w.product}</td><td className={cell}>{w.crate}</td><td className={cell}>{w.crates}</td><td className={cell}>{w.gross.toFixed(2)}</td><td className={cell}>{w.net.toFixed(2)}</td><td className={cell}>{w.scaleId}</td><td className={cell}>{w.annulled?'Anulada':'Guardada'}</td></tr>)}</tbody></table>
   <table aria-label="Cantidades pesadas del pedido adicional" className="w-full border-collapse bg-white text-center"><caption className="text-left font-bold">Cantidades efectivamente pesadas{ticket?' · ticket '+ticket:''}</caption><thead className="bg-zinc-100"><tr>{['Producto','Pesadas','Jabas','Bruto kg','Neto kg'].map(h=><th key={h} className={cell}>{h}</th>)}</tr></thead>
    <tbody>{summary.map(s=><tr key={s.product}><td className={cell}>{s.product}</td><td className={cell}>{s.weighings}</td><td className={cell}>{s.crates}</td><td className={cell}>{s.gross.toFixed(2)}</td><td className={cell}>{s.net.toFixed(2)}</td></tr>)}</tbody></table></>}
  <p className="text-xs">El ticket, el cierre de carga y la salida se hacen con las listas y el camión, como en cualquier pedido. El cobro queda fuera de este módulo.</p>
 </section>;
}
