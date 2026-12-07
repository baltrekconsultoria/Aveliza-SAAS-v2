/** Context discovery candidate. Scope is checked explicitly; productive callers
 * cannot consume a QA page even if the RPC is accidentally exposed.
 * No actor/context supplied for discovery and no fallback to local lists.
 */
import {isId,isRecord} from "../../qaPersistence/dispatchContract";
import {P07_PROJECT,type P07Session} from "./persist07RpcTransport";
export type P07Module="DISPATCH"|"RECEPTION"|"REPARTO";
export type P07Scope="SYNTHETIC_QA"|"PRODUCTIVE";
export type P07ContextItem={id:string;label:string;scope:P07Scope};
export type P07ContextPage={module:P07Module;scope:P07Scope;items:P07ContextItem[];next_cursor:string|null};
const valid=(s:P07Session|null,actor:string):s is P07Session=>!!s&&s.actor===actor&&/^[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+\.[-A-Za-z0-9_]+$/.test(s.token);
export function parseP07ContextPage(raw:unknown,module:P07Module,scope:P07Scope,after:string|null,limit:number):P07ContextPage|null{
 if(!isRecord(raw)||raw.ok!==true||raw.module!==module||raw.scope!==scope||!Array.isArray(raw.items)||raw.items.length>limit||!(raw.next_cursor===null||isId(raw.next_cursor)))return null;
 const items:P07ContextItem[]=[];
 let previous=after;
 for(const item of raw.items){
  if(!isRecord(item)||!isId(item.id)||item.scope!==scope||typeof item.label!=="string"||!item.label.trim()||item.label.length>160||(previous!==null&&item.id<=previous))return null;
  items.push({id:item.id,label:item.label,scope});previous=item.id;
 }
 if(raw.next_cursor!==null&&(items.length!==limit||raw.next_cursor!==previous))return null;
 return {module,scope,items,next_cursor:raw.next_cursor as string|null};
}
type Config={enabled:boolean;projectUrl:string;publishableKey:string;actor:string;expectedScope:P07Scope;session:()=>Promise<P07Session|null>;fetcher?:typeof fetch};
export function createP07ContextCatalog(d:Config){
 if(d.projectUrl.replace(/\/$/,"")!==P07_PROJECT||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(d.publishableKey)||!isId(d.actor)||!["SYNTHETIC_QA","PRODUCTIVE"].includes(d.expectedScope))throw Error("P07_CATALOG_CONFIG");
 return async(module:P07Module,after:string|null=null,limit=50):Promise<P07ContextPage>=>{
  if(d.enabled!==true||!["DISPATCH","RECEPTION","REPARTO"].includes(module)||!(after===null||isId(after))||!Number.isSafeInteger(limit)||limit<1||limit>100)throw Error("P07_CATALOG_DENIED");
  try{
   const session=await d.session();
   if(!valid(session,d.actor))throw Error("SESSION_REQUIRED");
   const response=await (d.fetcher??fetch)(P07_PROJECT+"/rest/v1/rpc/p07_review_contexts",{
    method:"POST",headers:{"Content-Type":"application/json","Accept":"application/json",apikey:d.publishableKey,Authorization:"Bearer "+session.token},
    body:JSON.stringify({p_module:module,p_after:after,p_limit:limit}),cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)
   });
   if(response.status!==200)throw Error("RPC_DENIED");
   const page=parseP07ContextPage(await response.json(),module,d.expectedScope,after,limit);
   const latest=await d.session();
   if(!page||!valid(latest,d.actor)||latest.token!==session.token)throw Error("INVALID_CONTEXT_PAGE");
   return page;
  }catch{throw Error("P07_CATALOG_UNAVAILABLE");}
 };
}
