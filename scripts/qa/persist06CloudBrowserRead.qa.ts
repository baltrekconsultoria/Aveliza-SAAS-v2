import assert from "node:assert/strict";
import {createCloudReadTransport,P06_ORIGIN,P06_READ_URL} from "../../src/qaPersistence/cloudReadTransport";
const actor="99000000-0000-4000-8000-000000000001",context="99000000-0000-4000-8000-000000000007",request_key="99000000-0000-4000-8000-000000000012";
let calls=0,session:{actor:string;token:string}|null={actor,token:"fixture.token.value"},result:unknown={ok:true,code:"SNAPSHOT",result:{can_assign:false,can_cancel:false}},status=200;
const fetcher:typeof fetch=async(url,options)=>{calls++;assert.equal(url,P06_READ_URL);assert.equal(options?.method,"POST");assert.equal(options?.redirect,"error");assert.equal(options?.credentials,"omit");assert.equal(new Headers(options?.headers).get("authorization"),"Bearer fixture.token.value");return new Response(JSON.stringify(result),{status});};
const config={origin:P06_ORIGIN,key:"sb_publishable_fixture",actor,module:"DISPATCH" as const,context,session:async()=>session,fetcher};
assert.throws(()=>createCloudReadTransport({...config,origin:"https://wrong.invalid"}));
assert.throws(()=>createCloudReadTransport({...config,key:"sb_secret_fixture"}));
const send=createCloudReadTransport(config);
const w={module:"DISPATCH" as const,operation:"SNAPSHOT" as const,request_key,payload:{load_id:context}};
assert.equal((await send(w)).status,200);
assert.equal((await send({...w,operation:"ASSIGN"})).status,403);
assert.equal((await send({...w,payload:{load_id:actor}})).status,400);
assert.equal(calls,1);
result={ok:true,code:"SNAPSHOT",result:{can_assign:true,can_cancel:false}};
assert.equal((await send(w)).status,503);
status=404;assert.equal((await send(w)).status,404);
session=null;assert.equal((await send(w)).status,401);assert.equal(calls,3);
session={actor,token:"fixture.token.value"};status=200;
for(const module of ["RECEPTION","REPARTO"] as const){
 const tx=createCloudReadTransport({...config,module});
 const command={module,operation:"SNAPSHOT" as const,request_key,payload:module==="RECEPTION"?{lot_id:context}:{route_id:context}};
 result={ok:true,code:"SNAPSHOT",result:{permissions:{record:false}}};assert.equal((await tx(command)).status,200);
 result={ok:true,code:"SNAPSHOT",result:{permissions:{record:true}}};assert.equal((await tx(command)).status,503);
}
const changed=createCloudReadTransport({...config,fetcher:async()=>{session=null;return new Response(JSON.stringify({ok:true,code:"SNAPSHOT",result:{can_assign:false,can_cancel:false}}));}});
assert.equal((await changed(w)).status,401);
console.log("P06_CLOUD_BROWSER_RO_PASS");
