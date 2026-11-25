// Source-only adapter, not a deployed function. No Deno.serve entrypoint.
// A3 secrets and the default SUPABASE_DB_URL must never be reused.
import postgres from "npm:postgres@3.4.7";
import {createHostedSqlPort,reviewDbConfig,type Diagnostic} from "../../../docs/persist06/persist06HostedSqlPort.ts";

export function prepareHostedSqlTransport(env:{enabled:boolean;url:string;ca:string;onDiagnostic?:(code:Diagnostic)=>void}){
 if(!env.enabled)return createHostedSqlPort({enabled:false,transaction:async()=>{throw Error("P06_DISABLED");},onDiagnostic:env.onDiagnostic});
 const config=reviewDbConfig({url:env.url,ca:env.ca});
 const sql=postgres(config);
 return createHostedSqlPort({enabled:true,onDiagnostic:env.onDiagnostic,transaction:async fn=>
  await sql.begin("read only",async tx=>await fn(async(statement,parameters)=>
   await tx.unsafe(statement,[...parameters])
  ))
 });
}
