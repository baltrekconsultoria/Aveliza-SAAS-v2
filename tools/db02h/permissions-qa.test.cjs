'use strict';
const {test}=require('node:test');
const a=require('node:assert/strict');
const {QAT2PermissionManager,ACTIONS,ROLES}=require('./permissions-qa.cjs');
const AT='2026-11-20T14:00:00Z',LATER='2026-11-20T15:00:00Z',NEXT='2026-11-20T16:00:00Z';
const baseUsers=[
 {id:'admin-t2',appRole:'administrator',active:true,canManageT2:true,duties:['ADMINISTRADOR']},
 {id:'admin-other',appRole:'administrator',active:true,canManageT2:false,duties:['ADMINISTRADOR']},
 // The buyer appRole for this fictitious Auxiliar is a placeholder ONLY.
 // It does NOT approve a real mapping of Auxiliar -> buyer.
 {id:'aux-qa',appRole:'buyer',active:true,canManageT2:false,duties:['AUXILIAR']},
 {id:'aux-qa2',appRole:'t1_programmer',active:true,canManageT2:false,duties:['AUXILIAR']},
 {id:'driver-qa',appRole:'driver',active:true,canManageT2:false,duties:['CHOFER']},
 {id:'driver-other',appRole:'driver',active:true,canManageT2:false,duties:['CHOFER']},
 {id:'viewer-qa',appRole:'qa_viewer',active:true,canManageT2:false,duties:[]}
];
const qa=()=>new QAT2PermissionManager({users:baseUsers,loads:['C-001','C-002','C-003']});
const grant=(subjectId,action,loadId='C-001',more={})=>({
 verifiedManagerId:'admin-t2',subjectId,action,loadId,
 at:AT,reason:'QA approved T2 scoped assignment',
 requestKey:'assign-'+subjectId+'-'+action+'-'+loadId,...more
});
const revoke=(grantId,more={})=>({
 verifiedManagerId:'admin-t2',grantId,reason:'QA explicit permission revocation',
 at:LATER,requestKey:'revoke-'+grantId,...more
});
const can=(q,verifiedActorId,action,loadId='C-001',at=LATER)=>
 q.authorize({verifiedActorId,action,loadId,at});

test('P06 retains the five actual app_role enum values with NO auxiliar role',()=>{
 const q=qa();
 a.deepEqual(q.listExistingRoles(),['administrator','buyer','t1_programmer','driver','qa_viewer']);
 a.equal(q.listExistingRoles().includes('auxiliar'),false);
 a.deepEqual(ACTIONS,['transfer.record','empty.record','return.release','departure.approve']);
});

test('active designated administrator manages grants; arbitrary role is not management authority',()=>{
 const q=qa();
 a.throws(()=>q.grant(grant('driver-qa','transfer.record','C-001',{
   verifiedManagerId:'admin-other'})),/management permission denied/);
 a.throws(()=>q.grant(grant('driver-qa','transfer.record','C-001',{
   verifiedManagerId:'driver-qa'})),/management permission denied/);
 a.throws(()=>q.grant(grant('driver-qa','transfer.record','C-001',{
   verifiedManagerId:'viewer-qa'})),/management permission denied/);
 a.equal(q.audit().length,0);
 const g=q.grant(grant('driver-qa','transfer.record'));
 a.equal(g.loadId,'C-001');
 a.equal(q.audit().length,1);
 a.equal(q.audit()[0].type,'GRANTED');
 a.equal(q.audit()[0].actorId,'admin-t2');
});

test('transfer and empty capture work only with independent grants for Auxiliar or Chofer',()=>{
 const q=qa();
 q.grant(grant('driver-qa','transfer.record'));
 a.equal(can(q,'driver-qa','transfer.record').allowed,true);
 a.equal(can(q,'driver-qa','empty.record').allowed,false);
 q.grant(grant('driver-qa','empty.record'));
 a.equal(can(q,'driver-qa','empty.record').allowed,true);
 q.grant(grant('aux-qa','empty.record'));
 a.equal(can(q,'aux-qa','empty.record').allowed,true);
 a.equal(can(q,'aux-qa','transfer.record').allowed,false);
 a.equal(can(q,'driver-other','empty.record').allowed,false);
});

