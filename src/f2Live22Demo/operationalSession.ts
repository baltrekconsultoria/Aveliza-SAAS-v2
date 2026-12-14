import {adjustSyntheticLoad,captureSyntheticProgram,conciliateSyntheticUnweighed,evaluateSyntheticResources,projectSyntheticPlanning,recordSyntheticReceipt,replaceSyntheticBindings,voidSyntheticWeighing} from './synthetic-commands.mjs';
import {recordSyntheticPresence,recordSyntheticCrossdock,recordSyntheticExcessObservation,requestSyntheticReturn,recordSyntheticPhysicalReturn} from './synthetic-physical-flow.mjs';
import type {DemoState} from './model';

/** Isolated evaluation state; these controls are not authentication or authorization. */
type Adjustment={id:string;original:number;previous:number;adjusted:number;difference:number;revision:number;actor:string;reason:string;occurred_at:string};
export type DemoEvents={adjustments:Adjustment[];receipts:Array<{id:string;purchase_line_id:string;guide_reference:string|null;reason:string;actor:string;occurred_at:string}>;corrections:Array<{id:string;voids_weighing_id:string;reason:string;actor:string;occurred_at:string;correction_day:string;reconciliation:string}>};
export type ProgramRevision={id:string;revision:number;previous_revision:number|null;day:string;actor:string;reason:string;occurred_at:string;distributions:DemoState['distributions'];assignments:DemoState['assignments'];sequences:DemoState['sequences']};
type Scale={stable:true;reading_id:string;scale_id:string;origin:string;gross_g:number;tare_g:number;net_g:number};
type PhysicalEvent={id:string;quantity:number;actor:string;occurred_at:string;reason:string;assignment_id?:string;original_weighing_id?:string;warehouse_id?:string;scale?:Scale;status?:string};
type Binding={id:string;distributionId:string;routeLineId:string;quantity:number;equivalenceId?:string};
export type DemoSession={simulation:true;snapshot:DemoState;events:DemoEvents;program_history:ProgramRevision[];bindings:Binding[];equivalences:unknown[];binding_history:Array<{id:string;revision:number;reason:string;actor:string;occurred_at:string}>;conciliation_history?:Array<{id:string;revision:number;route_line_id:string;capacity:number;before_deficit:number;after_deficit:number;conflict:'open'}>;flow:{presence:PhysicalEvent[];crossdock:PhysicalEvent[];requests:PhysicalEvent[];returns:PhysicalEvent[];observations:PhysicalEvent[]};list_state:'open'|'closed';day_state:'open'|'closed'};
export type DemoPolicy={simulation:true;actor:string;role:'weigher'|'logistics_supervisor'|'higher_authority';permissions:string[];blocked:boolean;later_movement:boolean;synthetic_approval?:'supervisor_pin_simulated'|'higher_approved'};
export type SessionResult={ok:true;session:DemoSession;observation?:boolean}|{ok:false;message:string};
export function initialSession(snapshot:DemoState):DemoSession{const a=snapshot.supplies[0],b=snapshot.supplies[1];return {simulation:true,snapshot,events:{adjustments:[],receipts:[],corrections:[]},program_history:[],bindings:[],equivalences:[{id:'eq-ficticia-b',simulation:true,approved:true,day:snapshot.day,sourceProduct:a.product,sourceSupplier:a.supplier,targetProduct:b.product,targetSupplier:b.supplier,component:a.component,unit:a.unit,sourceKey:a.functionalKey,targetKey:b.functionalKey}],binding_history:[],flow:{presence:[],crossdock:[],requests:[],returns:[],observations:[]},list_state:'open',day_state:'open'};}
export function planningDemo(session:DemoSession):DemoState{return projectSyntheticPlanning(session).snapshot as DemoState;}
/** Each fictional distribution is bound explicitly to one fixture route. */
export function withDemoSnapshot(session:DemoSession,snapshot:DemoState):DemoSession{
 const bindings=snapshot.distributions.filter(d=>d.quantity>0).map(d=>{const matches=session.bindings.filter(b=>b.distributionId===d.id);if(matches.length>1)throw new Error('ambiguous distribution route');const old=matches[0];return {...(old??{id:'fixture-'+d.id,distributionId:d.id,routeLineId:snapshot.supplies[0].routeLineId}),quantity:d.quantity};});
 return {...session,snapshot,bindings};
}
export function resourceDemo(session:DemoSession){return evaluateSyntheticResources(session,session.bindings,session.equivalences);}
const physicalScope=(session:DemoSession)=>session;
function failure(error:unknown):SessionResult{
 const text=error instanceof Error?error.message:'';
 const message=text.includes('version')?'La revisión cambió; vuelva a intentarlo.':text.includes('reconciliation')?'La operación requiere conciliación por una pesada o devolución previa.':text.includes('permission')||text.includes('blocked')?'Operación bloqueada por los permisos simulados.':text.includes('supervisor')?'Se requiere aprobación simulada de supervisión.':text.includes('higher')||text.includes('correction day')?'Se requiere autorización superior simulada y una fecha posterior.':text.includes('closed')?'El estado simulado de lista o jornada bloquea esta acción.':text.includes('already voided')?'La pesada ya tiene una anulación simulada.':'No se pudo registrar la operación de evaluación; revise motivo y datos.';
 return {ok:false,message};
}
export function adjustDemo(session:DemoSession,policy:DemoPolicy,amount:number,reason:string,id:string,at:string):SessionResult{
 const supply=session.snapshot.supplies[0];
 if(session.snapshot.weighings.length)return {ok:false,message:'El ajuste posterior a una pesada está pendiente de regla funcional.'};
 try{const next=adjustSyntheticLoad(session,session.snapshot.version,policy,{id,reason,occurred_at:at,purchase_line_id:supply.purchaseItemId,route_line_id:supply.routeLineId,adjusted:amount}) as DemoSession;resourceDemo(next);return {ok:true,session:next}}catch(error){return failure(error)}
}
export function recordProgramDemo(session:DemoSession,policy:DemoPolicy,reason:string,id:string,at:string):SessionResult{
 try{return {ok:true,session:captureSyntheticProgram(session,session.snapshot.version,policy,{id,reason,occurred_at:at}) as DemoSession}}catch(error){return failure(error)}
}
export function conciliateDemo(session:DemoSession,policy:DemoPolicy,assignmentId:string,release:number,capacity:number,reason:string,id:string,at:string):SessionResult{
 const a=session.snapshot.assignments.find(x=>x.id===assignmentId),d=session.snapshot.distributions.find(x=>x.id===a?.distributionId),matches=session.bindings.filter(x=>x.distributionId===d?.id),binding=matches.length===1?matches[0]:undefined,supply=planningDemo(session).supplies.find(x=>x.routeLineId===binding?.routeLineId);
 if(!a||!d||!binding||!supply)return {ok:false,message:'Seleccione una asignación con vínculo de ejemplo vigente.'};
 try{return {ok:true,session:conciliateSyntheticUnweighed(session,session.snapshot.version,policy,{id,reason,occurred_at:at,route_line_id:supply.routeLineId,purchase_line_id:supply.purchaseItemId,expected_adjusted:supply.adjusted,capacity,changes:[{assignment_id:a.id,source_revision:d.sourceRevision,release}]}) as DemoSession}}catch{return {ok:false,message:'Conciliación rechazada: revise bloqueo, referencia, pesada y cantidades de ejemplo.'}}
}
export function presenceDemo(session:DemoSession,policy:DemoPolicy,routeLineId:string,quantity:number,id:string,at:string):SessionResult{
 try{return {ok:true,session:recordSyntheticPresence(physicalScope(session),session.snapshot.version,policy,{id,reason:'Presencia ficticia observada',occurred_at:at,route_line_id:routeLineId,evidence_ref:'observacion-sintetica',quantity}) as DemoSession}}catch(error){return failure(error)}
}
export function redistributeDemo(session:DemoSession,policy:DemoPolicy,distributionId:string,routeLineId:string,reason:string,id:string,at:string):SessionResult{
 const source=session.snapshot.supplies.find(s=>s.routeLineId===routeLineId),matches=session.bindings.filter(b=>b.distributionId===distributionId),old=matches[0];
 if(matches.length!==1||!source||!old)return {ok:false,message:'Seleccione una distribución con saldo y una ruta ficticia.'};
 const bindings=session.bindings.map(b=>b.distributionId!==distributionId?b:{id:b.id,distributionId:b.distributionId,routeLineId,quantity:b.quantity,...(routeLineId===session.snapshot.supplies[1].routeLineId?{equivalenceId:'eq-ficticia-b'}:{})});
 try{return {ok:true,session:replaceSyntheticBindings(session,session.snapshot.version,policy,{id,reason,occurred_at:at},bindings,session.equivalences) as DemoSession}}catch(error){return failure(error)}
}
export function crossdockDemo(session:DemoSession,policy:DemoPolicy,assignmentId:string,quantity:number,scale:Scale,id:string,at:string):SessionResult{
 const assignment=session.snapshot.assignments.find(a=>a.id===assignmentId),bindings=session.bindings.filter(b=>b.distributionId===assignment?.distributionId);if(!assignment||bindings.length!==1)return {ok:false,message:'Origen de la asignación ambiguo o no disponible; no se registra la captura.'};const binding=bindings[0],presence=session.flow.presence.find(p=>(p as PhysicalEvent&{route_line_id:string}).route_line_id===binding.routeLineId);if(!presence)return {ok:false,message:'Confirme la presencia simulada de la ruta asignada antes de pesar.'};
 const event={id,reason:'Lectura de evaluación simulada',occurred_at:at,presence_id:presence.id,assignment_id:assignmentId,quantity,scale};
 try{return {ok:true,session:recordSyntheticCrossdock(physicalScope(session),session.snapshot.version,policy,event) as DemoSession}}
 catch(error){
  if(error instanceof Error&&error.message==='crossdock limit')try{return {ok:true,session:recordSyntheticExcessObservation(physicalScope(session),session.snapshot.version,policy,event) as DemoSession,observation:true}}catch(inner){return failure(inner)}
  return failure(error);
 }
}
export function requestReturnDemo(session:DemoSession,policy:DemoPolicy,originalId:string,warehouse:string,quantity:number,reason:string,id:string,at:string):SessionResult{
 try{return {ok:true,session:requestSyntheticReturn(physicalScope(session),session.snapshot.version,policy,{id,reason,occurred_at:at,original_weighing_id:originalId,warehouse_id:warehouse,quantity}) as DemoSession}}catch(error){return failure(error)}
}
export function physicalReturnDemo(session:DemoSession,policy:DemoPolicy,originalId:string,warehouse:string,quantity:number,reason:string,scale:Scale,id:string,at:string):SessionResult{
 try{return {ok:true,session:recordSyntheticPhysicalReturn(physicalScope(session),session.snapshot.version,policy,{id,reason,occurred_at:at,original_weighing_id:originalId,warehouse_id:warehouse,quantity,return_weighing_ref:'pesada-'+id,scale}) as DemoSession}}catch(error){return failure(error)}
}
export function receiveDemo(session:DemoSession,policy:DemoPolicy,reason:string,guide:boolean,id:string,at:string):SessionResult{
 if(session.events.receipts.some(item=>item.purchase_line_id===session.snapshot.supplies[0].purchaseItemId))return {ok:false,message:'La recepción ya fue marcada en esta evaluación.'};
 try{return {ok:true,session:recordSyntheticReceipt(session,session.snapshot.version,policy,{id,reason,occurred_at:at,purchase_line_id:session.snapshot.supplies[0].purchaseItemId,guide_reference:guide?'adjunto-local-simulado':null}) as DemoSession}}catch(error){return failure(error)}
}
export function voidDemo(session:DemoSession,policy:DemoPolicy,weighingId:string,reason:string,correctionDay:string,id:string,at:string):SessionResult{
 try{return {ok:true,session:voidSyntheticWeighing(session,session.snapshot.version,policy,{id,reason,occurred_at:at,voids_weighing_id:weighingId,correction_day:correctionDay||session.snapshot.day}) as DemoSession}}catch(error){return failure(error)}
}
