/** Isolated paginated P07 port. Not mounted; server enforces grants and day. */
import {parseSelectiveCandidates,parseSelectiveDetail,selectiveCandidatesRequest,selectiveDetailRequest} from './selectiveOrderCandidate';
import type {SalesOrder} from './SalesRead';

type Session={actor:string;token:string};
/** retryAfter: seconds requested by the upstream (header or body) when the server reports a limit. */
type Reply={status:number;data:unknown;retryAfter?:number|null;code?:string|null;reasons?:readonly string[]};
export type SelectiveOrderPort={enabled:boolean;actor:string;session:()=>Promise<Session|null>;invoke:(body:Record<string,string>,signal:AbortSignal)=>Promise<Reply>};
const DETAIL_CONCURRENCY=4;
export type UnverifiedOrder={headerId:string;code:string|null;reasons:readonly string[]};
type Result={ok:true;orders:SalesOrder[];rejected:number;unverifiedOrders:UnverifiedOrder[];authorizedCandidates:number;coverage:'partial'|'unverified';interrupted:boolean;nextCursor:string|null;hasMore:boolean;listTruncated:boolean;retries:number;exhausted:number;notBefore:number|null;permanent:boolean}|{ok:false;reason:'disabled'|'denied'|'cancelled'|'error'};
export type LoadProgress={candidates:number;batchTotal:number;checked:number;verified:number;rejected:number;pending:number;retries:number;waitUntil:number|null};

/** Bounded, progressive retry for throttling (429) and temporary server errors (>=500). Never unbounded. */
/** maxWaitMs caps only our own progressive wait; a Retry-After from the provider is respected up to maxRetryAfterMs (above it we stop without retrying). */
export type RetryPolicy={maxAttempts:number;baseMs:number;maxWaitMs:number;maxRetryAfterMs:number;maxTotalRetries:number;sleep:(ms:number,signal:AbortSignal)=>Promise<void>};
export const defaultRetryPolicy:RetryPolicy={maxAttempts:5,baseMs:3000,maxWaitMs:60000,maxRetryAfterMs:900000,maxTotalRetries:40,
 sleep:(ms,signal)=>new Promise<void>(resolve=>{if(signal.aborted)return resolve();const timer=setTimeout(done,ms);function done(){clearTimeout(timer);signal.removeEventListener('abort',done);resolve();}signal.addEventListener('abort',done,{once:true});})};
// Permanent server-side causes are never retried; unknown or transient ones are.
const PERMANENT=new Set(['configuration_error','microsoft_unauthorized','microsoft_forbidden','columns_unverified','title_index_unverified','date_index_unverified']);
const transient=(r:Reply)=>r.status===429||((r.status===503||r.status===504)&&!(r.code&&PERMANENT.has(r.code)));
/** Waits what the server asked (Retry-After, even above 60 s); otherwise 3 s, 6 s, 12 s... capped at maxWaitMs. */
export function retryDelayMs(policy:RetryPolicy,attempt:number,retryAfter?:number|null):number|null{
 if(typeof retryAfter==='number'&&Number.isFinite(retryAfter)&&retryAfter>0){const ms=Math.ceil(retryAfter*1000);return ms>policy.maxRetryAfterMs?null:ms;}
 return Math.min(policy.maxWaitMs,policy.baseMs*2**(attempt-1));
}

