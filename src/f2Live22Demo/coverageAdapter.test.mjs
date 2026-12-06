import test from 'node:test';
import assert from 'node:assert/strict';
import {projectDemoCoverage} from './coverageAdapter.mjs';

function fixture(){return {simulation:true,snapshot:{supplies:[{routeLineId:'r',unit:'JABAS'}],distributions:[{id:'d',unit:'JABAS',quantity:25}],assignments:[{id:'a',distributionId:'d',unit:'JABAS',quantity:25}],weighings:[{id:'w',assignmentId:'a',unit:'JABAS',quantity:10}]},bindings:[{distributionId:'d',routeLineId:'r',quantity:25}],events:{corrections:[]},flow:{presence:[{id:'p',route_line_id:'r',unit:'JABAS',status:'fixture_confirmed',quantity:20}],crossdock:[{id:'w',assignment_id:'a',presence_id:'p',quantity:10}],requests:[],returns:[],observations:[]}};}
test('coverage remains a synthetic same-resource projection',()=>{
 const result=projectDemoCoverage(fixture(),'r',['p']);
 assert.deepEqual([result.assigned,result.weighed,result.pending,result.covered,result.uncovered],[25,10,15,10,5]);
});
test('unconfirmed scope, ambiguous binding and unlinked weighing do not produce a balance',()=>{
 const a=fixture();assert.equal(projectDemoCoverage(a,'r',[]).status,'unknown');
 a.bindings.push({distributionId:'d',routeLineId:'other',quantity:1});assert.equal(projectDemoCoverage(a,'r',['p']).status,'unknown');
 const b=fixture();b.flow.crossdock[0].presence_id='different';assert.equal(projectDemoCoverage(b,'r',['p']).status,'unknown');
 const c=fixture();c.snapshot.supplies[0].unit='UND';assert.equal(projectDemoCoverage(c,'r',['p']).status,'unknown');
});
test('corrections, returns and excess observations require review rather than calculation',()=>{
 for(const [kind,event] of [['corrections',{voids_weighing_id:'w'}],['requests',{original_weighing_id:'w'}],['returns',{original_weighing_id:'w'}],['observations',{assignment_id:'a'}]]){
  const s=fixture();(kind==='corrections'?s.events[kind]:s.flow[kind]).push(event);assert.equal(projectDemoCoverage(s,'r',['p']).status,'review');
 }
});
test('excess in one assignment is not concealed by another assignment',()=>{
 const s=fixture();s.snapshot.assignments=[{id:'a',distributionId:'d',unit:'JABAS',quantity:10},{id:'b',distributionId:'d',unit:'JABAS',quantity:15}];
 s.snapshot.weighings[0].quantity=11;s.flow.crossdock[0].quantity=11;
 assert.equal(projectDemoCoverage(s,'r',['p']).status,'review');
});
test('open capacity conflict prevents reuse of an older presence as coverage',()=>{
 const s=fixture();s.conciliation_history=[{route_line_id:'r',conflict:'open'}];
 assert.equal(projectDemoCoverage(s,'r',['p']).status,'review');
});
