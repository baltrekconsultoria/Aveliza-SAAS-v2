import {R7DispatchHeader,R7DispatchLaneHeading} from "../features/warehouseT2/WarehouseT2R7Presentation";
import {useState,useSyncExternalStore} from "react";
import {createDispatchController} from "./dispatchController";
type Controller=ReturnType<typeof createDispatchController>;
export function DispatchPersistencePanel({controller}:{controller:Controller}){
 const s=useSyncExternalStore(controller.subscribe,controller.getState,controller.getState);
 const [offer,setOffer]=useState(""),[qty,setQty]=useState("1"),[reason,setReason]=useState("");
 const snap=s.snapshot,selected=snap?.offers.find(o=>o.demand_id+":"+o.bucket_id===offer);
 const locked=s.busy||s.blocked||!!s.pending||snap?.state!=="PLANNING";
 return <main className="r7-operational" data-testid="r7-connected-dispatch">
 <R7DispatchHeader titleId="r7-connected-dispatch-title" description="Asignación por pedido y lote acreditados. Solo jabas y una carga autorizada por sesión." status={s.message} actions={<div className="r7-actions"><button disabled={s.busy||s.blocked} onClick={()=>void controller.refresh()}>Consultar carga</button><button disabled={s.busy||s.blocked||!s.pending} onClick={()=>void controller.recover()}>Consultar recibo</button></div>}/>
 {s.pending&&<p>Solicitud pendiente: <code>{s.pending.key}</code></p>}
 {s.receipt&&<p>Recibo confirmado: <code>{s.receipt.request_key}</code></p>}
 {snap&&<section className="r7-connected-board"><section className="r7-lane" aria-labelledby="r7-orders"><R7DispatchLaneHeading id="r7-orders" kind="order" label="Pedido / lote"/><p>Ofertas acreditadas: {snap.offers.length}</p><div className="r7-offers">{snap.offers.map(o=><article className="r7-data-card" key={o.demand_id+":"+o.bucket_id}><strong>{o.order_ref} / {o.line_ref}</strong><p>{o.product_ref}</p><p>{o.available} libres · {o.pending} pendientes</p></article>)}</div>
 <label>Pedido / lote disponible <select aria-label="Pedido y lote" value={offer} onChange={e=>setOffer(e.target.value)}><option value="">Seleccionar</option>{snap.offers.map(o=><option key={o.demand_id+":"+o.bucket_id} value={o.demand_id+":"+o.bucket_id}>{o.order_ref} / {o.line_ref} · {o.product_ref} · {o.available} libres · {o.pending} pendientes</option>)}</select></label>
 <label> Cantidad <input aria-label="Cantidad" type="number" min={1} step={1} value={qty} onChange={e=>setQty(e.target.value)}/></label>{" "}
 <button disabled={locked||!snap.can_assign||!selected} onClick={()=>selected&&void controller.assign(selected.demand_id,selected.bucket_id,Number(qty))}>Asignar pedido</button>
 </section><section className="r7-lane" aria-labelledby="r7-truck"><R7DispatchLaneHeading id="r7-truck" kind="truck" label="Camión / carga autorizada"/><p data-testid="capacity">{snap.used} / {snap.capacity} jabas asignadas</p><progress aria-label="Capacidad de carga" max={snap.capacity} value={snap.used}/><p>Estado: {snap.state==="PLANNING"?"Planificación":"Bloqueada"}</p><h3>Asignaciones activas</h3><label>Motivo de cancelación <input aria-label="Motivo" value={reason} onChange={e=>setReason(e.target.value)} maxLength={500}/></label>
 <table style={{width:"100%",textAlign:"left"}}><thead><tr><th>Asignación</th><th>Jabas</th><th>Estado</th><th>Acción</th></tr></thead><tbody>{snap.assignments.map(a=><tr key={a.assignment_id}><td>{a.assignment_id.slice(0,8)}</td><td>{a.jabas}</td><td>{a.reservation_status}</td><td><button disabled={locked||!snap.can_cancel||a.reservation_status!=="RESERVED"||!reason.trim()} onClick={()=>void controller.cancel(a.assignment_id,reason)}>Cancelar reserva</button></td></tr>)}</tbody></table>
 </section></section>}
 </main>;
}
