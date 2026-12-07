/** Server-only write transport. No fallback, no automatic retry. */
import type {Assertion} from "./persist06HttpBoundary.ts";
import {reviewRoleDbConfig,classifyTransportError,ROLE_QUERY,TIMEOUT_QUERY,type Diagnostic,type ReadOnlyTransaction,type DbConfig} from "./persist06HostedSqlPort.ts";
export const WRITE_GATEWAY_ROLE="aveliza_p06_cloud_rw";
export const WRITE_GATEWAY_QUERY="select persist06_cloud_gate.invoke_write($1::uuid,$2::uuid,$3::text,$4::text,$5::uuid,$6::text,$7::bigint,$8::text) as result";
const writes:Readonly<Record<string,readonly string[]>>={DISPATCH:["ASSIGN","CANCEL","REASSIGN"],RECEPTION:["CORRECT","RECORD","CLOSE","RECEIVE"],REPARTO:["ARRIVE","DELIVER","RETURN","RELOCATE","HANDOFF","ACCEPT"]};
export function isHostedWriteOperation(module:string,operation:string){return Object.prototype.hasOwnProperty.call(writes,module)&&writes[module].includes(operation);}
export function reviewWriteDbConfig(input:{url:string;ca:string}):DbConfig{return reviewRoleDbConfig(input,WRITE_GATEWAY_ROLE);}
export type WriteTransaction=ReadOnlyTransaction; // same callback shape; mode is checked inside the actual transaction
export function createHostedWriteSqlPort(d:{enabled:boolean;transaction:WriteTransaction;onDiagnostic?:(code:Diagnostic)=>void}){
 return async(a:Assertion):Promise<unknown>=>{
  const deny=(code:Diagnostic):never=>{d.onDiagnostic?.(code);throw Error("P06_DB_UNCONFIRMED");};
  if(!d.enabled||!isHostedWriteOperation(a.module,a.operation))return deny("CONFIG_DENIED");
  let classified:Diagnostic|null=null;
  try{
   // The adapter must resolve only after COMMIT. A lost acknowledgement is unconfirmed.
   return await d.transaction(async query=>{
    await query(TIMEOUT_QUERY,[]);
    const role=await query(ROLE_QUERY,[]);
    if(role.length!==1||role[0].effective_role!==WRITE_GATEWAY_ROLE||role[0].login_role!==WRITE_GATEWAY_ROLE||role[0].read_only!=="off"){
     classified="ROLE_DENIED";throw Error("P06_ROLE_DENIED");
    }
    const rows=await query(WRITE_GATEWAY_QUERY,[a.actor,a.session,a.module,a.operation,a.requestKey,a.body,a.expiry,a.signature]);
    if(rows.length!==1||!Object.prototype.hasOwnProperty.call(rows[0],"result")||rows[0].result===undefined||rows[0].result===null)throw Error("P06_BAD_RESULT");
    return rows[0].result;
   });
  }catch(e){return deny(classified??classifyTransportError(e));}
 };
}
