import {useState,useSyncExternalStore} from "react";
import {createDispatchController} from "./dispatchController";
type Controller=ReturnType<typeof createDispatchController>;
export function DispatchPersistencePanel({controller}:{controller:Controller}){
 const s=useSyncExternalStore(controller.subscribe,controller.getState,controller.getState);
 const [offer,setOffer]=useState(""),[qty,setQty]=useState("1"),[reason,setReason]=useState("");
 const snap=s.snapshot,selected=snap?.offers.find(o=>o.demand_id+":"+o.bucket_id===offer);
 const locked=s.busy||s.blocked||!!s.pending||snap?.state!=="PLANNING";
 return <main style={{maxWidth:900,margin:"32px auto",padding:20,fontFamily:"system-ui",color:"#173047"}}>
 <p style={{background:"#fff0c2",padding:12}}>PERSIST-06C.1 · QA SINTÉTICO · PostgreSQL descartable · No producción</p>
 <h1>Despacho T2 — persistencia conectada de prueba</h1>
 <p role="status" aria-live="polite">{s.message}</p>
 <button disabled={s.busy||s.blocked} onClick={()=>void controller.refresh()}>Consultar carga</button>{" "}
 <button disabled={s.busy||s.blocked||!s.pending} onClick={()=>void controller.recover()}>Consultar recibo</button>
 {s.pending&&<p>Solicitud pendiente: <code>{s.pending.key}</code></p>}
 {s.receipt&&<p>Recibo confirmado: <code>{s.receipt.request_key}</code></p>}
 {snap&&<section><h2>Capacidad e inventario (jabas)</h2><p data-testid="capacity">{snap.used} / {snap.capacity} jabas asignadas</p>
 <label>Pedido / lote disponible <select aria-label="Pedido y lote" value={offer} onChange={e=>setOffer(e.target.value)}><option value="">Seleccionar</option>{snap.offers.map(o=><option key={o.demand_id+":"+o.bucket_id} value={o.demand_id+":"+o.bucket_id}>{o.order_ref} / {o.line_ref} · {o.product_ref} · {o.available} libres · {o.pending} pendientes</option>)}</select></label>
 <label> Cantidad <input aria-label="Cantidad" type="number" min={1} step={1} value={qty} onChange={e=>setQty(e.target.value)}/></label>{" "}
 <button disabled={locked||!snap.can_assign||!selected} onClick={()=>selected&&void controller.assign(selected.demand_id,selected.bucket_id,Number(qty))}>Asignar pedido</button>
 <h2>Asignaciones activas</h2><label>Motivo de cancelación <input aria-label="Motivo" value={reason} onChange={e=>setReason(e.target.value)} maxLength={500}/></label>
 <table style={{width:"100%",textAlign:"left"}}><thead><tr><th>Asignación</th><th>Jabas</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{snap.assignments.map(a=><tr key={a.assignment_id}><td>{a.assignment_id.slice(0,8)}</td><td>{a.jabas}</td><td>{a.reservation_status}</td><td><button disabled={locked||!snap.can_cancel||a.reservation_status!=="RESERVED"||!reason.trim()} onClick={()=>void controller.cancel(a.assignment_id,reason)}>Cancelar reserva</button></td></tr>)}</tbody></table>
 </section>}
 </main>;
}
