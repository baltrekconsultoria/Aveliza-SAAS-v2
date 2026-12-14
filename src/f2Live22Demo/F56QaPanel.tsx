import {useEffect,useState} from 'react';
import {invokeF56,loadF56Program,type F56Port,type F56ProgramInput} from '../f2Live/f56PlanningTransport';
import type {DemoState} from './model';

// This component exists only in the synthetic demo and only activates on the
// loopback QA server. It is not an authorization or physical capture surface.
const program='20000000-0000-0000-0000-000000000009',dist='40000000-0000-0000-0000-000000000009',demand='30000000-0000-0000-0000-000000000009';
const distB='40000000-0000-0000-0000-000000000010';
const routeA='linea-ruta-ficticia',routeB='linea-ruta-ficticia-b';
const sourceIds:Record<string,{route:string;line:string;item:string}>={
 [routeA]:{route:'00000000-0000-0000-0000-000000000002',line:'00000000-0000-0000-0000-000000000003',item:'00000000-0000-0000-0000-000000000005'},
 [routeB]:{route:'00000000-0000-0000-0000-000000000012',line:'00000000-0000-0000-0000-000000000013',item:'00000000-0000-0000-0000-000000000014'},
};
const slot='aveliza:f56a7:qa:pending';
type Pending={request:string;items:F56ProgramInput[]};
type Props={state:DemoState;bindings:readonly {distributionId:string;routeLineId:string}[];restore:(snapshot:DemoState,routes:Record<string,string>)=>boolean;restoreCaptures:(events:unknown[])=>boolean};
const enabled=location.hostname==='127.0.0.1'&&location.port==='4186';
const port:F56Port={enabled,actor:'synthetic-qa',session:async()=>({actor:'synthetic-qa',token:'local-fixture'}),invoke:async(kind,payload,signal)=>{const r=await fetch('/__f56qa/'+kind,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload),signal});return {status:r.status,data:await r.json().catch(()=>null)};}};
function validPending(x:unknown):x is Pending{return !!x&&typeof x==='object'&&typeof (x as Pending).request==='string'&&Array.isArray((x as Pending).items);}
export function F56QaPanel({state,bindings,restore,restoreCaptures}:Props){
 const [routeChoices,setRouteChoices]=useState<Record<string,string>>({}),[revision,setRevision]=useState<number|null>(null),[message,setMessage]=useState('Conectando al PostgreSQL QA local…'),[pending,setPending]=useState<Pending|null>(null),[busy,setBusy]=useState(false);
 const [archive,setArchive]=useState<Array<{id:string;assignmentId:string;quantity:number;grossKg:number;tareKg:number;capturedAt:string}>>([]),[archiveMessage,setArchiveMessage]=useState('Archivo de capturas QA sin consultar.'),[capturePending,setCapturePending]=useState(false);
 const captureSlot='aveliza:f56a9:qa:captures';
 async function readArchive(){try{const r=await fetch('/__f56qa/captures_list',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_day:state.day,p_program:program})});const x=await r.json();if(!r.ok||x.source!=='SIMULATED_QA'||x.physical!=='not_recorded'||!Array.isArray(x.events)||x.events.some((e:unknown)=>!e||typeof e!=='object'||typeof (e as {id?:unknown}).id!=='string'||typeof (e as {assignmentId?:unknown}).assignmentId!=='string'))throw Error();setArchive(x.events);setArchiveMessage('Archivo QA recuperado; no es despacho ni ticket físico.');}catch{setArchive([]);setArchiveMessage('Archivo QA no disponible; no se acreditan capturas.');}}
 async function saveCaptures(){
  let events:unknown;try{const prior=sessionStorage.getItem(captureSlot);events=prior?JSON.parse(prior):state.weighings.map(w=>({...w,source:'SIMULATED_QA'}));if(!Array.isArray(events)||events.length===0||events.length>100)throw Error();sessionStorage.setItem(captureSlot,JSON.stringify(events));setCapturePending(true);}catch{setArchiveMessage('No se pudo registrar el journal de capturas QA.');return;}
  setBusy(true);try{const r=await fetch('/__f56qa/captures_save',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({p_day:state.day,p_program:program,p_events:events})});const x=await r.json();if(!r.ok||x.source!=='SIMULATED_QA'||x.physical!=='not_recorded')throw Error();sessionStorage.removeItem(captureSlot);setCapturePending(false);await readArchive();}catch{setArchiveMessage('Resultado de captura QA no confirmado. Reintente las mismas capturas; no se duplicarán.');}finally{setBusy(false);}
 }
 const controller=()=>new AbortController().signal;
 async function load(apply:boolean){
  const r=await loadF56Program(port,state.day,program,controller());if(r.ok===false){setMessage('No se pudo recuperar la programación QA: '+r.reason);return;}
  setRevision(r.snapshot.revision);if(!apply){setMessage('Revisión QA '+r.snapshot.revision+' disponible.');return;}
  if(state.version!==1||state.weighings.length||state.assignments.length){setMessage('Para no perder cambios, recargue la página antes de recuperar.');return;}
  const base=state.distributions[0],routes:Record<string,string>={},seen=new Set<string>(),assignments:DemoState['assignments']=[],distributions:DemoState['distributions']=[];
  for(const raw of r.snapshot.distributions){
   if(!raw||typeof raw!=='object'||Array.isArray(raw)){setMessage('Respuesta QA inválida.');return;}
   const d=raw as {id?:unknown;demand_id?:unknown;route_line_id?:unknown;quantity?:unknown;assignments?:unknown};
   const localId=d.id===dist?base.id:d.id===distB?'distribucion-qa-b':null;
   const route=d.route_line_id===sourceIds[routeA].line?routeA:d.route_line_id===sourceIds[routeB].line?routeB:null;
   if(!localId||!route||seen.has(localId)||d.demand_id!==demand||typeof d.quantity!=='number'||!Number.isSafeInteger(d.quantity)||d.quantity<1||!Array.isArray(d.assignments)){setMessage('Distribución QA no compatible.');return;}
   seen.add(localId);routes[localId]=route;distributions.push({...base,id:localId,quantity:d.quantity});
   for(const a of d.assignments as Array<{id:unknown;quantity:unknown;resource_system:unknown;resource_id:unknown}>){
    if(!a||typeof a.id!=='string'||typeof a.quantity!=='number'||!Number.isSafeInteger(a.quantity)||a.quantity<1||a.resource_system!=='SYNTHETIC_QA'||!['QA-A','QA-B'].includes(String(a.resource_id))){setMessage('Asignación QA no compatible.');return;}
    assignments.push({id:a.id,day:state.day,unit:base.unit,component:base.component,distributionId:localId,truck:String(a.resource_id),quantity:a.quantity});
   }
  }
  if(!seen.has(base.id))distributions.unshift({...base,quantity:0});
  const trucks=[...new Set(assignments.map(a=>a.truck))];
  if(!restore({...state,version:state.version+1,distributions,assignments,sequences:{...state.sequences,trucks:trucks.map((truckId,i)=>({truckId,position:i+1})),orders:trucks.map(truckId=>({truckId,orderId:state.demands[0].orderId,position:1}))}},routes)){setRevision(null);setMessage('La sesión cambió durante la recuperación; recargue para consultar de nuevo.');return;}
  setMessage('Programación QA recuperada. Ajustes, pesadas y tickets simulados no se guardan en esta prueba.');
 }
 useEffect(()=>{if(!enabled)return;try{setCapturePending(sessionStorage.getItem(captureSlot)!==null);void readArchive();const raw=sessionStorage.getItem(slot);if(raw){const p:unknown=JSON.parse(raw);if(!validPending(p))throw Error();setPending(p);setMessage('Recibo QA pendiente; consulte antes de enviar otra operación.');return;}void load(true);}catch{setMessage('Journal QA inválido; no se enviarán operaciones.');setPending({request:'invalid',items:[]});}},[]);
 async function recover(){if(!pending)return;setBusy(true);try{const r=await invokeF56(port,'receipt',state.day,pending.request,pending.items,controller());if(r.ok===true){sessionStorage.removeItem(slot);setPending(null);setRevision(r.receipt.items[0].revision);setMessage('Recibo QA confirmado. Recargue para recuperar la programación.');}else setMessage('Recibo QA pendiente: '+r.reason);}finally{setBusy(false);}}
 async function save(){
  if(revision===null||pending||state.weighings.length||state.demands.length!==1||state.distributions.length>2){setMessage('Se admite una demanda, hasta dos distribuciones y ninguna pesada. No se enviaron datos.');return;}
  const rows=state.assignments.filter(a=>a.state!=='cancelled');
  if(rows.some(a=>!['QA-A','QA-B'].includes(a.truck))){setMessage('Use únicamente los camiones ficticios QA-A y QA-B.');return;}
  const selected=state.distributions.filter(d=>d.quantity>0);
  if(selected.some(d=>!sourceIds[routeChoices[d.id]]||bindings.filter(b=>b.distributionId===d.id).length!==1||bindings.find(b=>b.distributionId===d.id)?.routeLineId!==routeChoices[d.id])){setMessage('Seleccione la ruta ficticia correspondiente a cada distribución; no se enviaron datos.');return;}
  const items:F56ProgramInput[]=[{id:program,expected:revision,distributions:selected.map(d=>{const source=sourceIds[routeChoices[d.id]];return {id:d.id==='distribucion-qa-b'?distB:dist,demand_id:demand,demand_version:1,supply_version:1,compatibility_version:1,quantity:d.quantity,route_id:source.route,route_line_id:source.line,purchase_order_id:'00000000-0000-0000-0000-000000000004',purchase_order_item_id:source.item,destination_id:'00000000-0000-0000-0000-000000000006',route_version:1,assignments:rows.filter(a=>a.distributionId===d.id).map((a,i)=>({id:a.id,resource_system:'SYNTHETIC_QA',resource_id:a.truck,capacity_version:1,quantity:a.quantity,sequence:i+1}))};})}];
  const p={request:crypto.randomUUID(),items};try{sessionStorage.setItem(slot,JSON.stringify(p));}catch{setMessage('No se pudo registrar el journal; no se envió la operación.');return;}
  setPending(p);setBusy(true);try{const r=await invokeF56(port,'save',state.day,p.request,items,controller());if(r.ok===true){sessionStorage.removeItem(slot);setPending(null);setRevision(r.receipt.items[0].revision);setMessage('Programación guardada en PostgreSQL QA: revisión '+r.receipt.items[0].revision+'.');}else if(r.reason==='rejected'){sessionStorage.removeItem(slot);setPending(null);setMessage('QA rechazó la operación: revise límites, compatibilidad o capturas archivadas. No se guardó.');}else if(r.reason==='conflict'){sessionStorage.removeItem(slot);setPending(null);setRevision(null);setMessage('Revisión QA obsoleta; recargue y recupere antes de guardar.');}else setMessage('Sin confirmación QA ('+r.reason+'). Consulte el recibo antes de volver a guardar.');}finally{setBusy(false);}
 }
 if(!enabled)return null;
 return <section aria-label="Persistencia QA local" className="demo-card"><b>Persistencia QA local · datos ficticios</b><p>PostgreSQL desechable. Una demanda, hasta dos distribuciones y dos camiones QA-A/QA-B. Guarda programación y archiva capturas simuladas por separado; ajustes y tickets no se guardan. Límites y versiones ficticios; no acreditan disponibilidad física. No es producción.</p>{state.distributions.filter(d=>d.quantity>0).map((d,i)=><label key={d.id}>Ruta de {d.id} · {d.quantity} jabas<select aria-label={i===0?"Ruta QA seleccionada":"Ruta QA segunda distribución"} value={routeChoices[d.id]??""} onChange={e=>setRouteChoices({...routeChoices,[d.id]:e.target.value})}><option value="">Seleccione una línea ficticia</option><option value={routeA}>Ruta A · Bambúes QA</option><option value={routeB}>Ruta B · Bambúes QA</option></select></label>)}<p role="status">{message}</p><details><summary>Capturas simuladas archivadas: {archive.length}</summary><p>{archiveMessage}</p>{archive.map(e=><p key={e.id}>Captura {e.id} · asignación {e.assignmentId} · {e.quantity} jabas · bruto {e.grossKg} kg · tara {e.tareKg} kg · {e.capturedAt} · simulada</p>)}</details><button type="button" disabled={busy||(!capturePending&&!state.weighings.length)} onClick={()=>void saveCaptures()}>{capturePending?"Reintentar capturas QA":"Archivar capturas simuladas QA"}</button><button type="button" disabled={busy} onClick={()=>void readArchive()}>Consultar archivo QA</button><button type="button" disabled={busy||revision===null||!archive.length||!!state.weighings.length} onClick={()=>setArchiveMessage(restoreCaptures(archive)?"Capturas simuladas recuperadas en HMI; nuevas capturas bloqueadas hasta revalidar la sesión de evaluación.":"No se pudieron recuperar las capturas sin afectar el estado actual.")}>Recuperar capturas en HMI</button><button type="button" disabled={busy||!!pending||revision===null} onClick={()=>void save()}>Guardar programación QA</button><button type="button" disabled={busy||!pending} onClick={()=>void recover()}>Consultar recibo QA</button><button type="button" disabled={busy||!!pending} onClick={()=>void load(true)}>Recuperar programación QA</button></section>;
}
