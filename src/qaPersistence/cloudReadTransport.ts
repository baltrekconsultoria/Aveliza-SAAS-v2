// QA browser only: real hosted read channel, no fallback and no write calls.
import {isId,isRecord} from "./dispatchContract";
import type {Transport,Wire} from "./dispatchController";
import type {OperationsTransport,OperationsWire} from "./operationsController";
export const P06_PROJECT="https://tvwjtuotawpamkgtiote.supabase.co";
export const P06_ORIGIN="https://avelizafase2.netlify.app";
export const P06_READ_URL=P06_PROJECT+"/functions/v1/persist06-qa/read";
export function isPublishableKey(value:unknown):value is string{return typeof value==="string"&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(value);}
type Command=Wire|OperationsWire;
type Session={actor:string;token:string};
const denied=(status:number,code:string)=>({status,body:{ok:false,code}});
export function createCloudReadTransport(d:{origin:string;key:string;actor:string;module:Command["module"];context:string;session:()=>Promise<Session|null>;fetcher?:typeof fetch;onStatus?:(code:string)=>void}):Transport&OperationsTransport{
 if(d.origin!==P06_ORIGIN||!isPublishableKey(d.key)||!isId(d.actor)||!isId(d.context)||!["DISPATCH","RECEPTION","REPARTO"].includes(d.module))throw Error("P06_CLOUD_CONFIG");
 const request=d.fetcher??fetch;
 const reject=(status:number,code:string)=>{d.onStatus?.(code);return denied(status,code);};
 return async command=>{
  if(command.module!==d.module||!isId(command.request_key)||!(command.operation==="READ"||command.operation==="SNAPSHOT"))return reject(403,"CHANNEL_DENIED");
  const field=d.module==="DISPATCH"?"load_id":d.module==="RECEPTION"?"lot_id":"route_id";
  if(!isRecord(command.payload)||(command.operation==="READ"?Object.keys(command.payload).length!==0:Object.keys(command.payload).join(",")!==field||command.payload[field]!==d.context))return reject(400,"CONTEXT_DENIED");
  try{
   const session=await d.session();
   if(!session||session.actor!==d.actor||!/^[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+$/.test(session.token))return reject(401,"SESSION_REQUIRED");
   const response=await request(P06_READ_URL,{method:"POST",headers:{"Content-Type":"application/json",apikey:d.key,Authorization:"Bearer "+session.token},body:JSON.stringify(command),cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)});
   if(response.status!==200)return reject(response.status,response.status===401?"SESSION_DENIED":response.status===403?"ACCESS_DENIED":response.status===404?"PILOT_DISABLED":"UNAVAILABLE");
   const raw:unknown=await response.json();
   if(!isRecord(raw)||raw.ok!==true||!["SNAPSHOT","CONFIRMED","RECEIPT_UNKNOWN"].includes(String(raw.code)))return reject(503,"INVALID_RESPONSE");
   // Reject a snapshot which would enable mutation controls; server RO is mandatory.
   if(command.operation==="SNAPSHOT"){
    const r=raw.result;
    if(raw.code!=="SNAPSHOT"||!isRecord(r))return reject(503,"INVALID_RESPONSE");
    if(d.module==="DISPATCH"?(r.can_assign!==false||r.can_cancel!==false):(!isRecord(r.permissions)||Object.values(r.permissions).some(v=>v!==false)))return reject(503,"WRITE_CAPABILITY_DENIED");
   }
   // Do not expose stale data if the account changed while awaiting the response.
   const latest=await d.session();
   if(!latest||latest.actor!==session.actor||latest.token!==session.token)return reject(401,"SESSION_CHANGED");
   d.onStatus?.(String(raw.code));return {status:200,body:raw};
  }catch{return reject(503,"UNAVAILABLE");}
 };
}
