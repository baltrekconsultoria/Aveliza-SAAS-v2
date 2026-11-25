// Browser-only local review. Never returns an operational evidence ID.
export const EVIDENCE_MAX_BYTES=5*1024*1024;
export const EVIDENCE_ACCEPT="image/jpeg,image/png,image/webp";
export type EvidencePurpose="WEIGHING"|"DELIVERY"|"RETURN";
export const EVIDENCE_LABELS:Record<EvidencePurpose,string>={WEIGHING:"Pesaje",DELIVERY:"Entrega",RETURN:"Devolución"};
export type LocalEvidence={mime:string;bytes:number;sha256:string};
export type EvidenceValidation={ok:true;metadata:LocalEvidence}|{ok:false;code:"FORMAT"|"SIZE"|"SIGNATURE"|"UNAVAILABLE"};
export async function inspectLocalEvidence(file:Blob):Promise<EvidenceValidation>{
 if(!EVIDENCE_ACCEPT.split(",").includes(file.type))return {ok:false,code:"FORMAT"};
 if(!Number.isSafeInteger(file.size)||file.size<1||file.size>EVIDENCE_MAX_BYTES)return {ok:false,code:"SIZE"};
 try{
  const buffer=await file.arrayBuffer(),b=new Uint8Array(buffer);
  if(b.length!==file.size)return {ok:false,code:"UNAVAILABLE"};
  const valid=file.type==="image/png"?b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v):file.type==="image/jpeg"?b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255:b.length>=12&&String.fromCharCode(...b.subarray(0,4))==="RIFF"&&String.fromCharCode(...b.subarray(8,12))==="WEBP";
  if(!valid)return {ok:false,code:"SIGNATURE"};
  const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffer)),x=>x.toString(16).padStart(2,"0")).join("");
  return {ok:true,metadata:{mime:file.type,bytes:file.size,sha256}};
 }catch{return {ok:false,code:"UNAVAILABLE"};}
}
