'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {QACustomerEmptyAttestation}=require('./empty-certification-qa.cjs');
const make=allowedRecorderCapacities=>new QACustomerEmptyAttestation({allowedRecorderCapacities});
const grant=(capacity='CHOFER',active=true,actorId='fake-driver',sourceLoadId='C-001')=>
  ({actorId,capacity,active,sourceLoadId,action:'EMPTY_CONFIRMATION_RECORD'});
const record=(more={})=>({
  requestKey:'QA-REQ-1',sourceLoadId:'C-001',recordedBy:'fake-driver',
  capacity:'CHOFER',grant:grant(),returned:true,
  clientPhysicallyCertified:true,certifierLabel:'Fictitious customer representative',
  certifiedAt:'2026-11-20T15:00:00Z',note:'',...more
});
const decision=(more={})=>({
  sourceLoadId:'C-001',nextLoadId:'C-002',sourceReturned:true,
  sourceBalanceLines:[{productId:'P',condition:'QA_COND_A',provenance:'QA_ORIGIN_1',crates:0,birds:0}],
  sourceReconciliationVerified:true,singleRemainderDestination:true,
  auxiliaryApproval:{loadId:'C-002',capacity:'AUXILIAR',action:'DEPARTURE_APPROVE',active:true},
  ...more
});

test('historical rejected alternatives are simulated: Auxiliary-only and Chofer-only',()=>{
  const aux=make(['AUXILIAR']);
  const driver=make(['CHOFER']);
  assert.throws(()=>aux.record(record()),/not authorized/);
  assert.throws(()=>driver.record(record({
    recordedBy:'fake-auxiliary',capacity:'AUXILIAR',grant:grant('AUXILIAR',true,'fake-auxiliary')
  })),/not authorized/);
  assert.equal(aux.events().length,0);
  assert.equal(driver.events().length,0);
});

test('both candidates may record in the exploratory QA policy when explicitly granted',()=>{
  const e=make(['AUXILIAR','CHOFER']);
  const a=record();
  const result=e.record(a);
  assert.equal(result.sourceLoadId,'C-001');
  assert.equal(result.certifierLabel,'Fictitious customer representative');
  assert.equal(result.recordedBy,'fake-driver');
  assert.notEqual(result.certifierLabel,result.recordedBy);
  assert.equal(e.get('C-001'),result);
  assert.equal(e.events().length,1);
  assert.equal(e.record(a),result); // server idempotency expectation
  assert.equal(e.events().length,1);
  assert.throws(()=>e.record({...a,certifierLabel:'Different fictitious contact'}),/key changed payload/);
  assert.throws(()=>e.record({...a,requestKey:'QA-REQ-OTHER'}),/already has an attestation/);
});

test('a distinct Auxiliary may capture under the explicitly configured QA policy',()=>{
  const e=make(['AUXILIAR']);
  const r=e.record(record({
    requestKey:'QA-AUX-1',recordedBy:'fake-auxiliary',capacity:'AUXILIAR',
    grant:grant('AUXILIAR',true,'fake-auxiliary')
  }));
  assert.equal(r.recordedBy,'fake-auxiliary');
  assert.equal(r.certifierLabel,'Fictitious customer representative');
});

test('only customer physical attestation and returned load can be recorded',()=>{
 const e=make(['CHOFER']);
 assert.throws(()=>e.record(record({returned:false})),/must have returned/);
 assert.throws(()=>e.record(record({clientPhysicallyCertified:false})),/physical client certification/);
 assert.throws(()=>e.record(record({certifierLabel:' '})),/missing certification fields/);
 assert.throws(()=>e.record(record({certifiedAt:'invalid'})),/date/);
 assert.equal(e.events().length,0);
});

test('a recorder cannot spoof an inactive grant, other load or transfer permission',()=>{
 const e=make(['CHOFER']);
 assert.throws(()=>e.record(record({grant:grant('CHOFER',false)})),/permission denied/);
 assert.throws(()=>e.record(record({grant:grant('CHOFER',true,'fake-driver','C-OTHER')})),/permission denied/);
 assert.throws(()=>e.record(record({grant:{...grant(),action:'TRANSFER_RECORD'}})),/permission denied/);
 assert.throws(()=>e.record(record({recordedBy:'fake-other'})),/permission denied/);
 assert.equal(e.events().length,0);
});

