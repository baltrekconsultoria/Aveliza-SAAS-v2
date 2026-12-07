// Assemble the exact CI-certified SQL into an atomic, CLOSED installation review package.
// No DB connection, secrets, deployment or migration history; output only to local runner.
import {readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join,resolve} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const out=process.argv[2];if(!out)throw Error("P07_OUTPUT_REQUIRED");
const paths=["PERSIST07_RPC_TRANSPORT_DISPOSABLE.sql","PERSIST07_IDENTITY_PERMISSIONS_DISPOSABLE.sql","PERSIST07_OPERATIONAL_IDENTITY_DISPOSABLE.sql"];
const markers=["CREATE SCHEMA persist07_rpc_review;","CREATE ROLE aveliza_p07_permission_executor ","GRANT USAGE ON SCHEMA persist07_identity_review TO aveliza_p06_cloud_reader,aveliza_p06_cloud_writer;"];
const fragments=paths.map((p,i)=>{
 const s=readFileSync(resolve("docs/persist07",p),"utf8"),start=s.indexOf(markers[i]);
 assert.ok(start>=0&&s.endsWith("COMMIT;\n"),"Unexpected reviewed SQL: "+p);
 return {source:p,sha256:createHash("sha256").update(s).digest("hex"),sql:s.slice(start,-8)};
});
// Managed Supabase postgres is not a superuser. Set ACLs while postgres still
// owns each new function; move owner transfers to after the closure statements.
// Grant only SET (not INHERIT) to the migration role, as in P06 migrations.
const ownerTransfers=[];
for(const fragment of fragments){
 fragment.sql=fragment.sql.replace(/^GRANT CREATE ON SCHEMA persist07_.*?^REVOKE CREATE ON SCHEMA persist07_.*?;\n/gms,block=>{
  ownerTransfers.push(block);return "";
 });
 if(fragment.source===paths[1]){
  const roleLine="CREATE ROLE aveliza_p07_permission_executor NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS NOREPLICATION;";
  assert.ok(fragment.sql.includes(roleLine),"missing role definition");
  fragment.sql=fragment.sql.replace(roleLine,()=>roleLine+"\nGRANT aveliza_p07_permission_executor TO CURRENT_USER WITH SET TRUE, INHERIT FALSE;");
 }
}
assert.equal(ownerTransfers.length,4,"unexpected ownership blocks");
assert.equal(ownerTransfers.join("").split(" OWNER TO ").length-1,8,"unexpected function ownership transfer count");
const guard=`-- P07 CLOSED INSTALLATION CANDIDATE. NOT a tracked migration. No activation.
-- Requires reviewed Supabase catalog/backup/rollback and explicit release decision.
BEGIN;
SET LOCAL lock_timeout='5s';
SELECT pg_advisory_xact_lock(260625,6331);
SELECT pg_advisory_xact_lock(260625,6332);
SELECT pg_advisory_xact_lock(262,2206);
DO $p07_guard$
BEGIN
 IF current_database() NOT IN ('postgres','aveliza_persist06_disposable') OR session_user <> 'postgres'
 OR NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='authenticator' AND NOT rolsuper AND NOT rolbypassrls)
 OR to_regprocedure('t2.private_permission_command(uuid,text,jsonb,uuid)') IS NULL
 OR to_regprocedure('auth.uid()') IS NULL
 OR md5(pg_get_functiondef('persist06_cloud_ops.allowed(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM 'd2b8d43d7681b1448ac22c193f31a763'
 OR md5(pg_get_functiondef('persist06_cloud_ops.reception_allowed(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM 'a75f75c4e2d3ebc42038ce1ba4470a5e'
 OR md5(pg_get_functiondef('persist06_cloud_ops.route_allowed(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM '404c15d507000a7769ae89d8c6c3fc58'
 OR md5(pg_get_functiondef('t2.private_permission_command(uuid,text,jsonb,uuid)'::regprocedure)) IS DISTINCT FROM 'b388a3e7a2ec4fd409988da5780a5b31'
 OR md5(pg_get_functiondef('t2.private_permission_allowed(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM '4ebe6ec97c76e30700d90dd583a558a8'
 OR md5(pg_get_functiondef('t2.private_subject_eligible(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM '1b2d4753e95df49f72d2311934e4d0f2'
 OR md5(pg_get_functiondef('t2.private_revoke_preview(uuid,uuid,text)'::regprocedure)) IS DISTINCT FROM 'a22845dbe651358221e5cda3ad668f86'
 OR md5(pg_get_functiondef('t2.private_manager(uuid)'::regprocedure)) IS DISTINCT FROM 'd2878d813a873606465795d2be0e8c73'
 OR EXISTS(SELECT 1 FROM pg_namespace WHERE nspname IN ('persist07_rpc_review','persist07_identity_review'))
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aveliza_p07_permission_executor')
 OR EXISTS(SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'p07_review_%')
 OR (SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname LIKE 'persist06_cloud_%' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity)<>56
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname LIKE 'aveliza_p06_cloud_%' AND (rolcanlogin OR rolbypassrls OR rolsuper))
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.write_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.evidence_control WHERE enabled)
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.actor_bindings WHERE revoked_at IS NULL AND expires_at>clock_timestamp())
 OR EXISTS(SELECT 1 FROM persist06_cloud_gate.admissions WHERE revoked_at IS NULL AND expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'P07_CLOSED_INSTALL_PRECONDITION'; END IF;
END $p07_guard$;
`;
const close=`-- Keep the entire new RPC surface closed, independent of the P06 flags.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist07_rpc_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA persist07_identity_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON SCHEMA persist07_rpc_review,persist07_identity_review FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.p07_review_dispatch_read(text,jsonb,uuid),public.p07_review_dispatch_write(text,jsonb,uuid),
 public.p07_review_reception_read(text,jsonb,uuid),public.p07_review_reception_write(text,jsonb,uuid),
 public.p07_review_reparto_read(text,jsonb,uuid),public.p07_review_reparto_write(text,jsonb,uuid),
 public.p07_review_my_permissions(uuid),public.p07_review_permission_command(text,jsonb,uuid)
 FROM PUBLIC,anon,authenticated,service_role;
${ownerTransfers.join("\n")}
DO $p07_verify$
BEGIN
 IF (SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='public' AND p.proname LIKE 'p07_review_%' AND NOT p.prosecdef AND NOT has_function_privilege('authenticated',p.oid,'EXECUTE') AND NOT has_function_privilege('anon',p.oid,'EXECUTE') AND NOT has_function_privilege('service_role',p.oid,'EXECUTE'))<>8
 OR EXISTS(SELECT 1 FROM pg_roles WHERE rolname='aveliza_p07_permission_executor' AND (rolcanlogin OR rolbypassrls OR rolsuper))
 OR EXISTS(SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE c.relkind='r' AND (n.nspname LIKE 'persist06_cloud_%' OR n.nspname='t2') AND (NOT c.relrowsecurity OR NOT c.relforcerowsecurity OR has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE') OR has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE')))
 THEN RAISE EXCEPTION 'P07_CLOSED_INSTALL_ACL'; END IF;
END $p07_verify$;
COMMIT;
`;
const sql=guard+fragments.map(f=>"\n-- Source: "+f.source+" sha256="+f.sha256+"\n"+f.sql).join("\n")+close;
mkdirSync(out,{recursive:true});
writeFileSync(join(out,"persist07-closed-install.sql"),sql);
writeFileSync(join(out,"manifest.json"),JSON.stringify({mode:"closed-install-review",publishable:false,activation:false,source:fragments.map(({source,sha256})=>({source,sha256})),sha256:createHash("sha256").update(sql).digest("hex")},null,2)+"\n");
console.log("P07_CLOSED_PACKAGE_BUILT");
