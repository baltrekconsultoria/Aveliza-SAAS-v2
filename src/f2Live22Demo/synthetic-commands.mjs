/* Fixture-only operations. No authentication, PIN, persistence or live use. */
import {evaluate,projectOperationalEvents,releaseAssignment,changeDistribution} from './evaluation-model.mjs';
const fail=m=>{throw new Error(m)};
const conciliationInternal=Symbol('conciliation-internal');
function validate(s,expected,ctx,operation,internal=false) {
 if(s?.simulation!==true||!s.snapshot||!s.events||!ctx||ctx.simulation!==true)fail('synthetic context required');
 evaluate(s.snapshot);projectOperationalEvents(s.snapshot,s.events);
 if(expected!==s.snapshot.version)fail('version conflict');
 if(typeof ctx.actor!=='string'||!ctx.actor.trim()||!Array.isArray(ctx.permissions)||!ctx.permissions.includes(operation))fail('permission denied');
 if(ctx.blocked===true)fail('operation blocked');
 if(!internal&&['program','redistribute','adjust_load'].includes(operation)&&s.conciliation_history?.some(x=>x.conflict==='open'))fail('open conflict blocks operation');
 if(!['open','closed'].includes(s.list_state)||!['open','closed'].includes(s.day_state))fail('state unknown');
}
function metadata(e,ctx) {
 if(!e||typeof e.id!=='string'||!e.id.trim()||typeof e.reason!=='string'||!e.reason.trim()||typeof e.occurred_at!=='string'||!Number.isFinite(Date.parse(e.occurred_at)))fail('event metadata invalid');
 if(e.actor!==undefined&&e.actor!==ctx.actor)fail('actor mismatch');
}
function result(s,kind,event) {
 const next=structuredClone(s);next.snapshot.version++;next.events[kind].push(event);
 projectOperationalEvents(next.snapshot,next.events);return next;
}
function civilDay(v) {
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v))return false;
 const d=new Date(v+'T00:00:00Z');return Number.isFinite(d.getTime())&&d.toISOString().slice(0,10)===v;
}
/* Deriva una copia de evaluación; no actualiza origen ni implica saldo físico.
   El evaluador no vincula distribuciones a una línea T1 ni comprueba su límite. */
export function projectSyntheticPlanning(s) {
 if(s?.simulation!==true||!s.snapshot||!s.events)fail('synthetic context required');
 evaluate(s.snapshot);projectOperationalEvents(s.snapshot,s.events);
 const next=structuredClone(s.snapshot),last=new Map();
 for(const e of s.events.adjustments) {
  const source=next.supplies.find(x=>x.routeLineId===e.route_line_id&&x.purchaseItemId===e.purchase_line_id);
  if(!source||e.original!==source.guide||!Number.isSafeInteger(e.revision)||e.revision<1||e.revision>s.snapshot.version||!Number.isSafeInteger(e.adjusted)||e.adjusted<0)fail('adjustment provenance invalid');
  const previous=last.get(source.routeLineId);
  if(previous&&e.revision<=previous.revision)fail('adjustment revision invalid');
  const expected=previous?previous.adjusted:source.adjusted;
  if(e.previous!==expected||e.difference!==e.adjusted-source.guide||e.change!==e.adjusted-expected)fail('adjustment chain invalid');
  last.set(source.routeLineId,e);
 }
 next.supplies=next.supplies.map(x=>({...x,adjusted:last.get(x.routeLineId)?.adjusted??x.adjusted}));
 return {snapshot:next,projection:evaluate(next),adjustment_history:structuredClone(s.events.adjustments),
  allocation_vs_supply:'not_validated',availability:'not_accredited'};
}
/* Resource linkage is fixture-only and requires exact certified identifiers,
   not labels. It limits planning capacity, never physical availability. */