test('Chofer cannot be granted release or departure, nor QA viewer any T2 operational action',()=>{
 const q=qa();
 a.throws(()=>q.grant(grant('driver-qa','return.release')),/subject lacks eligible verified function/);
 a.throws(()=>q.grant(grant('driver-qa','departure.approve')),/subject lacks eligible verified function/);
 a.throws(()=>q.grant(grant('viewer-qa','transfer.record')),/subject lacks eligible verified function/);
 a.throws(()=>q.grant(grant('viewer-qa','empty.record')),/subject lacks eligible verified function/);
 a.equal(q.audit().length,0);
});

test('without a trusted next-load event, C-001 permissions never silently affect C-002',()=>{
 const q=qa();
 q.grant(grant('aux-qa','departure.approve','C-002'));
 q.grant(grant('driver-qa','empty.record','C-001'));
 a.equal(can(q,'aux-qa','departure.approve','C-002').allowed,true);
 a.equal(can(q,'aux-qa','departure.approve','C-001').allowed,false);
 a.equal(can(q,'driver-qa','departure.approve','C-002').allowed,false);
 a.equal(can(q,'driver-qa','empty.record','C-002').allowed,false);
 a.equal(can(q,'driver-qa','empty.record','C-001').allowed,true);
});

test('Auxiliar and Administrator release return only when explicitly granted the load',()=>{
 const q=qa();
 q.grant(grant('aux-qa','return.release'));
 q.grant(grant('admin-t2','return.release','C-002'));
 a.equal(can(q,'aux-qa','return.release').allowed,true);
 a.equal(can(q,'admin-t2','return.release','C-002').allowed,true);
 a.equal(can(q,'admin-t2','return.release','C-001').allowed,false);
 a.equal(can(q,'admin-other','return.release','C-002').allowed,false);
 a.equal(can(q,'aux-qa','return.release','C-002').allowed,false);
});

test('management role does not automatically grant other operational actions',()=>{
 const q=qa();
 for(const action of ACTIONS)a.equal(can(q,'admin-t2',action).allowed,false);
 a.throws(()=>q.grant(grant('admin-t2','departure.approve')),/subject lacks eligible verified function/);
 a.throws(()=>q.grant(grant('admin-t2','transfer.record')),/subject lacks eligible verified function/);
 a.equal(q.audit().length,0);
});

test('grants cannot target nonexistent load, wildcard load, unknown action, or unrecognized app role',()=>{
 const q=qa();
 a.throws(()=>q.grant(grant('aux-qa','empty.record','*')),/invalid assignment fields|load does not exist/);
 a.throws(()=>q.grant(grant('aux-qa','empty.record','C-999')),/load does not exist/);
 a.throws(()=>q.grant(grant('aux-qa','permissions.manage')),/unknown\/privileged T2 action/);
 a.throws(()=>q.grant(grant('aux-qa','correction.approve')),/unknown\/privileged T2 action/);
 a.throws(()=>new QAT2PermissionManager({users:[{
  id:'bad',appRole:'auxiliar',active:true,canManageT2:false,duties:['AUXILIAR']
 }],loads:['C-001']}),/invalid QA profile/);
});

test('revocation stops future operations while preserving immutable grant/revoke audit',()=>{
 const q=qa();
 const g=q.grant(grant('driver-qa','empty.record'));
 a.equal(can(q,'driver-qa','empty.record').allowed,true);
 a.throws(()=>q.revoke(revoke(g.id,{verifiedManagerId:'driver-qa'})),/management permission denied/);
 const revoked=q.revoke(revoke(g.id));
 a.equal(revoked.revokedBy,'admin-t2');
 a.equal(can(q,'driver-qa','empty.record').allowed,false);
 a.deepEqual(q.audit().map(x=>x.type),['GRANTED','REVOKED']);
 a.equal(q.audit()[0].grantId,q.audit()[1].grantId);
 a.equal(q.audit()[1].reason,'QA explicit permission revocation');
});

test('profile inactivity and duty removal immediately disable newly checked access in QA',()=>{
 const q=qa();
 q.grant(grant('aux-qa','departure.approve','C-002'));
 a.equal(can(q,'aux-qa','departure.approve','C-002').allowed,true);
 q.simulateTrustedProfileStateForQA('aux-qa',{active:false});
 a.equal(can(q,'aux-qa','departure.approve','C-002').allowed,false);
 q.simulateTrustedProfileStateForQA('aux-qa',{active:true,duties:[]});
 a.equal(can(q,'aux-qa','departure.approve','C-002').allowed,false);
 q.simulateTrustedProfileStateForQA('aux-qa',{duties:['AUXILIAR']});
 a.equal(can(q,'aux-qa','departure.approve','C-002').allowed,true);
});

