'use strict';
// DB02-H SYNTHETIC QA ONLY. This module has no Supabase, JWT, network, DB,
// transaction, API, frontend or persistent security boundary.
// Actor records and "verifiedActorId" are injected by trusted TEST FIXTURES.
// Never accept identity, duty, canManageT2 or grants from a browser in production.
const ROLES=Object.freeze(['administrator','buyer','t1_programmer','driver','qa_viewer']);
const ACTIONS=Object.freeze([
 'transfer.record','empty.record','return.release','departure.approve'
]);
const DUTIES=Object.freeze(['AUXILIAR','CHOFER','ADMINISTRADOR']);
const isText=(x)=>typeof x==='string'&&x.length>0&&x.trim()===x&&x!=='*';
const requireValid=(x,msg)=>{if(!x)throw Error(msg);};
const millis=(value)=>{
 requireValid(isText(value)&&!Number.isNaN(Date.parse(value)),'valid timestamp required');
 return Date.parse(value);
};
const clone=(x)=>JSON.parse(JSON.stringify(x));

class QAT2PermissionManager {
 #users=new Map();
 #loads=new Set();
 #grants=new Map();
 #requests=new Map();
 #audit=[];
 #sequence=0;
 #loadTransitions=new Map();
 #driverFleetAssignments=[];

