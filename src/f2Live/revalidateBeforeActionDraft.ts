/**
 * Isolated, transport-independent draft. No live application imports it.
 * A future adapter must perform an authenticated server verification on each
 * action and map only a fully verified response to a proof; network failure,
 * session change or a different evidence revision fails closed.
 */
export type RevalidationSession = {actor:string;generation:number};
export type RevalidationProof = {orderId:string;lineId:string;evidenceVersion:string};
export type RevalidationPort = {
 session:()=>Promise<RevalidationSession|null>;
 proof:(orderId:string,lineId:string,signal:AbortSignal)=>Promise<RevalidationProof|null>;
};
export type RevalidationResult = {ok:true;proof:RevalidationProof}|{ok:false;reason:'authorization'|'unavailable'|'stale'|'cancelled'};
export async function revalidateBeforeActionDraft(port:RevalidationPort,expected:RevalidationProof,actor:string,signal:AbortSignal):Promise<RevalidationResult>{
 try{
  if(signal.aborted)return {ok:false,reason:'cancelled'};
  if(!actor||!expected.orderId||!expected.lineId||!expected.evidenceVersion)return {ok:false,reason:'stale'};
  const before=await port.session();
  if(signal.aborted)return {ok:false,reason:'cancelled'};
  if(!before||before.actor!==actor||!Number.isSafeInteger(before.generation))return {ok:false,reason:'authorization'};
  const proof=await port.proof(expected.orderId,expected.lineId,signal);
  if(signal.aborted)return {ok:false,reason:'cancelled'};
  const after=await port.session();
  if(signal.aborted)return {ok:false,reason:'cancelled'};
  if(!after||after.actor!==actor||after.generation!==before.generation)return {ok:false,reason:'authorization'};
  if(!proof||proof.orderId!==expected.orderId||proof.lineId!==expected.lineId||proof.evidenceVersion!==expected.evidenceVersion)return {ok:false,reason:'stale'};
  return {ok:true,proof};
 }catch{
  return signal.aborted?{ok:false,reason:'cancelled'}:{ok:false,reason:'unavailable'};
 }
}