/** Caller must discard previous UI state on failure and bind cancellation to identity/day. */
export async function readSelectiveOrders(port:SelectiveOrderPort,day:string,signal:AbortSignal,maxPages:number,onProgress?:(value:LoadProgress)=>void,afterId:string|null=null,requiredIds:readonly string[]=[],onOrder?:(order:SalesOrder)=>void,detailLimit=40,concurrency=DETAIL_CONCURRENCY,policy:RetryPolicy=defaultRetryPolicy,skipIds:ReadonlySet<string>|null=null,attempts:Map<string,number>|null=null):Promise<Result>{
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
  // skipIds: orders already received in this session are not requested again when resuming.
  const remaining=ids.filter(id=>(afterId===null||id>afterId)&&!skipIds?.has(id)),batch=remaining.slice(0,detailLimit);if(afterId!==null||ids.length>detailLimit)coverage='partial';
  // Each detail keeps its own authorization; only the waiting overlaps. Results are consumed in list order.
  type Outcome={order:SalesOrder}|{unverified:UnverifiedOrder}|'interrupted'|'exhausted';
  const outcomes:(Outcome|undefined)[]=[];let next=0,done=0,verified=0,dropped=0,stop=false,fatal:'denied'|'cancelled'|'error'|null=null;
  let retries=0,pauseUntil=0,allowed=concurrency,permanent=false;
  // One burst of limited replies lowers the pace once; sustained success raises it back, never above the configured one.
  let limits=0,steady=0;const RECOVER_AFTER=25;
  const progress=()=>onProgress?.({candidates:ids.length,batchTotal:batch.length,checked:done,verified,rejected:dropped,pending:batch.length-done,retries,waitUntil:pauseUntil>Date.now()?pauseUntil:null});
  const abortRead=(reason:'denied'|'cancelled'|'error')=>{fatal??=reason;stop=true;};
  const revoked=()=>abortRead(signal.aborted?'cancelled':'denied');
  // One shared cool-down: when the server limits requests, every worker waits instead of insisting.
  const cooldown=async()=>{while(!stop&&!signal.aborted&&pauseUntil>Date.now()){progress();await policy.sleep(Math.min(1000,Math.max(1,pauseUntil-Date.now())),signal);}if(!stop)progress();};
  progress();
  async function worker(slot:number){while(!stop&&next<batch.length){
   // After a limit, fewer requests run at the same time (never more than the configured concurrency).
   while(!stop&&slot>=allowed&&next<batch.length)await policy.sleep(250,signal);
   if(stop||next>=batch.length)return;
   const index=next++,id=batch[index];
   const body=selectiveDetailRequest(id,day);if(!body)return abortRead('error');
   let reply:Reply,attempt=attempts?.get(id)??0;
   // Attempt limit per order is kept across resumptions: an order that already used them all is skipped, not insisted on.
   if(attempt>=policy.maxAttempts){outcomes[index]='exhausted';done++;progress();continue;}
   for(;;){
    await cooldown();
    if(!await valid())return revoked();
    const issued=limits;
    try{reply=await port.invoke(body,signal)}catch{if(!await valid())return revoked();outcomes[index]='interrupted';stop=true;return;}
    if(!await valid())return revoked();
    if(fatal)return;
    if(!transient(reply))break;
    attempt++;attempts?.set(id,attempt);
    const wait=attempt>=policy.maxAttempts||retries>=policy.maxTotalRetries?null:retryDelayMs(policy,attempt,reply.retryAfter);
    if(wait===null){
     // A wait we do not hold in this session is still binding: nothing is requested before the time the provider asked for.
     if(typeof reply.retryAfter==='number'&&Number.isFinite(reply.retryAfter)&&reply.retryAfter>0)pauseUntil=Math.max(pauseUntil,Date.now()+Math.ceil(reply.retryAfter*1000));
     outcomes[index]='interrupted';stop=true;return;
    }
    retries++;pauseUntil=Math.max(pauseUntil,Date.now()+wait);
    steady=0;if(issued===limits){limits++;if(allowed>2)allowed=Math.max(2,Math.floor(allowed/2));}
    progress();
   }
   if(reply.status===429||reply.status>=500){outcomes[index]='interrupted';stop=true;if(!transient(reply))permanent=true;return;}
   if(reply.status===401||reply.status===403)return abortRead('denied');
   if((reply.status===200||reply.status===409)&&++steady>=RECOVER_AFTER){steady=0;if(allowed<concurrency)allowed++;}
   if(reply.status===409){outcomes[index]={unverified:{headerId:id,code:reply.code??null,reasons:reply.reasons??[]}};done++;dropped++;progress();continue;}
   if(reply.status!==200)return abortRead('error');
   const parsed=parseSelectiveDetail(reply.data,id,day);if(!parsed){outcomes[index]='interrupted';stop=true;return;}
   attempts?.delete(id);const order={...parsed.order,verified_at:parsed.consultedAt};outcomes[index]={order};done++;verified++;progress();onOrder?.(order);
  }}
  await Promise.all(Array.from({length:concurrency},(_,slot)=>worker(slot)));
  if(fatal)return fail(fatal);
  const orders:SalesOrder[]=[],unverifiedOrders:UnverifiedOrder[]=[];let rejected=0,exhausted=0,interrupted=false,lastProcessed=afterId;
  for(let i=0;i<batch.length;i++){const outcome=outcomes[i];if(!outcome||outcome==='interrupted'){interrupted=true;coverage='partial';break;}if(outcome==='exhausted')exhausted++;else if('unverified' in outcome){rejected++;unverifiedOrders.push(outcome.unverified);}else orders.push(outcome.order);lastProcessed=batch[i];}
  if(!await valid())return fail(signal.aborted?'cancelled':'denied');
  const hasMore=interrupted||remaining.length>batch.length;
  return {ok:true,orders,rejected,unverifiedOrders,authorizedCandidates:ids.length,coverage,interrupted,nextCursor:lastProcessed,hasMore,listTruncated,retries,exhausted,notBefore:pauseUntil>Date.now()?pauseUntil:null,permanent};
 }catch{return fail(signal.aborted?'cancelled':'error');}
}
