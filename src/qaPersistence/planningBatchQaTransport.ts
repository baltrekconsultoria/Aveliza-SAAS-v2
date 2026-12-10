/** QA fixture only. No endpoint here is a production persistence contract. */
import {isOperationalDate} from '../f2Live/operationalDay';
import type {SupabaseClient} from '@supabase/supabase-js';
import {isId,isRecord} from './dispatchContract';
export type QaBatchItem={id:string;demand:string;resource:string;source:string;expected:number;quantity:number;assignments:{order:string;truck:string;quantity:number}[]};
type QaSession={actor:string;token:string};
export type QaBatchPort={enabled:boolean;scope:'SYNTHETIC_QA';actor:string;session:()=>Promise<QaSession|null>;invoke:(name:'save'|'read',payload:Record<string,unknown>,signal:AbortSignal)=>Promise<{status:number;data:unknown}>};
type ItemReceipt={program:string;revision:number};
type Result={ok:true;items:ItemReceipt[];replayed:boolean|null}|{ok:false;reason:'disabled'|'denied'|'cancelled'|'unknown'|'invalid'};
const fail=(reason:'disabled'|'denied'|'cancelled'|'unknown'|'invalid'):Result=>({ok:false,reason});
const text=(x:unknown):x is string=>typeof x==='string'&&x.trim().length>0&&x.length<=200;
const number=(x:unknown):x is number=>typeof x==='number'&&Number.isSafeInteger(x)&&x>=0;
const validItem=(i:QaBatchItem)=>!!i&&text(i.id)&&text(i.demand)&&text(i.resource)&&text(i.source)&&number(i.expected)&&number(i.quantity)&&Array.isArray(i.assignments)&&i.assignments.length<=100&&i.assignments.every(a=>!!a&&text(a.order)&&text(a.truck)&&number(a.quantity)&&a.quantity>0);
function parse(raw:unknown,expected:Set<string>,write:boolean):Result{
 if(!isRecord(raw)||!Array.isArray(raw.items)||raw.items.length!==expected.size||(write&&typeof raw.replayed!=='boolean')||(!write&&'replayed' in raw))return fail('unknown');
 const seen=new Set<string>(),items:ItemReceipt[]=[];
 for(const row of raw.items){if(!isRecord(row)||!text(row.program)||!expected.has(row.program)||seen.has(row.program)||!number(row.revision)||row.revision<1)return fail('unknown');seen.add(row.program);items.push({program:row.program,revision:row.revision})}
 return {ok:true,items,replayed:write?raw.replayed as boolean:null};
}
/** Caller retains request ID after an unknown result and must read before any retry. */
export async function qaPlanningBatch(port:QaBatchPort,kind:'save'|'read',day:string,requestId:string,items:QaBatchItem[]|string[],signal:AbortSignal):Promise<Result>{
 if(!port.enabled||port.scope!=='SYNTHETIC_QA')return fail('disabled');
 if(!isOperationalDate(day)||!isId(requestId)||!Array.isArray(items)||items.length<1||items.length>20)return fail('invalid');
 const ids=kind==='read'?(items.every(text)?items as string[]:null):((items as QaBatchItem[]).every(validItem)?(items as QaBatchItem[]).map(x=>x.id):null);
 if(!ids||new Set(ids).size!==ids.length)return fail('invalid');
 try{
  const initial=await port.session();if(signal.aborted)return fail('cancelled');if(!initial||initial.actor!==port.actor||!initial.token)return fail('denied');
  const payload=kind==='save'?{p_request:requestId,p_day:day,p_items:items}:{p_day:day,p_request:requestId};
  const response=await port.invoke(kind,payload,signal);if(signal.aborted)return fail('unknown');
  const current=await port.session();if(signal.aborted)return fail('unknown');if(!current||current.actor!==initial.actor||current.token!==initial.token)return fail('unknown');
  if(response.status===401||response.status===403)return fail('denied');if(response.status!==200)return fail('unknown');
  return parse(response.data,new Set(ids),kind==='save');
 }catch{return fail('unknown');}
}

/** Explicit QA-only RPC port, disabled unless a test harness opts in. */
export function createPlanningBatchQaPort(client:SupabaseClient,actor:string,enabled=false):QaBatchPort{
 return {enabled,actor,scope:'SYNTHETIC_QA',
  session:async()=>{const {data,error}=await client.auth.getSession();const s=data.session;if(error||!s||s.user.id!==actor||s.user.role!=='authenticated'||s.user.is_anonymous===true||!s.access_token)return null;return {actor,token:s.access_token}},
  invoke:async(kind,payload,signal)=>{if(!enabled||signal.aborted)return {status:403,data:null};const name=kind==='save'?'f54_fixture_save_batch':'f54_fixture_read_batch';const {data,error,status}=await client.rpc(name as never,payload as never).abortSignal(signal);return {data,status:error?(error.code==='42501'||error.code==='PGRST301'?403:status||500):status}}
 };
}