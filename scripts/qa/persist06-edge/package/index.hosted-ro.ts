// RO-only candidate. No RW capability even if an inherited write flag is ON.
import {preparePersist06ReadOnlyRuntime} from "./lib/persist06EdgeRuntime.review.ts";
let handler:(request:Request)=>Promise<Response>;
try{
 handler=await preparePersist06ReadOnlyRuntime(name=>Deno.env.get(name));
}catch{
 // Configuration error details might contain secrets. Never log or return them.
 handler=async()=>new Response(JSON.stringify({ok:false,code:"NOT_CONFIGURED"}),{status:503,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
}
Deno.serve(handler);
