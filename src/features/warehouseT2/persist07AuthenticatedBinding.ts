/** App-side composition, deliberately not mounted until the authorized context
 * catalog and productive source contract are completed. No alternate client.
 */
import {supabase} from "../../lib/supabase";
import {createP07OperationalBinding,type P07Context,type P07Binding} from "./persist07OperationalBinding";
export async function bindP07AuthenticatedContext(context:P07Context):Promise<P07Binding>{
 if(import.meta.env.VITE_AUTH_MODE!=="supabase"||import.meta.env.VITE_ENABLE_T2_PRODUCTIVE_RPC!=="true"||import.meta.env.VITE_QA_MODE==="true")throw Error("P07_DISABLED");
 const session=async()=>{
  const {data,error}=await supabase.auth.getSession();
  const s=data.session;
  if(error||!s||s.user.is_anonymous===true||s.user.role!=="authenticated"||!s.access_token)return null;
  return {actor:s.user.id,token:s.access_token};
 };
 const initial=await session();
 if(!initial)throw Error("P07_SESSION_REQUIRED");
 return createP07OperationalBinding({
  enabled:true,expectedScope:"PRODUCTIVE",projectUrl:import.meta.env.VITE_SUPABASE_URL,
  publishableKey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
  actor:initial.actor,context,session,storage:window.sessionStorage
 });
}