test('manager account made inactive cannot grant/revoke even after previously authorized',()=>{
 const q=qa();
 const g=q.grant(grant('driver-qa','empty.record'));
 q.simulateTrustedProfileStateForQA('admin-t2',{active:false});
 a.throws(()=>q.grant(grant('driver-other','empty.record')),/management permission denied/);
 a.throws(()=>q.revoke(revoke(g.id)),/management permission denied/);
 a.equal(can(q,'driver-qa','empty.record').allowed,true);
});

test('time expiration blocks new actions; a new explicit grant may then be issued',()=>{
 const q=qa();
 q.grant(grant('driver-qa','transfer.record','C-001',{
   validUntil:LATER
 }));
 a.equal(can(q,'driver-qa','transfer.record','C-001',AT).allowed,true);
 a.equal(can(q,'driver-qa','transfer.record','C-001',LATER).allowed,false);
 const second=q.grant(grant('driver-qa','transfer.record','C-001',{
  at:NEXT,validUntil:null,requestKey:'new-grant-after-expiry'
 }));
 a.ok(second.id);
 a.equal(can(q,'driver-qa','transfer.record','C-001',NEXT).allowed,true);
});

test('duplicate grant/revoke requests are idempotent, payload mismatch always rejected',()=>{
 const q=qa();
 const p=grant('aux-qa','return.release');
 const a1=q.grant(p),a2=q.grant(p);
 a.deepEqual(a1,a2);
 a.equal(q.audit().length,1);
 a.throws(()=>q.grant({...p,action:'empty.record'}),/idempotency request has different payload/);
 a.throws(()=>q.grant({...p,requestKey:'different-key'}),/active duplicate grant/);
 const r1=q.revoke(revoke(a1.id)),r2=q.revoke(revoke(a1.id));
 a.deepEqual(r1,r2);
 a.equal(q.audit().length,2);
 a.throws(()=>q.revoke(revoke(a1.id,{reason:'different reason'})),/idempotency request has different payload/);
 a.throws(()=>q.revoke(revoke(a1.id,{requestKey:'new-key'})),/already revoked/);
});

test('browser-like action/role spoofing cannot bypass trusted test fixture profile',()=>{
 const q=qa();
 q.grant(grant('driver-qa','empty.record'));
 // Extra "role" and "actor" hints are ignored; only verifiedActorId from
 // the trusted TEST harness is used by this simulated check.
 const forged=q.authorize({
  verifiedActorId:'driver-other',action:'empty.record',loadId:'C-001',at:LATER,
  role:'administrator',actorId:'driver-qa',user_metadata:{duty:'AUXILIAR'}
 });
 a.equal(forged.allowed,false);
 a.equal(can(q,'driver-qa','empty.record').allowed,true);
 a.equal(can(q,'viewer-qa','empty.record').allowed,false);
});

test('audit/results are copies and cannot be mutated to grant new access',()=>{
 const q=qa();
 const g=q.grant(grant('aux-qa','empty.record'));
 const audit=q.audit(),list=q.listGrants();
 audit[0].actorId='forged';list[0].subjectId='viewer-qa';g.subjectId='viewer-qa';
 a.equal(q.audit()[0].actorId,'admin-t2');
 a.equal(q.listGrants()[0].subjectId,'aux-qa');
 a.equal(can(q,'viewer-qa','empty.record').allowed,false);
});


// NEW 2026-11-20 CLIENT DECISION: a legitimate same-truck next load
// automatically carries forward the active, driver-eligible T2 permissions.
// The source/target and fleet assignment below are TEST FIXTURES. No JWT/RLS.
const qaTransition=(changes={})=>new QAT2PermissionManager({
 users:baseUsers,loads:['C-001','C-002','C-003'],
 loadTransitions:[{
  sourceLoadId:'C-001',targetLoadId:'C-002',
  sourceFleetUnitId:'TRUCK-1',targetFleetUnitId:'TRUCK-1',
  ...(changes.transition||{})
 }],
 driverFleetAssignments:[
  {subjectId:'driver-qa',fleetUnitId:'TRUCK-1',active:true},
  {subjectId:'driver-other',fleetUnitId:'TRUCK-2',active:true},
  ...(changes.assignments||[])
 ]
});
const inherit=(q,more={})=>q.inheritDriverGrantsOnNextLoad({
 sourceLoadId:'C-001',targetLoadId:'C-002',requestKey:'create-c002',
 at:LATER,...more
});

