import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import type {SalesOrder} from './SalesRead';
import {isOperationalDate} from './operationalDay';
import {commercialQuantities,commercialComponentLabel} from './commercialQuantities';


type Candidate={header_id:string;display_label:string|null;customer_name:string|null;sales_status:string|null;source_modified_at:string|null};
type Candidates={source:'replica_header_candidates';complete_orders:false;header_synced_at:string|null;candidates:Candidate[]};
const obj=(x:unknown):x is Record<string,unknown>=>typeof x==='object'&&x!==null&&!Array.isArray(x);
const text=(x:unknown):x is string|null=>x===null||typeof x==='string';
const number=(x:unknown):x is number|null=>x===null||typeof x==='number'&&Number.isFinite(x);
const numericId=(x:unknown):x is string=>typeof x==='string'&&/^[1-9][0-9]{0,9}$/.test(x);
export function parseCandidates(x:unknown):Candidates|null{
 if(!obj(x)||x.source!=='replica_header_candidates'||x.complete_orders!==false||!text(x.header_synced_at)||!Array.isArray(x.candidates)||x.candidates.length>20)return null;
 if(!x.candidates.every(c=>obj(c)&&numericId(c.header_id)&&text(c.display_label)&&text(c.customer_name)&&text(c.sales_status)&&text(c.source_modified_at)))return null;
 if(new Set(x.candidates.map(c=>c.header_id)).size!==x.candidates.length)return null;
 return x as Candidates;
}
export function parseVerifiedOrder(x:unknown,headerId:string):{order:SalesOrder;consultedAt:string}|null{
 if(!obj(x)||x.source!=='sharepoint_live'||x.complete!==true||typeof x.consulted_at!=='string'||!Number.isFinite(Date.parse(x.consulted_at))||!obj(x.order))return null;
 const o=x.order;
 if(o.delivery_date!==undefined&&o.delivery_date!==null&&!isOperationalDate(o.delivery_date))return null;
 if(o.delivery_date_status!==undefined){
  if(!['available','missing','invalid','ambiguous'].includes(String(o.delivery_date_status)))return null;
  if(o.delivery_date_status==='available'?!isOperationalDate(o.delivery_date):o.delivery_date!==null)return null;
 }
 if(o.id!==headerId||!text(o.display_label)||!text(o.customer_name)||!(o.zone===undefined||text(o.zone))||!(o.customer_phone===undefined||text(o.customer_phone))||!text(o.sales_status)||!Array.isArray(o.lines)||o.lines.length>20)return null;
 if(!o.lines.every(l=>obj(l)&&typeof l.id==='string'&&l.id.length>0&&text(l.product_name)&&text(l.unit)&&text(l.supplier_name)&&text(l.bird_type)&&number(l.quantity)&&number(l.presale_quantity)))return null;
 if(new Set(o.lines.map(l=>l.id)).size!==o.lines.length)return null;
 if(x.logistics_proof!==undefined&&x.logistics_proof!=='recorded'&&x.logistics_proof!=='unavailable')return null;
 return {order:{...o,...(x.logistics_proof!==undefined?{logistics_proof:x.logistics_proof}:{})} as SalesOrder,consultedAt:x.consulted_at};
}
type Status='idle'|'loading'|'ready'|'denied'|'unverified'|'unavailable'|'timeout'|'error';
const control='min-h-10 rounded border border-cyan-800 bg-white px-3 py-1 text-sm disabled:opacity-50';
export function VerifiedSalesCandidates({actor,selected,onSelect,onInvalidate,onClearSelection,onAssign,canPlan,integrated=false}:{actor:string;selected:SalesOrder|null;onSelect:(order:SalesOrder)=>void;onInvalidate:()=>void;onClearSelection:()=>void;onAssign:()=>void;canPlan:boolean;integrated?:boolean}){
 const [query,setQuery]=useState(''),[result,setResult]=useState<Candidates|null>(null),[status,setStatus]=useState<Status>('idle');
 const generation=useRef(0);
 useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{if(event==='INITIAL_SESSION')return;generation.current++;setResult(null);setStatus('idle');});return()=>{generation.current++;subscription.unsubscribe();};},[]);
 async function run(kind:'search'|'verify',headerId?:string){
  const current=++generation.current;setStatus('loading');if(kind==='search')setResult(null);else if(!integrated)onClearSelection();
  try{
   const before=await supabase.auth.getSession(),session=before.data.session;
   if(current!==generation.current)return;
   if(before.error){setStatus('error');return;}
   if(!session||session.user.id!==actor||session.user.is_anonymous===true||session.user.role!=='authenticated'){onInvalidate();setStatus('denied');return;}
   const response=kind==='search'
    ? await supabase.rpc('p07_sales_candidates_read' as never,{p_search:query.trim()||null,p_limit:20} as never)
    : await supabase.functions.invoke('p07-verified-order-read',{body:{header_id:headerId}});
   const after=await supabase.auth.getSession();if(current!==generation.current)return;
   if(after.error){setStatus('error');return;}
   if(!after.data.session||after.data.session.user.id!==actor||after.data.session.user.role!=='authenticated'||after.data.session.user.is_anonymous===true){onInvalidate();setResult(null);setStatus('denied');return;}
   if(after.data.session.access_token!==session.access_token){setStatus('error');return;}
   if(response.error){const error=response.error as {code?:string;context?:{status?:number}};const code=error.context?.status;if(code===401||code===403||error.code==='42501'){onInvalidate();setResult(null);setStatus('denied');}else if(code===409)setStatus('unverified');else if(code===503)setStatus('unavailable');else if(code===504)setStatus('timeout');else setStatus('error');return;}
   if(kind==='search'){const parsed=parseCandidates(response.data);if(!parsed){setStatus('error');return;}setResult(parsed);setStatus('ready');}
   else {const parsed=parseVerifiedOrder(response.data,headerId??'');if(!parsed){setStatus('unverified');return;}onSelect({...parsed.order,verified_at:parsed.consultedAt});setStatus('ready');}
  }catch{if(current===generation.current)setStatus('error');}
 }
 return <section aria-label="Consulta individual verificada" className="space-y-3 rounded-xl border border-cyan-700 bg-white p-3"><h3 className="font-bold">{integrated?'Incorporar pedidos':'Consulta individual de pedido'}</h3><p className="text-sm">Las cabeceras son solo candidatos. Un pedido puede seleccionarse después de verificar sus líneas en SharePoint. Esta consulta no completa la réplica.</p><form className="flex flex-wrap items-end gap-2" onSubmit={e=>{e.preventDefault();void run('search');}}><label>Referencia o cliente<input aria-label="Buscar candidatos de pedido" value={query} maxLength={120} onChange={e=>setQuery(e.target.value)} className="block min-h-10 rounded border p-2"/></label><button className={control} disabled={status==='loading'}>Buscar candidatos</button></form>
 {status==='loading'&&<p role="status">Consultando…</p>}{status==='denied'&&<p role="alert">Su sesión no tiene acceso a esta consulta individual.</p>}{status==='unverified'&&<p role="alert">El pedido no pudo verificarse completo y no puede seleccionarse.</p>}{status==='unavailable'&&<p role="alert">La consulta de SharePoint no está disponible. Inténtelo de nuevo.</p>}{status==='timeout'&&<p role="alert">La consulta de SharePoint excedió el tiempo de espera. Inténtelo de nuevo.</p>}{status==='error'&&<p role="alert">No fue posible consultar o validar la respuesta. Inténtelo de nuevo.</p>}
 {result&&<><p className="text-sm">Cabeceras sincronizadas: {result.header_synced_at??'fecha no disponible'}. Hasta 20 candidatos; refine la búsqueda si necesita otros resultados.</p>{result.candidates.length===0?<p>No se encontraron candidatos con esta búsqueda.</p>:result.candidates.map(c=><div key={c.header_id} className="mt-2 rounded border p-2"><p><b>{c.display_label??'Referencia no disponible'}</b> · {c.customer_name??'Cliente no disponible'} · {c.sales_status??'Estado no disponible'}</p><button type="button" className={control} disabled={status==='loading'} onClick={()=>void run('verify',c.header_id)}>{integrated?'Verificar e incorporar':'Verificar pedido'}</button></div>)}</>}
 {!integrated&&selected?.verified_at&&<section className="rounded border border-emerald-700 p-3"><h4 className="font-bold">Pedido verificado en SharePoint</h4><p>{selected.display_label??'Referencia no disponible'} · {selected.customer_name??'Cliente no disponible'} · consulta: {selected.verified_at}</p>{selected.lines.length?selected.lines.map(l=><p key={l.id}>{l.product_name??'Producto no disponible'} · proveedor: {l.supplier_name??'no disponible'} · cantidad: {commercialComponentLabel(commercialQuantities(l,'sharepoint_verified').quantity,l.unit)} · macho: {commercialComponentLabel(commercialQuantities(l,'sharepoint_verified').male,l.unit)} · hembra: {commercialComponentLabel(commercialQuantities(l,'sharepoint_verified').female,l.unit)} · preventa: {l.presale_quantity??'no disponible'}</p>):<p>El pedido verificado no tiene líneas.</p>}{canPlan&&<button type="button" className={control} onClick={onAssign}>Continuar a asignación de jabas</button>}</section>}</section>;
}
