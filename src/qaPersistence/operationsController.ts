import {isId,isRecord} from "./dispatchContract";
import {parseOperationsSnapshot,parseOperationReceipt,operations,type Module,type Operation,type Pending,type Snapshot,type Reception,type Route} from "./operationsContract";
export type OperationsWire={module:Module;operation:Operation|"READ"|"SNAPSHOT";request_key:string;payload:Record<string,unknown>};
export type OperationsTransport=(w:OperationsWire)=>Promise<{status:number;body:unknown}>;
type State={snapshot:Snapshot|null;pending:Pending|null;busy:boolean;blocked:boolean;message:string;confirmed:string|null};
type StoragePort=Pick<Storage,"getItem"|"setItem"|"removeItem">;
const qty=(x:number)=>Number.isSafeInteger(x)&&x>=0&&x<=100000;
const reasonOk=(x:string)=>x.trim().length>0&&x.length<=500;
export function createOperationsController({module,context,identity,storage,send,newId=()=>crypto.randomUUID(),now=()=>new Date().toISOString()}:{module:Module;context:string;identity:string;storage:StoragePort;send:OperationsTransport;newId?:()=>string;now?:()=>string}){
 if(!isId(context)||!isId(identity))throw Error("INVALID_CONTEXT");
 const slot="aveliza:p06c:synthetic:"+identity+":"+module+":"+context,allowed=operations[module] as readonly string[];
 let state:State={snapshot:null,pending:null,busy:false,blocked:false,message:"Consultar para iniciar.",confirmed:null};
 const listeners=new Set<()=>void>(),publish=(p:Partial<State>)=>{state={...state,...p};listeners.forEach(f=>f());};
 try{const raw=storage.getItem(slot);if(raw!==null){const p=JSON.parse(raw);if(!isRecord(p)||Object.keys(p).sort().join(",")!=="business,key,operation"||!isId(p.key)||typeof p.operation!=="string"||!allowed.includes(p.operation)||!(isId(p.business)||module==="REPARTO"&&p.operation==="ARRIVE"&&p.business===null))throw Error("BAD_JOURNAL");state.pending=p as Pending;state.message="Operación sin reconciliar. Consulte recibo.";}}catch{state.blocked=true;state.message="Registro de recuperación inválido. Consulte TI.";}
 const unwrap=(r:{status:number;body:unknown},code:string)=>r.status===200&&isRecord(r.body)&&r.body.ok===true&&r.body.code===code?r.body.result:null;
 async function refreshInner(){publish({snapshot:null});try{const key=newId(),payload=module==="RECEPTION"?{lot_id:context}:{route_id:context},snap=parseOperationsSnapshot(unwrap(await send({module,operation:"SNAPSHOT",request_key:key,payload}),"SNAPSHOT"),module,context,key);if(!snap)throw Error("INVALID_SNAPSHOT");publish({snapshot:snap,message:state.pending?"Consulta disponible; operación pendiente.":state.confirmed?"Guardado confirmado; datos actualizados.":"Datos consultados."});}catch{publish({message:state.confirmed?"Guardado confirmado; consulta pendiente.":"No fue posible consultar."});}}
 async function exclusive(fn:()=>Promise<void>){if(state.busy||state.blocked)return;publish({busy:true});try{await fn();}finally{publish({busy:false});}}
 async function confirm(p:Pending){publish({confirmed:p.key,snapshot:null});try{storage.removeItem(slot);}catch{publish({blocked:true,message:"Recibo confirmado; registro local bloqueado."});return;}publish({pending:null,message:"Guardado confirmado."});await refreshInner();}
 async function submit(operation:Operation,business:string|null,payload:Record<string,unknown>,key=newId()){
  if(state.pending||!allowed.includes(operation))return;
  const p:Pending={key,operation,business};
  try{if(storage.getItem(slot)!==null)throw Error("PENDING");storage.setItem(slot,JSON.stringify(p));}catch{publish({blocked:true,message:"No se envió: registro de recuperación inaccesible."});return;}
  publish({pending:p,snapshot:null,confirmed:null,message:"Esperando confirmación."});
  try{if(parseOperationReceipt(unwrap(await send({module,operation,request_key:key,payload}),"CONFIRMED"),module,context,p)){await confirm(p);return;}}catch{}
  publish({message:"Operación sin confirmar. Consulte recibo."});
 }
 const invalid=()=>publish({message:"Operación inválida o no autorizada."});
 const reception=()=>module==="RECEPTION"&&!state.pending&&state.snapshot?state.snapshot as Reception:null;
 const route=()=>module==="REPARTO"&&!state.pending&&state.snapshot?state.snapshot as Route:null;
 const base=(s:Reception)=>({lot_id:s.lot_id,purchase_order_id:s.purchase_order_id,purchase_order_item_id:s.purchase_order_item_id,source_revision:s.source_revision});
 const ticket=(s:Reception)=>({...base(s),ticket_id:s.ticket_id,expected_ticket_version:s.ticket_version});
 return {getState:()=>state,subscribe:(f:()=>void)=>{listeners.add(f);return()=>{listeners.delete(f);}},refresh:()=>exclusive(refreshInner),
 recover:()=>exclusive(async()=>{const p=state.pending;if(!p)return;try{if(parseOperationReceipt(unwrap(await send({module,operation:"READ",request_key:p.key,payload:{}}),"CONFIRMED"),module,context,p)){await confirm(p);return;}}catch{}publish({message:"Recibo sin confirmar. No registre otra operación."});}),
 correct:(product:string,dimension:string,crates:number|null,density:number|null,reason:string)=>exclusive(async()=>{const s=reception();if(!s||!s.permissions.correct||!s.products.includes(product)||!["Macho","Hembra","No aplica"].includes(dimension)||crates!==null&&!qty(crates)||density!==null&&(!Number.isFinite(density)||density<=0||density>100000)||!reasonOk(reason))return invalid();const key=newId();await submit("CORRECT",key,{...base(s),expected_version:s.lot_version,product_ref:product,dimension,crates,density,reason:reason.trim()},key);}),
 record:(evidence:string,kg:number,birds:number,crates:number)=>exclusive(async()=>{const s=reception();if(!s||!s.permissions.record||s.day_closed||s.ticket_status!=="OPEN"||!s.evidence.includes(evidence)||!Number.isFinite(kg)||kg<=0||kg>1000000||Math.abs(kg*1000-Math.round(kg*1000))>1e-6||!qty(birds)||!qty(crates)||crates===0)return invalid();const id=newId();await submit("RECORD",id,{...ticket(s),weighing_id:id,capture_id:newId(),evidence_id:evidence,container_id:s.container_id,net_weight_kg:kg,actual_birds:birds,crates,captured_at:now(),weighing_mode:"CRATED",product_ref:s.product_ref});}),
 close:()=>exclusive(async()=>{const s=reception();if(!s||!s.permissions.close||s.day_closed||s.ticket_status!=="OPEN"||!s.weighings.length)return invalid();await submit("CLOSE",s.ticket_id,ticket(s));}),
 receive:(id:string)=>exclusive(async()=>{const s=reception();if(!s||!s.permissions.receive||s.day_closed||s.ticket_status!=="CLOSED"||!s.weighings.some(w=>w.id===id&&!w.received))return invalid();await submit("RECEIVE",id,{...ticket(s),weighing_id:id,bucket_id:s.bucket_id,expected_bucket_version:s.bucket_version,arrival_ref:s.arrival_ref});}),
 arrive:(stop:string,reason:string)=>exclusive(async()=>{const s=route();if(!s||!s.permissions.arrive||!s.stops.some(x=>x.id===stop&&x.actual_sequence===null)||!reasonOk(reason))return invalid();await submit("ARRIVE",null,{route_id:context,stop_id:stop,expected_route_version:s.version,source:"MANUAL",observed_at:now(),reason:reason.trim()});}),
 deliver:(line:string,quantity:number,outcome:string,reason:string,evidence:string)=>exclusive(async()=>{const s=route(),l=s?.lines.find(x=>x.id===line);if(!s||!l||!s.permissions.deliver||!s.stops.some(x=>x.id===l.stop_id&&x.actual_sequence!==null)||l.delivery_key||!qty(quantity)||quantity>l.available||!["ENTREGADO","PARCIAL","RECHAZADO"].includes(outcome)||outcome==="ENTREGADO"&&(quantity===0||quantity!==l.available)||outcome==="PARCIAL"&&(quantity===0||quantity>=l.available)||outcome==="RECHAZADO"&&quantity!==0||outcome!=="ENTREGADO"&&(!reasonOk(reason)||!s.evidence.some(e=>e.id===evidence&&e.purpose==="DELIVERY")))return invalid();await submit("DELIVER",l.id,{route_id:context,stop_id:l.stop_id,line_id:l.id,expected_route_version:s.version,expected_line_version:l.version,unit:"JABAS",quantity,outcome,reason:reason.trim(),evidence_id:evidence||null});}),
 returnGoods:(line:string,quantity:number,reason:string,evidence:string)=>exclusive(async()=>{const s=route(),l=s?.lines.find(x=>x.id===line);if(!s||!l||!s.permissions.return||!l.delivery_key||!qty(quantity)||quantity===0||quantity>l.delivered-l.returned||!reasonOk(reason)||!s.evidence.some(e=>e.id===evidence&&e.purpose==="RETURN"))return invalid();await submit("RETURN",l.id,{route_id:context,stop_id:l.stop_id,line_id:l.id,expected_route_version:s.version,expected_line_version:l.version,unit:"JABAS",quantity,delivery_key:l.delivery_key,reason:reason.trim(),evidence_id:evidence});}),
 handoff:(line:string,quantity:number,reason:string)=>exclusive(async()=>{const s=route(),l=s?.lines.find(x=>x.id===line);if(!s||!l||!s.permissions.handoff||!qty(quantity)||quantity===0||quantity>l.available||!s.stops.some(x=>x.id===l.stop_id&&x.actual_sequence!==null)||!reasonOk(reason))return invalid();await submit("HANDOFF",l.id,{route_id:context,stop_id:l.stop_id,line_id:l.id,expected_route_version:s.version,expected_line_version:l.version,unit:"JABAS",quantity,reason:reason.trim()});}),
 relocate:(line:string,recipient:string,quantity:number,reason:string)=>exclusive(async()=>{
  const s=route(),l=s?.lines.find(x=>x.id===line),d=s?.recipients.find(x=>x.line_id===line&&x.id===recipient);
  if(!s||!l||!d||!s.permissions.relocate||!qty(quantity)||quantity===0||quantity>Math.min(l.available,d.pending)||!reasonOk(reason)||!s.stops.some(x=>x.id===l.stop_id&&x.actual_sequence!==null))return invalid();
  await submit("RELOCATE",l.id,{route_id:context,stop_id:l.stop_id,line_id:l.id,expected_route_version:s.version,expected_line_version:l.version,unit:"JABAS",quantity,recipient_id:d.id,source_revision:d.source_revision,expected_recipient_version:d.version,reason:reason.trim()});
 }),
 accept:(handoff:string,reason:string)=>exclusive(async()=>{
  const s=route(),h=s?.handoffs.find(x=>x.id===handoff),l=s?.lines.find(x=>x.id===h?.line_id);
  if(!s||!h||!l||!s.permissions.accept||h.accepted||!h.destination||!reasonOk(reason))return invalid();
  // Quantity and destination are supplied by the authoritative handoff projection.
  await submit("ACCEPT",l.id,{route_id:context,stop_id:l.stop_id,line_id:l.id,expected_route_version:s.version,expected_line_version:l.version,handoff_id:h.id,destination_bucket_id:h.destination.bucket_id,expected_destination_version:h.destination.version,reason:reason.trim()});
 })
 };
}
