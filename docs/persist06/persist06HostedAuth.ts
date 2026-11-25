/** Server-only adapter. No Edge entrypoint, no hosted DB grants or credentials.
 * getUser verifies the exact bearer against the configured project Auth server.
 * Session/authorization must also be checked inside the future SQL transaction.
 */
import {createClient} from "@supabase/supabase-js";
import {createPersistenceHttpBoundary,type Assertion} from "./persist06HttpBoundary.ts";
import {isHostedWriteOperation} from "./persist06HostedWriteSqlPort.ts";

type AuthResult={data:{user:{id:string;is_anonymous?:boolean}|null};error:{status?:number}|null};
type GetUser=(token:string)=>Promise<AuthResult>;
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function createHostedAuthVerifier(getUser:GetUser){
 return async(token:string)=>{
  const {data,error}=await getUser(token);
  if(error){
   // Unavailability must not be mistaken for an invalid credential.
   if(error.status===401||error.status===403||error.status===400)return null;
   throw Error("AUTH_UNAVAILABLE");
  }
  const user=data?.user;
  if(!user||!UUID.test(user.id)||user.is_anonymous!==false)return null;
  return {id:user.id.toLowerCase(),is_anonymous:false};
 };
}

export function createProjectAuth(projectUrl:string,publishableKey:string){
 const url=new URL(projectUrl);
 // Deliberately restricted to a project URL and new-style public key.
 // Legacy keys require independent review; no secret/service_role accepted.
 if(url.protocol!=="https:"||!(/^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname))||url.port||url.username||url.password||url.pathname!=="/"||url.search||url.hash||!/^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey))throw Error("INVALID_AUTH_CONFIG");
 const client=createClient(url.origin,publishableKey,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 return {issuer:url.origin+"/auth/v1",authenticate:createHostedAuthVerifier(token=>client.auth.getUser(token))};
}

export type HostedReviewDeps={
 enabled:boolean;
 issuer:string;
 origins:ReadonlySet<string>;
 authenticate:ReturnType<typeof createHostedAuthVerifier>;
 // These ports are server-only. A future implementation must use a dedicated
 // restricted role and an atomic SQL session + scope + operation check.
 sign:(message:string)=>Promise<string>;
 invokeWithLiveSession:(assertion:Assertion)=>Promise<unknown>;
 now?:()=>number;
 exposeWriteCapabilities?:boolean;
};

/** Server-side secondary mask: when HTTP writes are OFF, hide all capabilities
 * and mutation-only references regardless of the database's current snapshot.
 */
export function maskWriteCapabilities(module:string,raw:unknown):unknown{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return raw;
 const r=raw as Record<string,unknown>;
 if(module==="DISPATCH")return {...r,can_assign:false,can_cancel:false};
 if(module==="RECEPTION")return {...r,permissions:{correct:false,record:false,close:false,receive:false},evidence:[]};
 if(module==="REPARTO")return {...r,permissions:{arrive:false,deliver:false,return:false,handoff:false,relocate:false,accept:false},recipients:[],evidence:[],handoffs:Array.isArray(r.handoffs)?r.handoffs.map(h=>h&&typeof h==="object"&&!Array.isArray(h)?{...h,destination:null}:h):r.handoffs};
 return raw;
}

/** Review adapter: deliberately only allows consultation while the remote
 * mutation gateway is not accredited. Never deploy this artifact as-is.
 * The session port cannot be replaced with a client-supplied actor or JWT
 * presence test. The returned receipt/projection still passes the old boundary.
 */
export function createHostedReadReview(d:HostedReviewDeps){
 const invoke=async(a:Assertion)=>{
  if(a.operation!=="READ"&&a.operation!=="SNAPSHOT")throw Error("HOSTED_WRITES_DISABLED");
  const result=await d.invokeWithLiveSession(a);
  return a.operation==="SNAPSHOT"&&!d.exposeWriteCapabilities?maskWriteCapabilities(a.module,result):result;
 };
 const handler=createPersistenceHttpBoundary({...d,invoke});
 return async(req:Request)=>{
  // Require an explicit browser origin for this QA review surface.
  if(!req.headers.get("origin")||!d.origins.has(req.headers.get("origin")!))
   return new Response(JSON.stringify({ok:false,code:"ORIGIN_DENIED"}),{status:403,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
  return handler(req);
 };
}

/** Separate HTTP write channel, no automatic retry and no read fallback. */
export function createHostedWriteReview(d:HostedReviewDeps){
 const handler=createPersistenceHttpBoundary({...d,channel:"write",invoke:async a=>{
  if(!isHostedWriteOperation(a.module,a.operation))throw Error("HOSTED_CHANNEL_DENIED");
  return d.invokeWithLiveSession(a);
 }});
 return async(req:Request)=>{
  const origin=req.headers.get("origin");
  if(!origin||!d.origins.has(origin))
   return new Response(JSON.stringify({ok:false,code:"ORIGIN_DENIED"}),{status:403,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
  return handler(req);
 };
}
