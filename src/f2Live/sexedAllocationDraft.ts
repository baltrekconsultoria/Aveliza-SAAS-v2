/**
 * F2-LIVE.20: isolated allocation arithmetic; not connected to live eligibility.
 * The caller must first authenticate and validate server evidence and its binding
 * to the order, line, session and version. This is not an evidence parser.
 */
export type SessionAllocation = {
 id:string; orderId:string; lineId:string; evidenceVersion:string;
 male:number; female:number;
};
export type SexedAllocationDraft = {
 authorized:boolean; evidenceValid:boolean; orderId:string; lineId:string;
 evidenceVersion:string; confirmedMale:number; confirmedFemale:number;
 allocations:readonly SessionAllocation[]; replacementId?:string;
 male:number; female:number;
};
export type AllocationCheck =
 | {ok:true; remainingMale:number; remainingFemale:number}
 | {ok:false; reason:'authorization'|'evidence'|'invalid'|'stale'|'limit'};
const nonNegativeInteger=(n:unknown):n is number=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0;
const nonEmpty=(s:unknown):s is string=>typeof s==='string'&&s.trim().length>0;
export function checkSexedAllocationDraft(input:SexedAllocationDraft):AllocationCheck{
 if(!input.authorized)return {ok:false,reason:'authorization'};
 if(!input.evidenceValid)return {ok:false,reason:'evidence'};
 if(!nonEmpty(input.orderId)||!nonEmpty(input.lineId)||!nonEmpty(input.evidenceVersion)||
    ![input.confirmedMale,input.confirmedFemale,input.male,input.female].every(nonNegativeInteger)||
    input.male+input.female<1||!Number.isSafeInteger(input.male+input.female))return {ok:false,reason:'invalid'};
 const ids=new Set<string>();let usedMale=0,usedFemale=0,foundReplacement=false;
 for(const item of input.allocations){
  if(!nonEmpty(item.id)||ids.has(item.id)||!nonEmpty(item.orderId)||!nonEmpty(item.lineId)||
     !nonEmpty(item.evidenceVersion)||!nonNegativeInteger(item.male)||!nonNegativeInteger(item.female))
   return {ok:false,reason:'invalid'};
  ids.add(item.id);
  if(item.id===input.replacementId){
   if(item.orderId!==input.orderId||item.lineId!==input.lineId)return {ok:false,reason:'invalid'};
   foundReplacement=true;
  }
  if(item.orderId!==input.orderId||item.lineId!==input.lineId)continue;
  if(item.evidenceVersion!==input.evidenceVersion)return {ok:false,reason:'stale'};
  if(item.id===input.replacementId)continue;
  usedMale+=item.male;usedFemale+=item.female;
  if(!Number.isSafeInteger(usedMale)||!Number.isSafeInteger(usedFemale))return {ok:false,reason:'invalid'};
 }
 if(input.replacementId&&!foundReplacement)return {ok:false,reason:'invalid'};
 if(usedMale+input.male>input.confirmedMale||usedFemale+input.female>input.confirmedFemale)
  return {ok:false,reason:'limit'};
 return {ok:true,remainingMale:input.confirmedMale-usedMale-input.male,remainingFemale:input.confirmedFemale-usedFemale-input.female};
}
/** Isolated invalidation primitive: future integration must invoke on failure or changed evidence. */
export function discardStaleOrderDraft<
 P extends {id:string;orderId:string}, C extends {assignmentId:string}
>(state:{plans:readonly P[];captures:readonly C[];selectedPlanId:string|null},orderId:string){
 const removed=new Set(state.plans.filter(plan=>plan.orderId===orderId).map(plan=>plan.id));
 return {
  plans:state.plans.filter(plan=>!removed.has(plan.id)),
  captures:state.captures.filter(capture=>!removed.has(capture.assignmentId)),
  selectedPlanId:state.selectedPlanId&&removed.has(state.selectedPlanId)?null:state.selectedPlanId
 };
}