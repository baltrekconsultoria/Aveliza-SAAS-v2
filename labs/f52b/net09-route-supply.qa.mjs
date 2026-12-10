// Synthetic Auth/PostgREST stack only. No commercial records or credentials in logs.
import {execFileSync} from "node:child_process";
import {readFileSync} from "node:fs";
import {randomBytes} from "node:crypto";
import assert from "node:assert/strict";
const api=new URL(process.env.API_URL??""),db=new URL(process.env.DB_URL??"");
const service=process.env.SERVICE_ROLE_KEY,anon=process.env.ANON_KEY;
if(process.env.NET09_LOCAL_STACK!=="yes"||api.protocol!=="http:"||api.hostname!=="127.0.0.1"||api.port!=="58421"||db.hostname!=="127.0.0.1"||db.port!=="58422"||db.pathname!=="/postgres"||!service||!anon)throw Error("LOCAL_STACK_REQUIRED");
const sql=q=>execFileSync("psql",[db.toString(),"-X","-v","ON_ERROR_STOP=1","-Atq"],{input:q,encoding:"utf8",stdio:["pipe","pipe","pipe"]}).trim();
const req=async(path,body,key,token=key)=>{const r=await fetch(new URL(path,api),{method:"POST",headers:{apikey:key,Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(body)});let value;try{value=await r.json()}catch{}return {status:r.status,value}};
let stage='START';
try {
 stage="INSTALL_CANDIDATE"; sql(readFileSync("labs/f52b/net09-route-supply-candidate.sql","utf8"));
 sql("notify pgrst, 'reload schema'");
 const password="synth-"+randomBytes(16).toString("hex");
 async function user(label) {
  const email=label+"@f52b.example.invalid";
  const a=await req("/auth/v1/admin/users",{email,password,email_confirm:true},service);
  assert.ok([200,201].includes(a.status));const id=a.value.id;
  assert.match(id,/^[0-9a-f-]{36}$/i);
  sql("update public.profiles set role='net09_viewer',is_active=true where id='"+id+"'::uuid");
  const b=await req("/auth/v1/token?grant_type=password",{email,password},anon);
  assert.equal(b.status,200);return {id,token:b.value.access_token};
 }
 stage="AUTH_USERS"; const a=await user("a"),b=await user("b");
 const r1="15000000-0000-4000-8000-000000000001",r2="15000000-0000-4000-8000-000000000002";
 sql("insert into net09_t1_private.route_grants(profile_id,route_id,purchase_order_id,expires_at) select '"+a.id+"'::uuid,id,purchase_order_id,now()+interval '1 hour' from public.routes where id in ('"+r1+"'::uuid,'"+r2+"'::uuid)");
 stage="DESTINATION_SETUP"; const destination='f5200000-0000-4000-8000-000000000001';
 sql("insert into public.destinations(id,name) values ('"+destination+"','QA F52B')");
 sql("update public.routes set destination_id='"+destination+"'::uuid where id='"+r1+"'::uuid");
 const supply=(u,id)=>req("/rest/v1/rpc/t1_ro_route_supply_v1",{p_route_id:id,p_line_limit:50},anon,u.token);
 stage="POSITIVE"; let x=await supply(a,r1);
 assert.equal(x.status,200);assert.equal(x.value.routeId,r1);assert.equal(x.value.destinationId,destination);
 assert.equal(x.value.lines.length,1);assert.equal(x.value.lines[0].assignedCrates,5);
 assert.match(x.value.lines[0].purchaseOrderItemId,/^[0-9a-f-]{36}$/i);
 assert.equal(x.value.linesHasMore,false);assert.equal(x.value.lines[0].actualCrates,0);
 x=await supply(a,r2);assert.equal(x.status,200);assert.equal(x.value.destinationId,null);
 stage="DENIAL"; x=await supply(b,r1);assert.ok(x.status>=400);
 x=await req("/rest/v1/rpc/t1_ro_route_supply_v1",{p_route_id:r1,p_line_limit:49},anon,a.token);assert.ok(x.status>=400);
 sql("update net09_t1_private.route_grants set revoked_at=now() where profile_id='"+a.id+"'::uuid and route_id='"+r1+"'::uuid");
 x=await supply(a,r1);assert.ok(x.status>=400);
 sql("update net09_t1_private.route_grants set expires_at=now()-interval '1 second' where profile_id='"+a.id+"'::uuid and route_id='"+r2+"'::uuid");
 x=await supply(a,r2);assert.ok(x.status>=400);
 x=await req("/rest/v1/rpc/t1_ro_route_supply_v1",{p_route_id:r1,p_line_limit:50},anon,anon);assert.ok(x.status>=400);
 assert.equal(sql("select has_column_privilege('aveliza_net09_reader','public.routes','destination_id','SELECT')"),"t");
 stage="DISABLE";
 sql("update net09_t1_private.route_grants set expires_at=now()+interval '1 hour' where profile_id='"+a.id+"'::uuid and route_id='"+r2+"'::uuid");
 x=await supply(a,r2);assert.equal(x.status,200);
 sql(readFileSync("labs/f52b/net09-route-supply-disable.sql","utf8"));
 x=await supply(a,r2);assert.ok(x.status>=400);
 stage="DONE"; console.log("F52B_NET09_ROUTE_SUPPLY_AUTH_PASS");
}catch(e){console.error("F52B_NET09_ROUTE_SUPPLY_FAILED",stage);process.exitCode=1}