test('P06 CONFIRMED: assigned driver automatically inherits BOTH active permissions for C-002',()=>{
 const q=qaTransition();
 q.grant(grant('driver-qa','transfer.record'));
 q.grant(grant('driver-qa','empty.record'));
 const result=inherit(q);
 a.deepEqual(result.map(g=>g.action).sort(),['empty.record','transfer.record']);
 a.ok(result.every(g=>g.inheritedFromLoadId==='C-001'&&g.loadId==='C-002'));
 a.ok(result.every(g=>g.managerId==='QA_SYSTEM_NEXT_LOAD'));
 a.equal(can(q,'driver-qa','transfer.record','C-001').allowed,true);
 a.equal(can(q,'driver-qa','empty.record','C-002').allowed,true);
 a.equal(can(q,'driver-qa','transfer.record','C-002').allowed,true);
 a.equal(can(q,'driver-qa','departure.approve','C-002').allowed,false);
 a.equal(can(q,'driver-qa','return.release','C-002').allowed,false);
 a.equal(q.audit().filter(e=>e.type==='INHERITED').length,2);
 a.equal(q.audit().filter(e=>e.type==='GRANTED').length,2);
});

test('automatic inheritance requires a verified next load on the SAME TRUCK',()=>{
 const q=qaTransition();
 q.grant(grant('driver-qa','transfer.record'));
 a.throws(()=>inherit(q,{targetLoadId:'C-003'}),/unverified next-load relationship/);
 a.throws(()=>inherit(q,{sourceLoadId:'C-003'}),/unverified next-load relationship/);
 const wrongTruck=qaTransition({transition:{targetFleetUnitId:'TRUCK-9'}});
 wrongTruck.grant(grant('driver-qa','transfer.record'));
 a.throws(()=>inherit(wrongTruck),/truck changed between loads/);
 a.equal(can(wrongTruck,'driver-qa','transfer.record','C-002').allowed,false);
});

test('only active driver assigned to source/target truck gets inherited access',()=>{
 const q=qaTransition();
 q.grant(grant('driver-qa','empty.record'));
 q.grant(grant('driver-other','empty.record'));
 q.grant(grant('aux-qa','departure.approve'));
 q.grant(grant('admin-t2','return.release'));
 const created=inherit(q);
 a.deepEqual(created.map(g=>g.subjectId),['driver-qa']);
 a.equal(can(q,'driver-qa','empty.record','C-002').allowed,true);
 a.equal(can(q,'driver-other','empty.record','C-002').allowed,false);
 a.equal(can(q,'aux-qa','departure.approve','C-002').allowed,false);
 a.equal(can(q,'admin-t2','return.release','C-002').allowed,false);
});

test('pre-revoked or expired source permissions are not inherited',()=>{
 const q=qaTransition();
 const g=q.grant(grant('driver-qa','empty.record'));
 q.revoke(revoke(g.id,{at:'2026-11-20T14:30:00Z'}));
 q.grant(grant('driver-qa','transfer.record','C-001',{
  validUntil:'2026-11-20T14:30:00Z'
 }));
 a.deepEqual(inherit(q),[]);
 a.equal(can(q,'driver-qa','empty.record','C-002').allowed,false);
 a.equal(can(q,'driver-qa','transfer.record','C-002').allowed,false);
 a.equal(q.audit().filter(e=>e.type==='INHERITED').length,0);
});

test('inherited permissions preserve original expiry, they never reset the clock',()=>{
 const q=qaTransition();
 q.grant(grant('driver-qa','transfer.record','C-001',{validUntil:NEXT}));
 const inherited=inherit(q);
 a.equal(inherited.length,1);
 a.equal(inherited[0].validUntil,NEXT);
 a.equal(can(q,'driver-qa','transfer.record','C-002',LATER).allowed,true);
 a.equal(can(q,'driver-qa','transfer.record','C-002',NEXT).allowed,false);
});

test('an inactive or unassigned driver gains no permissions on the next load',()=>{
 const q=qaTransition();
 q.grant(grant('driver-qa','transfer.record'));
 q.simulateTrustedProfileStateForQA('driver-qa',{active:false});
 a.deepEqual(inherit(q),[]);
 const q2=new QAT2PermissionManager({
  users:baseUsers,loads:['C-001','C-002'],
  loadTransitions:[{
   sourceLoadId:'C-001',targetLoadId:'C-002',
   sourceFleetUnitId:'TRUCK-1',targetFleetUnitId:'TRUCK-1'
  }],
  driverFleetAssignments:[] // driver was unassigned
 });
 q2.grant(grant('driver-qa','empty.record'));
 a.deepEqual(inherit(q2),[]);
});

