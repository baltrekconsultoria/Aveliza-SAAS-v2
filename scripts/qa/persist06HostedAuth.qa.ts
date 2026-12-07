import assert from "node:assert/strict";
import {createHostedAuthVerifier,createHostedReadReview,createProjectAuth} from "../../docs/persist06/persist06HostedAuth";

const actor="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",session="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",key="cccccccc-cccc-4ccc-8ccc-cccccccccccc",issuer="https://abcdefghijklmnopqrst.supabase.co/auth/v1",origin="https://qa.example.invalid",now=1800000000;
const encode=(x:unknown)=>Buffer.from(JSON.stringify(x)).toString("base64url");
const token=encode({alg:"HS256"})+"."+encode({sub:actor,session_id:session,iss:issuer,aud:"authenticated",role:"authenticated",is_anonymous:false,exp:now+60})+".signature";
let received="",calls=0,signs=0,live=true;
const verified=createHostedAuthVerifier(async t=>{received=t;return {data:{user:{id:actor,is_anonymous:false}},error:null};});
assert.deepEqual(await verified(token),{id:actor,is_anonymous:false});assert.equal(received,token);
assert.equal(await createHostedAuthVerifier(async()=>({data:{user:null},error:{status:401}}))(token),null);
assert.equal(await createHostedAuthVerifier(async()=>({data:{user:{id:actor,is_anonymous:true}},error:null}))(token),null);
assert.equal(await createHostedAuthVerifier(async()=>({data:{user:{id:actor}},error:null}))(token),null);
await assert.rejects(createHostedAuthVerifier(async()=>({data:{user:null},error:{status:503}}))(token),/AUTH_UNAVAILABLE/);
assert.throws(()=>createProjectAuth("http://abcdefghijklmnopqrst.supabase.co","sb_publishable_fixture"),/INVALID_AUTH_CONFIG/);
assert.throws(()=>createProjectAuth("https://abcdefghijklmnopqrst.supabase.co","sb_secret_fixture"),/INVALID_AUTH_CONFIG/);
assert.throws(()=>createProjectAuth("https://abcdefghijklmnopqrst.supabase.co.evil.invalid","sb_publishable_fixture"),/INVALID_AUTH_CONFIG/);
const deps={enabled:true,issuer,origins:new Set([origin]),authenticate:verified,now:()=>now,
 sign:async()=>{signs++;return "fixture-signature";},
 invokeWithLiveSession:async(a:import("../../docs/persist06/persist06HttpBoundary").Assertion)=>{calls++;assert.equal(a.actor,actor);assert.equal(a.session,session);if(!live)throw Error("SESSION_REVOKED");return null;}
};
const handler=createHostedReadReview(deps);
const req=(operation:string,payload:unknown={},o:string|null=origin,t=token)=>new Request("https://edge.example.invalid/p06",{method:"POST",headers:{...(o?{origin:o}:{}),authorization:"Bearer "+t,"content-type":"application/json"},body:JSON.stringify({module:"DISPATCH",operation,request_key:key,payload})});
assert.equal((await handler(req("READ",{},null))).status,403);assert.equal((await handler(req("READ",{},"https://evil.invalid"))).status,403);assert.equal(signs,0);
assert.equal((await createHostedReadReview({...deps,enabled:false})(req("READ"))).status,404);assert.equal(calls,0);
assert.equal((await handler(req("READ",{actor_id:actor}))).status,400);assert.equal(calls,0);
assert.equal((await handler(req("READ",{},origin,encode({alg:"HS256"})+"."+encode({sub:session,session_id:session,iss:issuer,aud:"authenticated",role:"authenticated",is_anonymous:false,exp:now+60})+".signature"))).status,401);
assert.equal(calls,0);
const read=await handler(req("READ"));assert.equal(read.status,200);assert.equal((await read.json()).code,"RECEIPT_UNKNOWN");assert.equal(received,token);assert.equal(calls,1);
for(const op of ["ASSIGN","CANCEL","REASSIGN"]){assert.equal((await handler(req(op))).status,503);}assert.equal(calls,1,"no mutations delegated");
live=false;assert.equal((await handler(req("READ"))).status,503);assert.equal(calls,2);
console.log("PERSIST06_HOSTED_AUTH_REVIEW_PASS: exact token, non-anonymous, origin, identity binding, disabled writes, session port denial; no real Auth or network");