export function evaluateSyntheticResources(s,bindings,equivalences) {
 const p=projectSyntheticPlanning(s),snap=p.snapshot;
 if(!Array.isArray(bindings)||!Array.isArray(equivalences))fail('resource bindings missing');
 const sums=new Map(),byDist=new Map(),seen=new Set();
 for(const b of bindings){
  if(!b||typeof b.id!=='string'||!b.id||seen.has(b.id))fail('duplicate binding');seen.add(b.id);
  const d=snap.distributions.find(x=>x.id===b.distributionId),src=snap.supplies.find(x=>x.routeLineId===b.routeLineId);
  if(!d||!src||!Number.isSafeInteger(b.quantity)||b.quantity<1)fail('binding invalid');
  if(!src.component||src.component!==d.component||src.unit!==d.unit||src.day!==d.day)fail('resource dimensions mismatch');
  const keyValid=k=>k&&['farm','bird','price_category','product'].every(x=>typeof k[x]==='string'&&k[x].trim());
  if(!keyValid(src.functionalKey)||!keyValid(d.functionalKey))fail('functional key missing');
  const sameKey=['farm','bird','price_category','product'].every(k=>src.functionalKey[k]===d.functionalKey[k]);
  const direct=src.product===d.product&&src.supplier===d.supplier&&sameKey;
  if(!direct){const e=equivalences.find(x=>x.id===b.equivalenceId);
   if(!e||e.simulation!==true||e.approved!==true||e.day!==snap.day||e.sourceProduct!==d.product||e.sourceSupplier!==d.supplier||e.targetProduct!==src.product||e.targetSupplier!==src.supplier||e.component!==d.component||e.unit!==d.unit||!keyValid(e.sourceKey)||!keyValid(e.targetKey)||!['farm','bird','price_category','product'].every(k=>e.sourceKey[k]===d.functionalKey[k]&&e.targetKey[k]===src.functionalKey[k]))fail('explicit equivalence required');
  }
  const sum=(sums.get(src.routeLineId)||0)+b.quantity,distributed=(byDist.get(d.id)||0)+b.quantity;
  if(!Number.isSafeInteger(sum)||!Number.isSafeInteger(distributed))fail('quantity overflow');
  sums.set(src.routeLineId,sum);byDist.set(d.id,distributed);
 }
 for(const d of snap.distributions)if((byDist.get(d.id)||0)!==d.quantity)fail('distribution binding incomplete');
 for(const x of snap.supplies)if((sums.get(x.routeLineId)||0)>x.adjusted)fail('planning capacity exceeded');
 return {coverage:'fixture_only',resources:snap.supplies.map(x=>({route_line_id:x.routeLineId,planned:x.guide,adjusted:x.adjusted,distributed:sums.get(x.routeLineId)||0,planning_remaining:x.adjusted-(sums.get(x.routeLineId)||0),received:'not_accredited',physical_availability:'not_accredited'}))};
}
export function replaceSyntheticBindings(s,expected,ctx,event,bindings,equivalences) {
 validate(s,expected,ctx,'redistribute');metadata(event,ctx);
 if(s.day_state==='closed'||s.list_state==='closed')fail('redistribution closed; rule pending');
 if(!Array.isArray(s.bindings)||!Array.isArray(s.equivalences))fail('existing bindings missing');
 evaluateSyntheticResources(s,s.bindings,s.equivalences);
 evaluateSyntheticResources(s,bindings,equivalences);
 const canonical=(rows,dist)=>JSON.stringify(rows.filter(x=>x.distributionId===dist).map(x=>[x.id,x.routeLineId,x.quantity,x.equivalenceId??null]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b))));
 const affected=s.snapshot.distributions.filter(d=>canonical(s.bindings,d.id)!==canonical(bindings,d.id)).map(d=>d.id);
 const assigned=new Set(s.snapshot.assignments.filter(a=>affected.includes(a.distributionId)).map(a=>a.id));
 if(s.snapshot.weighings.some(w=>assigned.has(w.assignmentId)))fail('redistribution after weighing requires reconciliation');
 if(s.snapshot.weighings.length&&JSON.stringify(s.equivalences)!==JSON.stringify(equivalences))fail('equivalence change after weighing requires reconciliation');
 const history=s.binding_history??[];if(!Array.isArray(history)||history.some(x=>x.id===event.id))fail('binding history invalid');
 const n=structuredClone(s);n.snapshot.version++;n.bindings=structuredClone(bindings);n.equivalences=structuredClone(equivalences);
 n.binding_history=[...structuredClone(history),{id:event.id,revision:n.snapshot.version,previous_revision:s.snapshot.version,
  day:s.snapshot.day,actor:ctx.actor,reason:event.reason,occurred_at:event.occurred_at,
  previous_bindings:structuredClone(s.bindings),bindings:structuredClone(bindings)}];return n;
}

