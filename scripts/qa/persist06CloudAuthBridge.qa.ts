import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {createHmac,randomBytes,randomUUID} from "node:crypto";
import type {Assertion} from "../../docs/persist06/persist06HttpBoundary";
if(process.env.PGHOST!=="127.0.0.1"||process.env.PGDATABASE!=="aveliza_persist06_disposable"||process.env.DATABASE_URL||process.env.SUPABASE_DB_URL)throw Error("WRONG_DATABASE");
const q=(v:unknown)=>"'"+String(v).replaceAll("'","''")+"'";
const sql=(s:string)=>execFileSync("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const R="aveliza_p06_cloud_reader",L="aveliza_p06_cloud_ro",G="persist06_cloud_gate",I="persist06_cloud_identity",N="persist06_cloud_inventory",O="persist06_cloud_ops";
const u=(n:number)=>"98000000-0000-4000-8000-"+String(n).padStart(12,"0");
const actor=u(1),other=u(2),principal=u(3),s=u(4),s2=u(5),s3=u(6),load=u(7),key=randomBytes(32);
const vals=(...v:unknown[])=>v.map(q).join(",");
const signed=(a=actor,session=s,op="SNAPSHOT"):Assertion=>{
 const v={actor:a,session,module:"DISPATCH",operation:op,requestKey:randomUUID(),body:JSON.stringify({load_id:load}),expiry:Math.floor(Date.now()/1000)+20,signature:""};
 v.signature=createHmac("sha256",key).update(["P06B-v1",v.actor,v.session,v.module,v.operation,v.requestKey,v.expiry,v.body].join(":")).digest("hex");return v;
};
const invoke=(a=signed(),role=L)=>JSON.parse(sql("begin read only; set session authorization "+role+"; select "+G+".invoke("+vals(a.actor,a.session,a.module,a.operation,a.requestKey,a.body,a.expiry,a.signature)+"); commit"));
const helper=G+".verify_admitted_session";
const sig="(uuid,uuid,text,text,uuid,text,bigint,text)";
const args=(a:Assertion)=>vals(a.actor,a.session,a.module,a.operation,a.requestKey,a.body,a.expiry,a.signature);
assert.equal(sql("select count(*) from pg_policy where polname like 'p06_cloud_admitted_%'"),"0");
assert.equal(sql("select has_schema_privilege("+q(R)+",'auth','USAGE') or has_any_column_privilege("+q(R)+",'auth.sessions','SELECT') or has_any_column_privilege("+q(R)+",'public.profiles','SELECT')"),"f");
assert.equal(sql("select has_function_privilege("+q(R)+","+q(helper+sig)+",'EXECUTE') and not has_function_privilege("+q(L)+","+q(helper+sig)+",'EXECUTE') and not has_function_privilege('authenticated',"+q(helper+sig)+",'EXECUTE') and not has_function_privilege('anon',"+q(helper+sig)+",'EXECUTE') and not has_function_privilege('service_role',"+q(helper+sig)+",'EXECUTE')"),"t");
assert.equal(sql("select count(*) from pg_proc p where p.oid=to_regprocedure("+q(helper+sig)+") and p.prosecdef and pg_get_userbyid(p.proowner)='postgres'"),"1");
assert.equal(sql("select count(*) from pg_proc p where p.oid=to_regprocedure("+q(G+".invoke"+sig)+") and p.prosecdef and pg_get_userbyid(p.proowner)="+q(R)),"1");
assert.equal(sql("select has_schema_privilege("+q(R)+","+q(G)+",'CREATE')"),"f");
assert.throws(()=>invoke(),"OFF");
// Only disposable fixtures. Existing Auth-like tables have RLS enabled by the preceding CI step.
sql("insert into "+I+".profiles(id,is_active,role) values ("+q(principal)+",true,'administrator'); insert into "+N+".loads(id) values ("+q(load)+"); insert into "+O+".loads(id,capacity_jabas,capacity_revision) values ("+q(load)+",10,'QA'); insert into "+O+".grants(actor,load_id,operation) values ("+vals(principal,load,"READ")+"); insert into public.profiles(id,is_active,role) values ("+q(actor)+",true,'administrator'),("+q(other)+",true,'administrator'); insert into auth.sessions(id,user_id,not_after) values ("+vals(s,actor)+",null),("+vals(s2,actor)+",null),("+vals(s3,other)+",null); insert into "+G+".actor_bindings(auth_actor,principal_id,expires_at) values ("+vals(actor,principal)+",clock_timestamp()+interval '10 minutes'); insert into "+G+".admissions(actor,session_id,expires_at) values ("+vals(actor,s)+",clock_timestamp()+interval '10 minutes'); insert into "+G+".signing_key values(true,decode("+q(key.toString("hex"))+",'hex')); update "+G+".control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
try {
 assert.equal(invoke().load_id,load); assert.equal(invoke().can_assign,false);
 assert.throws(()=>invoke(signed(actor,s2)),"same actor but not admitted session");
 assert.throws(()=>invoke(signed(other,s3)),"other actor");
 assert.throws(()=>invoke(signed(actor,s3)),"foreign session");
 assert.throws(()=>invoke(signed(principal,s)),"synthetic ID not Auth identity");
 assert.throws(()=>invoke(signed(actor,s,"ASSIGN")),"write denied");
 assert.throws(()=>invoke({...signed(),signature:"0".repeat(64)}),"bad HMAC");
 assert.throws(()=>invoke({...signed(),expiry:Math.floor(Date.now()/1000)-1}),"expired");
 for(const role of ["authenticated","anon","service_role",R])assert.throws(()=>invoke(signed(),role));
 assert.throws(()=>sql("begin read only; set session authorization "+R+"; select id from auth.sessions; commit"),"reader has no Auth access");
 assert.throws(()=>sql("begin read only; set session authorization "+L+"; select id from auth.sessions; commit"),"gateway has no Auth access");
 assert.throws(()=>sql("begin read only; set session authorization "+L+"; select "+helper+"("+args(signed())+"); commit"),"gateway cannot invoke helper directly");
 assert.equal(sql("begin read only; set session authorization "+R+"; select "+helper+"("+args(signed())+"); commit"),"f","reader cannot directly use signed request");
 // Test-only bridge probe, owned by reader, no hosted equivalent.
 sql("create function "+G+".fixture_bridge_probe(a uuid,s uuid,m text,op text,k uuid,body text,expiry bigint,signature text,claim text) returns boolean language plpgsql security definer set search_path='' as $$ begin perform set_config('request.jwt.claim.sub',claim,true); return "+helper+"(a,s,m,op,k,body,expiry,signature); end $$; grant create on schema "+G+" to "+R+"; alter function "+G+".fixture_bridge_probe(uuid,uuid,text,text,uuid,text,bigint,text,text) owner to "+R+"; revoke create on schema "+G+" from "+R+"; revoke all on function "+G+".fixture_bridge_probe(uuid,uuid,text,text,uuid,text,bigint,text,text) from public,anon,authenticated,service_role; grant execute on function "+G+".fixture_bridge_probe(uuid,uuid,text,text,uuid,text,bigint,text,text) to "+L);
 const probe=(a=signed(),claim=actor)=>sql("begin read only; set session authorization "+L+"; select "+G+".fixture_bridge_probe("+args(a)+","+q(claim)+"); commit");
 assert.equal(probe(),"t");
 assert.equal(probe({...signed(),signature:"0".repeat(64)}),"f","spoofed claim cannot replace signature");
 assert.equal(probe(signed(),other),"f","claim mismatch");
 assert.equal(probe(signed(actor,s2)),"f","nonadmitted session");
 sql("update auth.sessions set not_after=clock_timestamp()-interval '1 second' where id="+q(s));assert.throws(()=>invoke());assert.equal(probe(),"f");
 sql("update auth.sessions set not_after=null where id="+q(s));assert.equal(invoke().load_id,load);
 sql("update public.profiles set is_active=false where id="+q(actor));assert.throws(()=>invoke());
 sql("update public.profiles set is_active=true where id="+q(actor));assert.equal(invoke().load_id,load);
 sql("update "+G+".admissions set revoked_at=clock_timestamp() where session_id="+q(s));assert.throws(()=>invoke());assert.equal(probe(),"f");
 sql("update "+G+".admissions set revoked_at=null where session_id="+q(s));assert.equal(invoke().load_id,load);
 sql("delete from auth.sessions where id="+q(s));assert.throws(()=>invoke(),"logout despite unexpired signed assertion");
 sql("update "+G+".control set enabled=false");assert.equal(probe(),"f");
 console.log("PERSIST06_CLOUD_AUTH_BRIDGE_PASS: independent HMAC, narrow boolean lookup, no Auth ACL, signed actor/claim, revoked session");
}finally{
 sql("update "+G+".control set enabled=false,expires_at=clock_timestamp(); delete from "+G+".signing_key; delete from "+G+".admissions; delete from "+G+".actor_bindings; delete from auth.sessions where id in ("+vals(s,s2,s3)+"); drop function if exists "+G+".fixture_bridge_probe(uuid,uuid,text,text,uuid,text,bigint,text,text)");
}
