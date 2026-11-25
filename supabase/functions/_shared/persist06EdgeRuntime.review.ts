// Source-only runtime candidate. No Deno.serve, no deployment config.
import {createProjectAuth} from "../../../docs/persist06/persist06HostedAuth.ts";
import {prepareHostedChannels,createHostedChannelHandlers} from "../../../docs/persist06/persist06HostedChannels.ts";
import {prepareHostedSqlTransport,prepareHostedWriteSqlTransport} from "./persist06HostedSqlTransport.review.ts";
const PROJECT="https://tvwjtuotawpamkgtiote.supabase.co";
// Edge relay may forward either the function-name path or the full API path.
const ROOTS=["/functions/v1/persist06-qa","/persist06-qa"];
type Env=(name:string)=>string|undefined;
const response=(status:number,code:string)=>new Response(JSON.stringify({ok:false,code}),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
export async function preparePersist06EdgeRuntime(env:Env){
 const flag=(name:string)=>{const v=env(name)??"0";if(v!=="0"&&v!=="1")throw Error("P06_EDGE_CONFIG");return v==="1";};
 const readEnabled=flag("P06_QA_READ_ENABLED"),writeEnabled=flag("P06_QA_WRITE_ENABLED");
 if(writeEnabled&&!readEnabled)throw Error("P06_EDGE_CONFIG");
 // Disabled startup must not read secrets, initialize Auth or open a connection.
 if(!readEnabled)return async(_req:Request)=>response(404,"PILOT_DISABLED");
 const get=(name:string)=>{const value=env(name);if(!value)throw Error("P06_EDGE_CONFIG");return value;};
 if(get("P06_QA_PROJECT_URL")!==PROJECT)throw Error("P06_EDGE_CONFIG");
 const origins=new Set(get("P06_QA_ORIGINS").split(",").map(s=>s.trim()));
 const read={url:get("P06_QA_RO_DB_URL"),ca:get("P06_QA_DB_CA_PEM"),signingKeyHex:get("P06_QA_RO_HMAC_HEX")};
 const write=writeEnabled?{url:get("P06_QA_RW_DB_URL"),ca:read.ca,signingKeyHex:get("P06_QA_RW_HMAC_HEX")}:undefined;
 const configs=await prepareHostedChannels({readEnabled,writeEnabled,read,write});
 const auth=createProjectAuth(PROJECT,get("P06_QA_PUBLISHABLE_KEY"));
 const common={...auth,origins};
 const handlers=createHostedChannelHandlers({...common,read:{...common,enabled:true,sign:configs.read!.sign,invokeWithLiveSession:prepareHostedSqlTransport({enabled:true,url:read.url,ca:read.ca})},write:write&&configs.write?{...common,enabled:true,sign:configs.write.sign,invokeWithLiveSession:prepareHostedWriteSqlTransport({enabled:true,url:write.url,ca:write.ca})}:null});
 return async(req:Request)=>{
  const u=new URL(req.url);
  if(u.search||u.hash)return response(404,"ROUTE_DENIED");
  if(ROOTS.some(root=>u.pathname===root+"/read"))return handlers.read(req);
  if(ROOTS.some(root=>u.pathname===root+"/write"))return handlers.write(req);
  return response(404,"ROUTE_DENIED");
 };
}

/** Hosted RO release candidate: even a misconfigured write flag cannot enable RW.
 * Never consult RW credentials, never route to a write handler. No deployment here.
 */
export async function preparePersist06ReadOnlyRuntime(env:Env){
 const handler=await preparePersist06EdgeRuntime(name=>name==="P06_QA_WRITE_ENABLED"?"0":env(name));
 return async(req:Request)=>{
  const path=new URL(req.url).pathname;
  if(!ROOTS.some(root=>path===root+"/read"))return response(404,"PILOT_DISABLED");
  return handler(req);
 };
}
