// RO-only candidate. No RW capability even if an inherited write flag is ON.
import {preparePersist06ReadOnlyRuntime} from "./lib/persist06EdgeRuntime.review.ts";
let handler:(request:Request)=>Promise<Response>;
try{
 handler=await preparePersist06ReadOnlyRuntime(name=>Deno.env.get(name));
}catch(error){
 // Only a fixed diagnostic category, never error messages, env values, JWT or SQL.
 // This also distinguishes a startup exception from a normal disabled response.
 const category=error instanceof Deno.errors.NotCapable?"PERMISSION":error instanceof Error&&["P06_EDGE_CONFIG","P06_CHANNEL_CONFIG","P06_DB_CONFIG","INVALID_AUTH_CONFIG"].includes(error.message)?"CONFIG":"RUNTIME";
 console.error("P06_RO_INIT_"+category);
 // Configuration error details might contain secrets. Never log or return them.
 handler=async()=>new Response(JSON.stringify({ok:false,code:"NOT_CONFIGURED"}),{status:503,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
Deno.serve(handler);
