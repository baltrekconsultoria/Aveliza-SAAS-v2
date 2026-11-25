import {useState,useSyncExternalStore} from "react";
import {createOperationsController} from "./operationsController";
import type {Module,Reception,Route} from "./operationsContract";
export type OperationsSurface = "all" | "balance" | "weighing" | "reparto" | "acceptance";
export function OperationsPersistencePanel({module,controller,surface="all"}:{module:Module;controller:ReturnType<typeof createOperationsController>;surface?:OperationsSurface}){
 const state=useSyncExternalStore(controller.subscribe,controller.getState,controller.getState),s=state.snapshot;
 const [reason,setReason]=useState(""),[quantity,setQuantity]=useState("1"),[kg,setKg]=useState("12.345"),[birds,setBirds]=useState("10"),[product,setProduct]=useState(""),[dimension,setDimension]=useState("No aplica"),[density,setDensity]=useState(""),[outcome,setOutcome]=useState("PARCIAL");
 const [recipients,setRecipients]=useState<Record<string,string>>({});
 const locked=state.busy||state.blocked||!!state.pending;
 const r=module==="RECEPTION"?s as Reception|null:null,d=module==="REPARTO"?s as Route|null:null;
 return <main style={{maxWidth:900,margin:"32px auto",padding:20,fontFamily:"system-ui",color:"#173047"}}>
 <p style={{background:"#fff0c2",padding:12}}>PERSIST-06C.2b · QA SINTÉTICO · Evidencias simuladas · No producción</p>
 <h1>{module==="RECEPTION"?"Compras y Balance / Pesadas":"Mi reparto T2"} — persistencia de prueba</h1>
 <p role="status">{state.message}</p>
 <button disabled={state.busy||state.blocked} onClick={()=>void controller.refresh()}>Consultar datos</button>{" "}
 <button disabled={state.busy||state.blocked||!state.pending} onClick={()=>void controller.recover()}>Consultar recibo</button>
 {state.pending&&<p>Solicitud pendiente: {state.pending.key}</p>}{state.confirmed&&<p>Recibo confirmado: {state.confirmed}</p>}
 {s&&<><label>Motivo <input aria-label="Motivo" value={reason} onChange={e=>setReason(e.target.value)} maxLength={500}/></label>{" "}<label>Jabas <input aria-label="Jabas" type="number" min={0} value={quantity} onChange={e=>setQuantity(e.target.value)}/></label></>}
 {r&&<section><h2>Recepción</h2><p>Producto original: {r.product_ref} · revisión {r.source_revision}</p><p data-testid="reception-stock">Inventario temporal: {r.physical} jabas</p>
 {(surface==="all"||surface==="balance")&&<><label>Producto corregido <select aria-label="Producto" value={product||r.product_ref} onChange={e=>setProduct(e.target.value)}>{r.products.map(x=><option key={x}>{x}</option>)}</select></label>
 <label> Dimensión <select value={dimension} onChange={e=>setDimension(e.target.value)}>{["No aplica","Macho","Hembra"].map(x=><option key={x}>{x}</option>)}</select></label>
 <label> Densidad <input type="number" value={density} onChange={e=>setDensity(e.target.value)}/></label>
 <button disabled={locked||!r.permissions.correct||!reason.trim()} onClick={()=>void controller.correct(product||r.product_ref,dimension,Number(quantity),density===""?null:Number(density),reason)}>Guardar corrección</button>
 <p>Correcciones registradas: {r.corrections.length}</p></>}{(surface==="all"||surface==="weighing")&&<><h2>Pesadas — captura manual sintética</h2><p data-testid="ticket-status">Ticket: {r.ticket_status}</p>
 <label>Peso neto kg <input type="number" step="0.001" value={kg} onChange={e=>setKg(e.target.value)}/></label>
 <label> Aves reales <input type="number" value={birds} onChange={e=>setBirds(e.target.value)}/></label>
 <button disabled={locked||!r.permissions.record||r.day_closed||r.ticket_status!=="OPEN"||!r.evidence.length} onClick={()=>void controller.record(r.evidence[0],Number(kg),Number(birds),Number(quantity))}>Registrar pesada</button>
 <button disabled={locked||!r.permissions.close||r.day_closed||r.ticket_status!=="OPEN"||!r.weighings.length} onClick={()=>void controller.close()}>Cerrar ticket</button>
 <ul>{r.weighings.map(w=><li key={w.id}>{w.net_weight_kg} kg · {w.crates} jabas · {w.received?"Ingresada":"Pendiente de ingreso"} <button disabled={locked||!r.permissions.receive||r.day_closed||r.ticket_status!=="CLOSED"||w.received} onClick={()=>void controller.receive(w.id)}>Confirmar ingreso</button></li>)}</ul></>}</section>}
 {d&&<section><h2>{surface==="acceptance"?"Recepción física en almacén":"Paradas y reparto"}</h2>{surface!=="acceptance"&&<label>Resultado <select aria-label="Resultado" value={outcome} onChange={e=>setOutcome(e.target.value)}>{["PARCIAL","ENTREGADO","RECHAZADO"].map(x=><option key={x}>{x}</option>)}</select></label>}
 {d.stops.map(stop=><article key={stop.id}><h3>{stop.planned_sequence}. {stop.customer_ref} / {stop.order_ref}</h3><p>{stop.actual_sequence===null?"Pendiente de llegada":"Llegada "+stop.actual_sequence}</p>
 {surface!=="acceptance"&&<button disabled={locked||!d.permissions.arrive||stop.actual_sequence!==null||!reason.trim()} onClick={()=>void controller.arrive(stop.id,reason)}>Registrar llegada</button>}
 {d.lines.filter(l=>l.stop_id===stop.id).map(l=><div key={l.id}><p data-testid="route-balance">{l.available} / {l.loaded} jabas en vehículo</p><p>Producto {l.product_ref} · Entregadas {l.delivered} · Devueltas {l.returned}</p>
 {surface!=="acceptance"&&<><button disabled={locked||!d.permissions.deliver||stop.actual_sequence===null||!!l.delivery_key} onClick={()=>void controller.deliver(l.id,Number(quantity),outcome,reason,outcome==="ENTREGADO"?"":d.evidence.find(e=>e.purpose==="DELIVERY")?.id??"")}>Registrar entrega</button>{" "}
 <button disabled={locked||!d.permissions.return||!l.delivery_key||l.delivered<=l.returned||!reason.trim()||!d.evidence.some(e=>e.purpose==="RETURN")} onClick={()=>void controller.returnGoods(l.id,Number(quantity),reason,d.evidence.find(e=>e.purpose==="RETURN")?.id??"")}>Registrar devolución</button>{" "}
 <button disabled={locked||!d.permissions.handoff||stop.actual_sequence===null||!l.available||!reason.trim()} onClick={()=>void controller.handoff(l.id,Number(quantity),reason)}>Retener para almacén</button>
 {d.permissions.relocate&&<div><label>Demanda receptora <select aria-label="Demanda receptora" value={recipients[l.id]??""} onChange={e=>setRecipients(p=>({...p,[l.id]:e.target.value}))}><option value="">Seleccionar destino</option>{d.recipients.filter(x=>x.line_id===l.id).map(x=><option key={x.id} value={x.id}>{x.customer_ref} / {x.order_ref} · {x.pending} jabas pendientes</option>)}</select></label>{" "}
 <button disabled={locked||!reason.trim()||!l.available||!d.recipients.some(x=>x.line_id===l.id&&x.id===recipients[l.id])} onClick={()=>void controller.relocate(l.id,recipients[l.id],Number(quantity),reason)}>Recolocar producto</button></div>}</>}
 {d.handoffs.filter(h=>h.line_id===l.id).map(h=><div key={h.id}><p>{h.quantity} jabas · {h.accepted?"Recepción física confirmada":"Pendiente de aceptación en almacén"}</p>
 {surface!=="reparto"&&d.permissions.accept&&!h.accepted&&<><p>{h.destination?"Destino temporal: "+h.destination.location_ref+" · "+h.destination.physical+" jabas actuales":"Sin destino temporal autorizado"}</p><button disabled={locked||!reason.trim()||!h.destination} onClick={()=>void controller.accept(h.id,reason)}>Aceptar recepción física</button></>}</div>)}
 </div>)}</article>)}
 <p>Retener no equivale a recibir físicamente en almacén.</p></section>}
 </main>;
}
