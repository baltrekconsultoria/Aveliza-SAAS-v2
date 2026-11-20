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

test('Auxiliar approves a NEW load C-002, not by inherited C-001 capture permission',()=>{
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
