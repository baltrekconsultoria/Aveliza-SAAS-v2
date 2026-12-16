import {useEffect,useRef,useState} from 'react';
import {supabase} from '../lib/supabase';
import {assignableOrders,assignmentError,levelLabels,notInstalled,parseDayAssignments,parseDayOrders,type DayAssignmentsView} from './dayAssignmentsModel';

const button='min-h-10 rounded border border-cyan-800 bg-white px-3 py-1 font-semibold text-cyan-950 disabled:opacity-50';
const toggle=(list:string[],value:string)=>list.includes(value)?list.filter(v=>v!==value):[...list,value];

/** Apertura de jornada y entrega de pedidos y rutas. El servidor decide quién puede; esta pantalla solo lo pide. */
export function DayAssignments({day,loadedOrders}:{day:string;loadedOrders:{id:string;delivery_date?:string|null}[]}){
 const [view,setView]=useState<DayAssignmentsView|null>(null),[target,setTarget]=useState('');
 const [listed,setListed]=useState<string[]>([]);
 const [orders,setOrders]=useState<string[]>([]),[routes,setRoutes]=useState<string[]>([]);
 const [busy,setBusy]=useState(false),[notice,setNotice]=useState('');
 const generation=useRef(0);
 useEffect(()=>{generation.current++;setView(null);setTarget('');setListed([]);setOrders([]);setRoutes([]);setNotice('');setBusy(false);},[day]);

 async function call(name:string,args:Record<string,unknown>,done?:string){
  const current=++generation.current;setBusy(true);setNotice('');
  try{
   const reply=await supabase.rpc(name as never,args as never);
   if(current!==generation.current)return;
   if(reply.error){setNotice(notInstalled(reply.error)?'La distribución desde la aplicación todavía no está habilitada.':assignmentError(reply.error.message));return;}
   const consulted=await supabase.rpc('f2_day_assignments' as never,{p_day:day} as never);
   if(current!==generation.current)return;
   const next=consulted.error?null:parseDayAssignments(consulted.data);
   setView(next);setOrders([]);setRoutes([]);
   setNotice(next?done??'':consulted.error&&notInstalled(consulted.error)?'La distribución desde la aplicación todavía no está habilitada.':assignmentError(consulted.error?.message));
  }catch{if(current===generation.current)setNotice(assignmentError(undefined));}
  finally{if(current===generation.current)setBusy(false);}
 }
 async function consult(){
  const current=++generation.current;setBusy(true);setNotice('');setView(null);
  try{
   const reply=await supabase.rpc('f2_day_assignments' as never,{p_day:day} as never);
   if(current!==generation.current)return;
   const next=reply.error?null:parseDayAssignments(reply.data);
   setView(next);
   if(!next)setNotice(reply.error&&notInstalled(reply.error)?'La distribución desde la aplicación todavía no está habilitada.':assignmentError(reply.error?.message));
  }catch{if(current===generation.current)setNotice(assignmentError(undefined));}
  finally{if(current===generation.current)setBusy(false);}
 }
 async function listOrders(){
  const current=++generation.current;setBusy(true);setNotice('');
  try{
   const reply=await supabase.functions.invoke('p07-verified-order-read',{body:{delivery_date:day,list:'day'}});
   if(current!==generation.current)return;
   const found=reply.error?null:parseDayOrders(reply.data,day);
   if(!found){setNotice('No se pudieron consultar los pedidos del día.');return;}
   setListed(found.ids);setNotice(found.partial?'Lista parcial: hay más pedidos de los mostrados.':(found.ids.length===1?'1 pedido encontrado':found.ids.length+' pedidos encontrados')+'. No se garantiza que la lista esté completa.');
  }catch{if(current===generation.current)setNotice('No se pudieron consultar los pedidos del día.');}
  finally{if(current===generation.current)setBusy(false);}
 }
 const assign=(revoke:boolean)=>call('f2_assign_day',{p_day:day,p_target:target,p_orders:orders,p_routes:routes,p_revoke:revoke},revoke?'Retiro registrado.':'Entrega registrada.');
 const available=view?assignableOrders(view,loadedOrders,day,listed):[];
 const check=(value:string,label:string,list:string[],set:(next:string[])=>void)=><label key={value} className='flex min-h-10 items-center gap-2'>
  <input type='checkbox' checked={list.includes(value)} onChange={()=>set(toggle(list,value))}/>{label}</label>;

 return <details className='rounded border bg-white p-3'><summary className='min-h-11 cursor-pointer font-semibold'>Distribución de la jornada</summary>
  <div className='space-y-2'>
   <p className='text-sm'>Propuesta pendiente de validación: el nivel superior abre la jornada, el Supervisor Logístico distribuye y cada pesador recibe solo lo asignado.</p>
   <div className='flex flex-wrap gap-2'>
    <button type='button' className={button} disabled={busy} onClick={()=>void consult()}>Consultar distribución</button>
    <button type='button' className={button} disabled={busy} onClick={()=>void call('f2_eval_open_day',{p_day:day},'Jornada abierta.')}>Abrir jornada (nivel superior)</button>
   </div>
   {view&&<>
    <ul className='text-sm'>{view.team.map(m=><li key={m.actor}>{m.name??'Sin nombre'} · {levelLabels[m.level]} · {m.orders} pedidos, {m.routes} rutas</li>)}</ul>
    <label className='flex flex-col text-sm'>Entregar a<select className='min-h-10 rounded border p-1' value={target} onChange={e=>setTarget(e.target.value)}>
     <option value=''>Seleccione una persona</option>{view.team.map(m=><option key={m.actor} value={m.actor}>{m.name??'Sin nombre'} · {levelLabels[m.level]}</option>)}</select></label>
    {view.canListDay&&<button type='button' className={button} disabled={busy} onClick={()=>void listOrders()}>Consultar pedidos del día</button>}
    <fieldset disabled={busy}><legend className='font-semibold'>Pedidos</legend>{available.length===0?<p className='text-sm'>No hay pedidos para entregar en esta jornada.</p>:available.map(o=>check(o,'Pedido '+o,orders,setOrders))}</fieldset>
    <fieldset disabled={busy}><legend className='font-semibold'>Rutas</legend>{view.routes.length===0?<p className='text-sm'>No hay rutas para entregar en esta jornada.</p>:view.routes.map(r=>check(r.id,[r.code,r.plate].filter(Boolean).join(' · ')||'Ruta sin código',routes,setRoutes))}</fieldset>
    <div className='flex flex-wrap gap-2'>
     <button type='button' className={button} disabled={busy||!target||orders.length+routes.length===0} onClick={()=>void assign(false)}>Entregar selección</button>
     <button type='button' className={button} disabled={busy||!target||orders.length+routes.length===0} onClick={()=>void assign(true)}>Retirar selección</button>
    </div>
   </>}
   {notice&&<p role='status'>{notice}</p>}
  </div>
 </details>;
}
