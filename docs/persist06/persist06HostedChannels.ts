/** Server-only configuration and composition. No entrypoint or hosted credential. */
import {createHostedAuthVerifier,createHostedReadReview,createHostedWriteReview,type HostedReviewDeps} from "./persist06HostedAuth.ts";
import {reviewDbConfig,type DbConfig} from "./persist06HostedSqlPort.ts";
import {reviewWriteDbConfig} from "./persist06HostedWriteSqlPort.ts";
const PROJECT_ISSUER="https://tvwjtuotawpamkgtiote.supabase.co/auth/v1";
type SecretInput={url:string;ca:string;signingKeyHex:string};
type ChannelConfig={db:DbConfig;sign:(message:string)=>Promise<string>};
export async function prepareHostedChannels(input:{readEnabled:boolean;writeEnabled:boolean;read?:SecretInput;write?:SecretInput}):Promise<{read:ChannelConfig|null;write:ChannelConfig|null}>{
 if(input.writeEnabled&&!input.readEnabled)throw Error("P06_CHANNEL_CONFIG");
 if(!input.readEnabled)return {read:null,write:null};
 if(!input.read||!(/^[0-9a-f]{64}$/.test(input.read.signingKeyHex)))throw Error("P06_CHANNEL_CONFIG");
 const read=reviewDbConfig(input.read);
 let write:DbConfig|null=null;
 if(input.writeEnabled){
  if(!input.write||!(/^[0-9a-f]{64}$/.test(input.write.signingKeyHex))||input.write.signingKeyHex===input.read.signingKeyHex)throw Error("P06_CHANNEL_CONFIG");
  write=reviewWriteDbConfig(input.write);
  if(write.password===read.password)throw Error("P06_CHANNEL_CONFIG");
 }
 const signer=async(hex:string,domain:string)=>{
  const bytes=Uint8Array.from(hex.match(/../g)!,b=>parseInt(b,16));
  const key=await crypto.subtle.importKey("raw",bytes,{name:"HMAC",hash:"SHA-256"},false,["sign"]);
  return async(message:string)=>{
   if(!message.startsWith(domain+":"))throw Error("P06_SIGN_DOMAIN_DENIED");
   const signature=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(message));
   return Array.from(new Uint8Array(signature),b=>b.toString(16).padStart(2,"0")).join("");
  };
 };
 return {read:{db:read,sign:await signer(input.read.signingKeyHex,"P06B-v1")},write:write&&input.write?{db:write,sign:await signer(input.write.signingKeyHex,"P06W-v1")}:null};
}
export function createHostedChannelHandlers(d:{issuer:string;origins:ReadonlySet<string>;authenticate:ReturnType<typeof createHostedAuthVerifier>;read:HostedReviewDeps|null;write:HostedReviewDeps|null}){
 if(d.issuer!==PROJECT_ISSUER||!d.origins.size||[...d.origins].some(o=>{try{const u=new URL(o);return u.protocol!=="https:"||u.origin!==o||!!u.username||!!u.password;}catch{return true;}})||d.write?.enabled&&!d.read?.enabled)throw Error("P06_CHANNEL_CONFIG");
 const common={issuer:d.issuer,origins:d.origins,authenticate:d.authenticate};
 const disabled={...common,enabled:false,sign:async()=>{throw Error("P06_DISABLED");},invokeWithLiveSession:async()=>{throw Error("P06_DISABLED");}};
 return {read:createHostedReadReview(d.read?{...d.read,...common,exposeWriteCapabilities:d.write?.enabled===true}:disabled),write:createHostedWriteReview(d.write?{...d.write,...common}:disabled)};
}
