/** P07.2 transport candidate: existing Auth session -> exact Supabase RPC.
 * Not mounted in the production navigation. No fallback, token persistence or retry.
 * Server-side live authorization remains mandatory; client validation is defense in depth.
 */
import {isId,isRecord,parseSnapshot} from "../../qaPersistence/dispatchContract";
import {operations,parseOperationsSnapshot} from "../../qaPersistence/operationsContract";
import type {Transport,Wire} from "../../qaPersistence/dispatchController";
import type {OperationsTransport,OperationsWire} from "../../qaPersistence/operationsController";
export const P07_PROJECT="https://tvwjtuotawpamkgtiote.supabase.co";
type Command=Wire|OperationsWire;
export type P07Session={actor:string;token:string};
type SessionSource=()=>Promise<P07Session|null>;
const modules={DISPATCH:"dispatch",RECEPTION:"reception",REPARTO:"reparto"} as const;
const writes={DISPATCH:["ASSIGN","CANCEL"],...operations} as const;
const fields={DISPATCH:"load_id",RECEPTION:"lot_id",REPARTO:"route_id"} as const;
const deny=(status:number,code:string)=>({status,body:{ok:false,code}});
const maxBytes=65536;
const validSession=(s:P07Session|null,actor:string):s is P07Session=>!!s&&s.actor===actor&&/^[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+$/.test(s.token);
type Config={expectedScope?:"PRODUCTIVE";enabled:boolean;projectUrl:string;publishableKey:string;actor:string;module:Command["module"];context:string;session:SessionSource;fetcher?:typeof fetch};
export function createP07RpcTransport(d:Config):Transport&OperationsTransport{
 if(d.projectUrl.replace(/\/$/,"")!==P07_PROJECT||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(d.publishableKey)||!isId(d.actor)||!isId(d.context)||!Object.hasOwn(modules,d.module))throw Error("P07_CONFIG_DENIED");
 const module=d.module,field=fields[module],request=d.fetcher??fetch;
 return async(command:Command)=>{
  if(d.enabled!==true)return deny(404,"P07_DISABLED");
  if(!command||command.module!==module||!isId(command.request_key)||!isRecord(command.payload))return deny(400,"CONTEXT_DENIED");
  const op=command.operation,read=op==="SNAPSHOT"||op==="READ";
  if(!read&&!(writes[module] as readonly string[]).includes(op))return deny(403,"CHANNEL_DENIED");
  if(op==="READ"?Object.keys(command.payload).length!==0:command.payload[field]!==d.context||op==="SNAPSHOT"&&Object.keys(command.payload).length!==1)return deny(400,"CONTEXT_DENIED");
  try{
   // The request actor comes exclusively from Auth context, never a payload field.
   if(Object.keys(command.payload).some(k=>["actor","actor_id","session","session_id","auth_actor","principal_id"].includes(k)))return deny(400,"CONTEXT_DENIED");
   const body=JSON.stringify({op,p:command.payload,k:command.request_key});
   if(new TextEncoder().encode(body).length>maxBytes)return deny(413,"TOO_LARGE");
   const session=await d.session();
   if(!validSession(session,d.actor))return deny(401,"SESSION_REQUIRED");
   const response=await request(P07_PROJECT+"/rest/v1/rpc/p07_review_"+modules[module]+"_"+(read?"read":"write"),{
    method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json",apikey:d.publishableKey,Authorization:"Bearer "+session.token},
    body,cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)
   });
   if(response.status!==200)return deny(response.status,"UNCONFIRMED");
   const raw:unknown=await response.json();
   const latest=await d.session();
   if(!validSession(latest,d.actor)||latest.token!==session.token)return deny(401,"SESSION_CHANGED");
   if(op==="READ"&&raw===null)return {status:200,body:{ok:true,code:"RECEIPT_UNKNOWN",result:null}};
   if(!isRecord(raw)||raw.ok!==true||raw.request_key!==command.request_key)return deny(503,"INVALID_RESPONSE");
   // Future productive RPC contract must explicitly attest scope. Legacy QA snapshots cannot satisfy it.
   if(d.expectedScope==="PRODUCTIVE"&&raw.scope!=="PRODUCTIVE")return deny(503,"SCOPE_DENIED");
   if(op==="SNAPSHOT"){
    const parsed=module==="DISPATCH"?parseSnapshot(raw,d.context,command.request_key):parseOperationsSnapshot(raw,module,d.context,command.request_key);
    if(!parsed)return deny(503,"INVALID_RESPONSE");
    return {status:200,body:{ok:true,code:"SNAPSHOT",result:{...parsed,ok:true,operation:"SNAPSHOT",request_key:command.request_key}}};
   }
   // Controllers verify receipt identity, operation and business IDs against their
   // pending journal; missing receipt is never confirmation of a failed mutation.
   if(typeof raw.operation!=="string"||!(writes[module] as readonly string[]).includes(raw.operation)||typeof raw.replayed!=="boolean"||op!=="READ"&&raw.operation!==op)return deny(503,"INVALID_RESPONSE");
   if(module==="DISPATCH"){
    if(!isId(raw.assignment_id)||!isId(raw.reservation_id))return deny(503,"INVALID_RESPONSE");
    return {status:200,body:{ok:true,code:"CONFIRMED",result:{ok:true,request_key:raw.request_key,operation:raw.operation,assignment_id:raw.assignment_id,reservation_id:raw.reservation_id,replayed:raw.replayed}}};
   }
   if(raw[field]!==d.context)return deny(503,"INVALID_RESPONSE");
   const business=module==="RECEPTION"?"business_id":"line_id";
   if(!isId(raw[business])&&!(module==="REPARTO"&&raw.operation==="ARRIVE"&&raw[business]===null))return deny(503,"INVALID_RESPONSE");
   return {status:200,body:{ok:true,code:"CONFIRMED",result:{ok:true,request_key:raw.request_key,operation:raw.operation,[field]:d.context,[business]:raw[business],replayed:raw.replayed}}};
  }catch{return deny(503,"UNCONFIRMED");}
 };
}
