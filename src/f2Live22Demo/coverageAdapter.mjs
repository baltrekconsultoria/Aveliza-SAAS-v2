// Demo-only projection. Never import from the connected application.
import {FIXTURE_SCOPE,projectCoverage} from '../../labs/f2-live32a-conciliation/model.mjs';

/** @returns {{status:'unknown'|'review',reason:string}|{status:'ready',assigned:number,weighed:number,baseline:number,pending:number,covered:number,uncovered:number,coverage:string}} */
export function projectDemoCoverage(session,routeId,attestedPresenceIds){
 const unknown=reason=>({status:'unknown',reason});
 if(session?.simulation!==true||!routeId||!Array.isArray(attestedPresenceIds))return unknown('Falta contexto sintético.');
 if(session.conciliation_history?.some(h=>h.route_line_id===routeId&&h.conflict==='open'))return {status:'review',reason:'Conflicto de capacidad abierto; cobertura pendiente de conciliación.'};
 const state=session.snapshot,flow=session.flow;
 if(!state||!flow||!Array.isArray(session.bindings))return unknown('No hay vínculos de evaluación.');
 const source=state.supplies.find(s=>s.routeLineId===routeId),presence=flow.presence.filter(p=>p.route_line_id===routeId);
 if(!source||source.unit!=='JABAS'||presence.length!==1||presence[0].unit!=='JABAS'||presence[0].status!=='fixture_confirmed')return unknown('Presencia de ejemplo pendiente o ambigua.');
 const p=presence[0];
 if(!attestedPresenceIds.includes(p.id))return unknown('Falta confirmar los supuestos de cobertura del ejemplo.');
 const bindings=session.bindings.filter(b=>b.routeLineId===routeId);
 const distributions=state.distributions.filter(d=>bindings.some(b=>b.distributionId===d.id));
 if(distributions.some(d=>d.unit!=='JABAS'||session.bindings.filter(b=>b.distributionId===d.id).length!==1||bindings.find(b=>b.distributionId===d.id)?.quantity!==d.quantity))return unknown('El vínculo de distribución con la ruta no es único.');
 const assigned=state.assignments.filter(a=>a.state!=='cancelled'&&distributions.some(d=>d.id===a.distributionId));
 if(!assigned.length||assigned.some(a=>a.unit!=='JABAS'))return unknown('No hay asignaciones elegibles para esta ruta de ejemplo.');
 const ids=new Set(assigned.map(a=>a.id));
 const weights=state.weighings.filter(w=>ids.has(w.assignmentId));
 const events=flow.crossdock.filter(e=>ids.has(e.assignment_id));
 if(weights.some(w=>w.unit!=='JABAS'||events.filter(e=>e.id===w.id&&e.presence_id===p.id&&e.quantity===w.quantity).length!==1)||events.length!==weights.length)return unknown('Las pesadas no están vinculadas de forma única a esta presencia.');
 const weightIds=new Set(weights.map(w=>w.id));
 if(session.events.corrections.some(c=>weightIds.has(c.voids_weighing_id))||flow.requests.some(r=>weightIds.has(r.original_weighing_id))||flow.returns.some(r=>weightIds.has(r.original_weighing_id)))return {status:'review',reason:'Corrección o devolución pendiente de conciliación.'};
 if(flow.observations.some(o=>ids.has(o.assignment_id)))return {status:'review',reason:'Hay una observación de exceso pendiente de revisión.'};
 if(assigned.some(a=>weights.filter(w=>w.assignmentId===a.id).reduce((sum,w)=>sum+w.quantity,0)>a.quantity))return {status:'review',reason:'Una asignación supera sus jabas previstas; requiere revisión.'};
 const assignedQty=assigned.reduce((sum,a)=>sum+a.quantity,0),weighed=weights.reduce((sum,w)=>sum+w.quantity,0);
 try{
  const result=projectCoverage({assigned:assignedQty,weighed,capacity:p.quantity,scope:FIXTURE_SCOPE});
  return result.coverage==='unknown'?unknown('Los importes son inconsistentes; revise las pesadas de ejemplo.'):{status:'ready',assigned:assignedQty,weighed,baseline:p.quantity,...result};
 }catch{return unknown('Los importes del ejemplo no son válidos.');}
}
