import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evaluate,addAssignment,changeDistribution} from './evaluation-model.mjs';
const day='2026-12-02',component='male',unit='JABAS';
const fixture=()=>({simulation:true,day,version:1,
 supplies:[{id:'s1',day,unit,purchaseItemId:'purchase-line',routeLineId:'route-line-1',product:'p1',supplier:'v1',trailer:'t1',guide:30,adjusted:25,received:null}],
 demands:[{id:'d1',day,unit,component,sourceLineId:'line',sourceRevision:'rev1',orderId:'order',product:'p1',supplier:'v1',original:30}],
 distributions:[{id:'dist',day,unit,component,demandId:'d1',sourceRevision:'rev1',product:'p1',supplier:'v1',quantity:25}],
 assignments:[{id:'a1',day,unit,component,distributionId:'dist',truck:'truck1',quantity:15},{id:'a2',day,unit,component,distributionId:'dist',truck:'truck2',quantity:10}],
 weighings:[{id:'w1',day,unit,component,assignmentId:'a1',quantity:8},{id:'w2',day,unit,component,assignmentId:'a2',quantity:4}]});
test('30→25→30→25 + 5→15 + 10→two independent weighings',()=>{const x=evaluate(fixture());assert.deepEqual(x.supply[0],{id:'s1',purchaseItemId:'purchase-line',routeLineId:'route-line-1',guide:30,adjusted:25,received:null,availability:'not_accredited'});assert.deepEqual(x.demands[0],{id:'d1',original:30,distributed:25,unmet:5});assert.equal(x.distributions[0].unassigned,0);assert.deepEqual(x.assignments.map(a=>a.weighed),[8,4]);assert.equal(x.dispatched,'not_recorded');assert.equal(x.loaded,'not_recorded')});
test('no source demand overflow across distributors',()=>{const s=fixture();s.distributions.push({...s.distributions[0],id:'dist2',quantity:6});assert.throws(()=>evaluate(s),/demand exceeded/)});
test('no double assignment across trucks',()=>{const s=fixture();s.assignments.push({...s.assignments[0],id:'a3',quantity:1});assert.throws(()=>evaluate(s),/distribution exceeded/)});
test('no assumed unit, component, product or supplier substitution',()=>{for(const patch of [{unit:'UND'},{component:'female'},{product:'p2'},{supplier:'v2'},{sourceRevision:'rev2'},{day:'2026-12-01'}]){const s=fixture();Object.assign(s.distributions[0],patch);assert.throws(()=>evaluate(s))}});
test('quantity cannot coexist positive with M/H; M/H remain independent',()=>{const s=fixture();s.demands.push({...s.demands[0],id:'female',component:'female',original:3});assert.doesNotThrow(()=>evaluate(s));s.demands.push({...s.demands[0],id:'quantity',component:'quantity',original:1});assert.throws(()=>evaluate(s),/component conflict/)});
test('adjustment never proves reception',()=>{const s=fixture();s.supplies[0].received=25;assert.throws(()=>evaluate(s),/not accredited/)});
test('weighings stay separate and a discrepancy is visible',()=>{const s=fixture();s.weighings[0].quantity=17;const x=evaluate(s);assert.equal(x.assignments[0].weighed,17);assert.equal(x.assignments[0].variance,2);assert.equal(x.demands[0].unmet,5);assert.equal(x.dispatched,'not_recorded')});
test('duplicate event IDs rejected',()=>{const s=fixture();s.weighings.push({...s.weighings[0]});assert.throws(()=>evaluate(s),/duplicate/)});
test('stale sequential revision conflicts; not a concurrency test',()=>{const s=fixture();s.assignments=[];s.weighings=[];const a={id:'a',day,unit,component,distributionId:'dist',truck:'t',quantity:10};const next=addAssignment(s,1,a);assert.throws(()=>addAssignment(next,1,{...a,id:'b'}),/version conflict/)});
test('distribution change after weighing blocked pending policy',()=>assert.throws(()=>changeDistribution(fixture(),1,'dist',24),/requires decision/));
test('no synthetic run implicitly means real authorization',()=>{const s=fixture();delete s.simulation;assert.throws(()=>evaluate(s),/simulation/)});
test('a commercial component cannot be duplicated or replayed across revisions',()=>{for(const revision of ['rev1','rev2']){const s=fixture();s.demands.push({...s.demands[0],id:'d2',sourceRevision:revision});assert.throws(()=>evaluate(s),/duplicate commercial component|mixed source revisions/)}});
test('components from one source line cannot silently change product or supplier',()=>{const s=fixture();s.demands.push({...s.demands[0],id:'female',component:'female',supplier:'other',original:3});assert.throws(()=>evaluate(s),/source dimension mismatch/)});
test('invalid calendar dates are rejected',()=>{const s=fixture();s.day='2026-02-30';assert.throws(()=>evaluate(s),/day invalid/)});

test('duplicate route line rejected, same purchase item on distinct routes kept separate',()=>{const s=fixture();s.supplies.push({...s.supplies[0],id:'s2'});assert.throws(()=>evaluate(s),/duplicate/);s.supplies[1].routeLineId='route-line-2';s.supplies[1].trailer='t2';const x=evaluate(s);assert.equal(x.supply.length,2);assert.equal(x.supply[0].purchaseItemId,x.supply[1].purchaseItemId);assert.equal('purchaseTotal' in x,false)});