test('retries, including a different request key, never duplicate inherited grants',()=>{
 const q=qaTransition();
 q.grant(grant('driver-qa','empty.record'));
 const first=inherit(q);
 const second=inherit(q);
 a.deepEqual(second,first);
 a.throws(()=>inherit(q,{sourceLoadId:'C-999'}),/idempotency request has different payload/);
 const third=inherit(q,{requestKey:'other-next-load-delivery'});
 a.deepEqual(third,[]);
 a.equal(q.listGrants().filter(g=>g.loadId==='C-002'&&g.action==='empty.record').length,1);
 a.equal(q.audit().filter(e=>e.type==='INHERITED').length,1);
});

test('revocation of inherited target grant blocks C-002 without rewriting C-001 historical grant',()=>{
 const q=qaTransition();
 q.grant(grant('driver-qa','transfer.record'));
 const copy=inherit(q)[0];
 q.revoke(revoke(copy.id));
 a.equal(can(q,'driver-qa','transfer.record','C-002').allowed,false);
 a.equal(can(q,'driver-qa','transfer.record','C-001').allowed,true);
 a.deepEqual(q.audit().map(x=>x.type),['GRANTED','INHERITED','REVOKED']);
});

test('inheritance does not require a manual Administrator grant per next load',()=>{
 const q=qaTransition();
 q.grant(grant('driver-qa','transfer.record'));
 const grantsBefore=q.audit().filter(e=>e.type==='GRANTED').length;
 const copy=inherit(q);
 a.equal(copy.length,1);
 a.equal(q.audit().filter(e=>e.type==='GRANTED').length,grantsBefore);
 a.equal(q.audit().filter(e=>e.type==='INHERITED').length,1);
 a.equal(q.audit().find(e=>e.type==='INHERITED').actorId,'QA_SYSTEM_NEXT_LOAD');
});


// DB02J: these two revocation scopes are TI DESIGN CANDIDATES, not confirmed
// business rules. All data and load links below are synthetic.
const qaThree=()=>new QAT2PermissionManager({
 users:baseUsers,
 loads:['C-001','C-002','C-003'],
 loadTransitions:[
  {sourceLoadId:'C-001',targetLoadId:'C-002',sourceFleetUnitId:'TRUCK-1',targetFleetUnitId:'TRUCK-1'},
  {sourceLoadId:'C-002',targetLoadId:'C-003',sourceFleetUnitId:'TRUCK-1',targetFleetUnitId:'TRUCK-1'}
 ],
 driverFleetAssignments:[{subjectId:'driver-qa',fleetUnitId:'TRUCK-1',active:true}]
});
const chain=(q)=>{
 const root=q.grant(grant('driver-qa','transfer.record'));
 const to2=q.inheritDriverGrantsOnNextLoad({
  sourceLoadId:'C-001',targetLoadId:'C-002',requestKey:'new-c002',at:LATER
 })[0];
 const to3=q.inheritDriverGrantsOnNextLoad({
  sourceLoadId:'C-002',targetLoadId:'C-003',requestKey:'new-c003',at:NEXT
 })[0];
 return {root,to2,to3};
};
const AFTER='2026-11-20T17:00:00Z';
const POST='2026-11-20T18:00:00Z';
const subtree=(rootGrantId,more={})=>({
 verifiedManagerId:'admin-t2',rootGrantId,
 requestKey:'revoke-branch-'+rootGrantId,
 reason:'QA proposed global security revocation',
 at:AFTER,...more
});

test('DB02J proposed subtree revocation blocks a 3-load driver grant lineage',()=>{
 const q=qaThree(),c=chain(q);
 a.equal(can(q,'driver-qa','transfer.record','C-003',AFTER).allowed,true);
 const affected=q.revokeInheritedSubtree(subtree(c.root.id));
 a.equal(affected.length,3);
 a.deepEqual(affected.map(g=>g.loadId),['C-001','C-002','C-003']);
 for(const loadId of ['C-001','C-002','C-003']){
  a.equal(can(q,'driver-qa','transfer.record',loadId,POST).allowed,false);
 }
 a.equal(q.audit().filter(e=>e.type==='REVOKED_SUBTREE').length,3);
 a.deepEqual(new Set(q.audit().filter(e=>e.type==='REVOKED_SUBTREE').map(e=>e.rootGrantId)),
   new Set([c.root.id]));
});

