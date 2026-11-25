// Source-only adapter, not a deployed function. No Deno.serve entrypoint.
// A3 secrets and the default SUPABASE_DB_URL must never be reused.
import postgres from "npm:postgres@3.4.7";
import {bindDriverTransaction} from "../../../docs/persist06/persist06DriverTransaction.ts";
import {createHostedSqlPort,reviewDbConfig,type Diagnostic} from "../../../docs/persist06/persist06HostedSqlPort.ts";
import {createHostedWriteSqlPort,reviewWriteDbConfig} from "../../../docs/persist06/persist06HostedWriteSqlPort.ts";

export function prepareHostedSqlTransport(env:{enabled:boolean;url:string;ca:string;onDiagnostic?:(code:Diagnostic)=>void}){
 if(!env.enabled)return createHostedSqlPort({enabled:false,transaction:async()=>{throw Error("P06_DISABLED");},onDiagnostic:env.onDiagnostic});
 const config=reviewDbConfig({url:env.url,ca:env.ca});
 const sql=postgres(config);
 return createHostedSqlPort({enabled:true,onDiagnostic:env.onDiagnostic,transaction:bindDriverTransaction(async(mode,fn)=>
  await sql.begin(mode,async tx=>await fn(async(statement,parameters)=>
   await tx.unsafe(statement,[...parameters])
  )), "read only")
 });
}

// Separate connection pool, role and transaction mode. Never share the RO pool.
export function prepareHostedWriteSqlTransport(env:{enabled:boolean;url:string;ca:string;onDiagnostic?:(code:Diagnostic)=>void}){
 if(!env.enabled)return createHostedWriteSqlPort({enabled:false,transaction:async()=>{throw Error("P06_DISABLED");},onDiagnostic:env.onDiagnostic});
 const config=reviewWriteDbConfig({url:env.url,ca:env.ca});
 const sql=postgres(config);
 return createHostedWriteSqlPort({enabled:true,onDiagnostic:env.onDiagnostic,transaction:bindDriverTransaction(async(mode,fn)=>
  await sql.begin(mode,async tx=>await fn(async(statement,parameters)=>
   await tx.unsafe(statement,[...parameters])
  )), "read write")
 });
}
