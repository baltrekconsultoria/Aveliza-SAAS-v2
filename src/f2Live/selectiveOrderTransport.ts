/** Isolated paginated P07 port. Not mounted; server enforces grants and day. */
import {parseSelectiveCandidates,parseSelectiveDetail,selectiveCandidatesRequest,selectiveDetailRequest} from './selectiveOrderCandidate';
import type {SalesOrder} from './SalesRead';

type Session={actor:string;token:string};
type Reply={status:number;data:unknown};
export type SelectiveOrderPort={enabled:boolean;actor:string;session:()=>Promise<Session|null>;invoke:(body:Record<string,string>,signal:AbortSignal)=>Promise<Reply>};
const DETAIL_CONCURRENCY=4;
type Result={ok:true;orders:SalesOrder[];rejected:number;authorizedCandidates:number;coverage:'partial'|'unverified';interrupted:boolean;nextCursor:string|null;hasMore:boolean;listTruncated:boolean}|{ok:false;reason:'disabled'|'denied'|'cancelled'|'error'};

/** Caller must discard previous UI state on failure and bind cancellation to identity/day. */
export async function readSelectiveOrders(port:SelectiveOrderPort,day:string,signal:AbortSignal,maxPages:number,onProgress?:(value:{candidates:number;batchTotal:number;checked:number;verified:number;rejected:number})=>void,afterId:string|null=null,requiredIds:readonly string[]=[],onOrder?:(order:SalesOrder)=>void,detailLimit=40,concurrency=DETAIL_CONCURRENCY):Promise<Result>{
 if(!port.enabled)return {ok:false,reason:'disabled'};
 if(!selectiveCandidatesRequest(day)||!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>20||afterId!==null&&!/^[1-9][0-9]{0,9}$/.test(afterId))return {ok:false,reason:'error'};
 const fail=(reason:'denied'|'cancelled'|'error'):Result=>({ok:false,reason});
 try{
  const initial=await port.session();if(signal.aborted)return fail('cancelled');
  if(!initial||initial.actor!==port.actor||!initial.token)return fail('denied');
  const valid=async()=>{const s=await port.session();return !!s&&s.actor===initial.actor&&s.token===initial.token&&!signal.aborted};
  let cursor:string|null=null,last:string|null=null,coverage:'partial'|'unverified'='unverified';const ids:string[]=[],seenCursors=new Set<string>();
  for(let page=0;page<maxPages;page++){
   if(!await valid())return fail(signal.aborted?'cancelled':'denied');
   const body=selectiveCandidatesRequest(day,cursor);if(!body)return fail('error');
   const reply=await port.invoke(body,signal);if(!await valid())return fail(signal.aborted?'cancelled':'denied');
   if(reply.status===401||reply.status===403)return fail('denied');if(reply.status!==200)return fail('error');
   const parsed=parseSelectiveCandidates(reply.data,day,last);if(!parsed)return fail('error');
   for(const entry of parsed.candidates){ids.push(entry.header_id);last=entry.header_id;}
   if(parsed.coverage==='partial')coverage='partial';
   if(parsed.nextCursor===null){cursor=null;break;}
   if(!last||parsed.nextCursor!==last||seenCursors.has(parsed.nextCursor))return fail('error');
   seenCursors.add(parsed.nextCursor);cursor=parsed.nextCursor;
  }
  const listTruncated=cursor!==null;if(listTruncated)coverage='partial';
  const missing=requiredIds.filter(id=>!ids.includes(id));
  if(missing.some(id=>!listTruncated||last!==null&&id<=last))return fail('denied');
  if(missing.length)return fail('error');
  // Bound automatic detail reads; remaining authorized IDs are not evidence of absence.
  const remaining=ids.filter(id=>afterId===null||id>afterId),batch=remaining.slice(0,detailLimit);if(afterId!==null||ids.length>detailLimit)coverage='partial';
  // Each detail keeps its own authorization; only the waiting overlaps. Results are consumed in list order.
  type Outcome={order:SalesOrder}|'rejected'|'interrupted';
  const outcomes:(Outcome|undefined)[]=[];let next=0,done=0,verified=0,dropped=0,stop=false,fatal:'denied'|'cancelled'|'error'|null=null;
  const progress=()=>onProgress?.({candidates:ids.length,batchTotal:batch.length,checked:done,verified,rejected:dropped});
  const abortRead=(reason:'denied'|'cancelled'|'error')=>{fatal??=reason;stop=true;};
  const revoked=()=>abortRead(signal.aborted?'cancelled':'denied');
  progress();
  async function worker(){while(!stop&&next<batch.length){
   const index=next++,id=batch[index];
   if(!await valid())return revoked();
   const body=selectiveDetailRequest(id,day);if(!body)return abortRead('error');
   let reply:Reply;
   try{reply=await port.invoke(body,signal)}catch{if(!await valid())return revoked();outcomes[index]='interrupted';stop=true;return;}
   if(!await valid())return revoked();
   if(fatal)return;
   if(reply.status===401||reply.status===403)return abortRead('denied');
   if(reply.status===409){outcomes[index]='rejected';done++;dropped++;progress();continue;}
   if(reply.status===429||reply.status>=500){outcomes[index]='interrupted';stop=true;return;}
   if(reply.status!==200)return abortRead('error');
   const parsed=parseSelectiveDetail(reply.data,id,day);if(!parsed){outcomes[index]='interrupted';stop=true;return;}
   const order={...parsed.order,verified_at:parsed.consultedAt};outcomes[index]={order};done++;verified++;progress();onOrder?.(order);
  }}
  await Promise.all(Array.from({length:concurrency},worker));
  if(fatal)return fail(fatal);
  const orders:SalesOrder[]=[];let rejected=0,interrupted=false,lastProcessed=afterId;
  for(let i=0;i<batch.length;i++){const outcome=outcomes[i];if(!outcome||outcome==='interrupted'){interrupted=true;coverage='partial';break;}if(outcome==='rejected')rejected++;else orders.push(outcome.order);lastProcessed=batch[i];}
  if(!await valid())return fail(signal.aborted?'cancelled':'denied');
  const hasMore=interrupted||remaining.length>batch.length;
  return {ok:true,orders,rejected,authorizedCandidates:ids.length,coverage,interrupted,nextCursor:lastProcessed,hasMore,listTruncated};
 }catch{return fail(signal.aborted?'cancelled':'error');}
}