test('DB02J proposed scoped revocation removes only C-002 grant, leaving C-001/C-003 history separate',()=>{
 const q=qaThree(),c=chain(q);
 q.revoke(revoke(c.to2.id,{at:AFTER}));
 a.equal(can(q,'driver-qa','transfer.record','C-001',POST).allowed,true);
 a.equal(can(q,'driver-qa','transfer.record','C-002',POST).allowed,false);
 a.equal(can(q,'driver-qa','transfer.record','C-003',POST).allowed,true);
 a.deepEqual(q.audit().filter(e=>e.type==='REVOKED').map(e=>e.grantId),[c.to2.id]);
});

test('DB02J ancestor global revoke leaves unrelated manually granted action untouched',()=>{
 const q=qaThree(),c=chain(q);
 q.grant(grant('driver-qa','empty.record','C-003'));
 q.revokeInheritedSubtree(subtree(c.root.id));
 a.equal(can(q,'driver-qa','transfer.record','C-003',POST).allowed,false);
 a.equal(can(q,'driver-qa','empty.record','C-003',POST).allowed,true);
});

test('DB02J revocation replay is idempotent, payload change rejected and non-manager denied',()=>{
 const q=qaThree(),c=chain(q);
 a.throws(()=>q.revokeInheritedSubtree(subtree(c.root.id,{
  verifiedManagerId:'driver-qa'
 })),/management permission denied/);
 const first=q.revokeInheritedSubtree(subtree(c.root.id));
 const second=q.revokeInheritedSubtree(subtree(c.root.id));
 a.deepEqual(first,second);
 a.equal(q.audit().filter(e=>e.type==='REVOKED_SUBTREE').length,3);
 a.throws(()=>q.revokeInheritedSubtree(subtree(c.root.id,{
  reason:'Different global revocation'
 })),/idempotency request has different payload/);
 a.throws(()=>q.revokeInheritedSubtree(subtree(c.root.id,{
  requestKey:'different-event-key'
 })),/ancestor already revoked/);
});

test('DB02J driver loses inherited C-002 access when verified fleet assignment is withdrawn',()=>{
 const q=qaThree();
 q.grant(grant('driver-qa','empty.record'));
 q.inheritDriverGrantsOnNextLoad({
  sourceLoadId:'C-001',targetLoadId:'C-002',requestKey:'new-c002',at:LATER
 });
 a.equal(can(q,'driver-qa','empty.record','C-002',NEXT).allowed,true);
 q.simulateTrustedDriverAssignmentForQA('driver-qa','TRUCK-1',false);
 a.equal(can(q,'driver-qa','empty.record','C-002',NEXT).allowed,false);
 a.equal(can(q,'driver-qa','empty.record','C-001',NEXT).allowed,true);
});

test('DB02J global revocation does not allow inherited grant from revoked C-002 into C-003',()=>{
 const q=qaThree();
 const root=q.grant(grant('driver-qa','empty.record'));
 q.inheritDriverGrantsOnNextLoad({
  sourceLoadId:'C-001',targetLoadId:'C-002',requestKey:'new-c002',at:LATER
 });
 q.revokeInheritedSubtree(subtree(root.id,{
  at:'2026-11-20T15:30:00Z'
 }));
 const inherited=q.inheritDriverGrantsOnNextLoad({
  sourceLoadId:'C-002',targetLoadId:'C-003',requestKey:'new-c003',at:NEXT
 });
 a.deepEqual(inherited,[]);
 a.equal(can(q,'driver-qa','empty.record','C-003',POST).allowed,false);
});

test('DB02J no manual manager grant is needed when legitimate next load is created',()=>{
 const q=qaThree();
 q.grant(grant('driver-qa','transfer.record'));
 const grantsBefore=q.audit().filter(e=>e.type==='GRANTED').length;
 const r=q.inheritDriverGrantsOnNextLoad({
  sourceLoadId:'C-001',targetLoadId:'C-002',requestKey:'new-c002',at:LATER
 });
 a.equal(r.length,1);
 a.equal(q.audit().filter(e=>e.type==='GRANTED').length,grantsBefore);
 a.equal(q.audit().filter(e=>e.type==='INHERITED').length,1);
});
