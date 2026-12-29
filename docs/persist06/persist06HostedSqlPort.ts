/** Review-only server transport; no URL or secret is bundled in R7.
 * The target gateway/schema is installed but remains OFF on hosted Supabase.
 * Never fall back to service_role, postgres, A3 or a disposable schema.
 */
import type {Assertion} from "./persist06HttpBoundary.ts";

const HOST="aws-1-us-west-2.pooler.supabase.com";
const PROJECT="tvwjtuotawpamkgtiote";
export const HOSTED_GATEWAY_ROLE="aveliza_p06_cloud_ro";
export const HOSTED_GATEWAY_QUERY="select persist06_cloud_gate.invoke($1::uuid,$2::uuid,$3::text,$4::text,$5::uuid,$6::text,$7::bigint,$8::text) as result";
export const ROLE_QUERY="select current_user as effective_role, session_user as login_role, current_setting('transaction_read_only') as read_only";
export const TIMEOUT_QUERY="set local statement_timeout = '5s'";
export type DbConfig={host:string;port:number;database:string;username:string;password:string;ssl:{ca:string;rejectUnauthorized:true;servername:string};prepare:false;max:1;connect_timeout:8;idle_timeout:5};
export function reviewDbConfig(input:{url:string;ca:string}):DbConfig{return reviewRoleDbConfig(input,HOSTED_GATEWAY_ROLE);}
export function reviewRoleDbConfig(input:{url:string;ca:string},role:typeof HOSTED_GATEWAY_ROLE|"aveliza_p06_cloud_rw"):DbConfig{
 if(role!==HOSTED_GATEWAY_ROLE&&role!=="aveliza_p06_cloud_rw")throw Error("P06_DB_CONFIG");
 let u:URL;
 try{u=new URL(input.url);}catch{throw Error("P06_DB_CONFIG");}
 const ca=input.ca.trim();
 if(u.protocol!=="postgresql:"||u.hostname!==HOST||u.port!=="5432"||u.pathname!=="/postgres"||u.username!==role+"."+PROJECT||!u.password||u.search!=="?sslmode=verify-full"||u.hash||!/^-----BEGIN CERTIFICATE-----\s+[A-Za-z0-9+/=\s]+-----END CERTIFICATE-----$/.test(ca))throw Error("P06_DB_CONFIG");
 let password:string;
 try{password=decodeURIComponent(u.password);}catch{throw Error("P06_DB_CONFIG");}
 return {host:HOST,port:5432,database:"postgres",username:u.username,password,ssl:{ca,rejectUnauthorized:true,servername:HOST},prepare:false,max:1,connect_timeout:8,idle_timeout:5};
}
type Query=(statement:string,parameters:readonly (string|number)[])=>Promise<readonly Record<string,unknown>[]>;
export type ReadOnlyTransaction=<T>(fn:(query:Query)=>Promise<T>)=>Promise<T>;
export type Diagnostic="CONFIG_DENIED"|"ROLE_DENIED"|"CONNECTION_AUTH"|"CONNECTION_TLS"|"CONNECTION_NETWORK"|"QUERY_TIMEOUT"|"GATEWAY_MISSING"|"GATEWAY_DENIED"|"UNCONFIRMED";
export function classifyTransportError(e:unknown):Diagnostic{
 const code=typeof e==="object"&&e!==null&&"code" in e?String(e.code):"";
 // Deliberately never return raw SQL, credentials, network messages or details.
 if(code==="28P01"||code==="28000")return "CONNECTION_AUTH";
 if(["CERT_HAS_EXPIRED","UNABLE_TO_VERIFY_LEAF_SIGNATURE","SELF_SIGNED_CERT_IN_CHAIN","ERR_TLS_CERT_ALTNAME_INVALID","DEPTH_ZERO_SELF_SIGNED_CERT"].includes(code))return "CONNECTION_TLS";
 if(["ECONNREFUSED","ETIMEDOUT","ENOTFOUND","EAI_AGAIN","08001","08006","CONNECT_TIMEOUT"].includes(code))return "CONNECTION_NETWORK";
 if(code==="57014")return "QUERY_TIMEOUT";
 if(code==="42883"||code==="3F000")return "GATEWAY_MISSING";
 if(code==="42501"||code==="P0001")return "GATEWAY_DENIED";
 return "UNCONFIRMED";
}
export function createHostedSqlPort(d:{enabled:boolean;transaction:ReadOnlyTransaction;onDiagnostic?:(code:Diagnostic)=>void}){
 return async(a:Assertion):Promise<unknown>=>{
  const deny=(code:Diagnostic):never=>{d.onDiagnostic?.(code);throw Error("P06_DB_UNCONFIRMED");};
  if(!d.enabled||!(a.module==="DISPATCH"||a.module==="RECEPTION"||a.module==="REPARTO")||!(a.operation==="READ"||a.operation==="SNAPSHOT"))return deny("CONFIG_DENIED");
  let classified:Diagnostic|null=null;
  try{
   return await d.transaction(async query=>{
    await query(TIMEOUT_QUERY,[]);
    const role=await query(ROLE_QUERY,[]);
    if(role.length!==1||role[0].effective_role!==HOSTED_GATEWAY_ROLE||role[0].login_role!==HOSTED_GATEWAY_ROLE||role[0].read_only!=="on"){
     classified="ROLE_DENIED";throw Error("P06_ROLE_DENIED");
    }
    const rows=await query(HOSTED_GATEWAY_QUERY,[a.actor,a.session,a.module,a.operation,a.requestKey,a.body,a.expiry,a.signature]);
    if(rows.length!==1||!Object.prototype.hasOwnProperty.call(rows[0],"result")||rows[0].result===undefined)throw Error("P06_BAD_RESULT");
    return rows[0].result;
   });
  }catch(e){return deny(classified??classifyTransportError(e));}
 };
}
