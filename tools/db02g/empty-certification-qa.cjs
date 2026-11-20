'use strict';
// DB02G: synthetic domain QA, NOT Supabase authorization or a production API.
// P02 confirmed: Auxiliary or Driver may capture if permitted on source load.
// Real identity and permissions must be verified server-side from auth.uid().
const ALLOWED_CANDIDATES=Object.freeze(['AUXILIAR','CHOFER']);
const hasText=(x)=>typeof x==='string'&&x.trim().length>0&&x===x.trim();
const ensure=(ok,msg)=>{if(!ok)throw new Error(msg);};
const freezeSnapshot=(x)=>Object.freeze({...x});
class QACustomerEmptyAttestation {
  #allowed;
  #byLoad=new Map();
  #byKey=new Map();
  #events=[];
  constructor({allowedRecorderCapacities=ALLOWED_CANDIDATES}={}) {
    ensure(Array.isArray(allowedRecorderCapacities) &&
      allowedRecorderCapacities.length>0,'explicit QA recorder policy required');
    ensure(allowedRecorderCapacities.every(x=>ALLOWED_CANDIDATES.includes(x)),
      'invalid QA recorder capacity');
    this.#allowed=new Set(allowedRecorderCapacities);
  }
  record({
    requestKey,sourceLoadId,recordedBy,capacity,grant,returned,
    clientPhysicallyCertified,certifierLabel,certifiedAt,note=''
  }) {
    ensure([requestKey,sourceLoadId,recordedBy,capacity,certifierLabel,certifiedAt].every(hasText),
      'missing certification fields');
    ensure(typeof note==='string','invalid note');
    ensure(!Number.isNaN(Date.parse(certifiedAt)),'certifiedAt must be a date');
    ensure(clientPhysicallyCertified===true,'physical client certification is required');
    ensure(returned===true,'source load must have returned');
    const signature=JSON.stringify({
      sourceLoadId,recordedBy,capacity,certifierLabel,certifiedAt,note
    });
    const prior=this.#byKey.get(requestKey);
    if(prior){
      ensure(prior.signature===signature,'idempotency key changed payload');
      return prior.value;
    }
    ensure(this.#allowed.has(capacity),'recorder capacity not authorized by QA policy');
    ensure(grant && grant.actorId===recordedBy && grant.sourceLoadId===sourceLoadId &&
      grant.action==='EMPTY_CONFIRMATION_RECORD' &&
      grant.capacity===capacity && grant.active===true,
      'permission denied: capture must be scoped to actor and source load');
    ensure(!this.#byLoad.has(sourceLoadId),'source load already has an attestation');
    const value=freezeSnapshot({
      requestKey,sourceLoadId,recordedBy,certifierLabel,certifiedAt,note,
      event:'CLIENT_PHYSICAL_EMPTY_ATTESTATION_RECORDED'
    });
    this.#byLoad.set(sourceLoadId,value);
    this.#byKey.set(requestKey,{signature,value});
    this.#events.push(value);
    return value;
  }
  get(loadId){return this.#byLoad.get(loadId)||null;}
  events(){return this.#events.slice();}
  // QA predicate only. Does NOT grant release, create departure rows or assert
  // that a posted proof came from the server: production checks must be separate.
  departureReadiness({sourceLoadId,nextLoadId,sourceReturned,
    sourceBalanceLines,sourceReconciliationVerified,
    singleRemainderDestination,auxiliaryApproval
  }) {
    const reasons=[];
    if(!hasText(sourceLoadId)||!hasText(nextLoadId)||sourceLoadId===nextLoadId)
      reasons.push('invalid_load_link');
    if(sourceReturned!==true)reasons.push('source_not_returned');
    if(!this.#byLoad.has(sourceLoadId))reasons.push('client_empty_certificate_missing');
    if(!Array.isArray(sourceBalanceLines)||!sourceBalanceLines.every(line=>
      hasText(line.productId)&&hasText(line.condition)&&hasText(line.provenance)&&
      Number.isSafeInteger(line.crates)&&line.crates>=0&&
      Number.isSafeInteger(line.birds)&&line.birds>=0&&
      line.crates===0&&line.birds===0)){
      reasons.push('source_has_unresolved_balance');
    }
    if(sourceReconciliationVerified!==true)reasons.push('not_reconciled');
    if(singleRemainderDestination!==true)reasons.push('remainder_destination_not_unique');
    if(!auxiliaryApproval||auxiliaryApproval.action!=='DEPARTURE_APPROVE'||
      auxiliaryApproval.capacity!=='AUXILIAR'||
      auxiliaryApproval.loadId!==nextLoadId||auxiliaryApproval.active!==true){
      reasons.push('auxiliary_approval_missing');
    }
    return Object.freeze({eligible:reasons.length===0,reasons});
  }
}
module.exports={QACustomerEmptyAttestation,ALLOWED_CANDIDATES};
