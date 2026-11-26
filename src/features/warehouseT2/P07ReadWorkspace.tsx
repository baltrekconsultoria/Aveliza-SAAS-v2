/** Initial productive workspace: authoritative discovery and READ only.
 * Intentionally no commands, local fixture data, evidence uploads or simulated pesadas.
 * Mutations remain unavailable until scope migration, source approval and acceptance.
 */
import {useEffect,useRef,useState} from "react";
import type {P07ContextItem,P07ContextPage,P07Module} from "./persist07ContextCatalog";
import type {Snapshot as Dispatch} from "../../qaPersistence/dispatchContract";
import type {Reception,Route} from "../../qaPersistence/operationsContract";
export type P07Projection=Dispatch|Reception|Route;
export type P07ReadAccess={
 catalog:(module:P07Module,after:string|null,limit:number)=>Promise<P07ContextPage>;
 snapshot:(module:P07Module,id:string)=>Promise<P07Projection>;
};
const titles:Record<P07Module,string>={DISPATCH:"Despacho",RECEPTION:"Compras y pesadas",REPARTO:"Mi reparto T2"};
export function P07ReadWorkspace({access,modules,sessionKey}:{access:P07ReadAccess;modules:readonly P07Module[];sessionKey?:string}){
 const [module,setModule]=useState<P07Module>(modules[0]??"DISPATCH");
 const [items,setItems]=useState<P07ContextItem[]>([]),[cursor,setCursor]=useState<string|null>(null);
 const [selection,setSelection]=useState<P07ContextItem|null>(null),[projection,setProjection]=useState<P07Projection|null>(null);
 const [busy,setBusy]=useState(false),[status,setStatus]=useState("Consulta los registros autorizados para iniciar.");
 const generation=useRef(0);
 useEffect(()=>()=>{generation.current++;},[]);
 useEffect(()=>{
  generation.current++;
  setModule(modules[0]??"DISPATCH");
  setItems([]);setCursor(null);setSelection(null);setProjection(null);
  setBusy(false);setStatus("Consulta los registros autorizados para iniciar.");
 },[sessionKey]);
 const reset=(m:P07Module)=>{generation.current++;setModule(m);setItems([]);setCursor(null);setSelection(null);setProjection(null);setBusy(false);setStatus("Consulta los registros autorizados para iniciar.");};
 async function list(after:string|null){
  if(!modules.includes(module)||busy)return;
  const request=++generation.current;setBusy(true);setProjection(null);setSelection(null);
  if(after===null){setItems([]);setCursor(null);}
  setStatus("Consultando permisos vigentes...");
  try{
   const page=await access.catalog(module,after,50);
   if(generation.current!==request)return;
   if(page.module!==module||page.scope!=="PRODUCTIVE"||page.items.some(i=>i.scope!=="PRODUCTIVE"))throw Error("P07_SCOPE");
   setItems(prev=>after===null?page.items:[...prev,...page.items]);
   setCursor(page.next_cursor);setStatus(page.items.length?"Selecciona un registro autorizado.":"No hay registros adicionales autorizados.");
  }catch{if(generation.current===request){setItems([]);setCursor(null);setStatus("No se pudo consultar el catálogo autorizado. No se mostrarán datos locales.");}}
  finally{if(generation.current===request)setBusy(false);}
 }
 async function open(item:P07ContextItem){
  if(busy||item.scope!=="PRODUCTIVE"||!items.some(x=>x.id===item.id))return;
  const request=++generation.current;setSelection(item);setProjection(null);setBusy(true);setStatus("Consultando registro...");
  try{
   const value=await access.snapshot(module,item.id);
   if(generation.current!==request)return;
   const id=module==="DISPATCH"&&"load_id" in value?value.load_id:module==="RECEPTION"&&"lot_id" in value?value.lot_id:module==="REPARTO"&&"route_id" in value?value.route_id:null;
   if(id!==item.id)throw Error("P07_CONTEXT");
   setProjection(value);setStatus("Datos confirmados por el servidor.");
  }catch{if(generation.current===request){setItems([]);setCursor(null);setSelection(null);setStatus("Acceso o consulta no confirmados. Actualiza el catálogo.");}}
  finally{if(generation.current===request)setBusy(false);}
 }
 return <main className="space-y-4 p-4" aria-label="T2 conectado">
  <header><h1 className="text-xl font-semibold">Operación T2</h1><p>Consulta conectada. Las operaciones de escritura permanecen deshabilitadas.</p></header>
  <nav className="flex flex-wrap gap-2" aria-label="Módulos T2">{modules.map(m=><button key={m} type="button" aria-pressed={m===module} onClick={()=>reset(m)}>{titles[m]}</button>)}</nav>
  <p role="status">{status}</p>
  <button type="button" disabled={busy||!modules.includes(module)} onClick={()=>void list(null)}>Actualizar catálogo</button>
  <section aria-label="Registros autorizados"><ul>{items.map(item=><li key={item.id}><button type="button" disabled={busy} aria-pressed={selection?.id===item.id} onClick={()=>void open(item)}>{item.label}</button></li>)}</ul>
  {cursor!==null&&<button type="button" disabled={busy} onClick={()=>void list(cursor)}>Ver más</button>}</section>
  {selection&&projection&&<section aria-label="Registro confirmado"><h2>{selection.label}</h2>
   {"load_id" in projection&&<><p>{projection.used} / {projection.capacity} jabas asignadas</p><p>{projection.state==="PLANNING"?"Planificación":"Carga bloqueada"}</p><table><thead><tr><th>Pedido</th><th>Producto</th><th>Disponible</th><th>Pendiente</th></tr></thead><tbody>{projection.offers.map(o=><tr key={o.demand_id+":"+o.bucket_id}><td>{o.order_ref} / {o.line_ref}</td><td>{o.product_ref}</td><td>{o.available}</td><td>{o.pending}</td></tr>)}</tbody></table></>}
   {"lot_id" in projection&&<><p>Producto: {projection.product_ref}</p><p>Inventario temporal: {projection.physical} jabas</p><p>Ticket: {projection.ticket_status}</p><h3>Pesadas confirmadas</h3><ul>{projection.weighings.map(w=><li key={w.id}>{w.net_weight_kg} kg · {w.crates} jabas · {w.received?"Ingresada":"Pendiente de ingreso"}</li>)}</ul></>}
   {"route_id" in projection&&<><h3>Paradas autorizadas</h3>{projection.stops.map(s=><article key={s.id}><h4>{s.planned_sequence}. {s.customer_ref} / {s.order_ref}</h4><p>{s.actual_sequence===null?"Pendiente de llegada":"Llegada "+s.actual_sequence}</p>{projection.lines.filter(l=>l.stop_id===s.id).map(l=><p key={l.id}>{l.product_ref}: {l.available} disponibles · {l.delivered} entregadas · {l.returned} devueltas (jabas)</p>)}</article>)}</>}
  </section>}
 </main>;
}
