// Real committed transactions via separate psql processes. Local CI only.
import assert from "node:assert/strict";
import {execFileSync,spawn} from "node:child_process";
import {recoverDispatchReceipt} from "../../src/features/warehouseT2/operational/t2PersistentReceipt";
if(process.env.PGHOST!=="127.0.0.1"||process.env.PGDATABASE!=="aveliza_persist06_disposable"||process.env.DATABASE_URL||process.env.SUPABASE_DB_URL)throw Error("WRONG_DATABASE");
const q=(v:unknown)=>"'"+String(v).replaceAll("'","''")+"'";
const sql=(s:string)=>execFileSync("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const asyncSql=(s:string)=>new Promise<{ok:boolean;output:string}>((resolve,reject)=>{const p=spawn("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s]);let output="";p.stdout.on("data",v=>output+=v);p.stderr.on("data",v=>output+=v);p.on("error",reject);p.on("close",code=>resolve({ok:code===0,output}));});
const u=(n:number)=>"70000000-0000-4000-8000-"+String(n).padStart(12,"0");
const admin="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",other="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",driver="dddddddd-dddd-4ddd-8ddd-dddddddddddd";
const l="60000000-0000-4000-8000-000000000001",t="60000000-0000-4000-8000-000000000002",b="10000000-0000-4000-8000-000000000001",d="20000000-0000-4000-8000-000000000001";
const call=(actor:string,op:string,p:unknown,key:string)=>"set role aveliza_p06_cloud_writer; select persist06_cloud_ops.command("+[q(actor),q(op),q(JSON.stringify(p))+"::jsonb",q(key)].join(",")+")";
const receipt=(actor:string,key:string)=>"set role aveliza_p06_cloud_writer; select coalesce(persist06_cloud_ops.receipt("+q(actor)+","+q(key)+"),'null'::jsonb)";
const lookup=(actor:string)=>({lookup:async(key:string)=>JSON.parse(sql(receipt(actor,key)))});
const deny=(s:string,pattern:RegExp)=>assert.throws(()=>sql(s),e=>pattern.test(String((e as {stderr?:unknown}).stderr)));
const state=()=>sql("select concat(physical_qty,':',reserved_qty,':',(select pending_qty from persist06_cloud_inventory.inventory_demands),':',(select count(*) from persist06_cloud_ops.receipts),':',(select count(*) from persist06_cloud_ops.audit)) from persist06_cloud_inventory.inventory_buckets");
assert.equal(sql("select current_database()"),"aveliza_persist06_disposable");
const a={load_id:l,assignment_id:u(1),reservation_id:u(2),expected_load_version:0,capacity_revision:"CAP1",lines:[{demand_id:d,bucket_id:b,quantity:6,expected_demand_version:0,expected_bucket_version:0,source_revision:"QA-R1"}]};
deny(call(driver,"ASSIGN",a,u(3)),/P06_FORBIDDEN/);deny(call(other,"ASSIGN",a,u(3)),/P06_FORBIDDEN/);
deny(call(admin,"ASSIGN",{...a,lines:[{...a.lines[0],source_revision:"bad"}]},u(3)),/P06_SOURCE_OR_UNIT/);
assert.equal(state(),"10:0:10:0:0");
sql("delete from persist06_cloud_ops.dispatch_offers where load_id="+q(l));
deny(call(admin,"ASSIGN",a,u(3)),/P06_CLOUD_OFFER_DENIED/);
assert.equal(state(),"10:0:10:0:0");
sql("insert into persist06_cloud_ops.dispatch_offers values("+[l,d,b].map(q).join(",")+")");
// Real rollback after inventory reservation, e.g. downstream audit fails.
sql("alter table persist06_cloud_ops.audit add constraint qa_injected_failure check(assignment_id <> '"+u(1)+"'::uuid)");
deny(call(admin,"ASSIGN",a,u(3)),/qa_injected_failure/);
assert.equal(state(),"10:0:10:0:0");assert.equal(sql("select count(*) from persist06_cloud_inventory.inventory_operation_receipts"),"0");
sql("alter table persist06_cloud_ops.audit drop constraint qa_injected_failure");
const out=JSON.parse(sql(call(admin,"ASSIGN",a,u(3))));assert.equal(out.ok,true);assert.equal(state(),"10:6:4:1:1");
assert.equal(JSON.parse(sql(call(admin,"ASSIGN",a,u(3)))).replayed,true);
deny(call(admin,"ASSIGN",{...a,assignment_id:u(99)},u(3)),/P06_KEY_CONFLICT/);
assert.equal((await recoverDispatchReceipt(lookup(admin),u(3))).status,"confirmed");
assert.equal((await recoverDispatchReceipt(lookup(other),u(3))).status,"unconfirmed");
assert.equal((await recoverDispatchReceipt(lookup(admin),u(99))).status,"unconfirmed");
const move={load_id:l,target_load_id:t,assignment_id:u(1),expected_load_version:1,capacity_revision:"CAP1",expected_target_version:0,target_capacity_revision:"CAP1",expected_assignment_version:1,expected_reservation_version:1,reason:"QA transfer"};
sql(call(admin,"REASSIGN",move,u(4)));assert.equal(state(),"10:6:4:2:2");assert.equal(sql("select load_id from persist06_cloud_ops.assignments"),t);
const cancel={load_id:t,assignment_id:u(1),expected_load_version:1,capacity_revision:"CAP1",expected_assignment_version:2,expected_reservation_version:1,reason:"QA cancel"};
sql(call(admin,"CANCEL",cancel,u(5)));assert.equal(state(),"10:0:10:3:3");
assert.equal((await recoverDispatchReceipt(lookup(admin),u(5))).status,"confirmed");
// Same bucket, two independent psql sessions; at most one stale-version request commits.
const a2={...a,assignment_id:u(6),reservation_id:u(7),expected_load_version:2,lines:[{...a.lines[0],quantity:8,expected_demand_version:2,expected_bucket_version:2}]};
const a3={...a2,load_id:t,assignment_id:u(8),reservation_id:u(9),expected_load_version:2};
const results=await Promise.all([asyncSql(call(admin,"ASSIGN",a2,u(10))),asyncSql(call(admin,"ASSIGN",a3,u(11)))]);
assert.equal(results.filter(x=>x.ok).length,1,JSON.stringify(results));assert.match(results.find(x=>!x.ok)!.output,/T2_INV_VERSION_CONFLICT/);assert.equal(state(),"10:8:2:4:4");
for(const role of ["anon","authenticated","service_role"]){
 assert.equal(sql("select has_schema_privilege("+q(role)+",'persist06_cloud_ops','USAGE')"),"f");
 assert.equal(sql("select has_function_privilege("+q(role)+",'persist06_cloud_ops.command(uuid,text,jsonb,uuid)','EXECUTE')"),"f");
 assert.equal(sql("select has_table_privilege("+q(role)+",'persist06_cloud_ops.receipts','SELECT')"),"f");
}
assert.equal(sql("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='persist06_cloud_ops' and c.relkind='r' and c.relrowsecurity and c.relforcerowsecurity"),"27");
console.log("PERSIST06_PG_PASS: committed dispatch, rollback injection, receipt recovery in new connections, concurrent stock, deny ACL");
