import {isId,isRecord,parseSnapshot,parseReceipt,type Snapshot,type Receipt} from "./dispatchContract";
export type Wire={module:"DISPATCH";operation:"SNAPSHOT"|"ASSIGN"|"CANCEL"|"READ";request_key:string;payload:Record<string,unknown>};
export type Transport=(command:Wire)=>Promise<{status:number;body:unknown}>;
export type Pending={key:string;operation:"ASSIGN"|"CANCEL";assignment:string;reservation:string};
type StoragePort=Pick<Storage,"getItem"|"setItem"|"removeItem">;
export type PanelState={snapshot:Snapshot|null;pending:Pending|null;receipt:Receipt|null;busy:boolean;message:string;blocked:boolean};
export function createDispatchController({load,identity,storage,send,newId=()=>crypto.randomUUID()}:{load:string;identity:string;storage:StoragePort;send:Transport;newId?:()=>string}){
 if(!isId(load)||!isId(identity))throw Error("INVALID_SESSION_CONTEXT");
 const slot="aveliza:p06c:synthetic:"+identity+":"+load;
 let state:PanelState={snapshot:null,pending:null,receipt:null,busy:false,message:"Consultar carga para iniciar.",blocked:false};
 let disposed=false;
 const listeners=new Set<()=>void>(),publish=(patch:Partial<PanelState>)=>{if(disposed)return;state={...state,...patch};listeners.forEach(f=>f());};
 try{const raw=storage.getItem(slot);if(raw!==null){const p=JSON.parse(raw);
 if(!isRecord(p)||Object.keys(p).sort().join(",")!=="assignment,key,operation,reservation"||!isId(p.key)||!isId(p.assignment)||!isId(p.reservation)||!(p.operation==="ASSIGN"||p.operation==="CANCEL"))throw Error("BAD_JOURNAL");
 state={...state,pending:p as Pending,message:"Operación sin reconciliar. Consulte el recibo antes de continuar."};}}
 catch{state={...state,blocked:true,message:"No se pudo validar el registro de recuperación. Operaciones bloqueadas."};}
 const unwrap=(r:{status:number;body:unknown},code:string)=>r.status===200&&isRecord(r.body)&&r.body.ok===true&&r.body.code===code?r.body.result:null;
 async function refreshInner(){publish({snapshot:null});try{const key=newId(),r=await send({module:"DISPATCH",operation:"SNAPSHOT",request_key:key,payload:{load_id:load}}),snap=parseSnapshot(unwrap(r,"SNAPSHOT"),load,key);
 if(!snap)throw Error("INVALID_SNAPSHOT");publish({snapshot:snap,message:state.pending?"Consulta disponible; operación pendiente de reconciliar.":state.receipt?"Guardado confirmado; saldos actualizados.":"Carga consultada."});}catch{publish({snapshot:null,message:state.receipt?"Guardado confirmado; no se pudieron actualizar los saldos.":"No fue posible consultar la carga."});}}
 async function exclusive(f:()=>Promise<void>){if(disposed||state.busy||state.blocked)return;publish({busy:true});try{await f();}finally{publish({busy:false});}}
 async function confirm(p:Pending,r:Receipt){if(disposed)return;publish({receipt:r,snapshot:null});try{storage.removeItem(slot);}catch{publish({blocked:true,message:"Guardado confirmado, pero no se pudo limpiar la referencia local. Consulte TI."});return;}
 publish({pending:null,message:"Guardado confirmado."});await refreshInner();}
 async function submit(p:Pending,payload:Record<string,unknown>){if(state.pending||state.blocked)return;
 try{if(storage.getItem(slot)!==null)throw Error("EXISTING_PENDING");storage.setItem(slot,JSON.stringify(p));}catch{publish({blocked:true,message:"No se pudo registrar la referencia de recuperación. No se envió la operación."});return;}
 publish({pending:p,receipt:null,snapshot:null,message:"Enviando; esperando confirmación del servidor."});
 try{const r=await send({module:"DISPATCH",operation:p.operation,request_key:p.key,payload}),receipt=parseReceipt(unwrap(r,"CONFIRMED"),p.key,p.operation,p.assignment,p.reservation);if(receipt){await confirm(p,receipt);return;}}catch{}
 publish({message:"Operación sin confirmar. Consulte el recibo; no genere otra solicitud."});
 }
 return {getState:()=>state,subscribe:(f:()=>void)=>{if(!disposed)listeners.add(f);return()=>{listeners.delete(f);}},
 dispose:()=>{if(disposed)return;state={snapshot:null,pending:null,receipt:null,busy:false,message:"Sesión finalizada.",blocked:true};disposed=true;listeners.forEach(f=>f());listeners.clear();},
 refresh:()=>exclusive(refreshInner),
 recover:()=>exclusive(async()=>{const p=state.pending;if(!p)return;try{const r=await send({module:"DISPATCH",operation:"READ",request_key:p.key,payload:{}}),receipt=parseReceipt(unwrap(r,"CONFIRMED"),p.key,p.operation,p.assignment,p.reservation);if(receipt){await confirm(p,receipt);return;}}catch{}publish({message:"Recibo no confirmado. La operación permanece bloqueada."});}),
 assign:(demand:string,bucket:string,quantity:number)=>exclusive(async()=>{const s=state.snapshot,o=s?.offers.find(x=>x.demand_id===demand&&x.bucket_id===bucket);
 if(state.pending||!s||!o||s.state!=="PLANNING"||!s.can_assign||!Number.isSafeInteger(quantity)||quantity<1||quantity>Math.min(100000,o.available,o.pending,s.capacity-s.used)){publish({message:"Asignación inválida o no autorizada."});return;}
 const p:Pending={key:newId(),operation:"ASSIGN",assignment:newId(),reservation:newId()};
 await submit(p,{load_id:load,assignment_id:p.assignment,reservation_id:p.reservation,expected_load_version:s.version,capacity_revision:s.capacity_revision,lines:[{demand_id:demand,bucket_id:bucket,quantity,source_revision:o.source_revision,expected_demand_version:o.demand_version,expected_bucket_version:o.bucket_version}]});}),
 cancel:(assignment:string,reason:string)=>exclusive(async()=>{const s=state.snapshot,a=s?.assignments.find(x=>x.assignment_id===assignment);
 if(state.pending||!s||!a||s.state!=="PLANNING"||!s.can_cancel||a.reservation_status!=="RESERVED"||!reason.trim()||reason.length>500){publish({message:"Cancelación inválida o no autorizada."});return;}
 await submit({key:newId(),operation:"CANCEL",assignment:a.assignment_id,reservation:a.reservation_id},{load_id:load,assignment_id:a.assignment_id,expected_load_version:s.version,capacity_revision:s.capacity_revision,expected_assignment_version:a.assignment_version,expected_reservation_version:a.reservation_version,reason:reason.trim()});})
 };
}
