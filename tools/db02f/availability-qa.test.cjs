'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {QADispositionLedger,DISPOSITION,REVIEW_ACTIONS}=require('./availability-qa.cjs');

const standard={loadId:'C-001-QA',productId:'P',sourceType:'INITIAL'};
const pA={...standard,id:'lot-a',condition:'QA_CONDITION_A',provenance:'QA_ORIGIN_1',crates:10,birds:180};
const pReturn={...standard,id:'lot-return',sourceType:'RETURN',condition:'QA_CONDITION_B',provenance:'QA_CUSTOMER_RETURN',crates:5,birds:80};
const qA={...standard,id:'lot-q',productId:'Q',condition:'QA_CONDITION_A',provenance:'QA_ORIGIN_2',crates:2,birds:40};
const grant=(actorId,loadId,action,active=true,functionalCapacity='AUXILIAR')=>({actorId,loadId,action,active,functionalCapacity});
const review=(lotId,action,version,requestKey,actorId='qa-reviewer',permissionLoad='C-001-QA')=>({
  lotId,action,expectedVersion:version,requestKey,actorId,
  reason:'QA documented review '+requestKey,
  grant:grant(actorId,permissionLoad,action)
});

test('recording returned merchandise does not auto-enable commercial availability',()=>{
 const ledger=new QADispositionLedger();
 ledger.register(pA);
 ledger.register(pReturn);
 ledger.register(qA);
 const state=ledger.totals('C-001-QA','P');
 assert.deepEqual(state.total,{crates:15,birds:260});
 assert.deepEqual(state.available,{crates:0,birds:0});
 assert.deepEqual(state.pending,{crates:15,birds:260});
 assert.equal(Object.keys(state.byConditionAndOrigin).length,2);
 assert.deepEqual(ledger.totals('C-001-QA','Q').total,{crates:2,birds:40});
});

test('review changes commercial allocation only, never physical stock or origin/condition',()=>{
 const ledger=new QADispositionLedger();
 ledger.register(pA);ledger.register(pReturn);
 const release=ledger.review(review('lot-a',REVIEW_ACTIONS.RELEASE,1,'review-a'));
 assert.equal(release.disposition,DISPOSITION.AVAILABLE);
 assert.equal(release.version,2);
 assert.equal(release.crates,10);
 assert.equal(release.birds,180);
 let totals=ledger.totals('C-001-QA','P');
 assert.deepEqual(totals.total,{crates:15,birds:260});
 assert.deepEqual(totals.available,{crates:10,birds:180});
 assert.deepEqual(totals.pending,{crates:5,birds:80});
 assert.equal(ledger.viewLot('lot-return').sourceType,'RETURN');
 assert.equal(ledger.viewLot('lot-return').provenance,'QA_CUSTOMER_RETURN');
 assert.equal(ledger.viewLot('lot-return').condition,'QA_CONDITION_B');
 assert.equal(ledger.events().filter(x=>x.event==='COMMERCIAL_DISPOSITION_REVIEWED').length,1);
 assert.equal(ledger.events().filter(x=>x.event==='PHYSICAL_TRANSFER').length,0);
});

test('explicit permission on same load and exact action is required; a role name is insufficient',()=>{
 const ledger=new QADispositionLedger();
 ledger.register(pReturn);
 assert.throws(()=>ledger.review({...review('lot-return',REVIEW_ACTIONS.RELEASE,1,'r1'),grant:{role:'administrator'}}),/permission denied/);
 assert.throws(()=>ledger.review({...review('lot-return',REVIEW_ACTIONS.RELEASE,1,'r2'),grant:grant('qa-reviewer','OTHER_LOAD',REVIEW_ACTIONS.RELEASE)}),/permission denied/);
 assert.throws(()=>ledger.review({...review('lot-return',REVIEW_ACTIONS.RELEASE,1,'r3'),grant:grant('qa-reviewer','C-001-QA',REVIEW_ACTIONS.RESTRICT)}),/permission denied/);
 assert.throws(()=>ledger.review({...review('lot-return',REVIEW_ACTIONS.RELEASE,1,'r4'),grant:grant('qa-reviewer','C-001-QA',REVIEW_ACTIONS.RELEASE,false)}),/permission denied/);
 assert.equal(ledger.viewLot('lot-return').version,1);
 assert.deepEqual(ledger.totals('C-001-QA','P').available,{crates:0,birds:0});
});

