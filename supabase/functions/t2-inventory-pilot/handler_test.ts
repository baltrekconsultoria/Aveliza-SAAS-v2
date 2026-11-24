import { createHandler } from "./handler.ts";
const ID = "12345678-1234-4234-8234-123456789abc";
const OTHER = "12345678-1234-4234-8234-123456789abd";
const ORIGIN = "https://qa.example.test";
const good = { schema_present:true, rls_forced:true, client_select_grants_denied:true, command_present:false };
function assert(v: unknown, msg: string) { if (!v) throw new Error(msg); }
const cases = [
 ["valid",200],["missing",401],["invalid",401],["expired",401],["foreign",401],
 ["outside",403],["inactive",403],["origin",403],["write",403],["actor",403],
 ["disabled",404],["config",503],["malformed",400],["oversize",413],["method",405],
 ["drift",503],["bad-result",503],["auth-down",503],["db-down",500],["options",204],
] as const;
for (const [name, expected] of cases) Deno.test(name, async () => {
 let calls=0;
 const handler=createHandler({
 enabled:name!=="disabled", allowedActors:new Set(name==="config"?[]:[ID]),
 allowedOrigins:new Set([ORIGIN]),
 authenticate:async token=>{ if(name==="auth-down")throw Error("offline"); return token==="good"?ID:token==="other"?OTHER:null; },
 preflight:async actor=>{calls++;assert(actor===ID,"actor mismatch");
 if(name==="db-down")throw Error("offline"); if(name==="inactive")return null;
 if(name==="drift")return {...good,rls_forced:false};
 if(name==="bad-result")return {}; return good; }
 });
 const headers=new Headers({Origin:name==="origin"?"https://evil.example.test":ORIGIN});
 if(name!=="missing") headers.set("Authorization","Bearer "+(["invalid","expired","foreign"].includes(name)?name:name==="outside"?"other":"good"));
 const method=name==="method"?"GET":name==="options"?"OPTIONS":"POST";
 const body=name==="write"?JSON.stringify({operation:"grant"}):name==="actor"?JSON.stringify({operation:"preflight",actor_id:OTHER}):name==="malformed"?"{":name==="oversize"?"x".repeat(1025):JSON.stringify({operation:"preflight"});
 const res=await handler(new Request("https://example.test",{method,headers,...(method==="POST"?{body}:{})}));
 assert(res.status===expected,name+": expected "+expected+" got "+res.status);
 assert(calls===(["valid","inactive","drift","bad-result","db-down"].includes(name)?1:0),"unexpected DB call");
 if(name==="valid"){const v=await res.json();assert(v.write_enabled===false && v.command_present===false && !!v.request_id,"invalid response");}
});