test('client certification, two-magnitude reconciliation and departure approval are distinct',()=>{
 const e=make(['CHOFER']);
 assert.deepEqual(e.departureReadiness(decision()).reasons,['client_empty_certificate_missing']);
 e.record(record());
 assert.equal(e.departureReadiness(decision()).eligible,true);
 assert.deepEqual(e.departureReadiness(decision({
   sourceBalanceLines:[{productId:'P',condition:'QA_COND_A',provenance:'QA_ORIGIN_1',crates:0,birds:1}]
 })).reasons,['source_has_unresolved_balance']);
 assert.deepEqual(e.departureReadiness(decision({
   sourceBalanceLines:[{productId:'P',condition:'QA_COND_A',provenance:'QA_ORIGIN_1',crates:1,birds:0}]
 })).reasons,['source_has_unresolved_balance']);
 assert.deepEqual(e.departureReadiness(decision({sourceReconciliationVerified:false})).reasons,['not_reconciled']);
 assert.deepEqual(e.departureReadiness(decision({singleRemainderDestination:false})).reasons,['remainder_destination_not_unique']);
 assert.deepEqual(e.departureReadiness(decision({auxiliaryApproval:null})).reasons,['auxiliary_approval_missing']);
 assert.deepEqual(e.departureReadiness(decision({auxiliaryApproval:{
    loadId:'C-002',capacity:'CHOFER',action:'DEPARTURE_APPROVE',active:true
 }})).reasons,['auxiliary_approval_missing']);
 assert.deepEqual(e.departureReadiness(decision({sourceReturned:false})).reasons,['source_not_returned']);
 assert.equal(e.events().length,1);
 assert.equal(e.events()[0].event,'CLIENT_PHYSICAL_EMPTY_ATTESTATION_RECORDED');
});

test('a certification record itself has no authorization or weighing side effects',()=>{
 const e=make(['CHOFER']);
 const r=e.record(record());
 assert.equal('approvedBy' in r,false);
 assert.equal('departureApproval' in r,false);
 assert.equal('weighingId' in r,false);
 assert.equal('stockAdjustment' in r,false);
 assert.equal(e.events().filter(x=>x.event==='DEPARTURE_APPROVED'||x.event==='PHYSICAL_TRANSFER'||x.event==='WEIGHING').length,0);
});


test('P02 CONFIRMED default policy: either Auxiliary or Driver records client certificate on their load',()=>{
 const driverRecorder=new QACustomerEmptyAttestation();
 const auxRecorder=new QACustomerEmptyAttestation();
 const d=driverRecorder.record(record({requestKey:'QA-DRIVER-CONFIRMED'}));
 const a=auxRecorder.record(record({
   requestKey:'QA-AUX-CONFIRMED',
   sourceLoadId:'C-002',recordedBy:'fake-auxiliary',capacity:'AUXILIAR',
   grant:grant('AUXILIAR',true,'fake-auxiliary','C-002')
 }));
 assert.equal(d.recordedBy,'fake-driver');
 assert.equal(a.recordedBy,'fake-auxiliary');
 assert.equal(d.certifierLabel,'Fictitious customer representative');
 assert.equal(a.certifierLabel,'Fictitious customer representative');
 // Neither receipt by itself grants Auxiliar departure permission.
 assert.deepEqual(driverRecorder.departureReadiness(decision({
   auxiliaryApproval:null
 })).reasons,['auxiliary_approval_missing']);
 assert.deepEqual(driverRecorder.departureReadiness(decision({
   sourceBalanceLines:[{productId:'P',condition:'QA_COND_A',provenance:'QA_ORIGIN_1',crates:1,birds:0}]
 })).reasons,['source_has_unresolved_balance']);
 assert.equal(driverRecorder.events().length,1);
 assert.equal(auxRecorder.events().length,1);
});

test('P02 CONFIRMED: no universal Driver or Auxiliary grant outside their source load',()=>{
 const qa=new QACustomerEmptyAttestation();
 assert.throws(()=>qa.record(record({
   requestKey:'QA-WRONG-LOAD',
   grant:grant('CHOFER',true,'fake-driver','C-002')
 })),/permission denied/);
 assert.throws(()=>qa.record(record({
   requestKey:'QA-INACTIVE',
   grant:grant('CHOFER',false,'fake-driver','C-001')
 })),/permission denied/);
 assert.throws(()=>qa.record(record({
   requestKey:'QA-FORGED-ADMIN',
   capacity:'ADMINISTRADOR',
   grant:grant('ADMINISTRADOR',true,'fake-driver','C-001')
 })),/not authorized/);
 assert.equal(qa.events().length,0);
});
