/** Explicit opt-in adapter; never mounted by the current workspace. */
import type {SupabaseClient} from '@supabase/supabase-js';
import type {SelectiveOrderPort} from './selectiveOrderTransport';
import {noteOrderProof} from './orderProofs';

// Only server-defined diagnostic codes are exposed; never surface the raw response body.
const ORDER_409_CODES=new Set(['order_not_verified','candidate_changed']);
const ORDER_409_REASONS=new Set(['invalid_header_field','blank_header_title','duplicate_header_title','unverified_header_title','unaccredited_detail_association','partial_detail_page','pilot_detail_limit','detail_title_changed','detail_disappeared','source_changed','customer_mismatch','blank_detail_title','orphan_detail_title','other_validation_issue','no_verified_lines','partial_result']);
export function safeOrder409(value:unknown){
 const v=typeof value==='object'&&value!==null&&!Array.isArray(value)?value as {code?:unknown;reasons?:unknown}:null;
 const code=typeof v?.code==='string'&&ORDER_409_CODES.has(v.code)?v.code:null;
 const reasons=Array.isArray(v?.reasons)?[...new Set(v.reasons.slice(0,20).map((reason:unknown)=>typeof reason==='string'&&ORDER_409_REASONS.has(reason)?reason:'other_validation_issue'))]:[];
 return {code,reasons};
}
export async function readSafeOrder409(context:{clone?:()=>{json?:()=>Promise<unknown>}}|undefined){
 try{return safeOrder409(await context?.clone?.().json?.());}catch{return safeOrder409(null);}
}
export function createSelectiveOrderSupabasePort(client:SupabaseClient,actor:string,enabled=false):SelectiveOrderPort {
 return {actor,enabled,
  session:async()=>{
   const {data,error}=await client.auth.getSession(),session=data.session;
   if(error||!session||session.user.id!==actor||session.user.role!=='authenticated'||session.user.is_anonymous===true||!session.access_token)return null;
   return {actor,token:session.access_token};
  },
  invoke:async(body,signal)=>{
   if(!enabled||signal.aborted)return {status:403,data:null};
   const {data,error}=await client.functions.invoke('p07-verified-order-read',{body,signal});
   if(!error){
    if(body.header_id&&body.delivery_date&&(data as {logistics_proof?:unknown}|null)?.logistics_proof==='recorded')noteOrderProof(actor,body.delivery_date,body.header_id);
    return {status:200,data};
   }
   const context=(error as {context?:{status?:unknown;headers?:{get?:(name:string)=>string|null};clone?:()=>{json?:()=>Promise<unknown>}}}).context;
   const status=context?.status;
   const code=typeof status==='number'?status:503;
   if(code===409){
    return {status:code,data:null,...await readSafeOrder409(context)};
   }
   let retryAfter:number|null=null,errorCode:string|null=null;
   if(code===429||code>=500){
    // Seconds asked by the server: header when exposed, else the numeric field of the error body; plus its short cause code.
    const header=Number(context?.headers?.get?.('Retry-After'));
    if(Number.isFinite(header)&&header>0)retryAfter=header;
    const reply=await context?.clone?.().json?.().catch(()=>null) as {retry_after_s?:unknown;code?:unknown}|null;
    if(retryAfter===null&&typeof reply?.retry_after_s==='number'&&reply.retry_after_s>0)retryAfter=reply.retry_after_s;
    if(typeof reply?.code==='string'&&/^[a-z0-9_]{1,60}$/.test(reply.code))errorCode=reply.code;
   }
   return {status:code,data:null,retryAfter,code:errorCode};
  }
 };
}
