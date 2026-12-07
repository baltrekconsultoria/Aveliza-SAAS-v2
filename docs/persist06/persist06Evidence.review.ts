/** PERSIST-06D server-only candidate. No deployed endpoint, no production storage grants.
 * Metadata must come from an authorized private repository, not browser input.
 */
import {isId} from "../../src/qaPersistence/dispatchContract.ts";
export const MAX_BYTES=5*1024*1024;
type Mime="image/jpeg"|"image/png"|"image/webp";
type Context={module:"RECEPTION";purpose:"WEIGHING";context:string}|{module:"REPARTO";purpose:"DELIVERY"|"RETURN";context:string};
export type PendingEvidence=Context&{id:string;actor:string;session:string;mime:Mime;bytes:number;sha256:string;expiresAt:number;status:"pending"};
type Verified={sha256:string;bytes:number;mime:Mime};
const ext:Record<Mime,string>={"image/jpeg":"jpg","image/png":"png","image/webp":"webp"};
export function evidenceKey(row:PendingEvidence){
 if(!isId(row.id)||!isId(row.context)||!isId(row.actor)||!isId(row.session)||!Object.hasOwn(ext,row.mime)||!(row.module==="RECEPTION"&&row.purpose==="WEIGHING"||row.module==="REPARTO"&&(row.purpose==="DELIVERY"||row.purpose==="RETURN"))||row.status!=="pending"||!Number.isSafeInteger(row.bytes)||row.bytes<1||row.bytes>MAX_BYTES||!/^[a-f0-9]{64}$/.test(row.sha256)||!Number.isSafeInteger(row.expiresAt))throw Error("EVIDENCE_INVALID");
 return "p06-qa/"+row.module.toLowerCase()+"/"+row.context+"/"+row.id+"."+ext[row.mime];
}
function magic(b:Uint8Array,mime:Mime){
 if(mime==="image/jpeg")return b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255;
 if(mime==="image/png")return b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v);
 return b.length>=12&&String.fromCharCode(...b.subarray(0,4))==="RIFF"&&String.fromCharCode(...b.subarray(8,12))==="WEBP";
}
type Ports={
 enabled:boolean;now:()=>number;
 authorize:(row:PendingEvidence)=>Promise<boolean>;
 // Exact server-derived key only; write-once storage is a prerequisite.
 get:(key:string,signal:AbortSignal)=>Promise<Response>;
 // MUST atomically recheck live session, grant, expiry, pending status and immutable metadata
 // while setting verified metadata and creating the scoped evidence reference, or do neither.
 confirm:(row:PendingEvidence,value:Verified)=>Promise<boolean>;
};
export async function finalizeEvidence(row:PendingEvidence,d:Ports):Promise<"DISABLED"|"DENIED"|"PENDING"|"MISMATCH"|"READY"|"CONFLICT">{
 if(!d.enabled)return "DISABLED";
 let key:string;try{key=evidenceKey(row);}catch{return "DENIED";}
 try{
  if(row.expiresAt<=d.now()||!await d.authorize(row))return "DENIED";
  const response=await d.get(key,AbortSignal.timeout(10000));
  if(response.status!==200||!response.body){await response.body?.cancel();return "PENDING";}
  const length=response.headers.get("content-length");
  if(length===null||!/^\d+$/.test(length)||Number(length)!==row.bytes||response.headers.get("content-type")!==row.mime){await response.body.cancel();return "MISMATCH";}
  const reader=response.body.getReader(),buffer=new Uint8Array(row.bytes);let offset=0;
  try{for(;;){const r=await reader.read();if(r.done)break;if(offset+r.value.byteLength>buffer.byteLength){await reader.cancel();return "MISMATCH";}buffer.set(r.value,offset);offset+=r.value.byteLength;}}finally{reader.releaseLock();}
  if(offset!==row.bytes)return "PENDING";
  if(!magic(buffer,row.mime))return "MISMATCH";
  const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffer)),x=>x.toString(16).padStart(2,"0")).join("");
  if(digest!==row.sha256)return "MISMATCH";
  if(row.expiresAt<=d.now()||!await d.authorize(row))return "DENIED";
  return await d.confirm(row,{sha256:digest,bytes:offset,mime:row.mime})?"READY":"CONFLICT";
 }catch{return "PENDING";}
}