/* Append a detached snapshot; caller persists atomically only in a future backend. */
export function captureSyntheticProgram(s,expected,ctx,event,internal) {
 validate(s,expected,ctx,'program',internal===conciliationInternal);metadata(event,ctx);
 if(s.day_state==='closed'||s.list_state==='closed')fail('program closed; rule pending');
 const history=s.program_history??[];if(!Array.isArray(history))fail('history invalid');
 if(history.some(x=>x.id===event.id))fail('duplicate revision id');
 for(let i=0;i<history.length;i++)if(!Number.isSafeInteger(history[i].revision)||history[i].day!==s.snapshot.day||history[i].revision>s.snapshot.version||(i&&history[i].revision<=history[i-1].revision)||history[i].previous_revision!==(i?history[i-1].revision:null))fail('history chain invalid');
 const next=structuredClone(s),revision=s.snapshot.version+1;
 const source_revisions=s.snapshot.demands.map(d=>({order_id:d.orderId,line_id:d.sourceLineId,component:d.component,revision:d.sourceRevision}));
 const row={id:event.id,revision,previous_revision:history.length?history[history.length-1].revision:null,day:s.snapshot.day,actor:ctx.actor,reason:event.reason,occurred_at:event.occurred_at,source_revisions,
  demand:structuredClone(s.snapshot.demands),distributions:structuredClone(s.snapshot.distributions),assignments:structuredClone(s.snapshot.assignments),sequences:structuredClone(s.snapshot.sequences??{zones:null,trucks:null,orders:null})};
 next.snapshot.version=revision;next.program_history=[...structuredClone(history),row];return next;
}
export function readSyntheticProgram(s,revision=null) {
 if(s?.simulation!==true||!Array.isArray(s.program_history))fail('history missing');
 const row=revision===null?s.program_history.at(-1):s.program_history.find(x=>x.revision===revision);
 if(!row)fail('revision missing');return structuredClone(row);
}
/* Atomic local proposal: only unweighed distributions on one fictional route.
   It does not grant access or establish physical availability. */
