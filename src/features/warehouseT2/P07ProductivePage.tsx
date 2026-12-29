/** Composes the productive read workspace with the existing authenticated client.
 * Default off; no new Supabase client and no use of simulator.
 */
import {useEffect,useMemo,useState} from "react";
import {supabase} from "../../lib/supabase";
import {createP07ContextCatalog,type P07Module} from "./persist07ContextCatalog";
import {createP07RpcTransport} from "./persist07RpcTransport";
import {isRecord,parseSnapshot} from "../../qaPersistence/dispatchContract";
import {parseOperationsSnapshot} from "../../qaPersistence/operationsContract";
import {P07ReadWorkspace,type P07ReadAccess} from "./P07ReadWorkspace";
import {p07ModulesForRole} from "./persist07AccessPolicy";
import {P07T1ReadCandidate} from "./P07T1ReadCandidate";
export function P07ProductivePage({actor,role}:{actor:string;role:string}){
 const enabled=import.meta.env.VITE_AUTH_MODE==="supabase"&&import.meta.env.VITE_ENABLE_T2_PRODUCTIVE_RPC==="true"&&import.meta.env.VITE_QA_MODE!=="true";
 const modules:readonly P07Module[]=p07ModulesForRole(role);
 const [epoch,setEpoch]=useState(0);
 useEffect(()=>{
  if(!enabled)return;
  const {data:{subscription}}=supabase.auth.onAuthStateChange(()=>{setEpoch(n=>n+1);});
  return ()=>subscription.unsubscribe();
 },[enabled,actor]);
 const access=useMemo<P07ReadAccess|null>(()=>{
  if(!enabled||!["administrator","driver"].includes(role))return null;
  const session=async()=>{
   const {data,error}=await supabase.auth.getSession(),s=data.session;
   if(error||!s||s.user.id!==actor||s.user.is_anonymous===true||s.user.role!=="authenticated"||!s.access_token)return null;
   return {actor,token:s.access_token};
  };
  const base={enabled,actor,projectUrl:import.meta.env.VITE_SUPABASE_URL,publishableKey:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,session};
  try{
   const catalog=createP07ContextCatalog({...base,expectedScope:"PRODUCTIVE"});
   return {catalog,snapshot:async(module,id)=>{
    if(role==="driver"&&module!=="REPARTO")throw Error("P07_MODULE_DENIED");
    const send=createP07RpcTransport({...base,module,context:id,expectedScope:"PRODUCTIVE"});
    const key=crypto.randomUUID(),field=module==="DISPATCH"?"load_id":module==="RECEPTION"?"lot_id":"route_id";
    const payload={[field]:id};
    const result=module==="DISPATCH"?await send({module,operation:"SNAPSHOT",request_key:key,payload}):await send({module,operation:"SNAPSHOT",request_key:key,payload});
    if(result.status!==200||!isRecord(result.body)||result.body.code!=="SNAPSHOT")throw Error("P07_READ_DENIED");
    const projection=module==="DISPATCH"?parseSnapshot(result.body.result,id,key):parseOperationsSnapshot(result.body.result,module,id,key);
    if(!projection)throw Error("P07_READ_INVALID");return projection;
   }};
  }catch{return null;}
 },[actor,role,enabled]);
 if(!access)return <main role="status">La consulta T2 no está habilitada para esta sesión.</main>;
 return <><P07ReadWorkspace sessionKey={actor+":"+role+":"+epoch} access={access} modules={modules}/>{import.meta.env.VITE_ENABLE_T1_PURCHASE_READ === "true" && role === "administrator" && <div key={actor+":"+role+":"+epoch}><P07T1ReadCandidate actor={actor} role={role}/></div>}</>;
}
