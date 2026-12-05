/* Fixture-only operations. No authentication, PIN, persistence or live use. */
import {evaluate,projectOperationalEvents} from './evaluation-model.mjs';
const fail=m=>{throw new Error(m)};
function validate(s,expected,ctx,operation) {
 if(s?.simulation!==true||!s.snapshot||!s.events||!ctx||ctx.simulation!==true)fail('synthetic context required');
 evaluate(s.snapshot);projectOperationalEvents(s.snapshot,s.events);
 if(expected!==s.snapshot.version)fail('version conflict');
 if(typeof ctx.actor!=='string'||!ctx.actor.trim()||!Array.isArray(ctx.permissions)||!ctx.permissions.includes(operation))fail('permission denied');
 if(ctx.blocked===true)fail('operation blocked');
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
 if(s.day_state==='closed') {
  if(ctx.role!=='higher_authority'||ctx.synthetic_approval!=='higher_approved')fail('higher approval required');
  if(!civilDay(event.correction_day)||event.correction_day<=s.snapshot.day)fail('current correction day required');
 } else if(s.list_state==='closed'||ctx.later_movement===true) {
  if(ctx.role!=='logistics_supervisor'||ctx.synthetic_approval!=='supervisor_pin_simulated')fail('supervisor approval required');
 } else if(ctx.role!=='weigher')fail('weigher required');
 return result(s,'corrections',{id:event.id,actor:ctx.actor,reason:event.reason,occurred_at:event.occurred_at,voids_weighing_id:event.voids_weighing_id,correction_day:event.correction_day??s.snapshot.day,reconciliation:'pending'});
}
