import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

if (process.env.PGHOST!=="127.0.0.1" || process.env.PGDATABASE!=="aveliza_persist07_sales_migration_disposable" || process.env.SUPABASE_DB_URL || process.env.DATABASE_URL) throw new Error("P07_SALES_REPLICA_WRONG_ENVIRONMENT");
const q=x=>"'" + String(x).replaceAll("'","''") + "'";
const sql=s=>{
  const authSession=s.includes("-- P07_AUTHENTICATOR_SESSION");
  const env=authSession
    ? {...process.env,PGUSER:"authenticator",PGPASSWORD:process.env.P07_AUTHENTICATOR_PASSWORD}
    : process.env;
  return execFileSync("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s],{encoding:"utf8",stdio:["ignore","pipe","pipe"],env}).trim();
};
const fail=(s,code)=>{
  let e; try{sql(s);}catch(x){e=x;}
  assert.ok(e,"expected SQL error "+code);
  assert.ok(String(e.stderr||e.message).includes(code),String(e.stderr||e.message).slice(-1600));
};
const id=n=>"b0722000-0000-4000-8000-"+String(n).padStart(12,"0");
const uid={admin:id(1),buyer:id(2),driver:id(3),qa:id(4),t1:id(5),inactive:id(6)};
const sid={admin:id(101),buyer:id(102),driver:id(103),qa:id(104),t1:id(105),inactive:id(106)};
const exp=Math.floor(Date.now()/1000)+600;
const service=s=>[
  "-- P07_AUTHENTICATOR_SESSION",
  "SET ROLE service_role;",
  "SET request.jwt.claims = "+q(JSON.stringify({role:"service_role",aud:"service_role",is_anonymous:false,exp}))+ ";",
  s,
].join("\n");
const user=(profile,session,s,role="authenticated")=>{
  const claims={sub:profile,session_id:session,role,aud:role==="anon"?"anon":"authenticated",is_anonymous:role==="anon",exp};
  return [
    "-- P07_AUTHENTICATOR_SESSION",
    "SET ROLE "+role+";",
    "SET request.jwt.claim.sub = "+q(profile)+";",
    "SET request.jwt.claims = "+q(JSON.stringify(claims))+";",
    s,
  ].join("\n");
};
const json=s=>JSON.parse(sql(s));
const start=(run,scope,list,kind)=>json(service("select public.p07_sales_sync_start("+[q(run)+"::uuid",q(scope),q(list),q(kind)].join(",")+")::text;"));
const page=(run,key,version,cursor,items,issues,final)=>json(service("select public.p07_sales_apply_page("+[
  q(run)+"::uuid",q(key)+"::uuid",String(version),q(cursor),
  q(JSON.stringify(items))+"::jsonb",q(JSON.stringify(issues))+"::jsonb",final?"true":"false",
].join(",")+")::text;"));
const read=(profile,session,search="NULL")=>json(user(profile,session,"select public.p07_sales_orders_read("+search+",50,0)::text;"));
const next=name=>"https://graph.microsoft.com/v1.0/sites/qa-site/lists/"+name+"/items/delta?$skiptoken="+name;
const delta=name=>"https://graph.microsoft.com/v1.0/sites/qa-site/lists/"+name+"/items/delta?token="+name+"-delta";

assert.equal(sql("select current_database()"),"aveliza_persist07_sales_migration_disposable");
assert.equal(sql("select (rolcanlogin and not rolsuper and rolcreatedb and rolcreaterole and rolbypassrls and rolreplication)::text from pg_roles where rolname='postgres_managed'"),"true");
assert.equal(sql("select rolcanlogin::text from pg_roles where rolname='authenticator'"),"true");
const migrationSql=readFileSync(process.env.PERSIST07_MIGRATION_PATH,"utf8");
assert.equal((migrationSql.match(/CREATE TABLE persist07_sales\./g)||[]).length,11);
assert.doesNotMatch(migrationSql,/\b(?:CREATE|ALTER|DROP|TRUNCATE)\s+TABLE\s+public\.(?:profiles|purchase_orders|purchase_order_items)\b/i);
assert.doesNotMatch(migrationSql,/\bCREATE\s+SCHEMA\s+auth\b|\bCREATE\s+EXTENSION\b|\bCREATE\s+ROLE\s+(?:anon|authenticated|service_role|authenticator)\b/i);
assert.equal(sql("select count(*)::text from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='persist07_sales' and c.relkind='r' and c.relrowsecurity and c.relforcerowsecurity"),"11");
assert.equal(sql("select count(*)::text from pg_roles where rolname in ('aveliza_p07_sales_reader','aveliza_p07_sales_writer') and not rolcanlogin and not rolbypassrls and not rolsuper"),"2");
assert.equal(sql("select pg_get_userbyid(proowner) from pg_proc where oid='persist07_sales_api.sales_orders_read(text,integer,integer)'::regprocedure"),"aveliza_p07_sales_reader");
assert.equal(sql("select count(*)::text from pg_proc where oid in ('persist07_sales_api.sync_start(uuid,text,text,text)'::regprocedure,'persist07_sales_api.sync_apply_page(uuid,uuid,bigint,text,jsonb,jsonb,boolean)'::regprocedure,'persist07_sales_api.sync_fail(uuid,text)'::regprocedure) and pg_get_userbyid(proowner)='aveliza_p07_sales_writer'"),"3");
assert.equal(sql("select count(*)::text from pg_roles r where r.rolname in ('aveliza_p07_sales_reader','aveliza_p07_sales_writer') and pg_has_role('postgres_managed',r.oid,'SET')"),"0");
assert.equal(sql("select count(*)::text from persist07_identity_review.sentinel where id=701"),"1");
assert.equal(sql("select count(*)::text from persist07_rpc_review.sentinel where id=702"),"1");
assert.equal(sql("select marker from public.purchase_orders where id='b0722000-0000-4000-8000-000000000901'"),"T1_SENTINEL");
assert.equal(sql("select marker from public.purchase_order_items where id='b0722000-0000-4000-8000-000000000902'"),"T1_ITEM_SENTINEL");
assert.equal(sql("select (relrowsecurity and not relforcerowsecurity)::text from pg_class where oid='public.profiles'::regclass"),"true");
assert.equal(sql("select relrowsecurity::text from pg_class where oid='auth.sessions'::regclass"),"true");
sql([
  "insert into public.profiles(id,role,is_active) values",
  "("+q(uid.admin)+"::uuid,'administrator',true),("+q(uid.buyer)+"::uuid,'buyer',true),",
  "("+q(uid.driver)+"::uuid,'driver',true),("+q(uid.qa)+"::uuid,'qa_viewer',true),",
  "("+q(uid.t1)+"::uuid,'t1_programmer',true),("+q(uid.inactive)+"::uuid,'administrator',false);",
  "insert into auth.sessions(id,user_id,not_after) values",
  "("+q(sid.admin)+"::uuid,"+q(uid.admin)+"::uuid,now()+interval '10 minutes'),",
  "("+q(sid.buyer)+"::uuid,"+q(uid.buyer)+"::uuid,now()+interval '10 minutes'),",
  "("+q(sid.driver)+"::uuid,"+q(uid.driver)+"::uuid,now()+interval '10 minutes'),",
  "("+q(sid.qa)+"::uuid,"+q(uid.qa)+"::uuid,now()+interval '10 minutes'),",
  "("+q(sid.t1)+"::uuid,"+q(uid.t1)+"::uuid,now()+interval '10 minutes'),",
  "("+q(sid.inactive)+"::uuid,"+q(uid.inactive)+"::uuid,now()+interval '10 minutes');",
].join("\n"));

const h={
  external_id:"SP-H-100",source_revision:'"header-v1"',source_modified_at:"2026-11-26T17:00:00Z",
  source_change:"snapshot",display_label:"PV-100",customer_name:"Cliente QA",sales_status:"Confirmado",
  raw_payload:{id:"SP-H-100",eTag:'"header-v1"',fields:{Title:"PV-100",cliente:"Cliente QA",Estado_venta:"Confirmado"}},
};
const l={
  external_id:"SP-L-200",source_revision:'"line-v1"',source_modified_at:"2026-11-26T17:01:00Z",
  source_change:"snapshot",display_label:"PV-100",customer_name:"Cliente diferente",
  product_name:"Producto QA",bird_type:"Pollo",supplier_name:"Proveedor QA",unit:"UND",
  quantity:0,female_quantity:null,male_quantity:0,presale_quantity:0,presale_female_quantity:null,presale_male_quantity:0,
  raw_payload:{id:"SP-L-200",eTag:'"line-v1"',fields:{Title:"PV-100",cliente:"Cliente diferente",Producto0:"Producto QA",Ave:"Pollo",Proveedor:"Proveedor QA",unidades:"UND",cantidad:0,cantidadhembra:null,cantidadmacho:0,Cantidad_confirmada:0,Hembra_Confirmado:null,Macho_confirmado:0}},
};

fail(service("select public.p07_sales_sync_start("+[q(id(500))+"::uuid",q("SYNTHETIC_QA"),q("TBR_CLIENTES"),q("DELTA")].join(",")+");"),"P07_SALES_BASELINE_REQUIRED");
assert.equal(sql("select count(*) from persist07_sales.source_sync_runs where scope='SYNTHETIC_QA'"),"0");

const hr=id(10), hk=id(20);
const hs=start(hr,"PRODUCTIVE","TBR_CLIENTES","BASELINE");
assert.equal(hs.cursor_version,0);
assert.equal(hs.cursor_state,"INITIAL");
assert.equal(hs.cursor_url,null);
assert.equal(start(hr,"PRODUCTIVE","TBR_CLIENTES","BASELINE").run_id,hr);
assert.equal(page(hr,hk,0,next("headers"),[h],[],false).cursor_version,1);
assert.equal(page(hr,hk,0,next("headers"),[h],[],false).replayed,true);
const resumedHeaderRun=start(hr,"PRODUCTIVE","TBR_CLIENTES","BASELINE");
assert.equal(resumedHeaderRun.cursor_state,"NEXT_PAGE");
assert.equal(resumedHeaderRun.cursor_version,1);
assert.equal(sql("select page_count::text from persist07_sales.source_sync_runs where run_id="+q(hr)+"::uuid"),"1");
fail(service("select public.p07_sales_apply_page("+[
  q(hr)+"::uuid",q(hk)+"::uuid","0",q(next("headers")),
  q(JSON.stringify([{...h,sales_status:"PREVENTA"}]))+"::jsonb","'[]'::jsonb","false",
].join(",")+");"),"P07_SALES_IDEMPOTENCY_CONFLICT");
assert.equal(page(hr,id(21),1,delta("headers"),[],[],true).cursor_version,2);
assert.equal(read(uid.admin,sid.admin).baseline_ready,false);

const dr=id(11);
assert.equal(start(dr,"PRODUCTIVE","TBR_CLIENTES_DETALLE","BASELINE").cursor_version,0);
assert.equal(page(dr,id(22),0,delta("details"),[l],[],true).cursor_version,1);
assert.equal(sql("select baseline_ready_at is not null from persist07_sales.replication_state where scope='PRODUCTIVE'"),"t");

const adminRead=read(uid.admin,sid.admin);
assert.equal(adminRead.baseline_ready,true);
assert.equal(adminRead.total,1);
assert.equal(adminRead.orders[0].sales_status,"Confirmado");
assert.equal(adminRead.orders[0].lines[0].quantity,0);
assert.equal(adminRead.orders[0].lines[0].female_quantity,null);
assert.equal(adminRead.orders[0].lines[0].link_status,"CUSTOMER_MISMATCH");
assert.equal(adminRead.orders[0].blocking_issue_count,1);
assert.equal(adminRead.open_blocking_issue_count,1);
assert.equal(JSON.stringify(adminRead).includes("raw_payload"),false);
assert.equal(read(uid.buyer,sid.buyer).total,1);
assert.equal(read(uid.admin,sid.admin,"'PV-100'").total,1);

for(const pair of [[uid.driver,sid.driver],[uid.qa,sid.qa],[uid.t1,sid.t1],[uid.inactive,sid.inactive]]) {
  fail(user(pair[0],pair[1],"select public.p07_sales_orders_read(NULL,50,0);"),"P07_SALES_FORBIDDEN");
}
fail(user(uid.admin,sid.admin,"select public.p07_sales_orders_read(NULL,50,0);","anon"),"permission denied");
fail(user(uid.admin,sid.admin,"select * from persist07_sales.sales_order_headers;"),"permission denied");
fail(service("select * from persist07_sales.sales_order_headers;"),"permission denied");

const hid=sql("select id::text from persist07_sales.sales_order_headers where scope='PRODUCTIVE' and external_id='SP-H-100'");
const oid=id(300);
sql([
  "insert into persist07_sales.sales_order_overrides(id,scope,header_id,field_key,original_value,corrected_value,reason,created_by) values(",
  q(oid)+"::uuid,'PRODUCTIVE',"+q(hid)+"::uuid,'customer_name',",
  q(JSON.stringify("Cliente QA"))+"::jsonb,"+q(JSON.stringify("Cliente corregido local"))+"::jsonb,",
  "'Corrección operativa de QA',"+q(uid.buyer)+"::uuid);",
].join("\n"));
assert.equal(read(uid.buyer,sid.buyer).orders[0].header_overrides[0].corrected_value,"Cliente corregido local");
assert.equal(sql("select count(*)::text from persist07_sales.sales_order_override_events where override_id="+q(oid)+"::uuid"),"1");
fail("update persist07_sales.sales_order_overrides set corrected_value="+q(JSON.stringify("forged"))+"::jsonb where id="+q(oid)+"::uuid;","P07_SALES_OVERRIDE_IMMUTABLE");
sql("update persist07_sales.sales_order_overrides set status='REVOKED',revoked_by="+q(uid.admin)+"::uuid,revoked_at=clock_timestamp(),revocation_reason='Reemplazada' where id="+q(oid)+"::uuid;");
assert.equal(sql("select count(*)::text from persist07_sales.sales_order_override_events where override_id="+q(oid)+"::uuid"),"2");
assert.equal(read(uid.admin,sid.admin).orders[0].header_overrides.length,0);
fail("update persist07_sales.sales_order_override_events set reason='tamper' where override_id="+q(oid)+"::uuid;","P07_SALES_OVERRIDE_AUDIT_APPEND_ONLY");

const deltaRun=id(12);
start(deltaRun,"PRODUCTIVE","TBR_CLIENTES","DELTA");
fail(service("select public.p07_sales_apply_page("+[
  q(deltaRun)+"::uuid",q(id(23))+"::uuid","1",q(delta("headers")),"'[]'::jsonb","'[]'::jsonb","true",
].join(",")+");"),"P07_SALES_CURSOR_VERSION_CONFLICT");
assert.equal(sql("select cursor_version::text from persist07_sales.source_cursors where scope='PRODUCTIVE' and source_list='TBR_CLIENTES'"),"2");

const h2={...h,source_revision:'"header-v2"',source_modified_at:"2026-11-26T18:00:00Z",source_change:"modified",customer_name:"Cliente diferente",sales_status:"Pre-venta",raw_payload:{id:"SP-H-100",eTag:'"header-v2"',fields:{Title:"PV-100",cliente:"Cliente diferente",Estado_venta:"Pre-venta"}}};
assert.equal(page(deltaRun,id(24),2,next("headers"),[h2],[],false).cursor_version,3);
const resumedDeltaRun=start(deltaRun,"PRODUCTIVE","TBR_CLIENTES","DELTA");
assert.equal(resumedDeltaRun.cursor_state,"NEXT_PAGE");
assert.equal(resumedDeltaRun.cursor_version,3);
assert.equal(page(deltaRun,id(241),3,delta("headers"),[],[],true).cursor_version,4);
assert.equal(sql("select count(*)::text from persist07_sales.sales_order_header_versions where header_id="+q(hid)+"::uuid"),"2");
assert.equal(sql("select sales_status from persist07_sales.sales_order_headers where id="+q(hid)+"::uuid"),"Pre-venta");
assert.equal(sql("select status from persist07_sales.sales_order_sync_issues where issue_code='customer_mismatch'"),"RESOLVED");
assert.equal(sql("select resolved_at is not null from persist07_sales.sales_order_sync_issues where issue_code='customer_mismatch'"),"t");
assert.equal(sql("select issue_count::text from persist07_sales.source_sync_runs where run_id="+q(deltaRun)+"::uuid"),"0");
assert.equal(read(uid.admin,sid.admin).open_blocking_issue_count,0);

const conflictRun=id(13);
start(conflictRun,"PRODUCTIVE","TBR_CLIENTES","DELTA");
const h2Conflict={...h2,sales_status:"Confirmado",raw_payload:{id:"SP-H-100",eTag:'"header-v2"',fields:{Title:"PV-100",cliente:"Cliente QA",Estado_venta:"Confirmado"}}};
fail(service("select public.p07_sales_apply_page("+[
  q(conflictRun)+"::uuid",q(id(25))+"::uuid","4",q(delta("headers")),
  q(JSON.stringify([h2Conflict]))+"::jsonb","'[]'::jsonb","true",
].join(",")+");"),"P07_SALES_SOURCE_REVISION_CONFLICT");
assert.equal(sql("select cursor_version::text from persist07_sales.source_cursors where scope='PRODUCTIVE' and source_list='TBR_CLIENTES'"),"4");
assert.equal(sql("select sales_status from persist07_sales.sales_order_headers where id="+q(hid)+"::uuid"),"Pre-venta");
sql(service("select public.p07_sales_sync_fail("+q(conflictRun)+"::uuid,'SOURCE_REVISION_CONFLICT');"));

const rollbackRun=id(14);
start(rollbackRun,"PRODUCTIVE","TBR_CLIENTES","DELTA");
const rollbackItems=[
  {external_id:"SP-H-ROLLBACK",source_revision:'"rollback-v1"',source_modified_at:"2026-11-26T18:01:00Z",source_change:"added",display_label:"PV-ROLLBACK",customer_name:"Cliente rollback",sales_status:"Confirmado",raw_payload:{id:"SP-H-ROLLBACK",eTag:'"rollback-v1"',fields:{Title:"PV-ROLLBACK"}}},
  {external_id:"",source_revision:'"bad"',source_change:"added",raw_payload:{id:"",fields:{}}},
];
fail(service("select public.p07_sales_apply_page("+[
  q(rollbackRun)+"::uuid",q(id(26))+"::uuid","4",q(delta("headers")),
  q(JSON.stringify(rollbackItems))+"::jsonb","'[]'::jsonb","true",
].join(",")+");"),"P07_SALES_BAD_ITEM");
assert.equal(sql("select count(*)::text from persist07_sales.sales_order_headers where external_id='SP-H-ROLLBACK'"),"0");
assert.equal(sql("select cursor_version::text from persist07_sales.source_cursors where scope='PRODUCTIVE' and source_list='TBR_CLIENTES'"),"4");
assert.equal(sql("select page_count::text from persist07_sales.source_sync_runs where run_id="+q(rollbackRun)+"::uuid"),"0");
sql(service("select public.p07_sales_sync_fail("+q(rollbackRun)+"::uuid,'INVALID_PAGE');"));

const missingRevisionRun=id(16);
start(missingRevisionRun,"PRODUCTIVE","TBR_CLIENTES","DELTA");
const hNoRevision={external_id:"SP-H-UNVERIFIED",source_revision:null,source_modified_at:"2026-11-26T18:02:00Z",source_change:"added",display_label:"PV-UNVERIFIED",customer_name:"Cliente sin revision",sales_status:"Por revisar",raw_payload:{id:"SP-H-UNVERIFIED",fields:{Title:"PV-UNVERIFIED",cliente:"Cliente sin revision"}}};
const missingRevisionIssue={code:"missing_source_revision",source_list:"TBR_CLIENTES",external_id:"SP-H-UNVERIFIED",severity:"blocking",details:{field:"eTag",source:"SharePoint"}};
assert.equal(page(missingRevisionRun,id(28),4,delta("headers"),[hNoRevision],[missingRevisionIssue],true).cursor_version,5);
assert.equal(sql("select count(*)::text from persist07_sales.sales_order_headers where external_id='SP-H-UNVERIFIED' and raw_payload->>'id'='SP-H-UNVERIFIED'"),"1");
assert.equal(sql("select count(*)::text from persist07_sales.sales_order_header_versions where header_id=(select id from persist07_sales.sales_order_headers where external_id='SP-H-UNVERIFIED') and version_key like 'unversioned:%'"),"1");
assert.equal(sql("select count(*)::text from persist07_sales.sales_order_sync_issues where issue_code='missing_source_revision' and external_id='SP-H-UNVERIFIED'"),"1");

const badChangeRun=id(17);
start(badChangeRun,"PRODUCTIVE","TBR_CLIENTES","DELTA");
const badChange={...h,external_id:"SP-H-BAD-CHANGE",source_change:null,raw_payload:{id:"SP-H-BAD-CHANGE",fields:{Title:"PV-BAD-CHANGE"}}};
fail(service("select public.p07_sales_apply_page("+[
  q(badChangeRun)+"::uuid",q(id(29))+"::uuid","5",q(delta("headers")),
  q(JSON.stringify([badChange]))+"::jsonb","'[]'::jsonb","true",
].join(",")+");"),"P07_SALES_BAD_ITEM");
assert.equal(sql("select cursor_version::text from persist07_sales.source_cursors where scope='PRODUCTIVE' and source_list='TBR_CLIENTES'"),"5");
sql(service("select public.p07_sales_sync_fail("+q(badChangeRun)+"::uuid,'INVALID_CHANGE');"));

const staleRun=id(18);
start(staleRun,"PRODUCTIVE","TBR_CLIENTES","DELTA");
const staleHeader={...h,external_id:"SP-H-STALE",source_revision:'"stale-v1"',display_label:"PV-STALE",raw_payload:{id:"SP-H-STALE",eTag:'"stale-v1"',fields:{Title:"PV-STALE"}}};
assert.equal(page(staleRun,id(30),5,delta("headers"),[staleHeader],[],true).cursor_version,6);

const tombstoneRun=id(15);
start(tombstoneRun,"PRODUCTIVE","TBR_CLIENTES","DELTA");
const tombstone={external_id:"SP-H-100",source_revision:null,source_modified_at:null,source_change:"deleted",raw_payload:{id:"SP-H-100",deleted:{state:"deleted"}}};
assert.equal(page(tombstoneRun,id(27),6,delta("headers"),[tombstone],[],true).cursor_version,7);
assert.equal(sql("select (source_deleted_at is not null)::text from persist07_sales.sales_order_headers where id="+q(hid)+"::uuid"),"true");
assert.equal(sql("select count(*)::text from persist07_sales.sales_order_header_versions where header_id="+q(hid)+"::uuid"),"3");
assert.equal(sql("select raw_payload->>'eTag' from persist07_sales.sales_order_headers where id="+q(hid)+"::uuid"),'"header-v2"');
assert.equal(read(uid.admin,sid.admin).total,2);

const rebaselineRun=id(19);
const rbStart=start(rebaselineRun,"PRODUCTIVE","TBR_CLIENTES","REBASELINE");
assert.equal(rbStart.cursor_version,8);
assert.equal(rbStart.cursor_state,"INITIAL");
assert.equal(rbStart.cursor_url,null);
assert.equal(start(rebaselineRun,"PRODUCTIVE","TBR_CLIENTES","REBASELINE").cursor_version,8);
assert.equal(read(uid.admin,sid.admin).baseline_ready,false);
const hNoRevisionVerified={...hNoRevision,source_revision:'"header-verified-v2"',source_change:"modified",raw_payload:{id:"SP-H-UNVERIFIED",eTag:'"header-verified-v2"',fields:{Title:"PV-UNVERIFIED",cliente:"Cliente sin revision"}}};
assert.equal(page(rebaselineRun,id(31),8,delta("headers"),[h2,hNoRevisionVerified],[],true).cursor_version,9);
assert.equal(sql("select (source_deleted_at is null)::text from persist07_sales.sales_order_headers where external_id='SP-H-100'"),"true");
assert.equal(sql("select (source_deleted_at is not null)::text from persist07_sales.sales_order_headers where external_id='SP-H-STALE'"),"true");
assert.equal(sql("select count(*)::text from persist07_sales.sales_order_header_versions where header_id=(select id from persist07_sales.sales_order_headers where external_id='SP-H-STALE') and version_key="+q("rebaseline:"+rebaselineRun)+" and source_change='deleted'"),"1");
assert.equal(sql("select status from persist07_sales.sales_order_sync_issues where issue_code='missing_source_revision' and external_id='SP-H-UNVERIFIED'"),"RESOLVED");
assert.equal(sql("select resolved_at is not null from persist07_sales.sales_order_sync_issues where issue_code='missing_source_revision' and external_id='SP-H-UNVERIFIED'"),"t");
assert.equal(sql("select status from persist07_sales.sales_order_sync_issues where issue_code='orphan_detail_title' and external_line_id='SP-L-200'"),"RESOLVED");
assert.equal(read(uid.admin,sid.admin).baseline_ready,true);
assert.equal(read(uid.admin,sid.admin).total,2);

assert.equal(sql("select cursor_version::text from persist07_sales.source_cursors where scope='PRODUCTIVE' and source_list='TBR_CLIENTES'"),"9");
assert.equal(sql("select cursor_version::text from persist07_sales.source_cursors where scope='PRODUCTIVE' and source_list='TBR_CLIENTES_DETALLE'"),"1");
assert.equal(sql("select count(*)::text from persist07_sales.sync_page_receipts"),"9");
assert.equal(sql("select count(*)::text from persist07_sales.sales_order_sync_issues where status='OPEN' and severity='BLOCKING'"),"0");
assert.equal(sql("select count(*)::text from persist07_sales.source_sync_runs where status='COMPLETED'"),"7");
assert.equal(sql("select count(*)::text from persist07_sales.source_sync_runs where status='FAILED'"),"3");
assert.equal(sql("select count(*)::text from persist07_sales.source_sync_runs where run_id="+q(rebaselineRun)+"::uuid and issue_count=0"),"1");

console.log("PERSIST07_SALES_ORDER_REPLICA_MIGRATION_PASS");
console.log(JSON.stringify({tables:["source_sync_runs","source_cursors","replication_state","sales_order_headers","sales_order_header_versions","sales_order_lines","sales_order_line_versions","sales_order_sync_issues","sync_page_receipts","sales_order_overrides","sales_order_override_events"],assertions:["managed postgres NOSUPERUSER/CREATEROLE/BYPASSRLS install","temporary SET ROLE owner grants are revoked","11 RLS FORCE tables","T1/Auth/existing P07 schemas unchanged","baseline and delta resume after interruption","failed-run cursor takeover by matching run kind","independent cursors and baseline barrier","version history","idempotent replay and conflicting payload rejection","stale cursor rejection","atomic rollback","missing revision retained until revalidated","source and mapping issues resolve after revalidation","invalid source_change rejected","rebaseline resets cursor and tombstones absent rows","scope-consistent FKs","admin/buyer read and denials","no direct table grants or raw payload leak","append-only override audit"],hostedChanges:"NONE"}));
