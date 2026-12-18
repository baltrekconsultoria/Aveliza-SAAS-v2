/** Explicit opt-in adapter; never mounted by the current workspace. */
import type {SupabaseClient} from '@supabase/supabase-js';
import type {SelectiveOrderPort} from './selectiveOrderTransport';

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
   if(!error)return {status:200,data};
   const context=(error as {context?:{status?:unknown;headers?:{get?:(name:string)=>string|null};clone?:()=>{json?:()=>Promise<unknown>}}}).context;
   const status=context?.status;
   const code=typeof status==='number'?status:503;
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
