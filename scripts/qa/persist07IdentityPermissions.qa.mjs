// P07.1.3: existing permission engine under live Auth UUID; disposable role/claim fixtures only.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
if(process.env.PGHOST!=="127.0.0.1"||process.env.PGDATABASE!=="aveliza_persist06_disposable"||process.env.DATABASE_URL||process.env.SUPABASE_DB_URL)throw Error("P07_WRONG_ENVIRONMENT");
const q=x=>"'"+String(x).replaceAll("'","''")+"'";
const sql=s=>execFileSync("psql",["-X","-v","ON_ERROR_STOP=1","-Atq","-c",s],{encoding:"utf8",stdio:["ignore","pipe","pipe"]}).trim();
const vals=(...x)=>x.map(q).join(",");
const u=n=>"b0713000-0000-4000-8000-"+String(n).padStart(12,"0");
const admin=u(1),aux=u(2),driver=u(3),replacement=u(4),viewer=u(5),sa=u(6),sx=u(7),sd=u(8),sr=u(9),sv=u(10),sd2=u(11),fleet=u(12),dr=u(13),dr2=u(14),parent=u(15),unrelated=u(16);
const G="persist06_cloud_gate",R="aveliza_p07_permission_executor";
const claims=(a,s,extra={})=>({sub:a,session_id:s,role:"authenticated",aud:"authenticated",is_anonymous:false,exp:Math.floor(Date.now()/1000)+300,...extra});
const ac=claims(admin,sa),xc=claims(aux,sx),dc=claims(driver,sd),rc=claims(replacement,sr),vc=claims(viewer,sv);
const req=(mode,call,token,role="authenticated")=>JSON.parse(sql("begin "+mode+"; set local session authorization authenticator; set local role "+role+"; set local \"request.jwt.claims\" to "+q(JSON.stringify(token))+"; set local \"request.jwt.claim.sub\" to "+q(token.sub)+"; select "+call+"; commit;"));
const command=(op,p,k,t=ac)=>req("read write","public.p07_review_permission_command("+q(op)+","+q(JSON.stringify(p))+"::jsonb,"+q(k)+"::uuid)",t);
const mine=(l,t=dc)=>req("read only","public.p07_review_my_permissions("+q(l)+"::uuid)",t);
const deny=(f,re=/P07_IDENTITY_DENIED|T2_|permission denied/)=>assert.throws(f,e=>re.test(String(e.stderr??e.message)));
const grant=(a,l,action,k,extra={})=>command("grant",{profile_id:a,load_id:l,action_code:action,...extra},k);
const duty=(a,code,k)=>command("duty.assign",{profile_id:a,duty_code:code},k);
assert.equal(sql("select current_database()"),"aveliza_persist06_disposable");
assert.equal(sql("select count(*) from pg_roles where rolname="+q(R)+" and not rolcanlogin and not rolbypassrls and not rolsuper"),"1");
for(const role of ["anon","authenticated","service_role"]){
 assert.equal(sql("select has_table_privilege("+q(role)+",'t2.action_grants','SELECT,INSERT,UPDATE,DELETE')"),"f");
 assert.equal(sql("select has_function_privilege("+q(role)+",'t2.private_permission_command(uuid,text,jsonb,uuid)','EXECUTE')"),"f");
 assert.equal(sql("select has_function_privilege("+q(role)+",'persist07_identity_review.live_actor(boolean)','EXECUTE')"),"f");
}
assert.equal(sql("select has_table_privilege("+q(R)+",'auth.sessions','SELECT') or has_table_privilege("+q(R)+",'public.profiles','UPDATE') or has_table_privilege("+q(R)+",'t2.action_grants','DELETE')"),"f");
try{
 sql("insert into public.profiles(id,is_active,role) values("+vals(admin,true,"administrator")+"),("+vals(aux,true,"buyer")+"),("+vals(driver,true,"driver")+"),("+vals(replacement,true,"driver")+"),("+vals(viewer,true,"qa_viewer")+"); insert into auth.sessions(id,user_id,not_after) values("+vals(sa,admin)+",null),("+vals(sx,aux)+",null),("+vals(sd,driver)+",null),("+vals(sr,replacement)+",null),("+vals(sv,viewer)+",null),("+vals(sd2,driver)+",null); insert into public.fleet_units(id,status) values("+vals(fleet,"active")+"); insert into public.drivers(id,profile_id,status) values("+vals(dr,driver,"active")+"),("+vals(dr2,replacement,"active")+"); insert into public.driver_fleet_assignments(id,driver_id,fleet_unit_id,start_date) values("+vals(u(17),dr,fleet)+",current_date),("+vals(u(18),dr2,fleet)+",current_date); insert into t2.loads(id,fleet_unit_id,assigned_driver_profile_id,created_by) values("+vals(parent,fleet,driver,admin)+"),("+vals(unrelated,fleet,driver,admin)+")");
 deny(()=>mine(parent));deny(()=>duty(aux,"AUXILIAR",u(20)));
 sql("update "+G+".control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 assert.equal(Object.values(mine(parent)).every(v=>v===false),true);
 deny(()=>duty(aux,"AUXILIAR",u(20)));
 sql("update "+G+".write_control set enabled=true,expires_at=clock_timestamp()+interval '10 minutes'");
 deny(()=>mine(parent,vc));deny(()=>mine(parent,claims(driver,sa)));
 deny(()=>command("duty.assign",{profile_id:aux,duty_code:"AUXILIAR",actor:admin},u(20)));
 deny(()=>command("duty.assign",{profile_id:driver,duty_code:"AUXILIAR"},u(20),dc));
 deny(()=>command("duty.assign",{profile_id:driver,duty_code:"AUXILIAR"},u(20),claims(driver,sd,{user_metadata:{role:"administrator"}})));
 assert.equal(duty(aux,"AUXILIAR",u(20)).ok,true);
 const d1=duty(driver,"CHOFER",u(21)).duty_id;
 assert.equal(duty(replacement,"CHOFER",u(22)).ok,true);
 const expires=new Date(Date.now()+3600000).toISOString();
 const gt=grant(driver,parent,"transfer.record",u(23),{expires_at:expires}).grant_id;
 const ge=grant(driver,parent,"empty.record",u(24)).grant_id;
 assert.equal(grant(aux,parent,"load.create_next",u(25)).ok,true);
 assert.equal(grant(aux,parent,"departure.approve",u(26)).ok,true);
 assert.equal(mine(parent)["transfer.record"],true);assert.equal(mine(parent)["empty.record"],true);
 assert.equal(mine(parent)["departure.approve"],false);assert.equal(mine(unrelated)["transfer.record"],false);
 assert.equal(mine(parent,rc)["transfer.record"],false);
 const create={previous_load_id:parent,driver_profile_id:driver};
 deny(()=>command("load.create_next",create,u(27),dc));
 deny(()=>command("load.create_next",create,u(27),xc),/T2_READINESS_NOT_VERIFIED/);
 sql("insert into t2.load_readiness(load_id,physically_empty_certified,balance_zero_verified,customer_certificate_ref,reconciliation_evidence_ref,reviewed_by) values("+q(parent)+",true,true,'FIXTURE-CERT','FIXTURE-RECON',"+q(aux)+")");
 const result=command("load.create_next",create,u(27),xc),child=result.load_id;
 assert.equal(result.inherited_grants,2);assert.equal(result.departure_approved,false);
 assert.equal(command("load.create_next",create,u(27),xc).replayed,true);
 assert.equal(sql("select count(*) from t2.loads where previous_load_id="+q(parent)),"1");
 assert.equal(mine(child)["transfer.record"],true);assert.equal(mine(child)["empty.record"],true);
 // Eligibility is evaluated against current master-data RLS and live assignments.
 sql("update public.driver_fleet_assignments set end_date=current_date where id="+q(u(17)));
 assert.equal(mine(child)["transfer.record"],false);
 sql("update public.driver_fleet_assignments set end_date=null where id="+q(u(17)));
 assert.equal(mine(child)["transfer.record"],true);
 assert.equal(sql("select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname in ('profiles','drivers','fleet_units','driver_fleet_assignments') and c.relrowsecurity"),"4");
 assert.equal(sql("select pg_has_role('authenticated',"+q(R)+",'MEMBER') or pg_has_role('anon',"+q(R)+",'MEMBER')"),"f");

 assert.equal(mine(child,xc)["departure.approve"],false);
 assert.equal(sql("select count(*) from t2.action_grants where load_id="+q(child)+" and grant_mode='INHERITED' and inherited_from_grant_id in ("+vals(gt,ge)+")"),"2");
 assert.equal(sql("select count(*) from t2.action_grants c join t2.action_grants p on p.id=c.inherited_from_grant_id where c.load_id="+q(child)+" and c.expires_at is not distinct from p.expires_at"),"2");
 // Same fleet, different assigned driver: no old rights carried forward.
 grant(aux,child,"load.create_next",u(28));
 sql("insert into t2.load_readiness(load_id,physically_empty_certified,balance_zero_verified,customer_certificate_ref,reconciliation_evidence_ref,reviewed_by) values("+q(child)+",true,true,'FIXTURE-CERT','FIXTURE-RECON',"+q(aux)+")");
 const next=command("load.create_next",{previous_load_id:child,driver_profile_id:replacement},u(29),xc);
 assert.equal(next.inherited_grants,0);assert.equal(mine(next.load_id,rc)["transfer.record"],false);
 assert.equal(mine(next.load_id)["transfer.record"],false);
 // LOAD_ONLY leaves descendant intact; SUBTREE explicitly revokes both.
 assert.equal(command("revoke",{grant_id:gt,mode:"LOAD_ONLY",reason:"fixture only",expected_count:1},u(30)).revoked_count,1);
 assert.equal(mine(parent)["transfer.record"],false);assert.equal(mine(child)["transfer.record"],true);
 deny(()=>command("revoke",{grant_id:ge,mode:"SUBTREE",reason:"fixture subtree",expected_count:1},u(31)),/T2_SCOPE_CHANGED/);
 assert.equal(command("revoke",{grant_id:ge,mode:"SUBTREE",reason:"fixture subtree",expected_count:2},u(31)).revoked_count,2);
 assert.equal(mine(parent)["empty.record"],false);assert.equal(mine(child)["empty.record"],false);
 assert.equal(command("duty.revoke",{duty_id:d1,reason:"fixture revocation"},u(32)).ok,true);
 assert.equal(mine(child)["transfer.record"],false);
 sql("delete from auth.sessions where id="+q(sd));deny(()=>mine(child));
 assert.equal(mine(child,claims(driver,sd2))["transfer.record"],false);
 sql("update public.profiles set is_active=false where id="+q(aux));deny(()=>mine(parent,xc));
 sql("update public.profiles set is_active=true where id="+q(aux)+"; update "+G+".control set enabled=false");
 deny(()=>mine(child,claims(driver,sd2)));
 assert.equal(sql("select count(*) from "+G+".actor_bindings where auth_actor in ("+vals(admin,aux,driver,replacement,viewer)+")"),"0");
 assert.equal(sql("select count(*) from "+G+".admissions where actor in ("+vals(admin,aux,driver,replacement,viewer)+")"),"0");
 console.log("P07_IDENTITY_PERMISSIONS_PASS: live UUID, no session admission, duty/grant, successor inheritance, replacement driver, scoped revocation, deny ACL; fixtures only");
}finally{
 sql("update "+G+".write_control set enabled=false,expires_at=clock_timestamp(); update "+G+".control set enabled=false,expires_at=clock_timestamp(); delete from auth.sessions where id in ("+vals(sa,sx,sd,sr,sv,sd2)+")");
}
