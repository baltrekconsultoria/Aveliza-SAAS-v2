/** Review-only RW browser transport. Not imported by the RO frontend or standalone build.
 * Authorization remains in live Auth + SQL; client context checks are defense in depth.
 * No fallback, retries, optimistic writes, credentials persistence or service role.
 */
import {isId,isRecord} from "./dispatchContract";
import {operations} from "./operationsContract";
import type {Transport,Wire} from "./dispatchController";
import type {OperationsTransport,OperationsWire} from "./operationsController";
import {P06_ORIGIN,P06_PROJECT,isPublishableKey} from "./cloudReadTransport";
type Command=Wire|OperationsWire;
type Session={actor:string;token:string};
const allowed={DISPATCH:["ASSIGN","CANCEL"],...operations} as const;
export function createCloudFunctionalTransport(d:{origin:string;key:string;actor:string;module:Command["module"];context:string;session:()=>Promise<Session|null>;fetcher?:typeof fetch}):Transport&OperationsTransport{
 if(d.origin!==P06_ORIGIN||!isPublishableKey(d.key)||!isId(d.actor)||!isId(d.context)||!Object.hasOwn(allowed,d.module))throw Error("P06_CLOUD_CONFIG");
 const request=d.fetcher??fetch;
 const deny=(status:number,code:string)=>({status,body:{ok:false,code}});
 return async command=>{
  if(command.module!==d.module||!isId(command.request_key)||!isRecord(command.payload))return deny(400,"CONTEXT_DENIED");
  const read=command.operation==="READ"||command.operation==="SNAPSHOT";
  if(!read&&!(allowed[d.module] as readonly string[]).includes(command.operation))return deny(403,"CHANNEL_DENIED");
  const field=d.module==="DISPATCH"?"load_id":d.module==="RECEPTION"?"lot_id":"route_id";
  if(command.operation==="READ"?Object.keys(command.payload).length!==0:command.payload[field]!==d.context||command.operation==="SNAPSHOT"&&Object.keys(command.payload).length!==1)return deny(400,"CONTEXT_DENIED");
  try{
   const session=await d.session();
   if(!session||session.actor!==d.actor||!/^[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+$/.test(session.token))return deny(401,"SESSION_REQUIRED");
   const response=await request(P06_PROJECT+"/functions/v1/persist06-qa/"+(read?"read":"write"),{method:"POST",headers:{"Content-Type":"application/json",apikey:d.key,Authorization:"Bearer "+session.token},body:JSON.stringify(command),cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)});
   // Do not turn any failure into a success or automatically replay a mutation.
   if(response.status!==200)return deny(response.status,"UNCONFIRMED");
   const raw:unknown=await response.json();
   const codes=command.operation==="SNAPSHOT"?["SNAPSHOT"]:command.operation==="READ"?["CONFIRMED","RECEIPT_UNKNOWN"]:["CONFIRMED"];
   if(!isRecord(raw)||raw.ok!==true||!codes.includes(String(raw.code)))return deny(503,"INVALID_RESPONSE");
   const latest=await d.session();
   if(!latest||latest.actor!==session.actor||latest.token!==session.token)return deny(401,"SESSION_CHANGED");
   return {status:200,body:raw};
  }catch{return deny(503,"UNCONFIRMED");}
 };
}
