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
   const status=(error as {context?:{status?:unknown}}).context?.status;
   return {status:typeof status==='number'?status:503,data:null};
  }
 };
}
