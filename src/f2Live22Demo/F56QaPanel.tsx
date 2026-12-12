import {useEffect,useState} from 'react';
import {invokeF56,loadF56Program,type F56Port,type F56ProgramInput} from '../f2Live/f56PlanningTransport';
import type {DemoState} from './model';

// This component exists only in the synthetic demo and only activates on the
// loopback QA server. It is not an authorization or physical capture surface.
const program='20000000-0000-0000-0000-000000000009',dist='40000000-0000-0000-0000-000000000009',demand='30000000-0000-0000-0000-000000000009';
const slot='aveliza:f56a7:qa:pending';
type Pending={request:string;items:F56ProgramInput[]};
type Props={state:DemoState;restore:(snapshot:DemoState)=>boolean};
const enabled=location.hostname==='127.0.0.1'&&location.port==='4186';
const port:F56Port={enabled,actor:'synthetic-qa',session:async()=>({actor:'synthetic-qa',token:'local-fixture'}),invoke:async(kind,payload,signal)=>{const r=await fetch('/__f56qa/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal});return {status:r.status,data:await r.json().catch(()=>null)};}};
function validPending(x:unknown):x is Pending{return !!x&&typeof x==='object'&&typeof (x as Pending).request==='string'&&Array.isArray((x as Pending).items);}
export function F56QaPanel({state,restore}:Props){
 const [routeChoice,setRouteChoice]=useState(''),[revision,setRevision]=useState<number|null>(null),[message,setMessage]=useState('Conectando al PostgreSQL QA local…'),[pending,setPending]=useState<Pending|null>(null),[busy,setBusy]=useState(false);
 const controller=()=>new AbortController().signal;
 async function load(apply:boolean){
  const r=await loadF56Program(port,state.day,program,controller());if(r.ok===false){setMessage('No se pudo recuperar la programación QA: '+r.reason);return;}
  setRevision(r.snapshot.revision);if(!apply){setMessage('Revisión QA '+r.snapshot.revision+' disponible.');return;}
  if(state.version!==1||state.weighings.length||state.assignments.length){setMessage('Para no perder cambios, recargue la página antes de recuperar.');return;}
  const [raw,...extra]=r.snapshot.distributions;if(extra.length){setMessage('La revisión QA contiene más de una distribución y no se puede recuperar en este ejemplo.');return;}
  if(raw!==undefined&&(typeof raw!=='object'||raw===null)){setMessage('Respuesta QA inválida.');return;}
  const d=raw as {id?:unknown;demand_id?:unknown;quantity?:unknown;assignments?:unknown}|undefined;
  if(d&&(d.id!==dist||d.demand_id!==demand||typeof d.quantity!=='number'||!Number.isSafeInteger(d.quantity)||d.quantity<1||!Array.isArray(d.assignments))){setMessage('Distribución QA no compatible.');return;}
  const rows=(d?.assignments??[]) as Array<{id:unknown;quantity:unknown;resource_system:unknown;resource_id:unknown}>;
  if(rows.some(a=>!a||typeof a.id!=='string'||typeof a.quantity!=='number'||!Number.isSafeInteger(a.quantity)||a.quantity<1||a.resource_system!=='SYNTHETIC_QA'||!['QA-A','QA-B'].includes(String(a.resource_id)))){setMessage('Asignación QA no compatible.');return;}
  const base=state.distributions[0],assignments=rows.map(a=>({id:a.id as string,day:state.day,unit:base.unit,component:base.component,distributionId:base.id,truck:String(a.resource_id),quantity:a.quantity as number}));
  const trucks=[...new Set(assignments.map(a=>a.truck))];
  if(!restore({...state,version:state.version+1,distributions:[{...base,quantity:d?d.quantity as number:0}],assignments,sequences:{...state.sequences,trucks:trucks.map((truckId,i)=>({truckId,position:i+1})),orders:trucks.map(truckId=>({truckId,orderId:state.demands[0].orderId,position:1}))}})){setRevision(null);setMessage('La sesión cambió durante la recuperación; recargue para consultar de nuevo.');return;}
  setMessage('Programación QA recuperada. Ajustes, pesadas y tickets simulados no se guardan en esta prueba.');
 }
 useEffect(()=>{if(!enabled)return;try{const raw=sessionStorage.getItem(slot);if(raw){const p:unknown=JSON.parse(raw);if(!validPending(p))throw Error();setPending(p);setMessage('Recibo QA pendiente; consulte antes de enviar otra operación.');return;}void load(true);}catch{setMessage('Journal QA inválido; no se enviarán operaciones.');setPending({request:'invalid',items:[]});}},[]);
 async function recover(){if(!pending)return;setBusy(true);try{const r=await invokeF56(port,'receipt',state.day,pending.request,pending.items,controller());if(r.ok===true){sessionStorage.removeItem(slot);setPending(null);setRevision(r.receipt.items[0].revision);setMessage('Recibo QA confirmado. Recargue para recuperar la programación.');}else setMessage('Recibo QA pendiente: '+r.reason);}finally{setBusy(false);}}
 async function save(){
  if(!routeChoice||revision===null||pending||state.weighings.length||state.demands.length!==1||state.distributions.length!==1){setMessage('Seleccione la ruta ficticia; se admite una demanda y ninguna pesada. No se enviaron datos.');return;}
  const d=state.distributions[0],rows=state.assignments.filter(a=>a.state!=='cancelled');
  if(rows.some(a=>!['QA-A','QA-B'].includes(a.truck))){setMessage('Use únicamente los camiones ficticios QA-A y QA-B.');return;}
  const items:F56ProgramInput[]=[{id:program,expected:revision,distributions:d.quantity>0?[{id:dist,demand_id:demand,demand_version:1,supply_version:1,compatibility_version:1,quantity:d.quantity,route_id:'00000000-0000-0000-0000-000000000002',route_line_id:'00000000-0000-0000-0000-000000000003',purchase_order_id:'00000000-0000-0000-0000-000000000004',purchase_order_item_id:'00000000-0000-0000-0000-000000000005',destination_id:'00000000-0000-0000-0000-000000000006',route_version:1,assignments:rows.map((a,i)=>({id:a.id,resource_system:'SYNTHETIC_QA',resource_id:a.truck,capacity_version:1,quantity:a.quantity,sequence:i+1}))}]:[]}];
  const p={request:crypto.randomUUID(),items};try{sessionStorage.setItem(slot,JSON.stringify(p));}catch{setMessage('No se pudo registrar el journal; no se envió la operación.');return;}
  setPending(p);setBusy(true);try{const r=await invokeF56(port,'save',state.day,p.request,items,controller());if(r.ok===true){sessionStorage.removeItem(slot);setPending(null);setRevision(r.receipt.items[0].revision);setMessage('Programación guardada en PostgreSQL QA: revisión '+r.receipt.items[0].revision+'.');}else if(r.reason==='rejected'){sessionStorage.removeItem(slot);setPending(null);setMessage('QA rechazó la operación: revise límites o compatibilidad ficticia. No se guardó.');}else if(r.reason==='conflict'){sessionStorage.removeItem(slot);setPending(null);setRevision(null);setMessage('Revisión QA obsoleta; recargue y recupere antes de guardar.');}else setMessage('Sin confirmación QA ('+r.reason+'). Consulte el recibo antes de volver a guardar.');}finally{setBusy(false);}
 }
 if(!enabled)return null;
 return <section aria-label="Persistencia QA local" className="demo-card"><b>Persistencia QA local · datos ficticios</b><p>PostgreSQL desechable. Una demanda, dos camiones QA-A/QA-B. Solo guarda distribución y asignaciones; no guarda ajustes, pesadas ni tickets. Límites y versiones ficticios; no acreditan disponibilidad física. No es producción.</p><label>Vinculación de evaluación (pendiente de Roberto)<select aria-label="Ruta QA seleccionada" value={routeChoice} onChange={e=>setRouteChoice(e.target.value)}><option value="">Seleccione una línea ficticia</option><option value="linea-ruta-ficticia">Compra y ruta ficticias · Bambúes QA</option></select></label><p role="status">{message}</p><button type="button" disabled={busy||!!pending||revision===null} onClick={()=>void save()}>Guardar programación QA</button><button type="button" disabled={busy||!pending} onClick={()=>void recover()}>Consultar recibo QA</button><button type="button" disabled={busy||!!pending} onClick={()=>void load(true)}>Recuperar programación QA</button></section>;
}
