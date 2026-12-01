import {useEffect,useState} from 'react';
import {supabase} from '../lib/supabase';

type Line={id:string;product_name:string|null;unit:string|null;quantity:number|null;presale_quantity:number|null};
type Order={id:string;display_label:string|null;customer_name:string|null;sales_status:string|null;lines:Line[]};
type Page={baseline_ready:boolean;orders:Order[];total:number;last_header_sync_at:string|null;last_detail_sync_at:string|null};
const obj=(v:unknown):v is Record<string,unknown>=>typeof v==='object'&&v!==null&&!Array.isArray(v);
const text=(v:unknown):v is string|null=>v===null||typeof v==='string';
const number=(v:unknown):v is number|null=>v===null||typeof v==='number'&&Number.isFinite(v);
function parse(v:unknown):Page|null{
 if(!obj(v)||typeof v.baseline_ready!=='boolean'||!Number.isSafeInteger(v.total)||Number(v.total)<0||!text(v.last_header_sync_at)||!text(v.last_detail_sync_at)||!Array.isArray(v.orders)||v.orders.length>20)return null;
 if(!v.orders.every(o=>obj(o)&&typeof o.id==='string'&&text(o.display_label)&&text(o.customer_name)&&text(o.sales_status)&&Array.isArray(o.lines)&&o.lines.every((l:unknown)=>obj(l)&&typeof l.id==='string'&&text(l.product_name)&&text(l.unit)&&number(l.quantity)&&number(l.presale_quantity))))return null;
 return v as Page;
}
export function SalesRead({actor}:{actor:string}){
 const [offset,setOffset]=useState(0),[page,setPage]=useState<Page|null>(null),[state,setState]=useState<'loading'|'ready'|'denied'|'error'>('loading'),[epoch,setEpoch]=useState(0);
 useEffect(()=>{const {data:{subscription}}=supabase.auth.onAuthStateChange((event)=>{if(event==='INITIAL_SESSION')return;setPage(null);setEpoch(x=>x+1);});return()=>subscription.unsubscribe();},[]);
 useEffect(()=>{let active=true;setPage(null);setState('loading');void (async()=>{
  try{
   const before=await supabase.auth.getSession();const s=before.data.session;
   if(before.error||!s||s.user.id!==actor||s.user.is_anonymous===true||s.user.role!=='authenticated'){if(active)setState('denied');return;}
   const {data,error}=await supabase.rpc('p07_sales_orders_read' as never,{p_search:null,p_limit:20,p_offset:offset} as never);
   const after=await supabase.auth.getSession();if(!active)return;
   if(after.error||after.data.session?.access_token!==s.access_token||after.data.session.user.id!==actor){setState('denied');return;}
   if(error){setState(error.code==='42501'?'denied':'error');return;}
   const parsed=parse(data);if(!parsed){setState('error');return;}setPage(parsed);setState('ready');
  }catch{if(active)setState('error');}
 })();return()=>{active=false;};},[actor,offset,epoch]);
 return <section className="space-y-3"><h2 className="font-bold">Pedidos de venta · solo lectura</h2><p className="text-sm">Réplica autorizada de SharePoint. Las cantidades de pedidos no son stock físico.</p>{state==='loading'&&<p role="status">Consultando pedidos…</p>}{state==='denied'&&<p role="alert">Su sesión no tiene acceso a esta consulta.</p>}{state==='error'&&<p role="alert">No fue posible consultar la réplica. Revise la conexión o contacte a soporte.</p>}{page&&!page.baseline_ready&&<p role="status">La réplica aún no tiene una carga inicial completa. No se puede determinar si existen pedidos.</p>}{page&&page.baseline_ready&&<><p>Última sincronización de cabeceras: {page.last_header_sync_at ?? 'no disponible'} · detalle: {page.last_detail_sync_at ?? 'no disponible'}. Confirme la vigencia con Data.</p>{page.orders.length===0?<p>No hay pedidos en esta página.</p>:<div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr><th>Pedido</th><th>Cliente</th><th>Estado</th><th>Detalle</th></tr></thead><tbody>{page.orders.map(o=><tr key={o.id} className="border-t align-top"><td>{o.display_label ?? 'No disponible'}</td><td>{o.customer_name ?? 'No disponible'}</td><td>{o.sales_status ?? 'No disponible'}</td><td>{o.lines.length?o.lines.map(l=><p key={l.id}>{l.product_name ?? 'Producto no disponible'} · {l.quantity ?? 'Sin cantidad'} {l.unit ?? ''} · preventa {l.presale_quantity ?? 'no disponible'}</p>):'Sin líneas disponibles'}</td></tr>)}</tbody></table></div>}<div className="flex gap-2"><button className="rounded border px-3 py-1 disabled:opacity-50" disabled={offset===0} onClick={()=>setOffset(x=>Math.max(0,x-20))}>Anterior</button><button className="rounded border px-3 py-1 disabled:opacity-50" disabled={offset+20>=page.total||offset>=5000} onClick={()=>setOffset(x=>x+20)}>Siguiente</button></div></>}</section>;
}
