import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';

export type SalesLine={id:string;product_name:string|null;unit:string|null;quantity:number|null;presale_quantity:number|null;supplier_name:string|null;bird_type:string|null};
export type SalesOrder={id:string;display_label:string|null;customer_name:string|null;sales_status:string|null;lines:SalesLine[]};
type Page={baseline_ready:boolean;orders:SalesOrder[];total:number;last_header_sync_at:string|null;last_detail_sync_at:string|null};
const obj=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const text=(v:unknown):v is string|null=>v===null||typeof v==='string';
const number=(v:unknown):v is number|null=>v===null||typeof v==='number'&&Number.isFinite(v);
export function parseSalesPage(v:unknown):Page|null{
 if(!obj(v)||typeof v.baseline_ready!=='boolean'||!Number.isSafeInteger(v.total)||Number(v.total)<0||!text(v.last_header_sync_at)||!text(v.last_detail_sync_at)||!Array.isArray(v.orders)||v.orders.length>20)return null;
 if(!v.orders.every(o=>obj(o)&&typeof o.id==='string'&&text(o.display_label)&&text(o.customer_name)&&text(o.sales_status)&&Array.isArray(o.lines)&&o.lines.every((l:unknown)=>obj(l)&&typeof l.id==='string'&&text(l.product_name)&&text(l.unit)&&text(l.supplier_name)&&text(l.bird_type)&&number(l.quantity)&&number(l.presale_quantity))))return null;
 if(new Set(v.orders.map(o=>o.id)).size!==v.orders.length||v.orders.some(o=>new Set(o.lines.map((l:SalesLine)=>l.id)).size!==o.lines.length))return null;
 if(!v.baseline_ready && (v.orders.length!==0 || v.total!==0))return null;
 return v as Page;
}
export function useSalesRead(actor:string,enabled:boolean,onSessionChange:()=>void){
 const [offset,setOffset]=useState(0),[page,setPage]=useState<Page|null>(null),[state,setState]=useState<'loading'|'ready'|'denied'|'error'>('loading'),[epoch,setEpoch]=useState(0);
 useEffect(()=>{if(!enabled)return;const {data:{subscription}}=supabase.auth.onAuthStateChange(event=>{if(event==='INITIAL_SESSION')return;setPage(null);if(event!=='TOKEN_REFRESHED')onSessionChange();setEpoch(x=>x+1);});return()=>subscription.unsubscribe();},[enabled,onSessionChange]);
 useEffect(()=>{if(!enabled)return;let active=true;setPage(null);setState('loading');void (async()=>{
  try{const before=await supabase.auth.getSession(),s=before.data.session;
   if(before.error||!s||s.user.id!==actor||s.user.is_anonymous===true||s.user.role!=='authenticated'){if(active){onSessionChange();setState('denied');}return;}
   const {data,error}=await supabase.rpc('p07_sales_orders_read' as never,{p_search:null,p_limit:20,p_offset:offset} as never);
   const after=await supabase.auth.getSession();if(!active)return;
   if(after.error||after.data.session?.access_token!==s.access_token||after.data.session.user.id!==actor){onSessionChange();setState('denied');return;}
   if(error){onSessionChange();setState(error.code==='42501'?'denied':'error');return;}
   const parsed=parseSalesPage(data);if(!parsed||!parsed.baseline_ready){onSessionChange();}if(!parsed){setState('error');return;}setPage(parsed);setState('ready');
  }catch{if(active){onSessionChange();setState('error');}}
 })();return()=>{active=false;};},[actor,enabled,offset,epoch,onSessionChange]);
 return {offset,setOffset,page,state,reload:()=>setEpoch(n=>n+1)};
}
type Source=ReturnType<typeof useSalesRead>;
export function SalesRead({source,selected,onSelect,canPlan}:{source:Source;selected:SalesOrder|null;onSelect:(order:SalesOrder)=>void;canPlan:boolean}){
 const {page,state,offset,setOffset,reload}=source;
 return <section className="space-y-3"><header className="rounded-xl border border-zinc-300 bg-white p-3"><h2 className="font-bold">Pedidos de venta · solo lectura</h2><p className="text-sm">Réplica autorizada de SharePoint. Las cantidades del pedido no son stock físico.</p></header>{state==='loading'&&<p role="status">Consultando pedidos…</p>}{state==='denied'&&<div><p role="alert">Su sesión no tiene acceso a esta consulta. Solicite la habilitación individual a Data.</p><button type="button" className="rounded border px-3 py-1" onClick={reload}>Reintentar consulta</button></div>}{state==='error'&&<div><p role="alert">No fue posible consultar la réplica. Revise la conexión o contacte a soporte.</p><button type="button" className="rounded border px-3 py-1" onClick={reload}>Reintentar consulta</button></div>}{page&&!page.baseline_ready&&<div><p role="status">La réplica aún no tiene una carga inicial completa. No se puede determinar si existen pedidos.</p><button type="button" className="rounded border px-3 py-1" onClick={reload}>Actualizar pedidos</button></div>}{page&&page.baseline_ready&&<><p className="text-sm">Última sincronización de cabeceras: {page.last_header_sync_at ?? 'no disponible'} · detalle: {page.last_detail_sync_at ?? 'no disponible'}. Confirme la vigencia con Data.</p>{page.orders.length===0?<p>No hay pedidos en esta página.</p>:<div className="grid gap-3 lg:grid-cols-2"><section aria-label="Pedidos de venta" className="rounded-xl border border-zinc-300 p-3"><h3 className="font-bold">Pedidos</h3>{page.orders.map(o=><button type="button" key={o.id} aria-pressed={selected?.id===o.id} className="mt-2 block w-full rounded border border-cyan-700 p-2 text-left" onClick={()=>onSelect(o)}><b>{o.display_label ?? 'Referencia no disponible'}</b> · {o.customer_name ?? 'Cliente no disponible'} · {o.sales_status ?? 'Estado no disponible'}</button>)}</section><section aria-label="Detalle de pedido" className="rounded-xl border border-zinc-300 p-3"><h3 className="font-bold">Detalle de pedido</h3>{selected?<><p>{selected.display_label ?? 'Referencia no disponible'} · {selected.customer_name ?? 'Cliente no disponible'}</p>{selected.lines.length?selected.lines.map(l=><article key={l.id} className="mt-2 rounded border border-zinc-300 p-2 text-sm"><b>{l.product_name ?? 'Producto no disponible'}</b><p>Proveedor: {l.supplier_name ?? 'no disponible'} · Tipo: {l.bird_type ?? 'no disponible'}</p><p>Confirmado: {l.quantity ?? 'no disponible'} {l.unit ?? '(unidad no disponible)'} · Preventa: {l.presale_quantity ?? 'no disponible'}</p></article>):<p>Sin líneas disponibles.</p>}{canPlan&&<p className="mt-2 text-sm">Abra Asignación de jabas para preparar una evaluación en sesión.</p>}</>:<p>Seleccione un pedido para ver sus líneas.</p>}</section></div>}<div className="flex gap-2"><button className="rounded border px-3 py-1 disabled:opacity-50" disabled={offset===0} onClick={()=>setOffset(x=>Math.max(0,x-20))}>Anterior</button><button className="rounded border px-3 py-1 disabled:opacity-50" disabled={offset+20>=page.total||offset>=5000} onClick={()=>setOffset(x=>x+20)}>Siguiente</button></div></>}</section>;
}