test('returned merchandise may become available only after explicit reviewed release',()=>{
 const ledger=new QADispositionLedger();ledger.register(pReturn);
 ledger.review(review('lot-return',REVIEW_ACTIONS.RESTRICT,1,'restrict'));
 assert.equal(ledger.totals('C-001-QA','P').restricted.birds,80);
 assert.equal(ledger.totals('C-001-QA','P').available.birds,0);
 ledger.review(review('lot-return',REVIEW_ACTIONS.RELEASE,2,'approved-release'));
 assert.deepEqual(ledger.totals('C-001-QA','P').available,{crates:5,birds:80});
 assert.deepEqual(ledger.totals('C-001-QA','P').total,{crates:5,birds:80});
 const trace=ledger.events().filter(x=>x.event==='COMMERCIAL_DISPOSITION_REVIEWED');
 assert.equal(trace.length,2);
 assert.equal(trace[0].to,DISPOSITION.RESTRICTED);
 assert.equal(trace[1].from,DISPOSITION.RESTRICTED);
 assert.equal(trace[1].to,DISPOSITION.AVAILABLE);
});

test('idempotency and stale versions avoid repeated review or silent override',()=>{
 const ledger=new QADispositionLedger();ledger.register(pReturn);
 const args=review('lot-return',REVIEW_ACTIONS.RELEASE,1,'same');
 const a=ledger.review(args),b=ledger.review(args);
 assert.deepEqual(a,b);
 assert.equal(ledger.events().filter(x=>x.event==='COMMERCIAL_DISPOSITION_REVIEWED').length,1);
 assert.throws(()=>ledger.review({...args,reason:'Different reason for same key'}),/idempotency key/);
 assert.throws(()=>ledger.review(review('lot-return',REVIEW_ACTIONS.RESTRICT,1,'stale')),/stale review version/);
 assert.equal(ledger.viewLot('lot-return').version,2);
});

test('invalid measurements and missing provenance/condition are rejected',()=>{
 const ledger=new QADispositionLedger();
 assert.throws(()=>ledger.register({...pA,crates:-1}),/invalid crates/);
 assert.throws(()=>ledger.register({...pA,birds:10.5}),/invalid birds/);
 assert.throws(()=>ledger.register({...pA,condition:''}),/missing condition/);
 assert.throws(()=>ledger.register({...pA,provenance:''}),/missing provenance/);
 assert.throws(()=>ledger.register({...pA,crates:0,birds:0}),/both magnitudes zero/);
 ledger.register(pA);
 assert.throws(()=>ledger.register(pA),/already registered/);
 assert.throws(()=>ledger.review({...review('lot-a',REVIEW_ACTIONS.RELEASE,1,'short'),reason:''}),/reason required/);
});

test('commercial review cannot make returned origin disappear, falsify kilograms or approve departure',()=>{
 const ledger=new QADispositionLedger();ledger.register(pReturn);
 const before=ledger.totals('C-001-QA','P');
 ledger.review(review('lot-return',REVIEW_ACTIONS.RELEASE,1,'go-sale'));
 const after=ledger.totals('C-001-QA','P');
 assert.deepEqual(after.total,before.total);
 assert.equal(ledger.viewLot('lot-return').provenance,'QA_CUSTOMER_RETURN');
 assert.equal('weightKg' in ledger.viewLot('lot-return'),false);
 assert.equal('departureApproved' in ledger.viewLot('lot-return'),false);
 assert.equal(ledger.events().some(x=>x.event==='WEIGHING'),false);
});

console.log('DB02F tests load: all fixtures and conditions are synthetic; no physical stock or production writes.');


test('CONFIRMED: a return cannot inherit availability even from the same product and condition',()=>{
 const ledger=new QADispositionLedger();
 const initial={...pA,id:'initial-approved',condition:'QA_SAME'};
 const returned={...pReturn,id:'returned-same-condition',condition:'QA_SAME'};
 ledger.register(initial);
 ledger.review(review('initial-approved',REVIEW_ACTIONS.RELEASE,1,'review-initial'));
 ledger.register(returned);
 const totals=ledger.totals('C-001-QA','P');
 assert.deepEqual(totals.total,{crates:15,birds:260});
 assert.deepEqual(totals.available,{crates:10,birds:180});
 assert.deepEqual(totals.pending,{crates:5,birds:80});
 assert.equal(ledger.viewLot('returned-same-condition').disposition,DISPOSITION.PENDING);
 assert.equal(ledger.viewLot('returned-same-condition').sourceType,'RETURN');
 assert.equal(ledger.viewLot('returned-same-condition').provenance,'QA_CUSTOMER_RETURN');
 assert.equal(ledger.events().filter(x=>x.event==='COMMERCIAL_DISPOSITION_REVIEWED').length,1);
});


