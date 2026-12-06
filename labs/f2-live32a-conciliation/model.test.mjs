import test from 'node:test';
import assert from 'node:assert/strict';
import { FIXTURE_SCOPE,projectCoverage,createEvaluation,project,recordReading,observeCapacity,adjustUnweighed,confirmRecovery } from './model.mjs';

const ctx={mode:'synthetic_evaluation',permissions:{record_reading:true,observe_capacity:true,adjust_unweighed:true,confirm_recovery:true}};
const base=()=>createEvaluation({capacity:25,coverageScope:FIXTURE_SCOPE,allocations:[{id:'a',planned:15},{id:'b',planned:10}]});

test('coverage needs eligible explicit scope and includes weighed in capacity',()=>{
 assert.deepEqual(projectCoverage({assigned:25,weighed:10,capacity:20,scope:FIXTURE_SCOPE}),{pending:15,covered:10,uncovered:5,coverage:'synthetic'});
 for(const x of [{assigned:25,weighed:10,capacity:20},{assigned:25,weighed:10,capacity:null,scope:FIXTURE_SCOPE},{assigned:4,weighed:5,capacity:20,scope:FIXTURE_SCOPE},{assigned:25,weighed:10,capacity:9,scope:FIXTURE_SCOPE}]) assert.equal(projectCoverage(x).coverage,'unknown');
});
test('25 assigned, 10 weighed and capacity 20 exposes 10 covered / 5 uncovered',()=>{
 const start=base(); const weighed=recordReading(start,{eventId:'w1',assignmentId:'a',quantity:10},ctx);
 const conflict=observeCapacity(weighed,{eventId:'c1',capacity:20},ctx); const p=project(conflict);
 assert.deepEqual([p.planned,p.weighed,p.pending,p.covered,p.uncovered,p.status],[25,10,15,10,5,'conflict']);
 assert.equal(start.readings.length,0); assert.equal(weighed.capacity,25); assert.equal(conflict.readings[0].simulated,true);
 assert.throws(()=>{conflict.history[0].snapshot.allocations[0].planned=0},TypeError);
});
test('excess reading remains recorded, raises incident, coverage unknown and unrelated assignment stays editable',()=>{
 let s=base(); s=recordReading(s,{eventId:'w2',assignmentId:'a',quantity:16},ctx);
 assert.equal(s.readings[0].quantity,16); assert.equal(project(s).incidents[0].code,'WEIGHED_EXCEEDS_ASSIGNED'); assert.equal(project(s).covered,null);
 assert.throws(()=>adjustUnweighed(s,{eventId:'x',assignmentId:'a',planned:17},ctx),/incident/);
 const changed=adjustUnweighed(s,{eventId:'x2',assignmentId:'b',planned:8},ctx);
 assert.equal(changed.allocations[1].planned,8); assert.equal(changed.readings[0].quantity,16);
});
test('capacity below weighed is inconsistent and never erases evidence',()=>{
 let s=recordReading(base(),{eventId:'w',assignmentId:'a',quantity:10},ctx);
 s=observeCapacity(s,{eventId:'c',capacity:9},ctx);
 assert.equal(s.status,'inconsistent'); assert.equal(project(s).incidents.at(-1).code,'CAPACITY_BELOW_WEIGHED'); assert.equal(project(s).covered,null); assert.equal(s.readings[0].quantity,10);
});
test('independent locks and simulated permissions preserve weighed quantities',()=>{
 let s=createEvaluation({capacity:25,coverageScope:FIXTURE_SCOPE,allocations:[{id:'a',planned:10,locked:true},{id:'b',planned:10},{id:'c',planned:5}]});
 s=recordReading(s,{eventId:'w',assignmentId:'b',quantity:4},ctx);
 assert.throws(()=>adjustUnweighed(s,{eventId:'x1',assignmentId:'a',planned:10},ctx),/locked/);
 assert.throws(()=>adjustUnweighed(s,{eventId:'x2',assignmentId:'b',planned:3},ctx),/weighed/);
 assert.throws(()=>adjustUnweighed(s,{eventId:'x3',assignmentId:'b',planned:8},{mode:'synthetic_evaluation',permissions:{}}),/permission/);
 assert.throws(()=>adjustUnweighed(s,{eventId:'x4',assignmentId:'b',planned:8},ctx),/weighed/);
 const revised=adjustUnweighed(s,{eventId:'x5',assignmentId:'c',planned:3},ctx);
 assert.equal(project(revised).weighed,4); assert.equal(s.allocations[2].planned,5);
});
test('capacity recovery never clears an unresolved excess weighing incident',()=>{
 let s=recordReading(base(),{eventId:'w',assignmentId:'a',quantity:16},ctx);
 s=observeCapacity(s,{eventId:'low',capacity:20},ctx);
 s=observeCapacity(s,{eventId:'high',capacity:25},ctx);
 assert.equal(s.status,'recovery_pending');
 assert.throws(()=>confirmRecovery(s,{eventId:'confirm'},ctx),/unresolved weighing incident/);
 assert.equal(s.readings[0].quantity,16);assert.equal(project(s).incidents[0].code,'WEIGHED_EXCEEDS_ASSIGNED');
});
test('recovery requires explicit simulated confirmation and never restores previous planning',()=>{
 let s=observeCapacity(base(),{eventId:'c1',capacity:20},ctx);
 s=adjustUnweighed(s,{eventId:'change',assignmentId:'b',planned:5},ctx);
 assert.equal(s.status,'recovery_pending'); assert.equal(s.allocations[1].planned,5);
 s=observeCapacity(s,{eventId:'c2',capacity:25},ctx);
 assert.equal(s.status,'recovery_pending'); assert.throws(()=>adjustUnweighed(s,{eventId:'x',assignmentId:'b',planned:10},ctx),/confirmation/);
 assert.throws(()=>confirmRecovery(s,{eventId:'bad'},{mode:'synthetic_evaluation',permissions:{}}),/permission/);
 const final=confirmRecovery(s,{eventId:'ok'},ctx);
 assert.equal(final.status,'normal'); assert.equal(final.allocations[1].planned,5); assert.equal(final.history.length,4);
});
test('rejects duplicate event, wrong mode and invalid quantities without mutations',()=>{
 let s=recordReading(base(),{eventId:'w',assignmentId:'a',quantity:4},ctx);
 assert.throws(()=>observeCapacity(s,{eventId:'w',capacity:10},ctx),/duplicate/);
 assert.throws(()=>recordReading(s,{eventId:'w2',assignmentId:'a',quantity:1},{mode:'connected',permissions:{record_reading:true}}),/permission/);
 assert.throws(()=>observeCapacity(s,{eventId:'c',capacity:-1},ctx),/invalid/);
 assert.equal(s.readings.length,1);
});
test('synthetic day, list and subsequent-movement locks remain independent through recovery',()=>{
 for(const lock of ['dayClosed','listClosed','laterMovements']) {
  let s=createEvaluation({capacity:20,coverageScope:FIXTURE_SCOPE,allocations:[{id:'a',planned:25}],locks:{[lock]:true}});
  assert.equal(s.status,'conflict');
  assert.throws(()=>adjustUnweighed(s,{eventId:`blocked-${lock}`,assignmentId:'a',planned:20},ctx),/workflow lock/);
  s=observeCapacity(s,{eventId:`recovery-${lock}`,capacity:25},ctx);
  assert.equal(s.status,'recovery_pending');
  assert.throws(()=>adjustUnweighed(s,{eventId:`pending-${lock}`,assignmentId:'a',planned:20},ctx),/workflow lock/);
  const recovered=confirmRecovery(s,{eventId:`confirmed-${lock}`},ctx);
  assert.equal(recovered.status,'normal'); assert.equal(recovered.locks[lock],true);
  assert.equal(recovered.history[0].snapshot.locks[lock],true);
  assert.throws(()=>adjustUnweighed(recovered,{eventId:`still-blocked-${lock}`,assignmentId:'a',planned:20},ctx),/workflow lock/);
 }
});
test('unknown or null workflow locks are rejected instead of silently opened',()=>{
 assert.throws(()=>createEvaluation({capacity:0,allocations:[],locks:{dayClosed:null}}),/invalid locks/);
 assert.throws(()=>createEvaluation({capacity:0,allocations:[],locks:{newLock:true}}),/invalid locks/);
});
