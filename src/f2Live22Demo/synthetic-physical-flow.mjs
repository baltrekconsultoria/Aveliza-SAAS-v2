/* Demo only: fixture authorization is not real authorization or physical proof. */
import {evaluate,recordWeighing} from './evaluation-model.mjs';
import {evaluateSyntheticResources,projectSyntheticPlanning} from './synthetic-commands.mjs';
const fail=m=>{throw new Error(m)};
function check(s,expected,ctx,operation,event) {
 if(s?.simulation!==true||ctx?.simulation!==true||!s.snapshot||!s.flow)fail('synthetic context required');
 evaluate(s.snapshot);
 if(expected!==s.snapshot.version)fail('version conflict');
 if(!ctx.actor||!Array.isArray(ctx.permissions)||!ctx.permissions.includes(operation)||ctx.blocked===true)fail('permission denied');
 if(!event?.id||!event.reason||!event.occurred_at||!Number.isFinite(Date.parse(event.occurred_at)))fail('event metadata invalid');
 for(const k of ['presence','crossdock','requests','returns'])if(!Array.isArray(s.flow[k]))fail('flow missing');
 if(Object.values(s.flow).flat().some(x=>x.id===event.id))fail('duplicate event');
}
const positive=n=>Number.isSafeInteger(n)&&n>0;
function stableScale(scale) {
 if(!scale||scale.stable!==true||typeof scale.reading_id!=='string'||!scale.reading_id.trim()||typeof scale.scale_id!=='string'||!scale.scale_id.trim()||typeof scale.origin!=='string'||!scale.origin.trim()||!['gross_g','tare_g','net_g'].every(k=>Number.isSafeInteger(scale[k])&&scale[k]>=0)||scale.gross_g<scale.tare_g||scale.net_g!==scale.gross_g-scale.tare_g)fail('stable scale reading required');
}
function append(s,kind,e) {const n=structuredClone(s);n.snapshot.version++;n.flow[kind].push(e);return n;}
export function recordSyntheticPresence(s,expected,ctx,e) {
 check(s,expected,ctx,'confirm_presence',e);
 const source=projectSyntheticPlanning(s).snapshot.supplies.find(x=>x.routeLineId===e.route_line_id);
 if(!source||!e.evidence_ref||!positive(e.quantity)||e.quantity>source.adjusted)fail('presence evidence invalid');
 if(s.flow.presence.some(x=>x.route_line_id===e.route_line_id))fail('presence already recorded; adjustment policy pending');
 return append(s,'presence',{...e,actor:ctx.actor,status:'fixture_confirmed',unit:'JABAS'});
}
export function recordSyntheticCrossdock(s,expected,ctx,e) {
 check(s,expected,ctx,'crossdock',e);
 const presence=s.flow.presence.find(x=>x.id===e.presence_id),assignment=s.snapshot.assignments.find(x=>x.id===e.assignment_id);
 if(!presence||!assignment||!positive(e.quantity)||!Array.isArray(s.bindings)||!Array.isArray(s.equivalences))fail('crossdock evidence invalid');
 const scale=e.scale;stableScale(scale);
 if([...s.flow.crossdock,...s.flow.returns,...(s.flow.observations??[])].some(x=>x.scale?.reading_id===scale.reading_id))fail('scale reading already used');
 evaluateSyntheticResources(s,s.bindings,s.equivalences);
 const bindings=s.bindings.filter(b=>b.distributionId===assignment.distributionId&&b.routeLineId===presence.route_line_id);
 if(!bindings.length)fail('crossdock binding missing');
 const routeUsed=s.flow.crossdock.filter(x=>x.presence_id===presence.id).reduce((a,x)=>a+x.quantity,0);
 const distUsed=s.flow.crossdock.filter(x=>x.presence_id===presence.id&&x.distribution_id===assignment.distributionId).reduce((a,x)=>a+x.quantity,0);
 const assignmentUsed=s.snapshot.weighings.filter(x=>x.assignmentId===assignment.id).reduce((a,x)=>a+x.quantity,0);
 if(routeUsed+e.quantity>presence.quantity||distUsed+e.quantity>bindings.reduce((a,x)=>a+x.quantity,0)||assignmentUsed+e.quantity>assignment.quantity)fail('crossdock limit');
 const n=structuredClone(s);n.snapshot=recordWeighing(s.snapshot,expected,{id:e.id,day:s.snapshot.day,unit:assignment.unit,component:assignment.component,assignmentId:assignment.id,quantity:e.quantity,scale:structuredClone(scale),grossKg:scale.gross_g/1000,tareKg:scale.tare_g/1000,origin:scale.origin,capturedAt:e.occurred_at,scaleId:scale.scale_id});
 n.flow.crossdock.push({...e,actor:ctx.actor,distribution_id:assignment.distributionId,receipt_and_exit:'fixture_linked',stock_created:false});return n;
}
export function recordSyntheticExcessObservation(s,expected,ctx,e) {
 check(s,expected,ctx,'crossdock',e);stableScale(e.scale);
 if([...s.flow.crossdock,...s.flow.returns,...(s.flow.observations??[])].some(x=>x.scale?.reading_id===e.scale.reading_id))fail('scale reading already used');
 const presence=s.flow.presence.find(x=>x.id===e.presence_id),a=s.snapshot.assignments.find(x=>x.id===e.assignment_id);
 if(!presence||!a||!positive(e.quantity)||!Array.isArray(s.bindings)||!Array.isArray(s.equivalences))fail('crossdock evidence invalid');
 evaluateSyntheticResources(s,s.bindings,s.equivalences);
 const links=s.bindings.filter(b=>b.distributionId===a.distributionId&&b.routeLineId===presence.route_line_id);
 if(!links.length)fail('crossdock binding missing');
 const used=s.snapshot.weighings.filter(x=>x.assignmentId===a.id).reduce((v,x)=>v+x.quantity,0);
 const routeUsed=s.flow.crossdock.filter(x=>x.presence_id===presence.id).reduce((v,x)=>v+x.quantity,0);
 const distUsed=s.flow.crossdock.filter(x=>x.presence_id===presence.id&&x.distribution_id===a.distributionId).reduce((v,x)=>v+x.quantity,0);
 const remaining=Math.min(a.quantity-used,presence.quantity-routeUsed,links.reduce((v,x)=>v+x.quantity,0)-distUsed);
 if(e.quantity<=remaining)fail('not an excess observation');
 const n=structuredClone(s);n.snapshot.version++;n.flow.observations??=[];
 n.flow.observations.push({...e,actor:ctx.actor,status:'review_required',execution:'not_performed',allowed_remaining:remaining});return n;
}
export function requestSyntheticReturn(s,expected,ctx,e) {
 check(s,expected,ctx,'request_return',e);
 if(!s.flow.crossdock.some(x=>x.id===e.original_weighing_id)||!e.warehouse_id||!positive(e.quantity))fail('return request invalid');
 return append(s,'requests',{...e,actor:ctx.actor,status:'requested',replenishes:false});
}
export function recordSyntheticPhysicalReturn(s,expected,ctx,e) {
 check(s,expected,ctx,'record_return',e);
 const original=s.flow.crossdock.find(x=>x.id===e.original_weighing_id);
 if(!original||!e.warehouse_id||!e.return_weighing_ref||!positive(e.quantity))fail('physical return evidence invalid');
 stableScale(e.scale);
 if([...s.flow.crossdock,...s.flow.returns,...(s.flow.observations??[])].some(x=>x.scale?.reading_id===e.scale.reading_id))fail('scale reading already used');
 if(s.events?.corrections?.some(x=>x.voids_weighing_id===original.id))fail('original weighing voided');
 const prior=s.flow.returns.filter(x=>x.original_weighing_id===original.id).reduce((a,x)=>a+x.quantity,0);
 if(prior+e.quantity>original.quantity)fail('return exceeds original');
 if(s.flow.returns.some(x=>x.return_weighing_ref===e.return_weighing_ref))fail('duplicate return weighing');
 return append(s,'returns',{...e,actor:ctx.actor,status:'fixture_weighed',original_unchanged:true,replenishment:'fixture_event_only'});
}
