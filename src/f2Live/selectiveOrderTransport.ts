/** Isolated paginated P07 port. Not mounted; server enforces grants and day. */
import {parseSelectiveCandidates,parseSelectiveDetail,selectiveCandidatesRequest,selectiveDetailRequest} from './selectiveOrderCandidate';
import type {SalesOrder} from './SalesRead';

type Session={actor:string;token:string};
type Reply={status:number;data:unknown};
export type SelectiveOrderPort={enabled:boolean;actor:string;session:()=>Promise<Session|null>;invoke:(body:Record<string,string>,signal:AbortSignal)=>Promise<Reply>};
type Result={ok:true;orders:SalesOrder[];rejected:number;authorizedCandidates:number;coverage:'partial'|'unverified';interrupted:boolean;nextOffset:number|null}|{ok:false;reason:'disabled'|'denied'|'cancelled'|'error'};

/** Caller must discard previous UI state on failure and bind cancellation to identity/day. */
export async function readSelectiveOrders(port:SelectiveOrderPort,day:string,signal:AbortSignal,maxPages:number,onProgress?:(value:{candidates:number;checked:number;verified:number;rejected:number})=>void,startOffset=0,requiredIds:readonly string[]=[]):Promise<Result>{
 if(!port.enabled)return {ok:false,reason:'disabled'};
 if(!selectiveCandidatesRequest(day)||!Number.isSafeInteger(maxPages)||maxPages<1||maxPages>20||!Number.isSafeInteger(startOffset)||startOffset<0||startOffset>2000)return {ok:false,reason:'error'};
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
  if(cursor!==null)coverage='partial';
  if(requiredIds.some(id=>!ids.includes(id)))return fail('denied');
  // Bound automatic detail reads; remaining authorized IDs are not evidence of absence.
  const detailLimit=40;if(startOffset>0||ids.length>detailLimit)coverage='partial';
  const orders:SalesOrder[]=[];let rejected=0,interrupted=false;
  const progress=()=>onProgress?.({candidates:ids.length,checked:orders.length+rejected,verified:orders.length,rejected});
  progress();
  for(const id of ids.slice(startOffset,startOffset+detailLimit)){
   if(!await valid())return fail(signal.aborted?'cancelled':'denied');
   const body=selectiveDetailRequest(id,day);if(!body)return fail('error');
   let reply:Reply;
   try{reply=await port.invoke(body,signal)}catch{if(!await valid())return fail(signal.aborted?'cancelled':'denied');interrupted=true;coverage='partial';break;}
   if(!await valid())return fail(signal.aborted?'cancelled':'denied');
   if(reply.status===401||reply.status===403)return fail('denied');if(reply.status===409){rejected++;progress();continue;}if(reply.status>=500){interrupted=true;coverage='partial';break;}if(reply.status!==200)return fail('error');
   const parsed=parseSelectiveDetail(reply.data,id,day);if(!parsed){interrupted=true;coverage='partial';break;}
   orders.push({...parsed.order,verified_at:parsed.consultedAt});
   progress();
  }
  if(!await valid())return fail(signal.aborted?'cancelled':'denied');
  const end=startOffset+orders.length+rejected;
  return {ok:true,orders,rejected,authorizedCandidates:ids.length,coverage,interrupted,nextOffset:end<ids.length?end:null};
 }catch{return fail(signal.aborted?'cancelled':'error');}
}
