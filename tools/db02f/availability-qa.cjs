'use strict';

// DB-02-F | SIMULATOR QA ONLY; no network, database or real client records.
// Disposition strings are technical candidates, NOT business-approved states.
// Do not import this as an operational stock ledger or commercial policy.

const DISPOSITION=Object.freeze({
  PENDING:'PENDING_REVIEW',
  AVAILABLE:'AVAILABLE',
  RESTRICTED:'RESTRICTED'
});
const REVIEW_ACTIONS=Object.freeze({
  RELEASE:'STOCK_DISPOSITION_RELEASE',
  RESTRICT:'STOCK_DISPOSITION_RESTRICT'
});
// QA-only functional capacities (NOT new public.app_role enum values).
const RELEASE_CAPACITIES=Object.freeze(['AUXILIAR','ADMINISTRADOR']);

function ensure(condition, message) {
  if(!condition) throw new Error(message);
}
function nonNegativeInteger(x) {
  return Number.isSafeInteger(x) && x>=0;
}
function nonEmpty(x) {
  return typeof x==='string' && x.trim().length>0 && x===x.trim();
}
function snapshotLot(lot) {
  return Object.freeze({...lot});
}
function normalizeOrigin(input) {
  ensure(input && typeof input==='object','input required');
  for(const k of ['id','loadId','productId','condition','provenance']){
    ensure(nonEmpty(input[k]), 'missing '+k);
  }
  ensure(nonNegativeInteger(input.crates), 'invalid crates');
  ensure(nonNegativeInteger(input.birds), 'invalid birds');
  ensure(input.crates>0 || input.birds>0,'both magnitudes zero');
  ensure(input.sourceType==='RETURN'||input.sourceType==='INITIAL','sourceType must be explicit');
  return {
    id:input.id,
    loadId:input.loadId,
    productId:input.productId,
    condition:input.condition,
    provenance:input.provenance,
    sourceType:input.sourceType,
    crates:input.crates,
    birds:input.birds,
    disposition:DISPOSITION.PENDING,
    version:1
  };
}

class QADispositionLedger {
  #lots=new Map();
  #events=[];
  #replays=new Map();

  register(input) {
    const lot=normalizeOrigin(input);
    ensure(!this.#lots.has(lot.id),'lot already registered');
    this.#lots.set(lot.id,lot);
    this.#events.push(Object.freeze({
      event:'LOT_RECORDED',lotId:lot.id,sourceType:lot.sourceType,
      productId:lot.productId,crates:lot.crates,birds:lot.birds
    }));
    return snapshotLot(lot);
  }

  viewLot(id) {
    const lot=this.#lots.get(id);
    return lot ? snapshotLot(lot) : null;
  }

  events() {return this.#events.map(x=>Object.freeze({...x}));}

  // This verifies an explicit, server-side scoped assignment in *fictional*
  // test data. Real Supabase must obtain actor identity from verified claims.
  review({requestKey,lotId,actorId,action,reason,expectedVersion,grant}) {
    ensure(nonEmpty(requestKey)&&nonEmpty(lotId)&&nonEmpty(actorId),'missing IDs');
    ensure(nonEmpty(reason) && reason.length>=8,'reason required');
    ensure(action===REVIEW_ACTIONS.RELEASE||action===REVIEW_ACTIONS.RESTRICT,
      'unrecognized decision');
    ensure(Number.isSafeInteger(expectedVersion)&&expectedVersion>0,'expectedVersion required');
    const signature=JSON.stringify({lotId,actorId,action,reason,expectedVersion});
    const prev=this.#replays.get(requestKey);
    if(prev) {
      ensure(prev.signature===signature,'idempotency key has different payload');
      return prev.result;
    }

    const lot=this.#lots.get(lotId);
    ensure(lot,'unknown lot');
    ensure(grant && grant.actorId===actorId && grant.loadId===lot.loadId &&
      grant.action===action && grant.active===true &&
      (action!==REVIEW_ACTIONS.RELEASE || RELEASE_CAPACITIES.includes(grant.functionalCapacity)),
      'permission denied or wrong load');
    ensure(lot.version===expectedVersion,'stale review version');

    const nextStatus=action===REVIEW_ACTIONS.RELEASE
      ? DISPOSITION.AVAILABLE : DISPOSITION.RESTRICTED;
    // No automatic RESTRICTED -> AVAILABLE transitions without fresh
    // review: the same scoped authorization and new reason are required.
    const next={...lot,disposition:nextStatus,version:lot.version+1};
    const event=Object.freeze({
      event:'COMMERCIAL_DISPOSITION_REVIEWED',lotId,
      from:lot.disposition,to:nextStatus,
      actorId,reason,requestKey,version:next.version,
      productId:lot.productId,condition:lot.condition,
      provenance:lot.provenance,sourceType:lot.sourceType
    });
    this.#lots.set(lotId,next);
    this.#events.push(event);
    const result=snapshotLot(next);
    this.#replays.set(requestKey,{signature,result});
    return result;
  }

  totals(loadId,productId) {
    ensure(nonEmpty(loadId) && nonEmpty(productId),'loadId and productId required');
    const matched=[...this.#lots.values()].filter(l=>l.loadId===loadId&&l.productId===productId);
    const total={crates:0,birds:0};
    const available={crates:0,birds:0};
    const pending={crates:0,birds:0};
    const restricted={crates:0,birds:0};
    const byConditionAndOrigin={};
    for(const lot of matched) {
      total.crates+=lot.crates;total.birds+=lot.birds;
      const bucket=lot.disposition===DISPOSITION.AVAILABLE?available:
        lot.disposition===DISPOSITION.PENDING?pending:restricted;
      bucket.crates+=lot.crates;bucket.birds+=lot.birds;
      const key=JSON.stringify([lot.condition,lot.provenance,lot.disposition]);
      if(!byConditionAndOrigin[key]) byConditionAndOrigin[key]={crates:0,birds:0};
      byConditionAndOrigin[key].crates+=lot.crates;
      byConditionAndOrigin[key].birds+=lot.birds;
    }
    ensure(total.crates===available.crates+pending.crates+restricted.crates,
      'crates partition mismatch');
    ensure(total.birds===available.birds+pending.birds+restricted.birds,
      'birds partition mismatch');
    return {total,available,pending,restricted,byConditionAndOrigin};
  }
}

module.exports={QADispositionLedger,DISPOSITION,REVIEW_ACTIONS,RELEASE_CAPACITIES};
