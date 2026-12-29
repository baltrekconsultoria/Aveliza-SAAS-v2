// Adaptador local de PRUEBAS que reproduce el contrato candidato DES-02A (005e999 y lecturas/guardas de b0b173b): nombres, parámetros, respuestas,
// códigos de rechazo, revisión esperada, idempotencia por solicitud y registros inmutables. No es un backend ni certifica
// concurrencia, bloqueos, permisos o RLS de SQL: la competencia por saldo se simula cambiando el saldo entre pasos.
const clone=v=>v===undefined?v:JSON.parse(JSON.stringify(v));
const stable=v=>Array.isArray(v)?'['+v.map(stable).join(',')+']':v&&typeof v==='object'?'{'+Object.keys(v).sort().map(k=>JSON.stringify(k)+':'+stable(v[k])).join(',')+'}':JSON.stringify(v)??'null';
export function createDesServer({day,actor,siteId,siteCode='QA',drivers=[],modules=['M1'],vehicles=[]}){
 const state={revision:0,payload:null,history:[null],requests:new Map(),exitAllowed:true,sources:[],ordinary:{},consumed:[],modules:[...modules],plates:new Map(vehicles.map(v=>[v.id,v.plate])),tickets:0,loseReply:new Set(),calls:[]};
 const ok=data=>({data:clone(data),error:null,status:200});
 const fail=(message,code='23514')=>({data:null,error:{code,message},status:code==='42501'?403:code==='PT409'?409:400});
 const annulled=(p,id)=>(p.annulments??[]).some(a=>a.captureId===id);
 const live=p=>(p?.captures??[]).filter(c=>!annulled(p,c.id));
 const confirmed=(p,truck)=>(p?.history??[]).some(h=>h.action==='Confirmación de camión'&&h.reason===truck);
 const reserved=sourceId=>Object.values(state.ordinary).filter(o=>o.status==='reserved'&&o.source===sourceId).reduce((n,o)=>n+o.quantity,0);
 const availability=(source,p)=>source.total-(source.used??0)-excessUse(p,source.id)-reserved(source.id);
 const extraOf=p=>{const running=new Map(),top=new Map((p?.plans??[]).map(x=>[x.id,x.crates])),out=new Map();for(const c of live(p)){const before=running.get(c.assignmentId)??0,now=before+c.crates,limit=top.get(c.assignmentId)??0;running.set(c.assignmentId,now);out.set(c.id,Math.max(now-limit,0)-Math.max(before-limit,0));}return out;};
 function excessUse(p,sourceId){
  let used=0;const running=new Map(),limit=new Map((p?.plans??[]).map(x=>[x.id,x.crates]));
  for(const c of live(p)){const before=running.get(c.assignmentId)??0,after=before+c.crates,top=limit.get(c.assignmentId)??0;running.set(c.assignmentId,after);const extra=Math.max(after-top,0)-Math.max(before-top,0);if(extra>0&&c.excessSourceId===sourceId)used+=extra;}
  return used;
 }
 // Cobertura leída del servidor: la misma regla sirve a la consulta y a la guarda de emisión.
 function coverageOf(p){
  const extra=extraOf(p);
  return live(p).map(c=>{const excess=extra.get(c.id),ordinary=c.crates-excess,held=state.ordinary[c.id],active=held&&held.status!=='released'?held:null;
   const gone=(p.exitAuthorizations??[]).some(x=>x.trailer===c.trailer),covered=(ordinary<=0||!!active)&&(excess<=0||!!c.excessSourceId);
   return {captureId:c.id,ordinaryQuantity:ordinary,ordinarySourceId:active?.source??null,excessQuantity:excess,excessSourceId:excess>0?c.excessSourceId??null:null,status:gone?'consumed':covered?'covered':'pending'};});
 }
 // Guardado de evaluación con las guardas DES: acciones solo por RPC, inmutables, procedencia y exceso acreditado.
 function guard(next,allowed){
  const prior=state.payload??{};
  for(const [key,code] of [['loadClosures','DES_CLOSE_RPC_REQUIRED'],['issuedTickets','DES_ACTION_RPC_REQUIRED'],['exitAuthorizations','DES_ACTION_RPC_REQUIRED']]){
   const before=(prior[key]??[]).map(stable),after=(next[key]??[]).map(stable);
   if(before.some(x=>!after.includes(x)))return 'DES_ACTION_IMMUTABLE';
   if(after.some(x=>!before.includes(x)&&x!==allowed))return code;
  }
  // DES-02A.4: tras el cierre, el conjunto de pesadas vigentes del camión no cambia.
  for(const closure of prior.loadClosures??[]){const of=p=>live(p).filter(c=>c.trailer===closure.trailer).map(stable).sort().join();if(of(prior)!==of(next))return 'DES_CLOSED_LOAD_IMMUTABLE';}
  const known=new Set((prior.lists??[]).map(stable));
  if((next.lists??[]).some(l=>!known.has(stable(l))&&!(l.closedAt&&!Number.isNaN(Date.parse(l.closedAt)))))return 'DES_LIST_NOT_CLOSED';
  const old=new Set((prior.captures??[]).map(stable));
  const running=new Map(),limit=new Map((next.plans??[]).map(x=>[x.id,x.crates]));
  for(const c of prior.captures??[])if(!annulled(next,c.id))running.set(c.assignmentId,(running.get(c.assignmentId)??0)+c.crates);
  for(const c of next.captures??[]){
   if(old.has(stable(c))||annulled(next,c.id))continue;
   if(c.units!==undefined&&!['registered','calculated','unknown'].includes(c.unitsSource))return 'DES_UNITS_SOURCE_REQUIRED';
   const before=running.get(c.assignmentId)??0,after=before+c.crates,top=limit.get(c.assignmentId)??0;running.set(c.assignmentId,after);
   const extra=Math.max(after-top,0)-Math.max(before-top,0);
   if(extra>0){
    if(!c.excessReason?.trim()||c.excessReason.trim().length>500)return 'EVAL_CAPTURE_LIMIT';
    const source=state.sources.find(s=>s.id===c.excessSourceId&&s.assignmentId===c.assignmentId);
    if(!source||availability(source,next)<0)return 'DES_EXCESS_AVAILABILITY_UNVERIFIED';
   }
  }
  return null;
 }
 function commit(payload){for(const [id,o] of Object.entries(state.ordinary))if(o.status==='reserved'&&annulled(payload,id))o.status='released';state.payload=clone(payload);state.revision++;state.history[state.revision]=clone(payload);}
 function save({p_expected,p_request,p_payload},allowed=null){
  if(state.requests.has('save:'+p_request))return ok({...state.requests.get('save:'+p_request),replayed:true});
  if(p_expected!==state.revision)return fail('EVAL_REVISION_CONFLICT','PT409');
  const problem=guard(p_payload,allowed);if(problem)return fail(problem);
  commit(p_payload);const reply={mode:'evaluation',revision:state.revision,replayed:false};state.requests.set('save:'+p_request,reply);return ok(reply);
 }
 // Mutaciones DES: misma solicitud y argumentos → replayed; argumentos distintos o revisión distinta → rechazo.
 function action(kind,args,conflict,build){
  const {p_request,p_expected,p_day}=args,prior=state.requests.get(p_request),signature=kind+stable(args);
  if(!p_request||!Number.isInteger(p_expected)||p_day!==day)return fail(kind==='close'?'DES_CLOSE_INVALID':'DES_ACTION_INVALID','22023');
  if(prior)return prior.signature===signature?ok({...prior.reply,replayed:true}):fail(conflict,'23505');
  if(p_expected!==state.revision||!state.payload)return fail('EVAL_REVISION_CONFLICT','PT409');
  const built=build(clone(state.payload));if(built.error)return fail(...built.error);
  const problem=guard(built.payload,stable(built.event));if(problem)return fail(problem);
  commit(built.payload);built.after?.();const reply={mode:'evaluation',revision:state.revision,replayed:false,[built.name]:built.event};
  state.requests.set(p_request,{signature,reply});return ok(reply);
 }
 const rpc={
  f2_eval_truck_status:()=>ok({canConfirm:true,trucks:[]}),
  f2_eval_vehicles:()=>ok(vehicles),
  f2_eval_session_load:()=>ok({mode:'evaluation',day,revision:state.revision,payload:state.payload}),
  f2_eval_session_save:args=>save(args),
  f2_eval_session_receipt:({p_request})=>{const r=state.requests.get('save:'+p_request);return ok(r?{mode:'evaluation',found:true,revision:r.revision}:{mode:'evaluation',found:false});},
  f2_eval_t2_drivers:()=>ok(drivers.filter(d=>d.available!==false).map(({id,name})=>({id,name}))),
  f2_eval_excess_sources:({p_assignment})=>ok(state.sources.filter(s=>s.assignmentId===p_assignment&&availability(s,state.payload)>0).map(s=>({id:s.id,originRef:s.originRef,originId:s.originId??null,available:availability(s,state.payload),version:1}))),
  f2_eval_synthetic_bindings:({p_day})=>p_day!==day?fail('DES_BINDINGS_DENIED','42501'):ok({revision:state.revision,coverage:coverageOf(state.payload)}),
  f2_eval_ticket_modules:({p_day})=>p_day!==day?fail('DES_MODULE_DENIED','42501'):ok([...state.modules].sort().map(moduleCode=>({siteId,siteCode,moduleCode}))),
  // Reserva de la cantidad ordinaria: idempotente por pesada; otra fuente o cantidad entra en conflicto.
  f2_eval_bind_synthetic_source:({p_day,p_capture,p_source})=>{
   const payload=state.payload,c=live(payload).find(x=>x.id===p_capture);
   if(p_day!==day||!p_capture||!p_source)return fail('DES_ORDINARY_INVALID','22023');
   if(!c||!confirmed(payload,c.trailer)||(payload.exitAuthorizations??[]).some(x=>x.trailer===c.trailer))return fail('DES_ORDINARY_CAPTURE_INVALID');
   const source=state.sources.find(s=>s.id===p_source&&s.assignmentId===c.assignmentId&&(s.originId??null)===(c.originId??null));
   if(!source)return fail('DES_ORDINARY_SOURCE_INVALID');
   const quantity=c.crates-extraOf(payload).get(c.id);if(quantity<=0)return fail('DES_ORDINARY_QUANTITY_INVALID');
   const prior=state.ordinary[c.id],reply={captureId:c.id,sourceId:p_source,quantity,status:'reserved'};
   if(prior)return prior.source===p_source&&prior.quantity===quantity&&prior.status==='reserved'?ok({...reply,replayed:true}):fail('DES_ORDINARY_BINDING_CONFLICT','23505');
   if(availability(source,payload)<quantity)return fail('DES_ORDINARY_UNAVAILABLE');
   state.ordinary[c.id]={source:p_source,quantity,status:'reserved'};return ok({...reply,replayed:false});
  },
  f2_eval_close_load:args=>action('close',args,'DES_CLOSE_REQUEST_CONFLICT',payload=>{
   const {p_truck,p_driver,p_reasons,p_request}=args;
   if(!p_driver||!p_truck)return {error:['DES_CLOSE_INVALID','22023']};
   if(!p_reasons||typeof p_reasons!=='object'||Array.isArray(p_reasons))return {error:['DES_REASONS_INVALID','22023']};
   if(!confirmed(payload,p_truck))return {error:['DES_CLOSE_NOT_CONFIRMED']};
   if((payload.loadClosures??[]).some(l=>l.trailer===p_truck))return {error:['DES_ALREADY_CLOSED']};
   const vehicleId=payload.trailerVehicles?.[p_truck];
   if(!/^t2:[0-9a-f-]{36}$/i.test(vehicleId??''))return {error:['DES_VEHICLE_REQUIRED']};
   const driver=drivers.find(d=>d.id===p_driver&&d.available!==false);if(!driver)return {error:['DES_DRIVER_UNAVAILABLE']};
   const captures=live(payload).filter(c=>c.trailer===p_truck);if(!captures.length)return {error:['DES_CAPTURE_REQUIRED']};
   const lines=[];
   for(const plan of payload.plans.filter(x=>x.trailer===p_truck)){
    const loaded=captures.filter(c=>c.assignmentId===plan.id).reduce((n,c)=>n+c.crates,0),difference=loaded-plan.crates,reason=(p_reasons[plan.id]??'').trim();
    if(difference!==0&&(!reason||reason.length>500))return {error:['DES_DIFFERENCE_REASON_REQUIRED']};
    lines.push({assignmentId:plan.id,orderId:plan.orderId,lineId:plan.lineId,assigned:plan.crates,loaded,difference,pending:Math.max(-difference,0),reason:difference!==0?reason:null});
   }
   const at=new Date().toISOString(),event={code:'EVAL-'+p_request,trailer:p_truck,captureIds:captures.map(c=>c.id).sort(),at,lines,association:{version:1,driverId:driver.id,driverName:driver.name,vehicleId,plate:state.plates.get(vehicleId),siteId,siteCode,actorId:actor,associatedAt:at}};
   payload.loadClosures=[...(payload.loadClosures??[]),event];return {payload,event,name:'closure'};
  }),
  f2_eval_emit_ticket:args=>action('ticket',args,'DES_ACTION_REQUEST_CONFLICT',payload=>{
   const {p_list,p_module}=args,lists=(payload.lists??[]).filter(l=>l.code===p_list);
   if(lists.length!==1)return {error:['DES_TICKET_LIST_UNKNOWN']};
   if((payload.issuedTickets??[]).some(t=>t.listCode===p_list))return {error:['DES_TICKET_ALREADY_ISSUED']};
   let truck=null;
   for(const id of lists[0].captureIds){
    const c=(payload.captures??[]).find(x=>x.id===id);
    if(!c||annulled(payload,id)||!confirmed(payload,c.trailer))return {error:['DES_TICKET_CAPTURE_INVALID']};
    const first=state.history.findIndex(h=>(h?.captures??[]).some(x=>stable(x)===stable(c))),before=state.history[first-1];
    if(!before||!confirmed(before,c.trailer)||!before.plans.some(x=>x.id===c.assignmentId&&x.trailer===c.trailer))return {error:['DES_TICKET_CAPTURE_UNRECOGNIZED']};
    if(truck&&truck!==c.trailer)return {error:['DES_TICKET_MIXED_LOADS']};truck=c.trailer;
   }
   if((payload.issuedTickets??[]).some(t=>t.captureIds.some(id=>lists[0].captureIds.includes(id))))return {error:['DES_ACTION_DUPLICATE']};
   if(!state.modules.includes(p_module))return {error:['DES_TICKET_MODULE_UNAVAILABLE']};
   if(!lists[0].closedAt)return {error:['DES_LIST_NOT_CLOSED']};
   const status=new Map(coverageOf(payload).map(x=>[x.captureId,x.status]));
   if(lists[0].captureIds.some(id=>status.get(id)!=='covered'))return {error:['DES_TICKET_SOURCE_UNCOVERED']};
   const number=String(++state.tickets),event={ticketId:'00000000-0000-4000-9000-'+number.padStart(12,'0'),identifier:siteCode+'-'+p_module+'-'+number,correlative:number,listCode:p_list,captureIds:lists[0].captureIds,trailer:truck,moduleCode:p_module,siteId,siteCode,actorId:actor,at:new Date().toISOString()};
   payload.issuedTickets=[...(payload.issuedTickets??[]),event];return {payload,event,name:'ticket'};
  }),
  f2_eval_authorize_departure:args=>action('exit',args,'DES_ACTION_REQUEST_CONFLICT',payload=>{
   if(!state.exitAllowed)return {error:['DES_EXIT_DENIED','42501']};
   const closure=(payload.loadClosures??[]).find(l=>l.trailer===args.p_truck);
   if(!closure?.association?.driverId)return {error:['DES_EXIT_CLOSURE_REQUIRED']};
   if((payload.exitAuthorizations??[]).some(x=>x.trailer===args.p_truck))return {error:['DES_EXIT_ALREADY_AUTHORIZED']};
   const event={closureCode:closure.code,trailer:args.p_truck,siteId,actorId:actor,at:new Date().toISOString()};
   payload.exitAuthorizations=[...(payload.exitAuthorizations??[]),event];
   // Salida: la cantidad ordinaria exige su reserva (se consume una vez) y toda pesada cargada, un ticket emitido.
   const extra=extraOf(payload),taken=[];
   for(const id of closure.captureIds){const c=live(payload).find(x=>x.id===id),quantity=c.crates-extra.get(id);if(quantity<=0)continue;
    const held=state.ordinary[id];if(!held||held.quantity!==quantity||held.status!=='reserved')return {error:['DES_ORDINARY_RESERVATION_REQUIRED']};taken.push({id,held});}
   if(closure.captureIds.some(id=>!(payload.issuedTickets??[]).some(t=>t.trailer===args.p_truck&&t.captureIds.includes(id))))return {error:['DES_EXIT_TICKET_REQUIRED']};
   return {payload,event,name:'authorization',after:()=>{for(const {id,held} of taken){held.status='consumed';const source=state.sources.find(s=>s.id===held.source);source.used=(source.used??0)+held.quantity;state.consumed.push({captureId:id,quantity:held.quantity});}}};
  }),
 };
 return {
  state,
  has:name=>name in rpc,
  call(name,args){state.calls.push({name,args:clone(args)});const reply=rpc[name](args);
   if(state.loseReply.delete(name))return {data:null,error:{code:'',message:'network'},status:0};
   return reply;},
 };
}
