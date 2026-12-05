import {adjustSyntheticLoad,captureSyntheticProgram,evaluateSyntheticResources,projectSyntheticPlanning,recordSyntheticReceipt,voidSyntheticWeighing} from './synthetic-commands.mjs';
import type {DemoState} from './model';

/** Isolated evaluation state; these controls are not authentication or authorization. */
type Adjustment={id:string;original:number;previous:number;adjusted:number;difference:number;revision:number;actor:string;reason:string;occurred_at:string};
export type DemoEvents={adjustments:Adjustment[];receipts:Array<{id:string;purchase_line_id:string;guide_reference:string|null;reason:string;actor:string;occurred_at:string}>;corrections:Array<{id:string;voids_weighing_id:string;reason:string;actor:string;occurred_at:string;correction_day:string;reconciliation:string}>};
export type ProgramRevision={id:string;revision:number;previous_revision:number|null;day:string;actor:string;reason:string;occurred_at:string;distributions:DemoState['distributions'];assignments:DemoState['assignments'];sequences:DemoState['sequences']};
export type DemoSession={simulation:true;snapshot:DemoState;events:DemoEvents;program_history:ProgramRevision[];list_state:'open'|'closed';day_state:'open'|'closed'};
export type DemoPolicy={simulation:true;actor:string;role:'weigher'|'logistics_supervisor'|'higher_authority';permissions:string[];blocked:boolean;later_movement:boolean;synthetic_approval?:'supervisor_pin_simulated'|'higher_approved'};
export type SessionResult={ok:true;session:DemoSession}|{ok:false;message:string};
export function initialSession(snapshot:DemoState):DemoSession{return {simulation:true,snapshot,events:{adjustments:[],receipts:[],corrections:[]},program_history:[],list_state:'open',day_state:'open'};}
export function planningDemo(session:DemoSession):DemoState{return projectSyntheticPlanning(session).snapshot as DemoState;}
/** Explicit fixture-only mapping: every distribution uses the one synthetic route line. */
export function resourceDemo(session:DemoSession){
 const routeLineId=session.snapshot.supplies[0].routeLineId;
 const bindings=session.snapshot.distributions.filter(d=>d.quantity>0).map(d=>({id:'fixture-'+d.id,distributionId:d.id,routeLineId,quantity:d.quantity}));
 return evaluateSyntheticResources(session,bindings,[]);
}
function failure(error:unknown):SessionResult{
 const text=error instanceof Error?error.message:'';
 const message=text.includes('version')?'La revisión cambió; vuelva a intentarlo.':text.includes('permission')||text.includes('blocked')?'Operación bloqueada por los permisos simulados.':text.includes('supervisor')?'Se requiere aprobación simulada de supervisión.':text.includes('higher')||text.includes('correction day')?'Se requiere autorización superior simulada y una fecha posterior.':text.includes('closed')?'El estado simulado de lista o jornada bloquea esta acción.':text.includes('already voided')?'La pesada ya tiene una anulación simulada.':'No se pudo registrar la operación de evaluación; revise motivo y datos.';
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
export function receiveDemo(session:DemoSession,policy:DemoPolicy,reason:string,guide:boolean,id:string,at:string):SessionResult{
 if(session.events.receipts.some(item=>item.purchase_line_id===session.snapshot.supplies[0].purchaseItemId))return {ok:false,message:'La recepción ya fue marcada en esta evaluación.'};
 try{return {ok:true,session:recordSyntheticReceipt(session,session.snapshot.version,policy,{id,reason,occurred_at:at,purchase_line_id:session.snapshot.supplies[0].purchaseItemId,guide_reference:guide?'adjunto-local-simulado':null}) as DemoSession}}catch(error){return failure(error)}
}
export function voidDemo(session:DemoSession,policy:DemoPolicy,weighingId:string,reason:string,correctionDay:string,id:string,at:string):SessionResult{
 try{return {ok:true,session:voidSyntheticWeighing(session,session.snapshot.version,policy,{id,reason,occurred_at:at,voids_weighing_id:weighingId,correction_day:correctionDay||session.snapshot.day}) as DemoSession}}catch(error){return failure(error)}
}