export function conciliateSyntheticUnweighed(s,expected,ctx,event) {
 validate(s,expected,ctx,'redistribute',true);metadata(event,ctx);
 if(ctx.role!=='weigher'||!ctx.permissions.includes('program')||s.day_state!=='open'||s.list_state!=='open'||ctx.later_movement!==false)fail('conciliation blocked');
 if(!Array.isArray(event.changes)||!event.changes.length||!Number.isSafeInteger(event.capacity)||event.capacity<0||!event.route_line_id||!event.purchase_line_id||!Number.isSafeInteger(event.expected_adjusted))fail('conciliation input invalid');
 if(new Set(event.changes.map(x=>x.assignment_id)).size!==event.changes.length)fail('duplicate assignment');
 const supply=projectSyntheticPlanning(s).snapshot.supplies.find(x=>x.routeLineId===event.route_line_id&&x.purchaseItemId===event.purchase_line_id);
 if(!supply||supply.adjusted!==event.expected_adjusted||event.capacity>supply.adjusted)fail('source version mismatch');
 const previous=(s.conciliation_history??[]).filter(x=>x.route_line_id===event.route_line_id&&x.conflict==='open').at(-1);
 if(previous&&previous.capacity!==event.capacity)fail('capacity observation requires review');
 evaluateSyntheticResources(s,s.bindings,s.equivalences);
 const before=s.bindings.filter(b=>b.routeLineId===supply.routeLineId).reduce((n,b)=>n+b.quantity,0);
 const deficit=Math.max(0,before-event.capacity);if(!deficit)fail('no deficit');
 let snap=structuredClone(s.snapshot),bindings=structuredClone(s.bindings);
 for(const c of event.changes){
  if(!c||!Number.isSafeInteger(c.release)||c.release<1||!c.assignment_id||!c.source_revision)fail('change invalid');
  const a=snap.assignments.find(x=>x.id===c.assignment_id&&x.state!=='cancelled'),d=snap.distributions.find(x=>x.id===a?.distributionId);
  const matches=bindings.filter(b=>b.distributionId===d?.id);
  if(!a||!d||d.sourceRevision!==c.source_revision||matches.length!==1||matches[0].routeLineId!==supply.routeLineId||c.release>=a.quantity||c.release>d.quantity)fail('reference invalid');
  if(snap.weighings.some(w=>snap.assignments.some(x=>x.id===w.assignmentId&&x.distributionId===d.id)))fail('weighed distribution blocked');
  snap=releaseAssignment(snap,snap.version,a.id,a.quantity-c.release);
  snap=changeDistribution(snap,snap.version,d.id,d.quantity-c.release);
  bindings=bindings.flatMap(b=>b.id!==matches[0].id?[b]:b.quantity===c.release?[]:[{...b,quantity:b.quantity-c.release}]);
 }
 const after=bindings.filter(b=>b.routeLineId===supply.routeLineId).reduce((n,b)=>n+b.quantity,0),remaining=Math.max(0,after-event.capacity);
 if(remaining>=deficit)fail('deficit not reduced');
 // Temporary intermediate versions are never published; one successful command is one revision.
 snap.version=s.snapshot.version;
 const candidate={...structuredClone(s),snapshot:snap,bindings};evaluateSyntheticResources(candidate,bindings,candidate.equivalences);
 const next=captureSyntheticProgram(candidate,expected,ctx,event,conciliationInternal);
 next.conciliation_history=[...structuredClone(s.conciliation_history??[]),{id:event.id,revision:next.snapshot.version,previous_revision:s.snapshot.version,day:s.snapshot.day,actor:ctx.actor,reason:event.reason,occurred_at:event.occurred_at,route_line_id:supply.routeLineId,capacity:event.capacity,before_deficit:deficit,after_deficit:remaining,conflict:'open',changes:structuredClone(event.changes),previous_bindings:structuredClone(s.bindings),bindings:structuredClone(bindings)}];
 return next;
}
export function adjustSyntheticLoad(s,expected,ctx,event) {
 validate(s,expected,ctx,'adjust_load');metadata(event,ctx);
 if(s.day_state==='closed'||s.list_state==='closed')fail('adjustment closed; rule pending');
 const supply=s.snapshot.supplies.find(x=>x.routeLineId===event.route_line_id&&x.purchaseItemId===event.purchase_line_id);
 if(!supply)fail('authorized supply line missing');
 if(!Number.isSafeInteger(event.adjusted)||event.adjusted<0)fail('invalid adjusted quantity');
 const prior=s.events.adjustments.filter(x=>x.route_line_id===event.route_line_id);
 const previous=prior.length?prior[prior.length-1].adjusted:supply.adjusted;
 return result(s,'adjustments',{id:event.id,actor:ctx.actor,reason:event.reason,occurred_at:event.occurred_at,
  purchase_line_id:supply.purchaseItemId,route_line_id:supply.routeLineId,original:supply.guide,
  previous,adjusted:event.adjusted,difference:event.adjusted-supply.guide,change:event.adjusted-previous,
  revision:s.snapshot.version+1});
}
export function recordSyntheticReceipt(s,expected,ctx,event) {
 validate(s,expected,ctx,'receive');metadata(event,ctx);
 if(s.day_state==='closed'||s.list_state==='closed')fail('receipt closed; rule pending');
 if(!s.snapshot.supplies.some(x=>x.purchaseItemId===event.purchase_line_id))fail('purchase line missing');
 if(!(event.guide_reference===null||(typeof event.guide_reference==='string'&&event.guide_reference.trim())))fail('guide reference invalid');
 return result(s,'receipts',{id:event.id,actor:ctx.actor,reason:event.reason,occurred_at:event.occurred_at,purchase_line_id:event.purchase_line_id,guide_reference:event.guide_reference});
}
export function voidSyntheticWeighing(s,expected,ctx,event) {
 validate(s,expected,ctx,'void_weighing');metadata(event,ctx);
 if(!s.snapshot.weighings.some(w=>w.id===event.voids_weighing_id))fail('weighing missing');
 if(s.events.corrections.some(e=>e.voids_weighing_id===event.voids_weighing_id))fail('already voided');
 if(s.flow?.returns?.some(e=>e.original_weighing_id===event.voids_weighing_id))fail('physical return requires reconciliation');
 if(s.day_state==='closed') {
  if(ctx.role!=='higher_authority'||ctx.synthetic_approval!=='higher_approved')fail('higher approval required');
  if(!civilDay(event.correction_day)||event.correction_day<=s.snapshot.day)fail('current correction day required');
 } else if(s.list_state==='closed'||ctx.later_movement===true) {
  if(ctx.role!=='logistics_supervisor'||ctx.synthetic_approval!=='supervisor_pin_simulated')fail('supervisor approval required');
 } else if(ctx.role!=='weigher')fail('weigher required');
 return result(s,'corrections',{id:event.id,actor:ctx.actor,reason:event.reason,occurred_at:event.occurred_at,voids_weighing_id:event.voids_weighing_id,correction_day:event.correction_day??s.snapshot.day,reconciliation:'pending'});
}