 constructor({users,loads,loadTransitions=[],driverFleetAssignments=[]}={}){
  requireValid(Array.isArray(users)&&Array.isArray(loads),'QA users and loads required');
  for(const u of users){
   requireValid(u&&isText(u.id)&&ROLES.includes(u.appRole)&&typeof u.active==='boolean','invalid QA profile');
   requireValid(Array.isArray(u.duties)&&u.duties.every(d=>DUTIES.includes(d)),'invalid QA duty');
   requireValid(typeof u.canManageT2==='boolean','explicit QA manager bootstrap field required');
   requireValid(!this.#users.has(u.id),'duplicate QA actor');
   this.#users.set(u.id,clone(u));
  }
  for(const id of loads){requireValid(isText(id),'invalid QA load');this.#loads.add(id);}
  requireValid(this.#loads.size===loads.length,'duplicate QA load');
  // Trusted fixture facts about the NEXT load and driver/fleet assignment.
  // In production the server must derive both from authoritative tables
  // within the same transaction that creates C-002; never trust browser input.
  requireValid(Array.isArray(loadTransitions)&&Array.isArray(driverFleetAssignments),
    'transition and assignment fixtures must be arrays');
  for(const t of loadTransitions){
   requireValid(t&&isText(t.sourceLoadId)&&isText(t.targetLoadId)&&
      t.sourceLoadId!==t.targetLoadId&&this.#loads.has(t.sourceLoadId)&&
      this.#loads.has(t.targetLoadId)&&isText(t.sourceFleetUnitId)&&
      isText(t.targetFleetUnitId),'invalid QA next-load relation');
   requireValid(!this.#loadTransitions.has(t.targetLoadId),'duplicate target relation');
   this.#loadTransitions.set(t.targetLoadId,clone(t));
  }
  for(const a of driverFleetAssignments){
   requireValid(a&&isText(a.subjectId)&&isText(a.fleetUnitId)&&
     typeof a.active==='boolean','invalid QA fleet assignment');
   this.#driverFleetAssignments.push(clone(a));
  }
 }

 #profile(id){return this.#users.get(id);}
 #isDutyEligible(user,action){
  if(!user||!user.active)return false;
  const auxiliary=user.duties.includes('AUXILIAR');
  const driver=user.appRole==='driver'&&user.duties.includes('CHOFER');
  const administrator=user.appRole==='administrator'&&user.duties.includes('ADMINISTRADOR');
  switch(action){
   case 'transfer.record':return auxiliary||driver;
   case 'empty.record':return auxiliary||driver;
   case 'return.release':return auxiliary||administrator;
   case 'departure.approve':return auxiliary;
   default:return false;
  }
 }
 #manager(id){
  const u=this.#profile(id);
  requireValid(u&&u.active&&u.appRole==='administrator'&&u.canManageT2===true,
    'management permission denied');
  return u;
 }
 #requestResult(requestKey,signature){
  const old=this.#requests.get(requestKey);
  if(!old)return null;
  requireValid(old.signature===signature,'idempotency request has different payload');
  return clone(old.result);
 }
 #storeRequest(requestKey,signature,result){
  this.#requests.set(requestKey,{signature,result:clone(result)});
 }
 #log(event){
  this.#audit.push(Object.freeze({...event}));
 }

 grant({verifiedManagerId,subjectId,action,loadId,reason,requestKey,
   at,validUntil=null}){
  this.#manager(verifiedManagerId);
  requireValid(isText(requestKey)&&isText(subjectId)&&isText(loadId)&&
     isText(reason)&&reason.length>=6,'invalid assignment fields');
  requireValid(ACTIONS.includes(action),'unknown/privileged T2 action');
  requireValid(this.#loads.has(loadId),'load does not exist');
  const when=millis(at);
  if(validUntil!==null)requireValid(millis(validUntil)>when,'expiry must be after grant');
  const payload={kind:'grant',verifiedManagerId,subjectId,action,loadId,reason,
    at,validUntil};
  const sig=JSON.stringify(payload);
  const repeated=this.#requestResult(requestKey,sig);
  if(repeated)return repeated;
  const sub=this.#profile(subjectId);
  requireValid(this.#isDutyEligible(sub,action),
    'subject lacks eligible verified function for action');
  for(const grant of this.#grants.values()){
   if(grant.subjectId===subjectId&&grant.action===action&&grant.loadId===loadId&&
      grant.revokedAt===null&&(grant.validUntil===null||millis(grant.validUntil)>when)){
    throw Error('active duplicate grant for subject, action and load');
   }
  }
  const id='qa-grant-'+(++this.#sequence);
  const obj={id,subjectId,action,loadId,grantedAt:at,validUntil,
    managerId:verifiedManagerId,reason,revokedAt:null,revokedBy:null};
  this.#grants.set(id,obj);
  this.#log({type:'GRANTED',grantId:id,subjectId,action,loadId,actorId:verifiedManagerId,
    occurredAt:at,reason,requestKey});
  this.#storeRequest(requestKey,sig,obj);
  return clone(obj);
 }

 // QA simulation of a trusted, automatic next-load creation event.
 // These relation and fleet assignment fixtures are NOT client-provided proof.
 // Production must create C-002 and its inherited grants atomically in server
 // code, validate FK/driver assignment, and deduplicate with unique constraints.
 inheritDriverGrantsOnNextLoad({sourceLoadId,targetLoadId,requestKey,at}){
  requireValid(isText(sourceLoadId)&&isText(targetLoadId)&&
    sourceLoadId!==targetLoadId&&isText(requestKey),'invalid next-load request');
  const when=millis(at);
  const signature=JSON.stringify({kind:'inherit-driver',sourceLoadId,targetLoadId,at});
  const old=this.#requestResult(requestKey,signature);
  if(old)return old;
  const transition=this.#loadTransitions.get(targetLoadId);
  requireValid(transition&&transition.sourceLoadId===sourceLoadId,
    'unverified next-load relationship');
  requireValid(transition.sourceFleetUnitId===transition.targetFleetUnitId,
    'truck changed between loads');
  const result=[];
  const candidates=[...this.#grants.values()].filter(g=>
    g.loadId===sourceLoadId&&g.revokedAt===null&&
    millis(g.grantedAt)<=when&&
    (g.validUntil===null||millis(g.validUntil)>when));
  for(const sourceGrant of candidates){
   const user=this.#profile(sourceGrant.subjectId);
   if(!user||!user.active||user.appRole!=='driver'||
     !user.duties.includes('CHOFER'))continue;
   if(!['transfer.record','empty.record'].includes(sourceGrant.action))continue;
   const assigned=this.#driverFleetAssignments.some(a=>a.active&&
     a.subjectId===sourceGrant.subjectId&&
     a.fleetUnitId===transition.targetFleetUnitId);
   if(!assigned)continue;
   if(!this.#isDutyEligible(user,sourceGrant.action))continue;
   const duplicate=[...this.#grants.values()].some(g=>
      g.subjectId===sourceGrant.subjectId&&g.action===sourceGrant.action&&
      g.loadId===targetLoadId&&g.revokedAt===null&&
      (g.validUntil===null||millis(g.validUntil)>when));
   if(duplicate)continue;
   const id='qa-grant-'+(++this.#sequence);
   const inherited={
    id,subjectId:sourceGrant.subjectId,action:sourceGrant.action,
    loadId:targetLoadId,grantedAt:at,
    validUntil:sourceGrant.validUntil,
    managerId:'QA_SYSTEM_NEXT_LOAD',
    reason:'Automatic inheritance from previous load for assigned driver',
    revokedAt:null,revokedBy:null,
    inheritedFromGrantId:sourceGrant.id,
    inheritedFromLoadId:sourceLoadId
   };
   this.#grants.set(id,inherited);
   this.#log({
    type:'INHERITED',grantId:id,fromGrantId:sourceGrant.id,
    fromLoadId:sourceLoadId,subjectId:sourceGrant.subjectId,
    action:sourceGrant.action,loadId:targetLoadId,
    actorId:'QA_SYSTEM_NEXT_LOAD',occurredAt:at,
    reason:inherited.reason,requestKey
   });
   result.push(clone(inherited));
  }
  this.#storeRequest(requestKey,signature,result);
  return clone(result);
 }


 // QA-only proposed subtree revocation. Whether to expose this option and
 // defaults require TI and functional sign-off, not established client policy.
 // This is synchronous in-memory simulation, NOT concurrent database locking.
 revokeInheritedSubtree({verifiedManagerId,rootGrantId,reason,requestKey,at}){
  this.#manager(verifiedManagerId);
  requireValid(isText(rootGrantId)&&isText(requestKey)&&isText(reason)&&
    reason.length>=6,'invalid subtree revocation');
  const when=millis(at);
  const signature=JSON.stringify({
    kind:'revoke-subtree',verifiedManagerId,rootGrantId,reason,at
  });
  const previous=this.#requestResult(requestKey,signature);
  if(previous)return previous;
  const root=this.#grants.get(rootGrantId);
  requireValid(root,'unknown ancestor grant');
  requireValid(root.revokedAt===null,'ancestor already revoked');
  requireValid(when>=millis(root.grantedAt),'retroactive revocation forbidden');
  const affected=[];
  const visited=new Set();
  const queue=[root.id];
  while(queue.length){
   const id=queue.shift();
   if(visited.has(id))continue;
   visited.add(id);
   const parent=this.#grants.get(id);
   if(!parent)continue;
   if(parent.subjectId!==root.subjectId||parent.action!==root.action){
    throw Error('inherited grant lineage corrupted');
   }
   affected.push(parent);
   for(const g of this.#grants.values()){
    if(g.inheritedFromGrantId===id)queue.push(g.id);
   }
  }
  for(const grant of affected){
   if(grant.revokedAt!==null)continue;
   grant.revokedAt=at;
   grant.revokedBy=verifiedManagerId;
   this.#log({
    type:'REVOKED_SUBTREE',
    grantId:grant.id,rootGrantId,subjectId:grant.subjectId,
    action:grant.action,loadId:grant.loadId,
    actorId:verifiedManagerId,occurredAt:at,reason,requestKey
   });
  }
  const result=affected.map(g=>clone(g));
  this.#storeRequest(requestKey,signature,result);
  return clone(result);
 }

 // Trusted fixture hook only. It represents server-observed assignment
 // revocation and must NEVER be wired to a public endpoint.
 simulateTrustedDriverAssignmentForQA(subjectId,fleetUnitId,active){
  requireValid(isText(subjectId)&&isText(fleetUnitId)&&typeof active==='boolean',
    'invalid QA driver assignment');
  let found=false;
  for(const x of this.#driverFleetAssignments){
   if(x.subjectId===subjectId&&x.fleetUnitId===fleetUnitId){
    x.active=active;found=true;
   }
  }
  requireValid(found,'QA driver assignment missing');
 }

 revoke({verifiedManagerId,grantId,reason,requestKey,at}){
  this.#manager(verifiedManagerId);
  requireValid(isText(grantId)&&isText(requestKey)&&isText(reason)&&reason.length>=6,
    'invalid revocation request');
  millis(at);
  const sig=JSON.stringify({kind:'revoke',verifiedManagerId,grantId,reason,at});
  const repeated=this.#requestResult(requestKey,sig);
  if(repeated)return repeated;
  const grant=this.#grants.get(grantId);
  requireValid(grant,'unknown grant');
  requireValid(grant.revokedAt===null,'grant already revoked');
  requireValid(millis(at)>=millis(grant.grantedAt),'revocation before grant');
  grant.revokedAt=at;
  grant.revokedBy=verifiedManagerId;
  this.#log({type:'REVOKED',grantId,subjectId:grant.subjectId,action:grant.action,
    loadId:grant.loadId,actorId:verifiedManagerId,occurredAt:at,reason,requestKey});
  this.#storeRequest(requestKey,sig,grant);
  return clone(grant);
 }

 authorize({verifiedActorId,action,loadId,at}){
  const when=millis(at);
  if(!ACTIONS.includes(action)||!isText(loadId)||!this.#loads.has(loadId))
   return {allowed:false,reason:'unknown action or load'};
  const user=this.#profile(verifiedActorId);
  if(!user||!user.active)
   return {allowed:false,reason:'inactive or unknown account'};
  if(!this.#isDutyEligible(user,action))
   return {allowed:false,reason:'function not allowed'};
  const ok=[...this.#grants.values()].some(g=>{
    if(!(g.subjectId===verifiedActorId&&g.action===action&&g.loadId===loadId&&
      g.revokedAt===null&&millis(g.grantedAt)<=when&&
      (g.validUntil===null||millis(g.validUntil)>when)))return false;
    // Additional eligibility verification for AUTO-INHERITED grants:
    // the driver must still be assigned to that next-load vehicle.
    if(g.inheritedFromGrantId){
      const transition=this.#loadTransitions.get(loadId);
      if(!transition)return false;
      if(!this.#driverFleetAssignments.some(x=>
        x.active&&x.subjectId===verifiedActorId&&
        x.fleetUnitId===transition.targetFleetUnitId))return false;
    }
    return true;
  });
  return {allowed:ok,reason:ok?'granted':'no active scoped grant'};
 }

 // FOR TESTS ONLY: simulate server-trusted profile change. Not an API!
 simulateTrustedProfileStateForQA(id,{active,duties,appRole}){
  const u=this.#profile(id);
  requireValid(u,'unknown QA profile');
  if(active!==undefined){requireValid(typeof active==='boolean','bad active');u.active=active;}
  if(duties!==undefined){requireValid(Array.isArray(duties)&&duties.every(x=>DUTIES.includes(x)),'bad duties');u.duties=duties.slice();}
  if(appRole!==undefined){requireValid(ROLES.includes(appRole),'bad existing role');u.appRole=appRole;}
 }

 listGrants(){return [...this.#grants.values()].map(clone);}
 audit(){return this.#audit.map(clone);}
 listExistingRoles(){return ROLES.slice();}
}

module.exports={QAT2PermissionManager,ACTIONS,ROLES,DUTIES};