test('CONFIRMED: Auxiliary and Administrator may each release a returned lot with scoped authorization',()=>{
 const ledger=new QADispositionLedger();
 const auxLot={...pReturn,id:'return-auxiliary'};
 const adminLot={...pReturn,id:'return-administrator',provenance:'QA_RETURN_ADMIN'};
 ledger.register(auxLot);ledger.register(adminLot);
 const auxArgs=review('return-auxiliary',REVIEW_ACTIONS.RELEASE,1,'aux-release','qa-auxiliary');
 const adminArgs=review('return-administrator',REVIEW_ACTIONS.RELEASE,1,'admin-release','qa-administrator');
 adminArgs.grant=grant('qa-administrator','C-001-QA',REVIEW_ACTIONS.RELEASE,true,'ADMINISTRADOR');
 assert.equal(ledger.review(auxArgs).disposition,DISPOSITION.AVAILABLE);
 assert.equal(ledger.review(adminArgs).disposition,DISPOSITION.AVAILABLE);
 assert.deepEqual(ledger.totals('C-001-QA','P').available,{crates:10,birds:160});
 assert.equal(ledger.events().filter(x=>x.event==='COMMERCIAL_DISPOSITION_REVIEWED').length,2);
 assert.equal(ledger.events().some(x=>x.event==='PHYSICAL_TRANSFER'||x.event==='WEIGHING'),false);
});

test('CONFIRMED: driver or viewer functional capacity cannot commercially release returned stock',()=>{
 const ledger=new QADispositionLedger();
 ledger.register({...pReturn,id:'return-protected'});
 const base=review('return-protected',REVIEW_ACTIONS.RELEASE,1,'driver-release','qa-driver');
 for(const [name,capacity] of [['driver','CHOFER'],['viewer','QA_VIEWER'],['unknown','UNKNOWN']]){
  assert.throws(()=>ledger.review({
   ...base,requestKey:'attempt-'+name,actorId:'qa-'+name,
   grant:grant('qa-'+name,'C-001-QA',REVIEW_ACTIONS.RELEASE,true,capacity)
  }),/permission denied/);
 }
 assert.deepEqual(ledger.totals('C-001-QA','P').available,{crates:0,birds:0});
 assert.equal(ledger.viewLot('return-protected').disposition,DISPOSITION.PENDING);
 assert.equal(ledger.viewLot('return-protected').version,1);
 assert.equal(ledger.events().filter(x=>x.event==='COMMERCIAL_DISPOSITION_REVIEWED').length,0);
});


test('CONFIRMED: direct release requires no separate inspection or second approval',()=>{
 const ledger=new QADispositionLedger();
 const one={...pReturn,id:'direct-aux-return'};
 const two={...pReturn,id:'direct-admin-return',provenance:'QA_OTHER_RETURN'};
 ledger.register(one);ledger.register(two);
 const priorEvents=ledger.events();
 assert.equal(priorEvents.length,2);
 assert.ok(priorEvents.every(e=>e.event==='LOT_RECORDED'));
 // Exactly one review() call performs evaluation and release; no
 // inspection-id, control record, external authorizer or second signature.
 const aux=review('direct-aux-return',REVIEW_ACTIONS.RELEASE,1,'direct-aux','qa-aux');
 const admin=review('direct-admin-return',REVIEW_ACTIONS.RELEASE,1,'direct-admin','qa-admin');
 admin.grant=grant('qa-admin','C-001-QA',REVIEW_ACTIONS.RELEASE,true,'ADMINISTRADOR');
 assert.ok(!('inspectionId' in aux));
 assert.ok(!('secondApprover' in admin));
 assert.equal(ledger.review(aux).disposition,DISPOSITION.AVAILABLE);
 assert.equal(ledger.review(admin).disposition,DISPOSITION.AVAILABLE);
 const releases=ledger.events().filter(e=>e.event==='COMMERCIAL_DISPOSITION_REVIEWED');
 assert.equal(releases.length,2);
 assert.deepEqual(new Set(releases.map(e=>e.actorId)),new Set(['qa-aux','qa-admin']));
 assert.ok(releases.every(e=>e.from===DISPOSITION.PENDING));
 assert.ok(releases.every(e=>e.to===DISPOSITION.AVAILABLE));
 assert.ok(releases.every(e=>e.reason.length>=8));
 assert.ok(!ledger.events().some(e=>['INSPECTION','WEIGHING','CONTROL','DEPARTURE_APPROVED','PHYSICAL_TRANSFER'].includes(e.event)));
 assert.deepEqual(ledger.totals('C-001-QA','P').total,{crates:10,birds:160});
 assert.deepEqual(ledger.totals('C-001-QA','P').available,{crates:10,birds:160});
 const replay=ledger.review(aux);
 assert.equal(replay.version,2);
 assert.equal(ledger.events().filter(e=>e.event==='COMMERCIAL_DISPOSITION_REVIEWED').length,2);
});
